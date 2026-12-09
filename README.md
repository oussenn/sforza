<p align="center"><img src="public/logo.png" width="112" alt="Sforza"></p>

# Sforza: Resume, Cover Letter and Match Scoring

Score your CV against a job description, then build a tailored CV and cover letter for it.

![Board, application, match score and cover letter](.github/readme/tour.gif)

## Try the demo

Open [sforza.oussenn.com](https://sforza.oussenn.com) and sign in with:

| Username | Password |
|---|---|
| `demo` | `sforza-demo` |

Every sign-in gets its own copy of the sample data (a fictional applicant), deleted after two hours. Nobody else sees what you change. The demo has no AI, PDF export, uploads or MCP connector; your own copy of Sforza has all of them.

## Match score

Every requirement in the posting is checked against your CV, with the line that proves it.

![Match score with requirements and ATS keywords](.github/readme/match-score.gif)

## AI-text check

Each CV and letter keeps its latest detector score, measured against your own target.

![AI-text checks on an application](.github/readme/ai-check.gif)

## My CVs and My Cover Letters

Both pages show the list, the editor and the A4 page side by side. Ctrl+B (⌘B on a Mac) hides the list and brings it back.

![My CVs and My Cover Letters, the list hidden and shown with Ctrl+B](.github/readme/list.gif)

## Cover letters

Six designs. Fonts, colours and spacing follow the CV until you change them.

When a card moves to Applied, its letters are kept as they were sent. A sent letter shows "Sent on …"; if it is changed later, it shows "edited after sending" with the date, its language is marked on the board card, and "Restore sent version" brings the sent text back. Every change after sending is logged on the card, and agents connected over MCP can't change the letters of a sent card at all.

![Cover letter designs and colours](.github/readme/letters.gif)

## CV templates

Ten templates on a live A4 page. The newest, Classic, is a Times-style CV with the contacts stacked beside a round photo, the company and dates on one line and bold labels for skill groups and languages.

![CV templates](.github/readme/templates.gif)

## English, French and German

Each CV can have all three.

![One CV in English, French and German](.github/readme/languages.gif)

## Board

Your own columns between the stages, for your account only. Drag a card to move it; on a phone or tablet, hold it until it lifts, then drag it (near the edge the board scrolls along). Every column can be renamed and deleted from its menu (…), the built-in ones too: Saved can become Wishlist and still counts as Saved. A deleted built-in column sends its cards to a column of its own after it (delete Draft behind one Drafts column per language, and each new draft lands in the column of its language), else to the column you pick; cards saved in it later, by you or your agent, land there too. "Add column" brings a deleted one back, and the last column always stays. A new account starts with the six stages. Flags in column names (Drafts 🇬🇧, Drafts 🇩🇪) show in every browser, also Chrome, Edge and Brave on Windows, which have no flag emoji of their own.

![Cards dragged between board columns](.github/readme/board.gif)

## Knowledge base and job search

Tailored CVs and letters pick from the knowledge base. The MCP prompts are built from the job search profile.

The knowledge score shows how much tailoring has to work with. It counts the master CV and the knowledge base together, from 0 to 100, against a minimum for each part:

| Part | Minimum | Points |
|---|---|---|
| Work experience | 3 roles with at least 3 points each | 25 |
| Projects | 6 projects with what you built and how | 25 |
| Skills | 20 tools, languages and methods | 15 |
| Results with numbers | 8 points with a figure (time saved, users, accuracy, scale) | 15 |
| Education, certificates, languages | a degree, 2 certificates or courses, 2 languages | 10 |
| Notes and context | 150 words | 10 |

A line around the Knowledge base button in the top bar runs as far round as the score, from red to green. On the page, a card shows the level (Just started, Taking shape, Good, Strong, Excellent), each part's progress and the next steps that add the most. Reaching a new level while you fill it in gets a short note. Below 60, the tailoring panel says so. Connected agents get the same score and next steps in `get_profile`.

<table>
  <tr>
    <td width="50%"><img src=".github/readme/knowledge.gif" alt="Knowledge base"></td>
    <td width="50%"><img src=".github/readme/job-search.png" alt="Job search profile"></td>
  </tr>
</table>

## MCP

Connect your agent to find jobs and prepare drafts.

![MCP prompt for one job link](.github/readme/mcp.gif)

## Your own AI

Each account adds its own API keys under AI in the top bar: Anthropic, OpenAI, Google Gemini, or any of them. The model is picked for you, or you choose one. When a call fails, the next key takes over: Anthropic, then OpenAI, then Gemini.

![AI panel: three API keys, the model choice and the backup order](.github/readme/ai-models.gif)

## Themes, command palette and dark mode

<table>
  <tr>
    <td width="50%"><img src=".github/readme/palette.gif" alt="Command palette"><br><sub>Ctrl+K opens any CV, application or page</sub></td>
    <td width="50%"><img src=".github/readme/dark.gif" alt="Dark mode"><br><sub>Light and dark on every page, spreading from the theme button</sub></td>
  </tr>
</table>

Light and dark are contrasts, and every theme has both. Pick a theme under Theme in the menu (or "Appearance" in Ctrl+K). It is kept with your account, so it follows you to every device, and two accounts in one browser each keep their own:

- **Standard**: the painting and plain greys.
- **Sakura**: blush pink with rose accents and cherry branches hanging from the top corners. Petals fall from them, tumbling like real ones, and the pointer blows them aside. A click on a button bursts petals from it, and a blossom opens on the corner of a top bar button under the pointer. A dragged card sheds petals from behind it, and a card dropped on Interview or Offer brings a shower over its column. At night (dark) the branches glow under a soft moon.
- **Terminal**: phosphor green on black (a pale green screen in light), monospace type, scanlines, a faint glyph rain and a blinking cursor on the page you are on.
- **Space**: a twinkling starfield that shifts with the pointer, shooting stars and nebulae (a dawn sky in light); clicks scatter little stars.
- **Your colours**: three colours of your own (page, primary, accent), turned into a light and a dark contrast.

Sakura, Terminal and Space each bring their own Sforza portrait to the top bar, the sign-in page and the browser tab: an oni mask, a hood with sunglasses, a space helmet. It changes with the rest of the page as the new theme spreads, and each of the three plays a short sound of its own while it does (only on a theme change, not on light or dark; "Theme sounds" in the same window turns them off). The theme takes 1.2 to 1.4 seconds to cover the page, as long as the body of its sound; light and dark take 1 second. The sounds are 32 KB each and stream from one small audio element per theme, loaded when the window opens.

Motion effects can be switched off in the same window, and stay off when the system asks for reduced motion. They stay light on the machine: a few petals and stars at a time, the scenes behind the app drawn at 30 to 40 frames a second at no more than 1.5 times the screen resolution, the steady stars drawn once, nothing at all while the tab is hidden. The CV and letter pages keep their own colours in every theme.

![Sakura in light and dark, Terminal and Space](.github/readme/themes.jpg)

## Features

- CV editor, 10 templates, A4 preview, PDF export
- My CVs and My Cover Letters in one layout: the list, the editor and the A4 page. Ctrl+B (⌘B on a Mac) hides the list, also when the browser or the system has its own use for the keys
- English, French and German versions of each CV
- Knowledge base of projects, skills and facts
- Job reader for LinkedIn, Greenhouse, Lever, Ashby, SmartRecruiters, Workday and most career pages
- Match score with quotes from your CV as evidence
- Tailored CVs and cover letters built only from your own facts
- 6 letter templates (DIN 5008, Modern, Classic, Banner, Sidebar, Logo & signature) with their own fonts, colours and spacing, or the CV's
- Logo & signature letters: the company's logo beside the date (the card's logo, found from the posting) and your handwritten signature, uploaded once in the letter's Design panel and kept for all your letters; either can be turned off per card
- One-page fit: tailored CVs fill one page and letters fit on one, from the AI buttons and the MCP tools alike
- Your own AI for each account: Anthropic, OpenAI and Google Gemini API keys (any of them), the model picked automatically or by you, and the next key as backup when a call fails. Keys are stored encrypted and never shown again
- Sent letters kept as sent: later edits are marked and logged, the sent text can be restored, and agents can't change them
- Board with your own columns, form answers and AI-text checks; every column can be renamed or deleted, the built-in ones too (e.g. Draft for one Drafts column per language)
- MCP server that can do everything the editor can
- Themes: Standard, Sakura, Terminal, Space and your own three colours, each in light and dark, kept per account, with their own sounds and motion effects (falling petals, stars, glyphs, bursts on clicks and moved cards) that can be switched off
- Command palette (Ctrl+K)
- Works on phones and tablets: two-row top bar, one-column forms, board columns that snap, the list above the page, cards moved with a finger, and the CV and letter pages in a bottom sheet that peeks at the top of the page and opens with a drag or a tap
- Accounts made in the app: invitation links, requests for access answered by mail, password change, locking, separate data
- A one-time welcome tour, and a knowledge score from red to green with the next steps
- Optional public demo: each visitor gets a private copy of sample data that deletes itself
- Version number at the bottom right of every page: 0.19, then 0.20, 0.21 and so on, with one more digit for a small change (0.191, 0.201)

