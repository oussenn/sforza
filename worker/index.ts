import { Hono } from 'hono'
import type { Context } from 'hono'
import { bodyLimit } from 'hono/body-limit'
import { HTTPException } from 'hono/http-exception'
import type { AiCheck, AiEvent, AiProviderId, AiStatus, Application, CoverLetter, JobAnalysis, Lang, LetterLayout, Resume, ScrapedJob } from '@shared/types'
import { AI_PROVIDERS, LANGS, LETTER_LAYOUTS } from '@shared/types'
import { cleanAppearance } from '@shared/appearance'
import { formAnswersField } from './forms'
import { meta, parseClient } from './clients'
import {
  cleanBoard,
  cleanBoardColumns,
  cleanLibrary,
  cleanLetterStyle,
  cleanSearchProfile,
  clone,
  isStage,
  jobSource,
  letterLayoutOf,
  letterPersonal,
  letterStyleOf,
  newApplication,
  passwordProblem,
  secretId,
  toMeta,
  uid,
  usernameProblem,
} from '@shared/utils'
import { AiError, aiStatus, type AiEnv } from './ai'
import { accountAi, aiSettingsView, recheckKey, updateAiSettings, type AiSettingsInput } from './aikeys'
import { autoFit, pageFitNote } from './pagefit'
import { analyzeJob } from './match'
import { findLogo } from './logo'
import { aiSpend } from './budget'
import { detectAi, detectorName } from './detect'
import { decodeEntities, parseJobUrl, readJobPage } from './scrape'
import {
  adminUser,
  checkPrintToken,
  checkShare,
  bearerToken,
  clearLoginFailures,
  clearSession,
  connectorToken,
  createFirstAccount,
  createInvite,
  demoAppToken,
  hasAccounts,
  inviteId,
  isLocalRequest,
  issueAppToken,
  issueDemoSession,
  issueSession,
  joinWithInvite,
  listAccounts,
  listInvites,
  loginLocked,
  recordLoginFailure,
  revokeInvite,
  sameSecret,
  secretConfigured,
  sessionExpiry,
  sessionUser,
  setLocked,
  setPassword,
  siteOrigin,
  verifyLogin,
} from './auth'
import { PdfError, renderLetterPdf, renderPdf } from './pdf'
import {
  cleanRequest,
  deleteAccessRequest,
  getAccessRequest,
  inviteEmails,
  inviteOf,
  listAccessRequests,
  markInvited,
  markJoined,
  pendingRequestCount,
  requestAccess,
  unmarkInvite,
  withinLimit,
} from './access'
import { canSendMail, invitationMail, sendMail } from './mail'
import { handleMcp } from './mcp'
import { DEMO_USER, NOT_IN_DEMO, demoEnabled, demoRoomFor, demoRouteAllowed, demoWrite, endDemo, isDemoOwner, purgeExpired, startDemo } from './demo'
import {
  addAiCheck,
  analysisFor,
  createTailoredCv,
  documentText,
  letterCv,
  letterForApplication,
  rescore,
  score,
  translateInto,
  type JobInput,
  type TailorJob,
} from './service'
import * as db from './db'

type App = { Bindings: Env }
type Ctx = Context<App>

const app = new Hono<App>()
const encoder = new TextEncoder()

// Everything else needs a session. The print and share routes check their own signed token and scope to its account.
const PUBLIC_API = new Set([
  '/api/meta',
  '/api/auth/login',
  '/api/auth/token',
  '/api/auth/logout',
  '/api/auth/me',
  '/api/auth/setup',
  '/api/auth/join',
  '/api/auth/request-access',
  '/api/print-data',
  '/api/print-letter',
])

// The largest legitimate body is a photo upload (1.5 MB); D1 rows stop at 2 MB anyway.
const limitBody = bodyLimit({ maxSize: 2_500_000, onError: (c) => c.json({ error: 'Request too large' }, 413) })
app.use('/api/*', limitBody)
app.use('/mcp', limitBody)
app.use('/mcp/*', limitBody)

app.use('/api/*', async (c, next) => {
  await db.ensureDb(c.env)
  const path = c.req.path
  // Cookie is SameSite=Strict; writes, sign-in and sign-out included, also need a header no cross-site form can send.
  // The apps' requests carry an Authorization header instead, which no cross-site form can send either, and
  // POST /api/auth/token sets no cookie: its answer is only readable by the app that asked.
  const appRequest = bearerToken(c) !== null || path === '/api/auth/token'
  if (!['GET', 'HEAD'].includes(c.req.method) && !appRequest && !c.req.header('x-requested-with')) {
    return c.json({ error: 'Missing X-Requested-With header' }, 400)
  }
  const isPublic = PUBLIC_API.has(path) || (c.req.method === 'GET' && (path.startsWith('/api/assets/') || path.startsWith('/api/share/')))
  if (!isPublic) {
    const user = await sessionUser(c)
    if (!user) return c.json({ error: 'Unauthorized' }, 401)
    // A demo sandbox may only use the routes on its allow-list, and every write spends its budget (demo.ts).
    if (isDemoOwner(user)) {
      if (!demoRouteAllowed(c.req.method, path)) return c.json({ error: NOT_IN_DEMO }, 403)
      if (c.req.method !== 'GET' && c.req.method !== 'HEAD') {
        // The body's real size: HTTP/2 requests may come without Content-Length. Hono keeps the text for the route.
        const declared = Number(c.req.header('content-length'))
        const size = Number.isFinite(declared) && declared > 0 ? declared : encoder.encode(await c.req.text()).length
        const refused = await demoWrite(c.env, user, size)
        if (refused) return c.json({ error: refused.error }, refused.status)
      }
    }
    // From here on every read and write of this request belongs to this account.
    c.env = db.forOwner(c.env, user)
    await db.ensureAccount(c.env)
  }
  await next()
  c.header('X-Robots-Tag', 'noindex, nofollow, noarchive')
  if (!c.res.headers.has('Cache-Control')) c.header('Cache-Control', 'no-store')
})

/* ---------------------------------- auth --------------------------------- */

const NO_SECRET = 'SESSION_SECRET is not set (16+ characters). On your computer, npm run dev adds one to .env; on Cloudflare, add it with npx wrangler secret put SESSION_SECRET.'

/** The sign-in fields of a request body; anything that is not a string counts as empty. */
async function credentials(c: Ctx) {
  const body = await c.req.json<Record<string, unknown>>().catch(() => ({}) as Record<string, unknown>)
  const field = (name: string, max: number) => (typeof body[name] === 'string' ? (body[name] as string).slice(0, max) : '')
  return {
    username: field('username', 64).trim().toLowerCase(),
    password: field('password', 257),
    current: field('current', 257),
    code: field('code', 128),
    setupToken: field('setupToken', 256),
  }
}

