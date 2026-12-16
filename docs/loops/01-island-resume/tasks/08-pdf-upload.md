---
model: opus
effort: medium
why: Parsing untrusted files is the riskiest input on the site
depends: [07]
---
# 08 PDF job-post upload
## Goal
Public-site visitors can upload a PDF job post, handled safely.
## Context
Implement "PDF upload" in `docs/loops/01-island-resume/assets/security-design.md`. Read the installed `unpdf` docs and confirm eval can be disabled.
No upload control on company links. The server rejects uploads for company conversations regardless of the UI.
## Files to touch
`src/server/job-post-file.ts`, `src/server/job-post-file.test.ts`, `src/app/api/job-post/route.ts`, `src/conversation/job-post-upload.tsx`,
`src/conversation/conversation.tsx`
## Steps
1. Enforce size, header, page count, time limit and text cap, and count against the visitor's PDF limit.
2. Pass extracted text into the same flow as a pasted job post, through input cleaning.
3. Small upload control beside the input, with plain error messages. It reads as an icon, not added page text.
## Acceptance
`pnpm check`, `pnpm typecheck`, `pnpm test`, `pnpm build` exit 0. Tests with generated fixtures prove: over 2 MB refused before parsing; non-PDF content with a `.pdf` name refused;
over 5 pages refused; text capped at 12,000 characters; a corrupt PDF gives a plain error; a sixth upload that day is refused; a company conversation is refused.
## Out of scope
Scanned-image OCR.