![My CVs: the list, a tailored CV with its match score, and its A4 page](.github/readme/my-cvs.png)

## Tech stack

| Layer | Tools |
|---|---|
| Frontend | React 19, Vite 8, TypeScript, Tailwind CSS 4, shadcn/ui (Radix UI), Zustand, Immer, cmdk, Sonner, Lucide and Font Awesome icons, Fontsource fonts |
| Backend | Cloudflare Workers, Hono, D1 (SQLite), Browser Rendering with `@cloudflare/puppeteer` for PDFs |
| AI | Anthropic SDK, OpenAI API, Google Gemini (Interactions API), Workers AI (free fallback), AI or Not API (optional detector) |
| Integrations | MCP (JSON-RPC over HTTP), Bundesagentur für Arbeit job search API, LinkedIn guest job search, StepStone, Arbeitnow API, Stellenwerk, ATS public APIs |
| Tooling | Wrangler, `@cloudflare/vite-plugin`, Vitest, jsdom |

## Project layout

```
src/       React app: sign-in, editor, board, templates, pagination
worker/    API, auth, AI calls, job readers, PDF rendering, MCP server
shared/    types, helpers, prompts and template metadata used by both sides
tests/     unit tests
bench/     model benchmark for matching and tailoring (local only)
scripts/   local.mjs (local setup, passwords, reset), the account generator for the AUTH_USERS secret, and the builders of the theme logos, the sakura images and the theme sounds
design/    full-size source images per theme: the logos, the background and the sakura pictures (public/ has the sized copies)
```