const clientIp = (c: Ctx) => c.req.header('cf-connecting-ip') ?? 'unknown'
const tooMany = (c: Ctx, wait: number) => c.json({ error: `Too many failed attempts. Try again in ${Math.ceil(wait / 60)} min.` }, 429)
/** Failed attempts answer a little later, which slows guessing down further. */
const slowDown = () => new Promise((r) => setTimeout(r, 700))

/** How a sign-in is handed over: a session cookie for the web app, a Bearer token for the iOS and Android apps. */
type SignInMode = 'cookie' | 'token'

async function signIn(c: Ctx, mode: SignInMode) {
  if (!secretConfigured(c.env)) return c.json({ error: NO_SECRET }, 500)
  const { username, password } = await credentials(c)
  const ip = clientIp(c)
  if (username === DEMO_USER && demoEnabled(c.env)) return demoLogin(c, password, ip, mode)
  const wait = await loginLocked(c.env.DB, ip, username)
  if (wait > 0) return tooMany(c, wait)
  const user = await verifyLogin(c.env, username, password.slice(0, 256))
  if (!user) {
    await recordLoginFailure(c.env.DB, ip, username)
    await slowDown()
    return c.json({ error: 'Wrong username or password' }, 401)
  }
  await clearLoginFailures(c.env.DB, ip, user)
  if (mode === 'token') return c.json({ ok: true, user, ...(await issueAppToken(c.env, user)) })
  await issueSession(c, user)
  return c.json({ ok: true, user })
}

app.post('/api/auth/login', (c) => signIn(c, 'cookie'))

/**
 * Sign-in for the native apps: the same username and password (and the same limits on wrong attempts) as the web
 * sign-in, answered with { token, expiresAt } instead of a cookie. The app keeps the token in the Keychain (iOS)
 * or the Keystore (Android) and sends it as "Authorization: Bearer <token>". It lasts 30 days;
 * POST /api/auth/token/refresh swaps it for a fresh one. A new password or a lock ends it at once.
 */
app.post('/api/auth/token', (c) => signIn(c, 'token'))

/** A fresh app token for the one this request carries (not for the web app's cookie, not for a demo sandbox). */
app.post('/api/auth/token/refresh', async (c) => {
  if (!bearerToken(c)) return c.json({ error: 'Send the current token as Authorization: Bearer <token>' }, 400)
  const user = db.ownerOf(c.env)
  return c.json({ ok: true, user, ...(await issueAppToken(c.env, user)) })
})

/**
 * The server's version, its API version and the oldest app versions it still serves. Public: the apps call it at
 * start, before signing in, with their "X-Client: ios/1.4.0 (42)" header, and ask their user to update when the
 * answer says update: "required".
 */
app.get('/api/meta', (c) => c.json(meta(c.env, parseClient(c.req.header('x-client')))))

/**
 * The public demo: the published password opens a new private sandbox of sample data (demo.ts). Wrong passwords
 * count against the address only, so nobody can lock the demo for everyone else.
 */
async function demoLogin(c: Ctx, password: string, ip: string, mode: SignInMode) {
  const wait = await loginLocked(c.env.DB, ip, '')
  if (wait > 0) return tooMany(c, wait)
  if (!(await sameSecret(password.slice(0, 256), c.env.DEMO_PASSWORD ?? ''))) {
    await recordLoginFailure(c.env.DB, ip, DEMO_USER, { perUser: false })
    await slowDown()
    return c.json({ error: 'Wrong username or password' }, 401)
  }
  const started = await startDemo(c.env, ip)
  if ('error' in started) return c.json({ error: started.error }, 429)
  const demo = { expiresAt: started.expiresAt }
  if (mode === 'token') {
    const token = await demoAppToken(c.env, started.owner, started.expiresAt)
    return c.json({ ok: true, user: DEMO_USER, token, expiresAt: started.expiresAt, demo })
  }
  await issueDemoSession(c, started.owner, started.expiresAt)
  return c.json({ ok: true, user: DEMO_USER, demo })
}

app.post('/api/auth/logout', async (c) => {
  // Leaving the demo ends its sandbox now rather than when it would run out; the next purge deletes its data.
  const user = await sessionUser(c)
  if (isDemoOwner(user)) {
    await endDemo(c.env, user)
    c.executionCtx.waitUntil(purgeExpired(c.env, 5))
  }
  clearSession(c)
  return c.json({ ok: true })
})

/** The signed-in account's MCP connector address (MCP panel); it gives full access to this account. */
app.get('/api/connector', async (c) => {
  const token = await connectorToken(c.env, db.ownerOf(c.env))
  if (!token) return c.json({ error: 'The MCP_TOKEN secret is not set on the Worker.' }, 503)
  return c.json({ url: `${siteOrigin(c.env, c.req.url)}/mcp/${token}` })
})

app.get('/api/auth/me', async (c) => {
  const user = await sessionUser(c)
  // On an old address of this deployment the app moves the visitor to the main one.
  const site = siteOrigin(c.env, c.req.url)
  // A new deployment without any account: the sign-in page offers to create the first one.
  const setup = !user && !(await hasAccounts(c.env)) ? { setup: { needsToken: !isLocalRequest(c.req.url) } } : {}
  // A demo sandbox shows as "demo", with the time its data is deleted; the sign-in page mentions the demo when it is on.
  const demo = isDemoOwner(user) ? { demo: { expiresAt: sessionExpiry(c) } } : !user && demoEnabled(c.env) ? { demoAvailable: true } : {}
  // Signed in: whether the welcome tour was seen and the account's appearance; for the admin, how many people wait for access.
  const account = user ? await accountState(c, user) : {}
  return c.json({
    authenticated: !!user,
    user: isDemoOwner(user) ? DEMO_USER : user,
    ...setup,
    ...demo,
    ...account,
    ...(site !== new URL(c.req.url).origin && { moveTo: site }),
  })
})

async function accountState(c: Ctx, user: string) {
  const store = db.forOwner(c.env, user)
  const [tour, appearance] = await Promise.all([db.getTourSeen(store), db.getAppearance(store)])
  const state = { tourSeen: !!tour, appearance }
  if (isDemoOwner(user) || (await adminUser(c.env)) !== user) return state
  return { ...state, admin: true, pendingRequests: await pendingRequestCount(c.env) }
}

/**
 * Asking for access from the sign-in page: an email address, a name and a few words, kept for the admin. The answer
 * is the same whether the address asked before or not. Three requests per address an hour; a hidden field that
 * people leave empty (and form-filling bots do not) is accepted and dropped.
 */
