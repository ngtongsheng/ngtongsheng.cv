# ngtongsheng.cv

Island Resume: an interactive 3D resume for Tong Sheng Ng. Visitors talk to an AI guide that answers only from his profile.

## Visitor data

Visitor chats, CV downloads and company pages live in the database, never in this repo. Chat exports, company JSON
files, `.env*` (except `.env.example`) and job-application files are gitignored. `pnpm check` also runs
`scripts/check-public-clean.ts`, which fails when tracked files hold flagged paths or terms.

## Run locally

```sh
mise install
pnpm install
cp .env.example .env.local   # test Turnstile keys are prefilled; replace the other placeholders
pnpm dev
```

A blog post with `draft: true` in `src/app/blog/page.tsx` shows under `pnpm dev` only; delete the flag to publish it.

## Company pages

`pnpm company:add <file.json>` adds a tailored page and prints its link, `{SITE_URL}/{company}/{role}-{code}`.
The `company:*` commands read `.env.production` and require `MIGRATION_DATABASE_URL` (owner role, your machine only)
and `SITE_URL`. The file:

```json
{
  "company": "Acme Pte Ltd",
  "role": "Senior Platform Engineer",
  "jobDescription": "The full job post text, up to 12,000 characters.",
  "context": "What the company cares about, up to 2,000 characters. Optional text, may be empty."
}
```

The link tailors the welcome, the cafe sign and the answers, and hides the PDF upload. `context` goes into the model
prompt, which can be extracted: write nothing in it that cannot be public.

`pnpm company:list` prints every page with its status and link. `pnpm company:off <link>` switches one off; the link then
shows the public page, and its company and role title stay taken.
`pnpm company:cvs <link>` prints the page's CV downloads from the last 90 days, newest first, each with its chat.

## Checks

`pnpm check` (Biome plus the public-repo guard), `pnpm typecheck`, `pnpm test`, `pnpm build`. CI runs the same on pull
requests and main. CI uses dummy env values, see `.github/workflows/ci.yml`.

See `AGENTS.md` for the stack and rules. Build plans live in the maintainer's private hub.

## License

MIT, see `LICENSE`.