## Run it on your computer

You need Node 24 (`node -v` shows the version). Nothing else: no Cloudflare account and no API key.

```bash
git clone https://github.com/oussenn/sforza
cd sforza
npm install
npm run dev
```

Open http://localhost:5173 and create your account. The first account is the admin.

<p align="center"><img src=".github/readme/create-account.png" width="420" alt="Create your account"></p>

The first `npm run dev` makes `.env` from `.env.example` and fills in a random `SESSION_SECRET`. That secret signs your local sign-ins and encrypts the API keys you save, so keep it. Each start also lists the accounts this copy has. Everything stays on your computer: the database lives in `.wrangler/state`, apart from any site you deploy. When a `.dev.vars` file exists, it is read instead of `.env`.

| To | Run |
|---|---|
| Get a new password for a local account, or make one | `npm run local:password -- <username>` |
| Use a password of your own for it, e.g. the one of your deployed site | `npm run local:password -- <username> --ask` (type or paste it; nothing shows) |
| Start over with an empty database | stop `npm run dev`, then `npm run local:reset -- --yes` |
| Turn on the free Workers AI model | `npx wrangler login`, then start `npm run dev` again |

Changes show up as you save: the page updates in place (hot reload), and the server restarts by itself after a change in `worker/` or `shared/`.

What needs more than `npm run dev`:

- **AI**: add your own Anthropic, OpenAI or Google Gemini key under AI in the top bar, or give the whole local site a key in `.env`. With `npx wrangler login`, accounts without a key use the free Workers AI model.
- **PDF download and the one-page fit**: they run in a local Chrome that wrangler downloads the first time you download a PDF, so that first one takes longer.
- **MCP connector**: set `MCP_TOKEN` in `.env` (24 or more random characters) and restart. The address is `http://localhost:5173/mcp/<token>`. Only agents running on this computer can reach it, for example Claude Desktop through `mcp-remote` (below), not a web app such as claude.ai.

