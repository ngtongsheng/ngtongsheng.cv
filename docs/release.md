# Release

## Commands
Run them in this order, on `dev`. Stop at the first one that fails. The live site is what `main` holds.

1. Version: set it in `package.json`, commit and push to `dev`.
2. Checks: `bash scripts/check.sh` and `bash scripts/audit.sh`.
3. Smoke test: `VERCEL_ENV=production pnpm build`, then `VERCEL_ENV=production pnpm start`. `/`, `/blog`, every listed post
   and `/robots.txt` answer 200; `/scene-preview` and draft posts answer 404. `pnpm scene:shot http://localhost:3000 <out.jpg>`
   reports no errors.
4. Manual list below, when the change touches one of its checks.
5. New files in `db/migrations/` since the last release (`git diff --name-only origin/main HEAD -- db/migrations`): the
   owner runs `pnpm migrate` first, it needs the production login.
6. Merge, with `<sha>` the checked commit of `dev`:

   ```sh
   git fetch origin
   git switch --detach origin/main
   git merge --no-ff <sha>
   git diff --quiet <sha> HEAD
   git push origin HEAD:main
   ```

   **The push deploys the live site.** `--no-ff` gives `main` a commit of its own: Vercel can reuse a deployment of the
   same commit, and that would be the preview of `dev`.
7. Wait for the `Vercel` status of that commit (`gh api "repos/{owner}/{repo}/commits/<release commit>/status"`), then look
   at the live site: <https://ngtongsheng.cv>.
8. Tag it and push the tag: `git tag -a v1.2.3 -m "v1.2.3" <release commit>`, then `git push origin v1.2.3`.

A pushed tag is never moved or reused; a fix gets the next patch version.

### Way back
It takes back code only, not database migrations.

1. `git fetch origin`, `git switch --detach origin/main`, `git revert -m 1 <release commit>`.
2. `bash scripts/check.sh`, then `git push origin HEAD:main`.
3. Before the next release: merge `main` into `dev`, then revert the revert there. Merging `dev` again without that brings
   nothing back.

Quicker, owner only: Instant Rollback in the Vercel dashboard. After it, pushes go live again only once a deployment is
promoted by hand.

## Manual list
At most 10 checks that need ears, eyes or hardware; everything else belongs in `scripts/check.sh`. A person does
them. A release waits for a check only when the change since the last release touches its files; say which were skipped.

| # | Do | Expect | Files |
|---|---|---|---|
| 1 | Ask one real question in the chat (the bot check stops agents) | An answer from the profile | `src/conversation/`, `src/server/`, `src/profile/`, `src/app/api/session/`, `src/app/api/conversation/` |
| 2 | Download the CV | A PDF that opens | `src/cv/`, `src/app/api/cv/` |
| 3 | Upload a job post PDF | An answer about that job | `src/conversation/job-post-upload.tsx`, `src/app/api/job-post/`, `src/server/job-post-*` |
| 4 | Open a private company page | Its welcome, cafe sign and answers | `src/app/[company]/`, `src/app/api/company-logo/`, `src/server/company-*` |
| 5 | Press the music button | Music starts and stops | `src/identity/`, `public/music/` |
| 6 | Turn and zoom the island on a real phone; press Play on a computer or tablet | Smooth; the phone has no Play, the scooter drives on the other | `src/scene/`, `public/scene/` |
| 7 | Open the site in Safari | Page, island and chat work | `src/app/`, `src/conversation/`, `src/scene/` |
| 8 | Play the figure in the agentic setup post, with sound | Voice, captions and picture run together; the still figure returns | `src/blog-figure/`, `public/blog/figure/` |
