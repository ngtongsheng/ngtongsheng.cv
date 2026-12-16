---
model: sonnet
effort: high
why: Main interface over the 3D scene; streaming and state wiring
depends: [03]
---
# 04 Conversation over the island
## Goal
The conversation, identity marks and welcome messages, matching the approved preview.
## Context
Visual reference: `docs/loops/01-island-resume/assets/floating-road.html`, the `.golden` and `.identity` styles and markup.
No heading and no word "chatbot" anywhere, including the page title and metadata; title is "Tong Sheng Ng".
Bubbles: cream at about 62% opacity, coral at about 68%, with background blur. Conversation width 720px on desktop, full width
minus 16px gutters on phones. Font Baloo 2 through `next/font`.
Identity: TS logo paths as in the asset, top left. "Staff Engineer & Automation Specialist" bottom left. Round LinkedIn button
bottom right, its URL from `src/config/site.ts`; hide the button while that value is empty.
Public welcome (fixed text, no model call):
"Hi, I'm the AI guide to Tong Sheng's work. Ask me anything about what he's built and how he works, or paste a job post and I'll tell you honestly how well he fits."
Company welcome, for `/{company}/{role}-{code}`:
"Hi {company} team, I'm the AI guide to Tong Sheng's work. I already know about your {role} role, so ask me how he fits, or anything else about him."
## Files to touch
`src/conversation/conversation.tsx`, `src/conversation/message-text.tsx`, `src/conversation/welcome.ts`,
`src/conversation/welcome.test.ts`, `src/identity/identity-marks.tsx`, `src/config/site.ts`, `src/app/page.tsx`, `src/app/globals.css`
## Steps
1. Build the message list, input and streaming display against a stubbed local answer; task 05 connects the real one.
   The latest messages stay visible and the list scrolls within itself without covering the whole island.
2. Render model text with react-markdown: raw HTML off, images removed, links only to `mailto:ngtongsheng@gmail.com`.
3. Call the island's `setAnswering` while streaming.
4. Accessible: labelled input, visible focus, live region for answers, works at 400px wide with no sideways scroll.
## Acceptance
`pnpm check`, `pnpm typecheck`, `pnpm test`, `pnpm build` exit 0. Tests prove both welcomes render correctly, and that message rendering
drops raw HTML, images and non-allowlisted links. In a browser, the page matches the preview at desktop and 400px widths.
## Out of scope
Real answers, sessions, upload.