npm may say it skipped the install script of `workerd`. That is fine: the app runs without it.

## Put it online

Sforza runs on Cloudflare: one Worker (the server, which also serves the app), one D1 database (SQLite) and Browser Rendering for the PDFs. A free Cloudflare account is enough to start. Browser Rendering and Workers AI have limits per plan: see Cloudflare's pricing pages.

1. Sign in to Cloudflare from the project folder. It opens the browser once:

   ```bash
   npx wrangler login
   ```

2. Make the database, then copy the `database_id` it prints into `wrangler.jsonc`, in place of the zeros. The app creates its tables by itself on the first request:

   ```bash
   npx wrangler d1 create sforza-db
   ```

3. Give the server its two secrets. Each command asks you to paste the value, and Cloudflare keeps it (never in the code):

   ```bash
   npx wrangler secret put SESSION_SECRET   # 32+ random characters; changing it later signs everyone out
   npx wrangler secret put SETUP_TOKEN      # 16+ random characters; the site asks for it once, for the first account
   ```

   `node -e "console.log(crypto.randomBytes(32).toString('base64url'))"` makes a random value.

4. Deploy. This runs the tests, builds the app and uploads it, then prints the address (`https://sforza.<your-subdomain>.workers.dev`):

   ```bash
   npm run deploy
   ```

5. Open the address and create your account with the setup token. You are the admin; invite others under Account.

To update the site later, get the new code and run `npm run deploy` again. Your data stays in the database. `npx wrangler tail` shows the server's logs live.

Optional:

- **AI for every account**: `npx wrangler secret put ANTHROPIC_API_KEY` (or `OPENAI_API_KEY`, `GEMINI_API_KEY`). Accounts can also add their own keys under AI. The other secrets in the table under Environment are set the same way.
- **MCP connector**: `npx wrangler secret put MCP_TOKEN` with 24+ random characters.
- **Your own domain**: the domain has to be on Cloudflare. In `wrangler.jsonc`, add `"routes": [{ "pattern": "cv.example.com", "custom_domain": true }]`, set `"workers_dev": false` if the workers.dev address should stop working, and deploy. To move to a new domain later, add it as a second route, keep the old one and set `CANONICAL_HOST` to the new host name: visitors move to the new address, and connectors set up on the old one keep working.
- **A staging copy**: `env.staging` in `wrangler.jsonc` is a second Worker with its own database, for trying changes (and building apps) without touching the live site. Make its database with `npx wrangler d1 create sforza-staging-db`, put the id in `env.staging`, set its secrets with `--env staging` (for example `npx wrangler secret put SESSION_SECRET --env staging`) and deploy it with `npm run deploy:staging`.
- **Invitations sent by the server**: set up Cloudflare Email Sending for your domain, add `"send_email": [{ "name": "EMAIL" }]` to `wrangler.jsonc` and set `MAIL_FROM` to an address on that domain. Without it, the admin's own mail app sends them.

## Environment

| Variable | Required | Purpose |
|---|---|---|
| `SESSION_SECRET` | yes | Signs sessions and download links, and encrypts the API keys saved under AI. At least 16 characters, 32 or more recommended. `npm run dev` makes one for your computer |
| `SETUP_TOKEN` | deploy | Asked once to create the first account on a public address, so nobody else can claim a new site. Not needed locally |
| `AUTH_USERS` | no | Accounts kept in a secret instead: `{ "username": "pbkdf2-sha256$..." }`, made by `scripts/new-logins.mjs` |
| `PRIMARY_USER` | no | Account whose connector token is `MCP_TOKEN` itself. Default: first account in `AUTH_USERS` |
| `ANTHROPIC_API_KEY` | no | The site's Anthropic key, for accounts without a key of their own |
| `OPENAI_API_KEY` | no | The site's OpenAI key, used when the site has no Anthropic key |
| `GEMINI_API_KEY` | no | The site's Google Gemini key, used after the Anthropic and OpenAI keys. Model: `GEMINI_MODEL`, default Gemini 4 Hydrogen |
| `MCP_TOKEN` | no | Enables the MCP server. At least 24 characters |
| `AIORNOT_API_KEY` | no | Server-side AI-text detection |
| `DEMO_PASSWORD` | no | Turns on the public demo: `demo` with this password (8+ characters) opens a private two-hour copy of the sample data. Remove it to end the demo and every demo session |
| `CANONICAL_HOST` | no | Main host name in production. Visitors on another address of the Worker move there, and links and connector addresses use it |
| `MAIL_FROM` | no | Sender address for invitations sent by the server, on a domain set up for Cloudflare Email Sending. Needs a `send_email` binding named `EMAIL` in `wrangler.jsonc`. Without it, the admin's own mail app sends them |

