import { blankMaster } from '@shared/seed'
import { cleanAppearance, type AccountAppearance } from '@shared/appearance'
import type { Application, Board, BoardColumn, ChangeStamps, Library, Resume, SearchProfile, Stage } from '@shared/types'
import { applicationWithoutEmDashes, baseStage, cleanBoard, cleanLibrary, cleanSearchProfile, cvWithoutEmDashes, defaultSearchProfile, isCustomStage, placeStage, trackSentLetters, uid } from '@shared/utils'
import { primaryUser } from './auth'
import { ACCESS_SCHEMA } from './access'
import { DEMO_SCHEMA, isDemoOwner } from './demo'

/**
 * Every read and write is scoped to one account: pass the request's env, which carries the signed-in user
 * as OWNER (see forOwner). A missing owner throws instead of falling back to someone else's data.
 */
export type Store = { DB: D1Database; OWNER?: string; AUTH_USERS?: string; PRIMARY_USER?: string }

/** The env of one request, scoped to `owner`; the bindings stay reachable through the prototype. */
export function forOwner<E extends Env>(env: E, owner: string): E & { OWNER: string } {
  return Object.create(env, { OWNER: { value: owner, enumerable: false } }) as E & { OWNER: string }
}

export function ownerOf(s: Store): string {
  if (!s.OWNER) throw new Error('No account for this request')
  return s.OWNER
}

/** Settings rows of the primary account keep their original keys; other accounts' keys carry the username. */
const settingKey = (s: Store, name: string) => (ownerOf(s) === primaryUser(s) ? name : `${ownerOf(s)}:${name}`)

const SCHEMA = [
  `CREATE TABLE IF NOT EXISTS resumes (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    kind TEXT NOT NULL,
    is_main INTEGER NOT NULL DEFAULT 0,
    data TEXT NOT NULL,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS assets (
    id TEXT PRIMARY KEY,
    mime TEXT NOT NULL,
    data TEXT NOT NULL,
    created_at TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS settings (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL,
    updated_at TEXT NOT NULL
  )`,
  // Cost of paid AI calls per UTC day (spending cap, see budget.ts)
  `CREATE TABLE IF NOT EXISTS ai_spend (
    day TEXT PRIMARY KEY,
    usd REAL NOT NULL,
    calls INTEGER NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS applications (
    id TEXT PRIMARY KEY,
    data TEXT NOT NULL,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  )`,
  // Failed logins per address and per account (see auth.ts)
  `CREATE TABLE IF NOT EXISTS login_guard (
    key TEXT PRIMARY KEY,
    fails INTEGER NOT NULL,
    locked_until INTEGER NOT NULL
  )`,
  // Accounts made in the app and passwords changed in it, as PBKDF2 hashes; a row wins over AUTH_USERS (auth.ts)
  `CREATE TABLE IF NOT EXISTS accounts (
    username TEXT PRIMARY KEY,
    hash TEXT NOT NULL,
    disabled INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  )`,
  // One-time invitations, by the SHA-256 of their code (the code itself is never stored)
  `CREATE TABLE IF NOT EXISTS invites (
    id TEXT PRIMARY KEY,
    created_by TEXT NOT NULL,
    created_at TEXT NOT NULL,
    expires_at INTEGER NOT NULL
  )`,
  // Demo sandboxes: one per demo sign-in, deleted after two hours (see demo.ts)
  ...DEMO_SCHEMA,
  // Requests for access from the sign-in page (see access.ts)
  ...ACCESS_SCHEMA,
]

// Rows from before accounts existed belong to the primary account.
const OWNED_TABLES = ['resumes', 'applications']

let ready: Promise<void> | null = null

/** Creates the tables on first use (once per isolate). Each account gets its master CV in ensureAccount. */
export function ensureDb(env: Pick<Env, 'DB' | 'AUTH_USERS' | 'PRIMARY_USER'>): Promise<void> {
  ready ??= init(env).catch((err) => {
    ready = null
    throw err
  })
  return ready
}

async function init(env: Pick<Env, 'DB' | 'AUTH_USERS' | 'PRIMARY_USER'>) {
  const db = env.DB
  await db.batch(SCHEMA.map((sql) => db.prepare(sql)))
  for (const table of OWNED_TABLES) {
    const { results } = await db.prepare(`PRAGMA table_info(${table})`).all<{ name: string }>()
    if (results.some((c) => c.name === 'owner')) continue
    const owner = primaryUser(env).replace(/[^a-z0-9_-]/g, '')
    await db.batch([
      db.prepare(`ALTER TABLE ${table} ADD COLUMN owner TEXT NOT NULL DEFAULT '${owner}'`),
      db.prepare(`CREATE INDEX IF NOT EXISTS ${table}_owner ON ${table} (owner)`),
    ])
  }
}