app.post('/api/auth/request-access', async (c) => {
  const body = await c.req.json<Record<string, unknown>>().catch(() => ({}) as Record<string, unknown>)
  if (!(await withinLimit(c.env.DB, `req:${clientIp(c)}`, 3, 3600))) return c.json({ error: 'Too many requests from this network. Try again in an hour.' }, 429)
  if (typeof body.website === 'string' && body.website) return c.json({ ok: true })
  const request = cleanRequest(body)
  if ('problem' in request) return c.json({ error: request.problem }, 400)
  if ((await requestAccess(c.env, request)) === 'full') return c.json({ error: 'Requests are closed for now. Try again later.' }, 503)
  return c.json({ ok: true })
})

/** The welcome tour was finished or skipped (seen: true), or should show again (seen: false). */
app.put('/api/onboarding', async (c) => {
  const body = await c.req.json<{ seen?: unknown }>().catch(() => ({}) as { seen?: unknown })
  if (typeof body.seen !== 'boolean') return c.json({ error: 'Send { "seen": true } or false' }, 400)
  await db.setTourSeen(c.env, body.seen ? new Date().toISOString() : null)
  return c.json({ ok: true })
})

/** The account's appearance (theme, contrast, colours, effects, sounds), so it follows the account to every device. */
app.put('/api/appearance', async (c) => {
  const appearance = cleanAppearance(await c.req.json<unknown>().catch(() => null))
  if (!appearance) return c.json({ error: 'Send the appearance as an object' }, 400)
  await db.setAppearance(c.env, appearance)
  return c.json(appearance)
})

/**
 * First-run setup: the first account of a deployment, made in the app. Locally it needs nothing more; on a public
 * address it needs the SETUP_TOKEN secret, so nobody else can claim a new deployment before its owner does.
 */
app.post('/api/auth/setup', async (c) => {
  if (!secretConfigured(c.env)) return c.json({ error: NO_SECRET }, 500)
  const { username, password, setupToken } = await credentials(c)
  const ip = clientIp(c)
  const wait = await loginLocked(c.env.DB, ip, 'setup')
  if (wait > 0) return tooMany(c, wait)
  if (await hasAccounts(c.env)) return c.json({ error: 'This site has an account already. Sign in instead.' }, 403)
  if (!isLocalRequest(c.req.url)) {
    const expected = c.env.SETUP_TOKEN ?? ''
    if (expected.length < 16) return c.json({ error: 'Set the SETUP_TOKEN secret (16+ characters) on the Worker to create the first account.' }, 403)
    if (!(await sameSecret(setupToken, expected))) {
      await recordLoginFailure(c.env.DB, ip, 'setup')
      await slowDown()
      return c.json({ error: 'Wrong setup token' }, 403)
    }
  }
  const problem = usernameProblem(username) ?? passwordProblem(password, username)
  if (problem) return c.json({ error: problem }, 400)
  if (!(await createFirstAccount(c.env, username, password))) return c.json({ error: 'This site has an account already. Sign in instead.' }, 403)
  await clearLoginFailures(c.env.DB, ip, 'setup')
  await issueSession(c, username)
  return c.json({ ok: true, user: username })
})

/** A new account from an invitation link (/join#<code>): the person picks their own username and password. */
app.post('/api/auth/join', async (c) => {
  if (!secretConfigured(c.env)) return c.json({ error: NO_SECRET }, 500)
  const { username, password, code } = await credentials(c)
  const ip = clientIp(c)
  const wait = await loginLocked(c.env.DB, ip, 'join')
  if (wait > 0) return tooMany(c, wait)
  const problem = usernameProblem(username) ?? passwordProblem(password, username)
  if (problem) return c.json({ error: problem }, 400)
  const result = code ? await joinWithInvite(c.env, code, username, password) : 'invalid'
  if (result === 'invalid') {
    await recordLoginFailure(c.env.DB, ip, 'join')
    await slowDown()
    return c.json({ error: 'This invitation is not valid. It may have expired or been used already.' }, 403)
  }
  if (result === 'taken') return c.json({ error: 'That username is taken. Pick another one.' }, 409)
  await markJoined(c.env, await inviteId(code), username)
  await issueSession(c, username)
  return c.json({ ok: true, user: username })
})

/** A new password for the signed-in account. Every other session and signed link of the account stops working. */
app.post('/api/auth/password', async (c) => {
  const user = db.ownerOf(c.env)
  const { current, password } = await credentials(c)
  const ip = clientIp(c)
  const wait = await loginLocked(c.env.DB, ip, user)
  if (wait > 0) return tooMany(c, wait)
  if (!(await verifyLogin(c.env, user, current.slice(0, 256)))) {
    await recordLoginFailure(c.env.DB, ip, user)
    await slowDown()
    return c.json({ error: 'The current password is wrong' }, 403)
  }
  const problem = passwordProblem(password, user) ?? (password === current ? 'Choose a password you have not used here.' : null)
  if (problem) return c.json({ error: problem }, 400)
  await setPassword(c.env, user, password)
  await clearLoginFailures(c.env.DB, ip, user)
  // This browser stays signed in with a session for the new password.
  await issueSession(c, user)
  return c.json({ ok: true })
})

/* -------------------------------- accounts -------------------------------- */

const ADMIN_ONLY = 'Only the admin account can manage accounts.'
const isAdmin = async (c: Ctx) => (await adminUser(c.env)) === db.ownerOf(c.env)

app.get('/api/accounts', async (c) => {
  if (!(await isAdmin(c))) return c.json({ error: ADMIN_ONLY }, 403)
  const [accounts, invites, requests, emails] = await Promise.all([listAccounts(c.env), listInvites(c.env), listAccessRequests(c.env), inviteEmails(c.env)])
  return c.json({
    accounts,
    invites: invites.map((i) => ({ ...i, ...(emails.has(i.id) && { email: emails.get(i.id) }) })),
    requests,
    mail: canSendMail(c.env),
  })
})

/** A one-time invitation link, valid for 7 days. The code is in the #fragment, which browsers never send to a server. */
app.post('/api/accounts/invites', async (c) => {
  if (!(await isAdmin(c))) return c.json({ error: ADMIN_ONLY }, 403)
  const { code, expiresAt } = await createInvite(c.env, db.ownerOf(c.env))
  return c.json({ url: `${siteOrigin(c.env, c.req.url)}/join#${code}`, expiresAt })
})

app.delete('/api/accounts/invites/:id', async (c) => {
  if (!(await isAdmin(c))) return c.json({ error: ADMIN_ONLY }, 403)
  const id = c.req.param('id')
  if (!(await revokeInvite(c.env, id))) return c.json({ error: 'Not found' }, 404)
  await unmarkInvite(c.env, id)
  return c.json({ ok: true })
})