The site's models and its daily and monthly AI budget are set in `wrangler.jsonc` (`AI_MODEL`, `OPENAI_MODEL`, `GEMINI_MODEL`, `WORKERS_AI_MODEL`, `AI_DAILY_BUDGET_USD`, `AI_MONTHLY_BUDGET_USD`). Calls on an account's own key are billed to that key and don't count against the budget.

## AI models

Under AI in the top bar (`/ai`), each account can save an Anthropic key, an OpenAI key and a Google Gemini key. A key is checked with the provider before it's saved, so a wrong key is refused at once. It is stored encrypted for that account and never comes back to the browser or to a connected agent. The page only shows its last four characters and whether the last check passed.

- Automatic: the app picks the model for each key (the page names them). The keys run in this order: Anthropic, then OpenAI, then Gemini. Each one takes over when the one before fails.
- Choose your model: a model from any list, or any model id the provider offers. It runs first, and your other keys stay as backup in that order.

Gemini calls go through Google's Interactions API with `store: false`, so the CV and the posting are not kept in Google's interaction history.

Only a failed call moves to the backup: a rejected key, an unknown model, a rate limit, an outage or a timeout. A declined request or a broken answer is reported as it is. Without a key of its own, an account uses the site's keys (above), then Workers AI.

Every AI button keeps the same rules an agent follows. After tailoring or translating, the CV is fitted on one full page in every language, and the notes say what was hidden or what still doesn't fit. A letter breaking the rules (220–320 words, no full-name salutation, no skill gaps, only your own facts, one page) is written again with the problem named, twice at most, and anything left is listed in the notes.

## Accounts

The first account is created on the first visit and is the admin. Under Account in the menu, the admin invites people with one-time links that expire after 7 days, and each person picks their own username and password.

People without an account can ask for one with "Request access" on the sign-in page: an email address, and optionally a name and a few words. Their requests wait under Account, and a dot on the menu shows the admin that someone is waiting. "Invite by mail" makes a one-time link for that address. With `MAIL_FROM` set, the server sends it. Otherwise the admin's mail app opens with the invitation written and addressed. Sending again replaces the earlier link, revoking an invitation puts the request back to waiting, and the list shows who joined under which username. The sign-in page gives the same answer whether an address asked before or not. It takes three requests per network an hour, and drops what a hidden field marks as a bot.

Every account gets a short welcome tour once, new and existing ones alike: a card for each part of the app, next to it, while the rest of the page is blurred, with Back, Next and Skip (also the arrow keys and Escape). It starts with the knowledge base, since a full and structured one makes every tailored CV and letter better. Finishing or skipping it is stored with the account, and "Take the tour" in the menu or Ctrl+K brings it back. Everyone can change their password there, which signs out their other devices. A locked account is signed out everywhere, its connector stops, and its data stays.

<p align="center"><img src=".github/readme/account.png" width="520" alt="Account: password, people and an invitation link"></p>

Passwords need 15 or more characters and are stored only as salted PBKDF2-SHA256 hashes. Invitation codes are stored as hashes too. Accounts and passwords are not reachable through the MCP connector.

Accounts can also come from the `AUTH_USERS` secret: `node scripts/new-logins.mjs alice bob` makes the hashes. They sign in the same way, and a password changed in the app replaces the one in the secret.

## API

