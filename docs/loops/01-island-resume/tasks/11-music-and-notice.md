---
model: haiku
effort: low
why: Small, fully specified UI additions
depends: [04]
---
# 11 Music button and saved-chat notice
## Goal
Optional lo-fi music and the one-line saved-conversation notice.
## Context
Music is off until clicked. Track path `public/music/lofi.mp3`, set by `musicTrack` in `src/config/site.ts`; while that value is empty the button does not render. The owner provides the file in task 13.
Notice, small, directly under the input: "Conversations are saved for 90 days and handled by an AI provider."
## Files to touch
`src/identity/music-button.tsx`, `src/identity/identity-marks.tsx`, `src/config/site.ts`, `src/conversation/conversation.tsx`, `src/app/globals.css`
## Steps
1. Small white round button with a record icon, next to the LinkedIn button. Loops at gentle volume; a second click stops it.
2. Add the notice with the theme's muted colour, readable over the island.
## Acceptance
`pnpm check`, `pnpm typecheck`, `pnpm build` exit 0. Button is absent while `musicTrack` is empty. Notice shows at desktop and 400px widths.
## Out of scope
Sourcing the track.