/**
 * Answers an access request with a one-time invitation for that address. The server mails it when mail is set up
 * (mail.ts); otherwise the app opens the admin's mail app with this email written. Asking again makes a new link.
 */
app.post('/api/accounts/requests/:id/invite', async (c) => {
  if (!(await isAdmin(c))) return c.json({ error: ADMIN_ONLY }, 403)
  const request = await getAccessRequest(c.env, c.req.param('id'))
  if (!request || request.status === 'joined') return c.json({ error: 'Not found' }, 404)
  const admin = db.ownerOf(c.env)
  // Sending again replaces the earlier link: only the newest one works.
  const earlier = await inviteOf(c.env, request.id)
  if (earlier) await revokeInvite(c.env, earlier)
  const { code, expiresAt, id } = await createInvite(c.env, admin)
  await markInvited(c.env, request.id, id)
  const url = `${siteOrigin(c.env, c.req.url)}/join#${code}`
  const mail = invitationMail({ name: request.name, url, expiresAt, from: `${admin} (Sforza)` })
  const sent = await sendMail(c.env, { to: request.email, ...mail })
  return c.json({ url, expiresAt, email: request.email, sent, mail })
})

app.delete('/api/accounts/requests/:id', async (c) => {
  if (!(await isAdmin(c))) return c.json({ error: ADMIN_ONLY }, 403)
  return (await deleteAccessRequest(c.env, c.req.param('id'))) ? c.json({ ok: true }) : c.json({ error: 'Not found' }, 404)
})

/** Locks or unlocks another account. Its data stays, and so does its username. */
app.put('/api/accounts/:username/access', async (c) => {
  if (!(await isAdmin(c))) return c.json({ error: ADMIN_ONLY }, 403)
  const username = c.req.param('username').toLowerCase()
  if (username === db.ownerOf(c.env)) return c.json({ error: 'You cannot lock your own account.' }, 400)
  const body = await c.req.json<{ disabled?: unknown }>().catch(() => ({}) as { disabled?: unknown })
  if (typeof body.disabled !== 'boolean') return c.json({ error: 'Send { "disabled": true } or false' }, 400)
  return (await setLocked(c.env, username, body.disabled)) ? c.json({ ok: true }) : c.json({ error: 'Not found' }, 404)
})

/* ---------------------------------- PDFs --------------------------------- */

const pickLang = (resume: Resume, wanted: string | undefined): Lang =>
  wanted && (LANGS as readonly string[]).includes(wanted) && resume.content[wanted as Lang] ? (wanted as Lang) : resume.sourceLang

async function pdfResponse(c: Ctx, resume: Resume) {
  try {
    return await renderPdf(c.env, new URL(c.req.url).origin, resume, pickLang(resume, c.req.query('lang')))
  } catch (err) {
    console.error('PDF rendering failed', err)
    return c.json({ error: 'PDF rendering is unavailable right now' }, 502)
  }
}

/** PDF of the signed-in account's main CV. */
app.get('/api/pdf', async (c) => {
  const resume = await db.getMainResume(c.env)
  return resume ? pdfResponse(c, resume) : c.json({ error: 'No resume yet' }, 404)
})

/** Data for the headless /print page; authorised by a short-lived signed token. */
app.get('/api/print-data', async (c) => {
  const id = c.req.query('id') ?? ''
  const owner = await checkPrintToken(c.env, id, c.req.query('token'))
  if (!owner) return c.json({ error: 'Print token rejected' }, 403)
  const resume = await db.getResume(db.forOwner(c.env, owner), id)
  return resume ? c.json({ ...resume, job: null, translations: {} } satisfies Resume) : c.json({ error: 'Not found' }, 404)
})

app.get('/api/assets/:id', async (c) => {
  const asset = await db.getAsset(c.env, c.req.param('id'))
  if (!asset) return c.notFound()
  const bytes = Uint8Array.from(atob(asset.data), (ch) => ch.charCodeAt(0))
  return new Response(bytes, {
    headers: {
      'Content-Type': asset.mime,
      'Cache-Control': 'public, max-age=31536000, immutable',
      'X-Robots-Tag': 'noindex',
      'X-Content-Type-Options': 'nosniff',
      // Fetched logos can be SVG: never let one run scripts on this origin.
      'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'; sandbox",
    },
  })
})

app.post('/api/assets', async (c) => {
  const mime = c.req.header('content-type') ?? ''
  if (!/^image\/(jpeg|png|webp)$/.test(mime)) return c.json({ error: 'Only JPEG, PNG or WebP images' }, 415)
  const buf = await c.req.arrayBuffer()
  if (buf.byteLength > 1_500_000) return c.json({ error: 'Image too large (max 1.5 MB)' }, 413)
  let bin = ''
  const bytes = new Uint8Array(buf)
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
  // Reachable by its link alone (photos, signatures): an id nobody can guess.
  const id = secretId('img')
  await db.putAsset(c.env, id, mime, btoa(bin))
  return c.json({ url: `/api/assets/${id}` })
})

/* --------------------------------- resumes ------------------------------- */

app.get('/api/resumes', async (c) => {
  const resumes = await db.listResumes(c.env)
  return c.json(resumes.map(toMeta))
})

app.get('/api/resumes/:id', async (c) => {
  const resume = await db.getResume(c.env, c.req.param('id'))
  return resume ? c.json(resume) : c.json({ error: 'Not found' }, 404)
})

/** A demo sandbox keeps to a few CVs and cards (demo.ts). */
const demoFull = async (c: Ctx, kind: 'resumes' | 'applications') => isDemoOwner(db.ownerOf(c.env)) && !(await demoRoomFor(c.env, db.ownerOf(c.env), kind))
const DEMO_FULL = 'The demo keeps a limited number of CVs and cards. Delete one first.'

app.post('/api/resumes', async (c) => {
  if (await demoFull(c, 'resumes')) return c.json({ error: DEMO_FULL }, 403)
  const body = await c.req.json<{ duplicateOf?: string; name?: string; blank?: boolean }>()
  const now = new Date().toISOString()
  const source = body.duplicateOf ? await db.getResume(c.env, body.duplicateOf) : await db.getMainResume(c.env)
  if (!source) return c.json({ error: 'Source resume not found' }, 404)
  const resume: Resume = {
    ...clone(source),
    id: uid('cv'),
    name: body.name?.trim() || `${source.name} (copy)`,
    kind: 'tailored',
    baseId: source.id,
    isMain: false,
    createdAt: now,
    updatedAt: now,
  }
  await db.createResume(c.env, resume)
  return c.json(resume, 201)
})

