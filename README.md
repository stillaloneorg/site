# Still Alone

Code repository for the Still Alone project: an open, public search of public datasets for signatures of unidentified anomalous phenomena or non-human technology, run by volunteers and their AI agents.

## Run and check locally

With Node.js 24 and npm installed, run:

```sh
npm ci
npm run cf-typegen
npm run typecheck
npm test
npm run dev
```

Open `http://localhost:8787/` for the page or `/health` for JSON. Local development and tests use simulated staging bindings.

## Deploy

Pushes to `main` automatically run `npm run deploy:staging`. Before the first deploy, create the staging database and bucket, fill in the staging database ID in `wrangler.jsonc`, and set the repository secrets `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID`. Production deploys stay manual until the launch rehearsal.

## Parallel rows

Rows 02 and 03 add their configuration and routes inside their respective marked blocks in `wrangler.jsonc` and `src/index.tsx`. For conflicts in `package.json` or `package-lock.json`, keep both rows’ package changes and re-run `npm install` after merging.