// CVs, letters and form answers never carry an em dash (noEmDash): cleaned when saved, and when read, so documents
// saved before the rule are clean everywhere too (editor, PDFs, connector, detectors).

function insertStatement(db: D1Database, owner: string, r: Resume) {
  const { isMain, ...rest } = cvWithoutEmDashes(r)
  return db
    .prepare(
      'INSERT OR IGNORE INTO resumes (id, owner, name, kind, is_main, data, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
    )
    .bind(r.id, owner, r.name, r.kind, isMain ? 1 : 0, JSON.stringify(rest), r.createdAt, r.updatedAt)
}

const started = new Set<string>()

/** Gives a new account an empty master CV on its first request (checked once per isolate). */
export async function ensureAccount(s: Store): Promise<void> {
  const owner = ownerOf(s)
  // A sandbox starts with the sample data; once it is purged, nothing may bring it back.
  if (started.has(owner) || isDemoOwner(owner)) return
  const row = await s.DB.prepare('SELECT COUNT(*) AS n FROM resumes WHERE owner = ?').bind(owner).first<{ n: number }>()
  if (row && row.n === 0) await insertStatement(s.DB, owner, blankMaster(uid('cv'), new Date().toISOString())).run()
  started.add(owner)
}

interface Row {
  id: string
  is_main: number
  data: string
}

function fromRow(row: Row): Resume {
  const data = cvWithoutEmDashes(JSON.parse(row.data) as Omit<Resume, 'isMain'>)
  return { ...data, id: row.id, isMain: row.is_main === 1 }
}

export async function listResumes(s: Store): Promise<Resume[]> {
  const { results } = await s.DB.prepare(
    "SELECT id, is_main, data FROM resumes WHERE owner = ? ORDER BY kind = 'master' DESC, updated_at DESC",
  )
    .bind(ownerOf(s))
    .all<Row>()
  return results.map(fromRow)
}

export async function getResume(s: Store, id: string): Promise<Resume | null> {
  const row = await s.DB.prepare('SELECT id, is_main, data FROM resumes WHERE id = ? AND owner = ?')
    .bind(id, ownerOf(s))
    .first<Row>()
  return row ? fromRow(row) : null
}

export async function getMainResume(s: Store): Promise<Resume | null> {
  const owner = ownerOf(s)
  const row =
    (await s.DB.prepare('SELECT id, is_main, data FROM resumes WHERE owner = ? AND is_main = 1 LIMIT 1')
      .bind(owner)
      .first<Row>()) ??
    (await s.DB.prepare(
      "SELECT id, is_main, data FROM resumes WHERE owner = ? ORDER BY kind = 'master' DESC, created_at ASC LIMIT 1",
    )
      .bind(owner)
      .first<Row>())
  return row ? fromRow(row) : null
}

export async function createResume(s: Store, resume: Resume): Promise<void> {
  await insertStatement(s.DB, ownerOf(s), resume).run()
}

export async function saveResume(s: Store, resume: Resume): Promise<void> {
  const { isMain: _ignored, ...rest } = cvWithoutEmDashes(resume)
  await s.DB.prepare('UPDATE resumes SET name = ?, kind = ?, data = ?, updated_at = ? WHERE id = ? AND owner = ?')
    .bind(resume.name, resume.kind, JSON.stringify(rest), resume.updatedAt, resume.id, ownerOf(s))
    .run()
}

export async function deleteResume(s: Store, id: string): Promise<void> {
  await s.DB.prepare('DELETE FROM resumes WHERE id = ? AND owner = ?').bind(id, ownerOf(s)).run()
}

export async function setMain(s: Store, id: string): Promise<void> {
  await s.DB.prepare('UPDATE resumes SET is_main = CASE WHEN id = ? THEN 1 ELSE 0 END WHERE owner = ?')
    .bind(id, ownerOf(s))
    .run()
}

/* --------------------------------- changes -------------------------------- */

const SETTING_NAMES = ['library', 'search_profile', 'board_columns']

/**
 * One short stamp per area of the account (CVs, board, settings): its row count and latest change. Open pages
 * compare them to notice changes made elsewhere (the connector, another tab) and reload only that area.
 */
export async function changeStamps(s: Store): Promise<ChangeStamps> {
  const owner = ownerOf(s)
  const keys = SETTING_NAMES.map((name) => settingKey(s, name))
  const count = 'SELECT COUNT(*) AS n, MAX(updated_at) AS at FROM'
  const [resumes, applications, settings] = await s.DB.batch<{ n: number; at: string | null }>([
    s.DB.prepare(`${count} resumes WHERE owner = ?`).bind(owner),
    s.DB.prepare(`${count} applications WHERE owner = ?`).bind(owner),
    s.DB.prepare(`${count} settings WHERE key IN (${keys.map(() => '?').join(', ')})`).bind(...keys),
  ])
  const stamp = (r: D1Result<{ n: number; at: string | null }>) => `${r.results[0]?.n ?? 0}:${r.results[0]?.at ?? ''}`
  return { resumes: stamp(resumes), applications: stamp(applications), settings: stamp(settings) }
}