app.put('/api/resumes/:id', async (c) => {
  const id = c.req.param('id')
  const existing = await db.getResume(c.env, id)
  if (!existing) return c.json({ error: 'Not found' }, 404)
  const incoming = await c.req.json<Resume>()
  const resume: Resume = {
    ...incoming,
    id,
    kind: existing.kind,
    isMain: existing.isMain,
    createdAt: existing.createdAt,
    updatedAt: new Date().toISOString(),
  }
  await db.saveResume(c.env, resume)
  return c.json({ updatedAt: resume.updatedAt })
})

app.delete('/api/resumes/:id', async (c) => {
  const resume = await db.getResume(c.env, c.req.param('id'))
  if (!resume) return c.json({ error: 'Not found' }, 404)
  if (resume.kind === 'master') return c.json({ error: 'The master CV cannot be deleted' }, 400)
  if (resume.isMain) return c.json({ error: 'Mark another CV as main before deleting this one' }, 400)
  await db.deleteResume(c.env, resume.id)
  return c.json({ ok: true })
})

/** PDF of any CV (editor download). */
app.get('/api/pdf/:id', async (c) => {
  const resume = await db.getResume(c.env, c.req.param('id'))
  return resume ? pdfResponse(c, resume) : c.json({ error: 'Not found' }, 404)
})

app.post('/api/resumes/:id/main', async (c) => {
  const resume = await db.getResume(c.env, c.req.param('id'))
  if (!resume) return c.json({ error: 'Not found' }, 404)
  await db.setMain(c.env, resume.id)
  return c.json({ ok: true })
})

/* --------------------------------- changes ------------------------------- */

/** Stamps of the account's CVs, board and settings; open pages poll them to pick up changes made elsewhere. */
app.get('/api/changes', async (c) => c.json(await db.changeStamps(c.env)))

/* --------------------------------- library ------------------------------- */

app.get('/api/library', async (c) => c.json(await db.getLibrary(c.env)))

app.put('/api/library', async (c) => {
  const lib = cleanLibrary(await c.req.json().catch(() => null))
  await db.saveLibrary(c.env, lib)
  return c.json({ ok: true })
})

/* ------------------------------ search profile ---------------------------- */

app.get('/api/search-profile', async (c) => c.json(await db.getSearchProfile(c.env)))

app.put('/api/search-profile', async (c) => {
  const profile = cleanSearchProfile(await c.req.json(), await db.getSearchProfile(c.env))
  profile.updatedAt = new Date().toISOString()
  await db.saveSearchProfile(c.env, profile)
  return c.json(profile)
})

/* ------------------------------------ AI ---------------------------------- */

/** The account's own API keys and model choice, for every request that may call a model (aikeys.ts). */
app.use('/api/ai/*', async (c, next) => {
  if (!isDemoOwner(db.ownerOf(c.env))) (c.env as AiEnv).ACCOUNT_AI = await accountAi(c.env).catch(() => null)
  await next()
})

app.get('/api/ai/status', async (c) => {
  // The demo has no AI: its buttons stay hidden, like on a site without a provider.
  if (isDemoOwner(db.ownerOf(c.env))) return c.json({ provider: 'none', model: '', spend: null, detector: null } satisfies AiStatus)
  const status = aiStatus(c.env)
  // Only the site's shared paid models count against its budget; an account's own keys are billed to that account.
  const paid = status.source === 'site' && status.provider !== 'workers-ai' && status.provider !== 'none'
  return c.json({ ...status, spend: paid ? await aiSpend(c.env) : null, detector: detectorName(c.env) } satisfies AiStatus)
})

/** The account's own AI: whether each key is set (never the key), the model choice and what runs now. */
app.get('/api/ai/settings', async (c) => c.json(await aiSettingsView(c.env)))

app.put('/api/ai/settings', async (c) => {
  try {
    return c.json(await updateAiSettings(c.env, await c.req.json<AiSettingsInput>()))
  } catch (err) {
    if (err instanceof AiError) return c.json({ error: err.message }, 422)
    throw err
  }
})

app.post('/api/ai/settings/check', async (c) => {
  const { provider } = await c.req.json<{ provider?: string }>()
  if (!(AI_PROVIDERS as readonly unknown[]).includes(provider)) return c.json({ error: 'provider must be anthropic or openai' }, 400)
  try {
    return c.json(await recheckKey(c.env, provider as AiProviderId))
  } catch (err) {
    if (err instanceof AiError) return c.json({ error: err.message }, 422)
    throw err
  }
})

/** Streams newline-delimited JSON progress events so long AI calls keep the connection alive. */
function streamEvents(c: Ctx, run: (emit: (e: AiEvent) => Promise<void>) => Promise<void>): Response {
  const { readable, writable } = new TransformStream<Uint8Array, Uint8Array>()
  const writer = writable.getWriter()
  const encoder = new TextEncoder()
  let open = true
  const emit = async (event: AiEvent) => {
    if (!open) return
    try {
      await writer.write(encoder.encode(JSON.stringify(event) + '\n'))
    } catch {
      open = false
    }
  }
  const ping = setInterval(() => void emit({ type: 'ping' }), 10_000)
  const task = run(emit)
    .catch((err: unknown) => {
      console.error('AI task failed', err)
      // AI and PDF errors are written for the user; anything else stays in the logs.
      const message = err instanceof AiError || err instanceof PdfError ? err.message : 'Something went wrong. Try again.'
      return emit({ type: 'error', message })
    })
    .finally(async () => {
      clearInterval(ping)
      open = false
      await writer.close().catch(() => {})
    })
  c.executionCtx.waitUntil(task)
  return new Response(readable, {
    headers: {
      'Content-Type': 'application/x-ndjson; charset=utf-8',
      'Content-Encoding': 'identity',
      'Cache-Control': 'no-store',
      'X-Robots-Tag': 'noindex',
    },
  })
}

/** Reads a job ad from a link: title, company, description and the requirements. */
app.post('/api/ai/job-from-url', async (c) => {
  const body = await c.req.json<{ url?: string }>()
  const url = body.url?.trim()
  if (!url) return c.json({ error: 'Paste a link first' }, 400)
  return streamEvents(c, async (emit) => {
    await emit({ type: 'progress', message: 'Reading the page…' })
    const page = await readJobPage(c.env, url, (message) => emit({ type: 'progress', message }))
    await emit({ type: 'progress', message: 'Extracting title and requirements…' })
    const logo = findLogo(c.env, page.url, page.html)
    const { analysis, adText } = await analyzeJob(c.env, { title: page.title, company: page.company, url: page.url, text: page.description })
    if (!analysis.requirements.length) {
      throw new AiError('No job requirements found on that page. If the ad is still online, paste its text instead.')
    }
    const job: ScrapedJob = {
      url: page.url,
      title: analysis.title || page.title,
      company: analysis.company || page.company,
      location: analysis.location || page.location,
      description: page.clean ? page.description : (adText ?? page.description.slice(0, 15_000)),
      logo: await logo,
      source: page.source,
    }
    await emit({ type: 'result', result: { job, analysis } })
  })
})

