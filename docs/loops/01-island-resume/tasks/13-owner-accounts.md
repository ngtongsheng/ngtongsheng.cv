---
model: sonnet
effort: low
why: Owner-only logins and keys; the executor parks this and wires up values once provided
depends: [01]
---
# 13 Owner: accounts, keys, address, music, LinkedIn link
## Goal
Everything only the owner can create exists, and the executor can connect it.
## Steps for the owner
1. Neon: create a free project in Singapore. Provide the owner connection string; the executor creates the restricted runtime role.
2. Cloudflare Turnstile: create a widget for `ngtongsheng.vercel.app`. Provide the site key and secret key.
3. DeepSeek: create an API key. Keep only a small balance on the account, as a second limit on spending.
4. Vercel: import `ngtongsheng/tong-sheng-resume` on the Hobby plan and move the `ngtongsheng.vercel.app` address from the old project to it.
5. Add the values as Vercel environment variables, marked Sensitive, or hand them over in a secure way. Do not paste secrets into chat.
6. Provide a royalty-free lo-fi track as `public/music/lofi.mp3`, and confirm its licence allows use on a website.
7. Provide the LinkedIn profile link for `linkedIn` in `src/config/site.ts`.
## Acceptance
`pnpm db:migrate` succeeds against Neon. A preview deployment answers a real question through the bot check. LinkedIn button and music button appear.
## Out of scope
Launch approval (task 14).
