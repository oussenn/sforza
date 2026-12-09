# Building an app on the Sforza API

For the iOS and Android apps. They live in their own repositories (sforza-ios, sforza-android); this one holds the
server they talk to, a Cloudflare Worker. Everything the web app does goes through the same JSON API under `/api/`,
so an app can do it too.

## Two servers

| | Production | Staging |
|---|---|---|
| Worker | top level of `wrangler.jsonc` | `env.staging` in `wrangler.jsonc` |
| Database | its own D1 | its own D1, never shares data with production |
| Deploys | every push to `main` | `npm run deploy:staging` (any branch), or the "Deploy staging" workflow |
| For | real users, App Store and Play Store builds | development builds, TestFlight, trying an API change |

Point debug builds at staging. Release builds point at production.

## Every request

```
X-Client: ios/1.4.0 (42)        platform/marketing version (build number); android/... for Android
Authorization: Bearer <token>   after sign-in
Content-Type: application/json  when there is a body
```

The web app's cookie and its `X-Requested-With` header are not needed: a request with a Bearer token, and the
token request itself, are exempt.

## At start: GET /api/meta

Public, no token needed.

```json
{
  "name": "sforza",
  "version": "0.26",
  "api": 1,
  "minClient": { "ios": "1.2.0", "android": "0.0.0" },
  "client": { "platform": "ios", "version": "1.1.0", "build": 40 },
  "update": "required"
}
```

`update` is `"required"` when the app's version (from `X-Client`) is below the minimum of its platform: show a
screen that sends the user to the store, and stop there. The minimums are the Worker vars `MIN_IOS_VERSION` and
`MIN_ANDROID_VERSION` (`wrangler.jsonc`, or the Cloudflare dashboard). Raise one only when old apps would break.
`api` changes only with a change old apps cannot handle.

## Signing in

```
POST /api/auth/token
{ "username": "alex", "password": "..." }

200 { "ok": true, "user": "alex", "token": "alex.1799425276.k3...", "expiresAt": 1799425276 }
401 { "error": "Wrong username or password" }
429 { "error": "Too many failed attempts. Try again in 15 min." }
```

- Keep the token in the Keychain (iOS) or with the Android Keystore, never in UserDefaults or plain preferences.
- It lasts 30 days (`expiresAt`, Unix seconds). Swap it for a fresh one with `POST /api/auth/token/refresh`
  (Bearer header, no body) when less than a week is left, for example at start.
- Any `401` means the token is no longer valid: a new password, a locked account or an expired token. Delete it
  and show the sign-in screen.
- Signing out: delete the token. A password change under Account signs out every device.
- The same limits as the web sign-in apply: five wrong passwords from one address lock it for 15 minutes.

### The demo

When the server has a `DEMO_PASSWORD`, signing in as `demo` with it returns a token for a private two-hour sandbox
of sample data (`demo.expiresAt`). It cannot be refreshed (`403`), and AI, PDFs, uploads and the connector are off.
It is what App Review and Play review can use: put those credentials in the review notes.

## What to call

The routes are in `worker/index.ts`, the shapes in `shared/types.ts` (`Resume`, `Application`, `Board`,
`Library`, `SearchProfile`, ...). The main ones:

| | |
|---|---|
| `GET /api/auth/me` | the account: user, admin, tourSeen, appearance |
| `GET /api/resumes`, `GET /api/resumes/:id`, `PUT /api/resumes/:id` | CVs |
| `GET /api/pdf/:id?lang=en` | a CV as PDF |
| `GET /api/applications`, `POST /api/applications`, `PUT /api/applications/:id`, `DELETE /api/applications/:id` | board cards |
| `GET /api/board`, `GET /api/board-columns` | board columns, names, order |
| `GET /api/applications/:id/letter.pdf?lang=en` | a cover letter as PDF |
| `GET /api/library`, `GET /api/search-profile` | knowledge base, job-search profile |
| `GET /api/changes` | change stamps: refetch only what changed |

Errors are always `{ "error": "..." }` with a status code; the message is written for the user and can be shown.

## Keeping old apps working

A Worker deploy reaches everyone at once; an app update reaches its users weeks later, or never. So, on the server:

1. **Only add.** New fields and new routes are fine. Never rename or remove a field or route that a released app
   reads; never change a field's type. Apps ignore fields they do not know.
2. **A breaking change gets a new route** (`/api/v2/...`) next to the old one. The old one goes once
   `MIN_IOS_VERSION` / `MIN_ANDROID_VERSION` are past every app that used it.
3. **Try it on staging first** with a TestFlight / internal-testing build of the current store version.

And in the apps: decode with defaults for missing fields, and treat unknown enum values (a new board stage, a new
template) as "other" instead of failing.