/** Match score of an existing CV against a posting, without saving anything. */
app.post('/api/ai/match', async (c) => {
  const body = await c.req.json<{ resumeId: string; job: JobInput; analysis?: JobAnalysis | null }>()
  const resume = await db.getResume(c.env, body.resumeId)
  if (!resume) return c.json({ error: 'CV not found' }, 404)
  const content = resume.content[resume.sourceLang]
  if (!content) return c.json({ error: 'This CV has no content' }, 400)
  return streamEvents(c, async (emit) => {
    await emit({ type: 'progress', message: body.analysis ? 'Scoring…' : 'Reading the requirements…' })
    const analysis = await analysisFor(c.env, body.job, body.analysis)
    await emit({ type: 'progress', message: 'Scoring…' })
    await emit({ type: 'result', result: { analysis, score: await score(c.env, content, resume.sourceLang, analysis) } })
  })
})

/** Re-scores a tailored CV (after edits) and saves the result. */
app.post('/api/ai/rescore', async (c) => {
  const body = await c.req.json<{ id: string; description?: unknown }>()
  const resume = await db.getResume(c.env, body.id)
  if (!resume?.job) return c.json({ error: 'This CV has no job attached' }, 400)
  // A CV saved without the posting's text takes it from its board card.
  if (!resume.job.description?.trim() && typeof body.description === 'string') resume.job.description = body.description.slice(0, 40_000)
  if (!resume.content[resume.sourceLang]) return c.json({ error: 'This CV has no content' }, 400)
  return streamEvents(c, async (emit) => {
    await emit({ type: 'done', resume: await rescore(c.env, resume, (message) => emit({ type: 'progress', message })) })
  })
})

app.post('/api/ai/tailor', async (c) => {
  const body = await c.req.json<{
    baseId: string
    job: TailorJob
    /** the board card this CV is made for */
    applicationId?: string
    /** from the link reader or a match check, when the posting did not change since */
    analysis?: JobAnalysis | null
    languages: Lang[]
    useLibrary: boolean
    /** keep the original wording of bullets/projects (default) */
    strict?: boolean
    /** also write a motivation letter in the posting's language */
    letter?: boolean
  }>()
  if (!body.job?.title?.trim()) return c.json({ error: 'A job title is required' }, 400)
  const base = await db.getResume(c.env, body.baseId)
  if (!base) return c.json({ error: 'Base resume not found' }, 404)
  if (!base.content[base.sourceLang]) return c.json({ error: 'Base resume has no content' }, 400)

  return streamEvents(c, async (emit) => {
    const progress = (message: string) => emit({ type: 'progress', message })
    const { resume } = await createTailoredCv(
      c.env,
      {
        base,
        job: body.job,
        applicationId: body.applicationId,
        analysis: body.analysis,
        languages: body.languages ?? [],
        useLibrary: body.useLibrary,
        strict: body.strict !== false,
        letterLang: body.letter ? 'auto' : null,
        origin: new URL(c.req.url).origin,
      },
      progress,
    )
    await emit({ type: 'done', resume })
  })
})

app.post('/api/ai/translate', async (c) => {
  const body = await c.req.json<{ id: string; targets: Lang[] }>()
  const resume = await db.getResume(c.env, body.id)
  if (!resume) return c.json({ error: 'Not found' }, 404)
  return streamEvents(c, async (emit) => {
    await translateInto(c.env, resume, body.targets ?? [], (message) => emit({ type: 'progress', message }))
    resume.updatedAt = new Date().toISOString()
    await db.saveResume(c.env, resume)
    // A translation runs longer or shorter: one style must keep every language of a tailored CV on one page.
    if (resume.kind === 'tailored') {
      await emit({ type: 'progress', message: 'Fitting every language on one page…' })
      const fit = await autoFit(c.env, new URL(c.req.url).origin, resume).catch((err: Error) => ({ ok: false, error: err.message }))
      await emit({ type: 'progress', message: pageFitNote(fit) })
    }
    await emit({ type: 'done', resume })
  })
})

/* ------------------------------ applications ------------------------------ */

const TEXT_FIELDS = [
  'title', 'company', 'logo', 'url', 'location', 'salary', 'appliedOn', 'nextStep', 'nextDate', 'contact', 'notes', 'description', 'source',
  'applyUrl', 'contactEmail', 'german', 'employment', 'workMode', 'deadline', 'postedOn', 'department',
] as const

/** Detector results from untrusted input. */
function aiChecksField(value: unknown): AiCheck[] {
  if (!Array.isArray(value)) return []
  return value
    .filter((v): v is Record<string, unknown> => !!v && typeof v === 'object')
    .filter((v) => (v.doc === 'cv' || v.doc === 'letter') && isLang(v.lang) && typeof v.aiPercent === 'number' && Number.isFinite(v.aiPercent))
    .map((v) => ({
      doc: v.doc as AiCheck['doc'],
      lang: v.lang as Lang,
      tool: typeof v.tool === 'string' ? v.tool.slice(0, 80) : '',
      aiPercent: Math.min(100, Math.max(0, Math.round(v.aiPercent as number))),
      at: typeof v.at === 'string' ? v.at.slice(0, 40) : new Date().toISOString(),
      ...(typeof v.note === 'string' && v.note ? { note: v.note.slice(0, 500) } : {}),
    }))
    .slice(-40)
}

function letterField(value: unknown): CoverLetter | null {
  if (!value || typeof value !== 'object') return null
  const v = value as Record<string, unknown>
  const str = (k: string, max = 20_000) => (typeof v[k] === 'string' ? (v[k] as string).slice(0, max) : '')
  return {
    subject: str('subject', 500),
    recipient: str('recipient', 1000),
    body: str('body'),
    date: /^\d{4}-\d{2}-\d{2}$/.test(str('date')) ? str('date') : new Date().toISOString().slice(0, 10),
    notes: str('notes', 5000),
    ...((LETTER_LAYOUTS as readonly unknown[]).includes(v.layout) ? { layout: v.layout as LetterLayout } : {}),
    ...(str('enclosures', 1000) ? { enclosures: str('enclosures', 1000) } : {}),
    updatedAt: str('updatedAt', 40) || new Date().toISOString(),
  }
}