async function getSetting(s: Store, name: string): Promise<string | null> {
  const row = await s.DB.prepare('SELECT value FROM settings WHERE key = ?').bind(settingKey(s, name)).first<{ value: string }>()
  return row?.value ?? null
}

async function putSetting(s: Store, name: string, value: string): Promise<void> {
  await s.DB.prepare(
    'INSERT INTO settings (key, value, updated_at) VALUES (?, ?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at',
  )
    .bind(settingKey(s, name), value, new Date().toISOString())
    .run()
}

export async function getLibrary(s: Store): Promise<Library> {
  const raw = await getSetting(s, 'library')
  return cleanLibrary(raw ? JSON.parse(raw) : null)
}

export async function saveLibrary(s: Store, lib: Library): Promise<void> {
  await putSetting(s, 'library', JSON.stringify(cleanLibrary(lib)))
}

export async function getSearchProfile(s: Store): Promise<SearchProfile> {
  const raw = await getSetting(s, 'search_profile')
  if (raw) return cleanSearchProfile(JSON.parse(raw))
  return cleanSearchProfile(defaultSearchProfile())
}

export async function saveSearchProfile(s: Store, profile: SearchProfile): Promise<void> {
  await putSetting(s, 'search_profile', JSON.stringify(profile))
}

/** This account's board: the columns it added (in order) and the built-in ones it hides. Nothing for a new account. */
export async function getBoard(s: Store): Promise<Board> {
  const raw = await getSetting(s, 'board_columns')
  return raw ? cleanBoard(JSON.parse(raw)) : { columns: [], hidden: [] }
}

/** The columns this account added to its board, in order. */
export async function getBoardColumns(s: Store): Promise<BoardColumn[]> {
  return (await getBoard(s)).columns
}

/**
 * Saves the board and moves the cards it leaves without a column: those of a removed column to the stage it
 * followed, those of a deleted stage to the column that replaces it (by language after Draft) or to its moveTo
 * column. A board that deletes and renames nothing is stored as the plain list of columns it always was. Returns
 * the board and the cards moved.
 */
export async function saveBoard(s: Store, input: Board): Promise<{ board: Board; moved: { id: string; from: Stage; to: Stage }[] }> {
  const board = cleanBoard(input)
  await putSetting(s, 'board_columns', JSON.stringify(board.hidden.length || board.labels ? board : board.columns))
  const ids = new Set(board.columns.map((c) => c.id as Stage))
  const moved: { id: string; from: Stage; to: Stage }[] = []
  for (const app of await listApplications(s)) {
    const from = app.stage
    const kept = isCustomStage(from) && !ids.has(from) ? baseStage(from) : from
    const to = placeStage(kept, app.lang, board)
    if (to === from) continue
    const now = new Date().toISOString()
    await writeApplication(s, { ...app, stage: to, history: [...app.history, { stage: to, at: now }], updatedAt: now })
    moved.push({ id: app.id, from, to })
  }
  return { board, moved }
}

/** Saves the columns and keeps the rest of the board (deleted stages, names). */
export async function saveBoardColumns(s: Store, columns: BoardColumn[]): Promise<void> {
  await saveBoard(s, { ...(await getBoard(s)), columns })
}

/** The account's own AI settings with its API keys encrypted (aikeys.ts); null when never set. */
export async function getAiSettingsRaw(s: Store): Promise<string | null> {
  return getSetting(s, 'ai_settings')
}

export async function saveAiSettingsRaw(s: Store, value: string): Promise<void> {
  await putSetting(s, 'ai_settings', value)
}

/**
 * Job listings the account's searches have already shown, by "source:id", with the day first seen, so the next search
 * can tell what is new. Kept for 45 days and at most 5000 listings.
 */
export async function getSeenJobs(s: Store): Promise<Record<string, string>> {
  const raw = await getSetting(s, 'jobs_seen')
  return raw ? (JSON.parse(raw) as Record<string, string>) : {}
}

export async function saveSeenJobs(s: Store, seen: Record<string, string>): Promise<void> {
  const cutoff = new Date(Date.now() - 45 * 86_400_000).toISOString().slice(0, 10)
  const kept = Object.entries(seen)
    .filter(([, day]) => day >= cutoff)
    .sort((a, b) => (a[1] < b[1] ? 1 : -1))
    .slice(0, 5000)
  await putSetting(s, 'jobs_seen', JSON.stringify(Object.fromEntries(kept)))
}

