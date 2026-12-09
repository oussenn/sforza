import { beforeAll, describe, expect, it } from 'vitest'
import app from '../worker/index'
import { setPassword } from '../worker/auth'
import { compareVersions, meta, parseClient } from '../worker/clients'
import { VERSION } from '../shared/version'
import { memoryD1 } from './d1'

// The native apps (iOS, Android): Bearer tokens instead of the cookie, and GET /api/meta for the version check.

const b64url = (bytes: Uint8Array) => Buffer.from(bytes).toString('base64url')

async function hash(password: string, salt: Uint8Array, iterations = 1000) {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveBits'])
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations }, key, 256)
  return `pbkdf2-sha256$${iterations}$${b64url(salt)}$${b64url(new Uint8Array(bits))}`
}

let env: Env
const ctx = { waitUntil: () => undefined, passThroughOnException: () => undefined, props: {} } as unknown as ExecutionContext

interface Call extends RequestInit {
  token?: string
  cookie?: string
  ip?: string
  json?: unknown
  client?: string
  on?: Env
}

/** Calls the API the way an app does: no X-Requested-With, no cookie, a Bearer token when given. */
function call(path: string, { token, cookie, ip = '198.51.100.7', json, client, on = env, ...init }: Call = {}) {
  const headers = new Headers(init.headers)
  headers.set('cf-connecting-ip', ip)
  if (token) headers.set('Authorization', `Bearer ${token}`)
  if (cookie) headers.set('Cookie', cookie)
  if (client) headers.set('X-Client', client)
  if (json !== undefined) {
    headers.set('Content-Type', 'application/json')
    init.body = JSON.stringify(json)
  }
  return app.request(path, { ...init, headers }, on, ctx)
}

const signIn = (username: string, password: string, ip?: string) => call('/api/auth/token', { method: 'POST', json: { username, password }, ip })

interface TokenAnswer {
  ok: boolean
  user: string
  token: string
  expiresAt: number
}

beforeAll(async () => {
  env = {
    DB: memoryD1(),
    AUTH_USERS: JSON.stringify({
      alice: await hash('correct horse', new Uint8Array(16).fill(1)),
      bob: await hash('battery staple', new Uint8Array(16).fill(2)),
    }),
    SESSION_SECRET: 'test-session-secret-0123456789',
    MCP_TOKEN: 'test-connector-token-0123456789abcdef',
    DEMO_PASSWORD: 'try-the-demo-2026',
    MIN_IOS_VERSION: '1.2.0',
  } as unknown as Env
})