/** The editable fields of an application, type-checked. */
function applicationFields(body: Record<string, unknown>): Partial<Application> {
  const out: Partial<Application> = {}
  for (const key of TEXT_FIELDS) {
    const value = body[key]
    if (typeof value === 'string') out[key] = value.slice(0, key === 'description' || key === 'notes' ? 60_000 : 2_000)
  }
  if (isStage(body.stage)) out.stage = body.stage
  if (typeof body.order === 'number' && Number.isFinite(body.order)) out.order = body.order
  if (body.resumeId === null || typeof body.resumeId === 'string') out.resumeId = body.resumeId
  if (body.lang === null || (LANGS as readonly unknown[]).includes(body.lang)) out.lang = body.lang as Lang | null
  if (body.fit === null) out.fit = null
  else if (body.fit && typeof body.fit === 'object') {
    const fit = body.fit as Record<string, unknown>
    out.fit = {
      score: typeof fit.score === 'number' && Number.isFinite(fit.score) ? Math.min(100, Math.max(0, Math.round(fit.score))) : null,
      summary: typeof fit.summary === 'string' ? fit.summary.slice(0, 2000) : '',
    }
  }
  if (Array.isArray(body.aiChecks)) out.aiChecks = aiChecksField(body.aiChecks)
  if (Array.isArray(body.formAnswers)) out.formAnswers = formAnswersField(body.formAnswers)
  // null or {} (the panel's "Match the CV") lets every letter follow the CV again
  if (body.letterStyle !== undefined) out.letterStyle = cleanLetterStyle(body.letterStyle)
  if (body.letters && typeof body.letters === 'object') {
    const letters: Partial<Record<Lang, CoverLetter>> = {}
    for (const l of LANGS) {
      const letter = letterField((body.letters as Record<string, unknown>)[l])
      if (letter) letters[l] = letter
    }
    out.letters = letters
  }
  if (Array.isArray(body.history)) {
    out.history = (body.history as Application['history'])
      .filter((h) => h && isStage(h.stage) && typeof h.at === 'string')
      .slice(-100)
  }
  return out
}

app.get('/api/applications', async (c) => c.json(await db.listApplications(c.env)))

/** Columns the account added to the board. Cards keep their stage when a column is removed; the board shows them in the stage it followed. */
app.get('/api/board-columns', async (c) => c.json(await db.getBoardColumns(c.env)))

app.put('/api/board-columns', async (c) => {
  const body = await c.req.json<{ columns?: unknown }>().catch(() => ({}) as { columns?: unknown })
  const columns = cleanBoardColumns(body.columns)
  await db.saveBoardColumns(c.env, columns)
  return c.json(columns)
})

/** The whole board: the columns the account added and the built-in ones it hides. Saving it moves the cards it leaves without a column. */
app.get('/api/board', async (c) => c.json(await db.getBoard(c.env)))

app.put('/api/board', async (c) => {
  const body = await c.req.json<unknown>().catch(() => null)
  const { board, moved } = await db.saveBoard(c.env, cleanBoard(body))
  return c.json({ ...board, moved: moved.length })
})

app.post('/api/applications', async (c) => {
  if (await demoFull(c, 'applications')) return c.json({ error: DEMO_FULL }, 403)
  const fields = applicationFields(await c.req.json())
  const application = newApplication({ ...fields, source: fields.source || jobSource(fields.url ?? '') }, new Date().toISOString())
  await db.putApplication(c.env, application)
  return c.json(application, 201)
})

app.put('/api/applications/:id', async (c) => {
  const existing = await db.getApplication(c.env, c.req.param('id'))
  if (!existing) return c.json({ error: 'Not found' }, 404)
  const application: Application = {
    ...existing,
    ...applicationFields(await c.req.json()),
    id: existing.id,
    createdAt: existing.createdAt,
    updatedAt: new Date().toISOString(),
  }
  await db.putApplication(c.env, application)
  // The stage too: a card saved in a stage the board hides lands in the column that replaces it.
  return c.json({ updatedAt: application.updatedAt, stage: application.stage })
})

app.delete('/api/applications/:id', async (c) => {
  const deletedCv = await db.deleteApplication(c.env, c.req.param('id'))
  return c.json({ ok: true, deletedCv })
})

const metaContent = (html: string, property: string) =>
  decodeEntities(html.match(new RegExp(`<meta[^>]+(?:property|name)=["']${property}["'][^>]+content=["']([^"']*)["']`, 'i'))?.[1] ?? '').trim()

/** Title, company, location and logo of a job link, read without AI. */
app.post('/api/applications/read-link', async (c) => {
  const { url } = await c.req.json<{ url?: string }>()
  if (!url?.trim()) return c.json({ error: 'Paste a link first' }, 400)
  try {
    const page = await readJobPage(c.env, url, async () => undefined)
    const html = page.html ?? ''
    const job: ScrapedJob = {
      url: page.url,
      // Pages without structured data: their sharing title and site name are the best guess.
      title: page.clean ? page.title : metaContent(html, 'og:title') || page.title,
      company: page.company || metaContent(html, 'og:site_name'),
      location: page.location,
      description: page.clean ? page.description : '',
      logo: await findLogo(c.env, page.url, page.html),
      source: page.source,
    }
    return c.json(job)
  } catch (err) {
    if (err instanceof AiError) return c.json({ error: err.message }, 422)
    throw err
  }
})

/** Looks up the company logo of an application from its job link and saves it. */
app.post('/api/applications/:id/logo', async (c) => {
  const application = await db.getApplication(c.env, c.req.param('id'))
  if (!application) return c.json({ error: 'Not found' }, 404)
  let url: URL
  try {
    url = parseJobUrl(application.url)
  } catch {
    return c.json({ error: 'Add the job link first' }, 400)
  }
  const logo = await findLogo(c.env, url.toString())
  if (!logo) return c.json({ error: 'No logo found on that page. Upload one instead.' }, 404)
  const updated: Application = { ...application, logo, updatedAt: new Date().toISOString() }
  await db.putApplication(c.env, updated)
  return c.json(updated)
})

/** Adds the tailored CVs that are not on the board yet as "Saved" cards. */
app.post('/api/applications/import', async (c) => {
  if (await demoFull(c, 'applications')) return c.json({ error: DEMO_FULL }, 403)
  const [resumes, apps] = await Promise.all([db.listResumes(c.env), db.listApplications(c.env)])
  const linked = new Set(apps.map((a) => a.resumeId))
  const now = new Date().toISOString()
  const created = resumes
    .filter((r) => r.kind === 'tailored' && r.job?.title && !linked.has(r.id))
    .map((r) => {
      const job = r.job!
      const application = newApplication(
        {
          title: job.title,
          company: job.company,
          url: job.url,
          location: job.location || job.analysis?.location || '',
          logo: job.logo ?? '',
          description: job.description,
          resumeId: r.id,
          lang: r.sourceLang,
        },
        now,
      )
      return { ...application, order: -Date.parse(r.createdAt), createdAt: r.createdAt, history: [{ stage: application.stage, at: r.createdAt }] }
    })
  await Promise.all(created.map((a) => db.putApplication(c.env, a)))
  return c.json(await db.listApplications(c.env))
})

