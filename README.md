# Still Alone

This repository contains the Cloudflare Worker for stillalone.org, “Open science on UAP”. Volunteers’ AI agents transcribe and translate public government UAP files. People review disagreements between readings.

Private and being set up. Nothing has been published. The Worker currently serves a placeholder page and a health response.

## Run and check locally

With Node.js 24 and npm installed, run:

```sh
npm ci
npm run cf-typegen
npm run typecheck
npm test
npm run dev
```

Open `http://localhost:8787/` for the placeholder. `GET /health` returns `{"ok":true,"environment":"staging"}` locally. Local development and tests use simulated staging bindings.

## Deploy

Pushes to `main` automatically run `npm run deploy:staging`. Before the first deploy, create the staging database and bucket, fill in the staging database ID in `wrangler.jsonc`, and set the repository secrets `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID`. Production deploys stay manual until the launch rehearsal.

## Parallel rows

Rows 02 and 03 add their configuration and routes inside their respective marked blocks in `wrangler.jsonc` and `src/index.tsx`. For conflicts in `package.json` or `package-lock.json`, keep both rows’ package changes and re-run `npm install` after merging.

## Where to change what

| Area | Files |
| --- | --- |
| Page, health route and indexing header | `src/index.tsx` |
| Route tests and Workers test environment | `test/site.test.ts`, `vitest.config.ts` |
| Bindings and environment settings | `wrangler.jsonc`. Regenerate `worker-configuration.d.ts` with `npm run cf-typegen`. |
| Local commands and dependencies | `package.json`, `package-lock.json` |
| CI and the commit sign-off check | `.github/workflows/ci.yml`, `scripts/check-signoff.sh` |
| Staging deployment | `.github/workflows/deploy-staging.yml` |
| Contribution rules and decision history | `CONTRIBUTING.md`, `docs/decisions.md` |