describe('app sign-in with a Bearer token', () => {
  it('answers with a 30-day token and no cookie, without X-Requested-With', async () => {
    const res = await signIn('alice', 'correct horse')
    expect(res.status).toBe(200)
    expect(res.headers.get('set-cookie')).toBeNull()
    const body = (await res.json()) as TokenAnswer
    expect(body).toMatchObject({ ok: true, user: 'alice' })
    expect(body.token).toMatch(/^alice\.\d+\.[\w-]+$/)
    expect(body.expiresAt - Date.now() / 1000).toBeGreaterThan(29 * 86400)
  })

  it('opens the account with the token alone, reads and writes', async () => {
    const { token } = (await (await signIn('alice', 'correct horse')).json()) as TokenAnswer
    expect(await (await call('/api/auth/me', { token })).json()).toMatchObject({ authenticated: true, user: 'alice' })
    expect((await call('/api/resumes', { token })).status).toBe(200)
    const created = await call('/api/applications', { method: 'POST', token, json: { title: 'iOS Developer', company: 'Acme' } })
    expect(created.status).toBe(201)
    const cards = (await (await call('/api/applications', { token })).json()) as { company: string }[]
    expect(cards.some((card) => card.company === 'Acme')).toBe(true)
  })

  it('keeps accounts apart', async () => {
    const { token } = (await (await signIn('bob', 'battery staple')).json()) as TokenAnswer
    const cards = (await (await call('/api/applications', { token })).json()) as { company: string }[]
    expect(cards.some((card) => card.company === 'Acme')).toBe(false)
  })

  it('refuses wrong passwords like the web sign-in, and counts them', { timeout: 20_000 }, async () => {
    expect((await signIn('alice', 'wrong')).status).toBe(401)
    for (let i = 0; i < 4; i++) await signIn('alice', 'wrong', '203.0.113.50')
    expect((await signIn('alice', 'wrong', '203.0.113.50')).status).toBe(401)
    expect((await signIn('alice', 'correct horse', '203.0.113.50')).status).toBe(429)
  })

  it('refuses forged, tampered and missing tokens', async () => {
    const { token } = (await (await signIn('alice', 'correct horse')).json()) as TokenAnswer
    expect((await call('/api/resumes', { token: token.replace(/^alice\./, 'bob.') })).status).toBe(401)
    expect((await call('/api/resumes', { token: `${token.slice(0, -3)}abc` })).status).toBe(401)
    expect((await call('/api/resumes', { token: 'nonsense' })).status).toBe(401)
    expect((await call('/api/resumes')).status).toBe(401)
  })

  it('does not take a web session cookie as a Bearer token, nor a token as the cookie', async () => {
    const web = await app.request(
      '/api/auth/login',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'fetch', 'cf-connecting-ip': '198.51.100.8' },
        body: JSON.stringify({ username: 'alice', password: 'correct horse' }),
      },
      env,
      ctx,
    )
    const cookieValue = web.headers.get('set-cookie')?.match(/rs_session=([^;]+)/)?.[1] ?? ''
    expect(cookieValue).toMatch(/^alice\./)
    expect((await call('/api/resumes', { token: cookieValue })).status).toBe(401)
    const { token } = (await (await signIn('alice', 'correct horse')).json()) as TokenAnswer
    expect((await call('/api/resumes', { cookie: `rs_session=${token}` })).status).toBe(401)
  })

  it('still needs X-Requested-With for cookie writes', async () => {
    const res = await call('/api/auth/login', { method: 'POST', json: { username: 'alice', password: 'correct horse' } })
    expect(res.status).toBe(400)
  })

  it('swaps a token for a fresh one, only with a Bearer token', async () => {
    const { token } = (await (await signIn('alice', 'correct horse')).json()) as TokenAnswer
    const res = await call('/api/auth/token/refresh', { method: 'POST', token })
    expect(res.status).toBe(200)
    const fresh = (await res.json()) as TokenAnswer
    expect(fresh.user).toBe('alice')
    expect((await call('/api/resumes', { token: fresh.token })).status).toBe(200)
    // Neither a token nor X-Requested-With: refused before the sign-in check
    expect((await call('/api/auth/token/refresh', { method: 'POST' })).status).toBe(400)
    expect((await call('/api/auth/token/refresh', { method: 'POST', headers: { 'X-Requested-With': 'fetch' } })).status).toBe(401)
  })

  it('ends every token when the password changes', async () => {
    const { token } = (await (await signIn('bob', 'battery staple')).json()) as TokenAnswer
    expect((await call('/api/resumes', { token })).status).toBe(200)
    await setPassword(env, 'bob', 'a brand new password for bob')
    expect((await call('/api/resumes', { token })).status).toBe(401)
    expect((await signIn('bob', 'a brand new password for bob')).status).toBe(200)
  })

  it('gives the demo a token for its own sandbox, which cannot be refreshed', async () => {
    const res = await signIn('demo', 'try-the-demo-2026', '198.51.100.99')
    expect(res.status).toBe(200)
    const body = (await res.json()) as TokenAnswer & { demo: { expiresAt: number } }
    expect(body.user).toBe('demo')
    expect(body.token).toMatch(/^demo~[a-z0-9]{24}\./)
    expect(body.expiresAt).toBe(body.demo.expiresAt)
    expect(await (await call('/api/auth/me', { token: body.token })).json()).toMatchObject({ authenticated: true, user: 'demo' })
    expect((await call('/api/resumes', { token: body.token })).status).toBe(200)
    expect((await call('/api/auth/token/refresh', { method: 'POST', token: body.token })).status).toBe(403)
  })
})

describe('GET /api/meta', () => {
  it('is public and names the server and API version', async () => {
    const res = await call('/api/meta')
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ name: 'sforza', version: VERSION, api: 1, minClient: { ios: '1.2.0', android: '0.0.0' } })
  })

  it('tells an app below the minimum to update, and only that one', async () => {
    expect(await (await call('/api/meta', { client: 'ios/1.1.9 (40)' })).json()).toMatchObject({
      client: { platform: 'ios', version: '1.1.9', build: 40 },
      update: 'required',
    })
    expect(await (await call('/api/meta', { client: 'ios/1.2 (41)' })).json()).toMatchObject({ update: 'none' })
    expect(await (await call('/api/meta', { client: 'ios/1.10.0' })).json()).toMatchObject({ update: 'none' })
    expect(await (await call('/api/meta', { client: 'android/0.1.0 (1)' })).json()).toMatchObject({ update: 'none' })
    expect(await (await call('/api/meta', { client: 'Mozilla/5.0' })).json()).not.toHaveProperty('update')
  })
})

describe('client versions', () => {
  it('parses the X-Client header', () => {
    expect(parseClient('ios/1.4.0 (42)')).toEqual({ platform: 'ios', version: '1.4.0', build: 42 })
    expect(parseClient('Android/2.0')).toEqual({ platform: 'android', version: '2.0' })
    expect(parseClient('ios/1.4.0-beta')).toBeNull()
    expect(parseClient('web/1.0')).toBeNull()
    expect(parseClient(undefined)).toBeNull()
  })

  it('compares versions by number, not text', () => {
    expect(compareVersions('1.10.0', '1.9.3')).toBe(1)
    expect(compareVersions('1.4', '1.4.0')).toBe(0)
    expect(compareVersions('0.9', '1')).toBe(-1)
  })

  it('treats a missing or broken minimum as no minimum', () => {
    expect(meta({ MIN_IOS_VERSION: 'soon' }, parseClient('ios/0.0.1')).update).toBe('none')
    expect(meta({}, null).minClient).toEqual({ ios: '0.0.0', android: '0.0.0' })
  })
})
