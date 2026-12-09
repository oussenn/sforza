// npm run deploy:staging: tests, then builds for the staging environment of wrangler.jsonc and deploys it, so the
// staging Worker (its own database and address, see "env" in wrangler.jsonc) runs the code of this folder as it is,
// any branch. The live site is untouched. The Cloudflare Vite plugin picks the environment at build time from
// CLOUDFLARE_ENV, and wrangler deploy then uploads that build.
import { spawnSync } from 'node:child_process'

const run = (command, env = process.env) => {
  const { status } = spawnSync(command, { stdio: 'inherit', shell: true, env })
  if (status !== 0) process.exit(status ?? 1)
}

if (!process.argv.includes('--skip-tests')) run('npm test')
run('npm run build', { ...process.env, CLOUDFLARE_ENV: 'staging' })
run('npx wrangler deploy')
// The next plain build is for production again; say so in case someone runs a bare `wrangler deploy` after this.
console.log('\nStaging deployed. dist/ now holds the staging build: production deploys with npm run deploy (it rebuilds).')