JSON over HTTP under `/api`. Sign in with `POST /api/auth/login` (`{ "username", "password" }`), which sets a session cookie. Every write, sign-in included, needs the header `X-Requested-With: fetch`.

Apps sign in with `POST /api/auth/token` instead, which answers with a token to send as `Authorization: Bearer <token>` (no cookie, no `X-Requested-With`), and check `GET /api/meta` for the server's version and the oldest app version it still serves. [docs/apps.md](docs/apps.md) has the details for iOS and Android apps.

| Area | Routes |
|---|---|
| Auth | `POST /api/auth/login`, `/token`, `/token/refresh`, `/logout`, `/setup`, `/join`, `/password`, `/request-access`, `GET /api/auth/me`, `PUT /api/onboarding`, `PUT /api/appearance` |
| Accounts (admin) | `GET /api/accounts`, `POST /api/accounts/invites`, `DELETE /api/accounts/invites/:id`, `PUT /api/accounts/:username/access`, `POST /api/accounts/requests/:id/invite`, `DELETE /api/accounts/requests/:id` |
| CVs | `GET/POST /api/resumes`, `GET/PUT/DELETE /api/resumes/:id`, `POST /api/resumes/:id/main`, `GET /api/pdf/:id` (`GET /api/pdf`: the main CV) |
| Knowledge base | `GET/PUT /api/library` |
| Job search profile | `GET/PUT /api/search-profile` |
| AI | `POST /api/ai/job-from-url`, `/match`, `/rescore`, `/tailor`, `/translate`, `/letter`, `GET /api/ai/status` |
| AI models | `GET/PUT /api/ai/settings`, `POST /api/ai/settings/check` |
| Board | `GET/POST /api/applications`, `PUT/DELETE /api/applications/:id`, `POST /api/applications/read-link`, `/import`, `POST /api/applications/:id/ai-check`, `/logo`, `GET/PUT /api/board-columns`, `GET/PUT /api/board` |
| Letters | `GET /api/applications/:id/letter.pdf` |
| Files and links | `POST /api/assets` (photo, logo or signature), `GET /api/assets/:id`, `GET /api/share/:kind/:id` (signed download links) |
| Sync | `GET /api/changes`: one stamp per area, so open pages reload what changed elsewhere |
| Connector | `GET /api/connector` returns the signed-in account's MCP address |
| Apps | `GET /api/meta` (public): server version, API version, oldest supported iOS and Android app |

AI routes stream progress as NDJSON. `PUT /api/ai/settings` takes `{ "keys": { "anthropic": "<key>" or null, "openai": "<key>" or null, "gemini": "<key>" or null }, "mode": "auto" or "manual", "provider", "model" }` and answers without the keys.

## Connect an MCP client

Set `MCP_TOKEN`, sign in, and open MCP in the top bar (`/connector`) to copy your connector address. It looks like `https://<host>/mcp/<token>`. Each account has its own address and only sees its own data. Treat it like a password.

![MCP panel: connector address and setup steps](.github/readme/mcp-setup.png)

In your agent, add a custom connector named Sforza and paste the address (in Claude Desktop or claude.ai: Settings, Connectors, Add custom connector).

Other clients can call `https://<host>/mcp` with `Authorization: Bearer <token>`, for example through `mcp-remote`:

```json
{
  "mcpServers": {
    "sforza": {
      "command": "npx",
      "args": ["mcp-remote", "https://<host>/mcp", "--header", "Authorization: Bearer <token>"]
    }
  }
}
```

On your computer the address is `http://localhost:5173/mcp/<token>`, for agents running on the same computer.

Tools:

| Group | Tools |
|---|---|
| Profile | `get_profile`, `save_search_profile`, `update_library` |
| Jobs | `search_jobs`, `triage_jobs`, `check_jobs`, `read_job_posting`, `read_application_form` |
| CVs | `get_tailoring_material`, `save_tailored_cv`, `get_cv`, `edit_cv`, `fit_cv_to_page`, `check_cv_layout`, `save_cv_translation`, `copy_cv`, `delete_cv`, `score_cv` |
| Letters | `get_letter_rules`, `save_motivation_letter`, `design_letter`, `set_signature` |
| Checks | `check_draft`, `check_ai_text`, `record_ai_check` |
| Board | `list_applications`, `get_application`, `save_application`, `save_form_answers`, `delete_application`, `edit_board`, `get_download_links` |
| App's AI | `tailor_cv_with_site_ai`, `translate_cv_with_site_ai`, `write_motivation_letter_with_site_ai` |