/* --------------------------------- letters -------------------------------- */

const isLang = (v: unknown): v is Lang => (LANGS as readonly unknown[]).includes(v)

/** Writes the motivation letter of an application with the app's model (one call, about $0.002). */
app.post('/api/ai/letter', async (c) => {
  const body = await c.req.json<{ applicationId: string; lang: Lang }>()
  const application = await db.getApplication(c.env, body.applicationId)
  if (!application) return c.json({ error: 'Application not found' }, 404)
  if (!isLang(body.lang)) return c.json({ error: 'Unsupported language' }, 400)
  return streamEvents(c, async (emit) => {
    await emit({ type: 'progress', message: 'Writing the letter…' })
    const progress = (message: string) => emit({ type: 'progress', message })
    await emit({ type: 'result', result: await letterForApplication(c.env, application, body.lang, new URL(c.req.url).origin, progress) })
  })
})

/** Runs the server's AI-text detector on the CV or a letter of an application and records the result. */
app.post('/api/applications/:id/ai-check', async (c) => {
  const application = await db.getApplication(c.env, c.req.param('id'))
  if (!application) return c.json({ error: 'Not found' }, 404)
  const body = await c.req.json<{ doc?: string; lang?: string }>()
  if ((body.doc !== 'cv' && body.doc !== 'letter') || !isLang(body.lang)) return c.json({ error: 'Pass doc (cv or letter) and lang' }, 400)
  const tool = detectorName(c.env)
  if (!tool) return c.json({ error: 'No AI detector is set up (AIORNOT_API_KEY).' }, 400)
  try {
    const aiPercent = await detectAi(c.env, await documentText(c.env, application, body.doc, body.lang))
    return c.json(await addAiCheck(c.env, application, { doc: body.doc, lang: body.lang, tool, aiPercent, at: new Date().toISOString() }))
  } catch (err) {
    if (err instanceof AiError) return c.json({ error: err.message }, 422)
    throw err
  }
})

async function letterPdfResponse(c: Ctx, application: Application, lang: Lang) {
  try {
    return await renderLetterPdf(c.env, new URL(c.req.url).origin, application, await letterCv(c.env, application), lang)
  } catch (err) {
    console.error('Letter PDF failed', err)
    return c.json({ error: (err as Error).message || 'PDF rendering is unavailable right now' }, 502)
  }
}

app.get('/api/applications/:id/letter.pdf', async (c) => {
  const application = await db.getApplication(c.env, c.req.param('id'))
  const lang = c.req.query('lang')
  if (!application || !isLang(lang) || !application.letters?.[lang]) return c.json({ error: 'No letter in that language' }, 404)
  return letterPdfResponse(c, application, lang)
})

/** Data for the headless /print page of a letter; authorised by a short-lived signed token. */
app.get('/api/print-letter', async (c) => {
  const id = c.req.query('id') ?? ''
  const lang = c.req.query('lang')
  const owner = await checkPrintToken(c.env, `letter:${id}`, c.req.query('token'))
  if (!owner) return c.json({ error: 'Print token rejected' }, 403)
  const env = db.forOwner(c.env, owner)
  const application = await db.getApplication(env, id)
  const letter = isLang(lang) ? application?.letters?.[lang] : undefined
  if (!application || !letter || !isLang(lang)) return c.json({ error: 'Not found' }, 404)
  const cv = await letterCv(env, application)
  const content = cv.content[lang] ?? cv.content[cv.sourceLang]!
  const style = letterStyleOf(cv.style, application.letterStyle, letterLayoutOf(letter, lang))
  const { letterHideContacts, signature } = await db.getSearchProfile(env)
  return c.json({ letter, lang, personal: letterPersonal(content.personal, letterHideContacts), style, title: application.title, logo: application.logo, signature })
})

/** Signed download links handed to an agent: /api/share/cv/<id>?lang=de&t=… and /api/share/letter/<id>?lang=de&t=… */
app.get('/api/share/:kind/:id', async (c) => {
  const kind = c.req.param('kind')
  const id = c.req.param('id')
  const lang = c.req.query('lang') ?? ''
  const owner = isLang(lang) ? await checkShare(c.env, kind, id, lang, c.req.query('t')) : null
  if (!owner || !isLang(lang)) return c.json({ error: 'This link is invalid or expired' }, 403)
  c.env = db.forOwner(c.env, owner)
  if (kind === 'cv') {
    const resume = await db.getResume(c.env, id)
    return resume ? pdfResponse(c, resume) : c.json({ error: 'Not found' }, 404)
  }
  if (kind === 'letter') {
    const application = await db.getApplication(c.env, id)
    if (!application?.letters?.[lang]) return c.json({ error: 'No letter in that language' }, 404)
    return letterPdfResponse(c, application, lang)
  }
  return c.json({ error: 'Not found' }, 404)
})

app.all('/api/*', (c) => c.json({ error: 'Not found' }, 404))

/* ------------------------------ MCP (agents) ------------------------------ */

// Claude Desktop / claude.ai connector: https://<host>/mcp/<MCP_TOKEN>, or /mcp with "Authorization: Bearer <MCP_TOKEN>".
app.all('/mcp', (c) => handleMcp(c))
app.all('/mcp/:token', (c) => handleMcp(c, c.req.param('token')))

app.onError((err, c) => {
  if (err instanceof HTTPException) return err.getResponse()
  if (err instanceof SyntaxError) return c.json({ error: 'The request body is not valid JSON' }, 400)
  console.error(err)
  // AI and PDF errors are written for the user; database and other internals stay in the logs.
  return c.json({ error: err instanceof AiError || err instanceof PdfError ? err.message : 'Internal error' }, 500)
})

/** The MCP endpoint needs no OAuth (the token is in the URL): say so to connectors that look for it. */
app.all('/.well-known/*', (c) => c.json({ error: 'Not found' }, 404))

/** Every 30 minutes (wrangler.jsonc triggers): deletes the data of demo sandboxes that ran out. */
async function scheduled(_controller: ScheduledController, env: Env, ctx: ExecutionContext) {
  ctx.waitUntil(db.ensureDb(env).then(() => purgeExpired(env, 200)))
}

export default Object.assign(app, { scheduled })
