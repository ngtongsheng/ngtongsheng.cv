---
model: sonnet
effort: high
why: Security headers must fit Next 16, Turnstile and WebGL without breaking them
depends: [08, 09]
---
# 10 Security headers and hardening
## Goal
Platform protections from the design are all in place and proven.
## Context
Implement "Platform" and the origin and body-size rules in `docs/loops/01-island-resume/assets/security-design.md`. Read the Next 16 docs in `node_modules/next/dist/docs/` for proxy and nonce use. Confirm the island's shaders and any blob workers work under the policy.
## Files to touch
`src/proxy.ts`, `src/proxy.test.ts`, `next.config.ts`, `src/server/request-guard.ts`, `src/server/request-guard.test.ts`, `src/app/layout.tsx`
## Steps
1. Add nonce-based CSP and the other headers on every response; apply noindex and no-referrer on company pages.
2. Shared request guard for origin, content type and body size on every API route.
3. Turn off production source maps and the `x-powered-by` header. Confirm no debug or admin routes exist.
4. Run `pnpm audit --prod`; fix high and critical findings or log them in `docs/debt.md`.
## Acceptance
`pnpm check`, `pnpm typecheck`, `pnpm test`, `pnpm build` exit 0. Against `pnpm start`, `curl -sI` shows every required header. A cross-origin POST and an oversized body are refused. In a browser, the island, Turnstile and conversation work with no CSP console errors.
## Out of scope
Attack run (task 12).