The letter tools refuse a card that was already sent (Applied, Interview, Offer, Rejected). `get_application` shows each letter's `sent_state` (sent, edited, added) and, for a sent card, `sent_letters` and `letter_log`.

Prompts: `job_hunt`, `draft_application`, `review_drafts`, `follow_up`, `build_knowledge_base`.

The job search defaults to Germany. Set a country in the job search profile to search another market.

Ask your agent for a list of jobs and it works like a daily job run. `search_jobs` searches the Bundesagentur für Arbeit, LinkedIn, StepStone, Arbeitnow and (around Dortmund and Bochum) Stellenwerk at once and merges the same job found on several boards. It screens every listing against your job search profile and remembers what earlier searches showed. The screen checks:

- posted within the last 7 days, and not an old LinkedIn ad shown with a new date
- not an Ausbildung or a thesis
- one of the job types in your profile (Werkstudent, Minijob, Praktikum…): a profile with only Werkstudent and Minijob drops every other kind
- in your places

`triage_jobs` then reads up to 10 ads in full. It checks the German each ad asks for against your limit, the ad's language, the hours and student status. It also opens each candidate's application form and lists its questions. Every listing comes back with a verdict and a reason, so the agent can report all of them, dropped ones included. Outside Germany, `search_jobs` covers LinkedIn in that country.

`edit_cv` can change everything the editor can (template, fonts, colours, spacing, placement, order, items). `fit_cv_to_page` tries font sizes, spacing and column widths on the real print page and keeps the fullest single page. If spacing alone can't fit the page, it moves a section into the column that has room. On a tailored CV it then hides the content least relevant to the posting and lists what it hid. It never hides a role, a degree, the languages or the summary, and every role keeps its best bullet.

Agents don't have to remember the page fit. Whenever `save_tailored_cv`, `edit_cv` or `save_cv_translation` leave a page that isn't full or runs over, they run the fit themselves. `check_draft` also checks the card, not just the documents: the send language, and the real application form when the posting is on a job board. It lists what a finished draft usually also has: form answers, an AI check, a fit score and the posting date.

The tools also check the writing rules as they save:

- a letter outside 220–320 words, or not written in the language it is saved under
- form answers with semicolons or colons, or that run long
- a card for a posting first published more than 7 days earlier
- documents in the wrong language: German postings get German documents (plus English when the profile asks for it), English postings English only

`check_draft` holds only the languages a card is sent in to the one-full-page rule. The English source of a CV sent in German is still measured, but doesn't block the draft.

The App's AI tools let the app write instead of the agent. They run on the account's own key when it has one (otherwise the site's AI) and keep the rules of the AI buttons: the CV fitted on one page, with its layout in the answer, and the letter written again when it breaks a rule. Agents never see the keys.

Every CV follows the same common-sense rules (adapt it to the posting, only facts from your CV and knowledge base, titles and dates as stated, one full page). Add your own under "My rules for CVs and letters" in the job search profile.

## Tests

```bash
npm test
npm run typecheck
```

## Security

See [SECURITY.md](SECURITY.md) for what is in place and how to report a problem.

## License

[MIT](LICENSE)

The sakura theme's petals and cherry branch are cut from two transparent PNGs in design/sakura (the branch is "cherry blossoms png 4" by augt30 on DeviantArt); they are not covered by the MIT license, so check their own terms before reusing them.

Country flags are drawn with the Twemoji Country Flags font from [country-flag-emoji-polyfill](https://github.com/talkjs/country-flag-emoji-polyfill), flag art by [Twemoji](https://github.com/twitter/twemoji) (Twitter, Inc and other contributors), [CC-BY 4.0](https://creativecommons.org/licenses/by/4.0/).

Named after Ludovico Sforza, who in 1482 received Leonardo da Vinci's letter of application, often called the first résumé.