/* Images are shared between accounts: photo ids are random and logo ids are content hashes. */

export async function getAsset(s: Store, id: string) {
  return s.DB.prepare('SELECT mime, data FROM assets WHERE id = ?').bind(id).first<{ mime: string; data: string }>()
}

export async function putAsset(s: Store, id: string, mime: string, base64: string): Promise<void> {
  // Ids of fetched logos are content hashes, so the same image is stored once.
  await s.DB.prepare('INSERT OR IGNORE INTO assets (id, mime, data, created_at) VALUES (?, ?, ?, ?)')
    .bind(id, mime, base64, new Date().toISOString())
    .run()
}

/* ------------------------------ applications ------------------------------ */

export async function listApplications(s: Store): Promise<Application[]> {
  const { results } = await s.DB.prepare('SELECT data FROM applications WHERE owner = ? ORDER BY created_at DESC')
    .bind(ownerOf(s))
    .all<{ data: string }>()
  return results.map((r) => applicationWithoutEmDashes(JSON.parse(r.data) as Application))
}

export async function getApplication(s: Store, id: string): Promise<Application | null> {
  const row = await s.DB.prepare('SELECT data FROM applications WHERE id = ? AND owner = ?')
    .bind(id, ownerOf(s))
    .first<{ data: string }>()
  return row ? applicationWithoutEmDashes(JSON.parse(row.data) as Application) : null
}

/**
 * Saves a card. A card saved in a stage this account's board hides goes to the column that replaces it (a draft to
 * the Drafts column of its language); the card passed in is changed to match, so callers answer with the real stage.
 */
export async function putApplication(s: Store, app: Application): Promise<void> {
  // A sent card keeps what was sent (sentLetters) and logs every later change to its letters.
  const tracked = trackSentLetters(await getApplication(s, app.id), app, new Date().toISOString())
  app.sentLetters = tracked.sentLetters
  app.letterLog = tracked.letterLog
  if (baseStage(app.stage) === app.stage || baseStage(app.stage) === 'draft') {
    const to = placeStage(app.stage, app.lang, await getBoard(s))
    if (to !== app.stage) {
      const from = app.stage
      app.stage = to
      app.history = app.history.map((h, i) => (i === app.history.length - 1 && h.stage === from ? { ...h, stage: to } : h))
    }
  }
  await writeApplication(s, app)
}

async function writeApplication(s: Store, app: Application): Promise<void> {
  // The WHERE stops an id that belongs to another account from being overwritten.
  await s.DB.prepare(
    `INSERT INTO applications (id, owner, data, created_at, updated_at) VALUES (?, ?, ?, ?, ?)
     ON CONFLICT(id) DO UPDATE SET data = excluded.data, updated_at = excluded.updated_at
     WHERE applications.owner = excluded.owner`,
  )
    .bind(app.id, ownerOf(s), JSON.stringify(applicationWithoutEmDashes(app)), app.createdAt, app.updatedAt)
    .run()
}

/**
 * Deletes a card (its letters live on it) and its tailored CV, unless that CV is the master or another card uses it.
 * Returns the id of the deleted CV, if any.
 */
export async function deleteApplication(s: Store, id: string, { keepCv = false } = {}): Promise<string | null> {
  const app = await getApplication(s, id)
  await s.DB.prepare('DELETE FROM applications WHERE id = ? AND owner = ?').bind(id, ownerOf(s)).run()
  if (!app?.resumeId || keepCv) return null
  const resume = await getResume(s, app.resumeId)
  if (!resume || resume.kind === 'master' || (await listApplications(s)).some((a) => a.resumeId === resume.id)) return null
  await deleteResume(s, resume.id)
  return resume.id
}

/** When this account finished or skipped the welcome tour (ISO time), or null: the app shows it once per account. */
export async function getTourSeen(s: Store): Promise<string | null> {
  const raw = await getSetting(s, 'onboarding')
  try {
    const at = raw ? (JSON.parse(raw) as { tour?: unknown }).tour : null
    return typeof at === 'string' ? at : null
  } catch {
    return null
  }
}

export async function setTourSeen(s: Store, at: string | null): Promise<void> {
  await putSetting(s, 'onboarding', JSON.stringify({ tour: at }))
}

/** This account's theme, contrast, colours, effects and sounds (shared/appearance.ts); null until it saves one. */
export async function getAppearance(s: Store): Promise<AccountAppearance | null> {
  const raw = await getSetting(s, 'appearance')
  try {
    return raw ? cleanAppearance(JSON.parse(raw)) : null
  } catch {
    return null
  }
}

export async function setAppearance(s: Store, appearance: AccountAppearance): Promise<void> {
  await putSetting(s, 'appearance', JSON.stringify(appearance))
}
