import { VERSION } from '@shared/version'

/**
 * The native apps (iOS, Android) and the server can be on different versions for months: the Worker ships at once,
 * an app update reaches its users when they install it. Each app sends "X-Client: ios/1.4.0 (42)" and asks
 * GET /api/meta at start; when its version is below the minimum set here (Worker vars MIN_IOS_VERSION,
 * MIN_ANDROID_VERSION), the answer says update: "required" and the app asks its user to update.
 */

/** Bumped only by a change that old apps cannot handle (a field removed or renamed); new fields never bump it. */
export const API_VERSION = 1

export const CLIENT_PLATFORMS = ['ios', 'android'] as const
export type ClientPlatform = (typeof CLIENT_PLATFORMS)[number]

export interface ClientInfo {
  platform: ClientPlatform
  version: string
  build?: number
}

const VERSION_PATTERN = /^\d+(\.\d+){0,2}$/

/** "ios/1.4.0 (42)" → { platform: 'ios', version: '1.4.0', build: 42 }; anything else (the web app) → null. */
export function parseClient(header: string | undefined | null): ClientInfo | null {
  const match = /^\s*(ios|android)\/(\d+(?:\.\d+){0,2})(?:\s*\((\d+)\))?\s*$/i.exec(header ?? '')
  if (!match) return null
  return {
    platform: match[1].toLowerCase() as ClientPlatform,
    version: match[2],
    ...(match[3] !== undefined && { build: Number(match[3]) }),
  }
}

/** Compares "1.4" and "1.4.0" as equal, "1.10.0" above "1.9.3". */
export function compareVersions(a: string, b: string): number {
  const pa = a.split('.').map(Number)
  const pb = b.split('.').map(Number)
  for (let i = 0; i < 3; i++) {
    const diff = (pa[i] ?? 0) - (pb[i] ?? 0)
    if (diff) return Math.sign(diff)
  }
  return 0
}

type MetaEnv = { MIN_IOS_VERSION?: string; MIN_ANDROID_VERSION?: string }

const minimum = (value: string | undefined) => (value && VERSION_PATTERN.test(value.trim()) ? value.trim() : '0.0.0')

/** The answer of GET /api/meta. */
export function meta(env: MetaEnv, client: ClientInfo | null) {
  const minClient = { ios: minimum(env.MIN_IOS_VERSION), android: minimum(env.MIN_ANDROID_VERSION) }
  return {
    name: 'sforza',
    version: VERSION,
    api: API_VERSION,
    minClient,
    ...(client && {
      client,
      update: compareVersions(client.version, minClient[client.platform]) < 0 ? ('required' as const) : ('none' as const),
    }),
  }
}
