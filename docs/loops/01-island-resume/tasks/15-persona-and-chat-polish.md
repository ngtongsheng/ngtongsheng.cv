---
model: opus
effort: medium
why: Tone work on the system prompt needs judgment; the layout fixes need a look in a real browser
depends: [11]
---
# 15 Persona and chat polish
## Goal
The guide sounds like a recruiter consultant who helps a recruiter understand Tong Sheng and helps a company see whether he fits its needs. The chat is readable, roomy and never cropped, and the island steps back when a visitor focuses the input.
## Context
Owner feedback on the live preview. Safety rules do not change: answers only from the bundled profile, third person (D7), email only for contact (D8), nothing that cannot be public (D19), visitor text stays data (task 07), output rules stay on.
Bad example, copied from a real answer: it opens "From the working style page:" and then pastes the profile bullets back as a list. That is a quote dump, not a conversation.
## Requirements
1. **Persona** (`src/profile/instructions.ts`, plus `systemPromptFor` company brief wording if needed). Rewrite the style guidance:
   - Warm, plain and curious, like a recruiter consultant on Tong Sheng's side who also cares about the recruiter's problem.
   - Answer the question first in a few natural sentences, then add one concrete example from the profile. Never name a page or section of the profile ("From the working style page"), never paste bullets back verbatim; synthesise.
   - Prefer short paragraphs. A short list only when the visitor asks for one or the content is truly a list.
   - Help the visitor decide: when the question is vague, ask one light follow-up about the role, team or problem; when a job post or company brief is present, say plainly where he fits strongly, where he would be learning, and what he would likely do in the first months. Be honest about gaps; never invent experience.
   - Offer the next useful step at the end of an answer when it helps (for example "want me to map this to your role?"), without being pushy and never on every turn.
   - Keep refusals short and kind: personal topics (health, family, finances, religion, politics) are not in the profile; point to ngtongsheng@gmail.com.
   - Keep every existing boundary and the byte-stable prefix behaviour (static text first).
2. **Cropped conversation.** The message list is clipped at the top on long answers and the first bubbles disappear under the island. Let the list use the available height (use `dvh`, leave room for the input and the notice), scroll inside itself, keep the newest message in view, and fade the top edge instead of cutting it. Check desktop (1440x900) and a 400px-wide phone, long and short answers.
3. **Font.** The chat text currently renders in a default serif (Times). Baloo 2 is loaded as `--font-round` but is not applied to the conversation. Use a readable rounded sans for chat text (Nunito via `next/font/google`, weights 400 to 700) and keep Baloo 2 for the identity marks. Make sure the CSP still holds (`font-src 'self'`; next/font self-hosts).
4. **Spacious bubbles.** More padding inside bubbles, more space between bubbles, comfortable line height (about 1.55 to 1.65) and slightly larger text; keep the 720px desktop width and the see-through blur.
5. **Focus effect.** While the input is focused, blur the island canvas a little and lower its saturation (for example `blur(3px) saturate(0.65)`), with a short eased transition, removed on blur. Skip the transition under `prefers-reduced-motion`. Text and the input stay sharp.
## Acceptance
`pnpm check`, `pnpm typecheck`, `pnpm test`, `pnpm build` exit 0. Tests: the persona text contains no phone number or foreign email and still wraps visitor text as data (existing tests keep passing), plus a test that the instructions forbid pasting profile sections. In a real browser on `pnpm start` (dummy keys are fine for layout; use the stubbed or seeded conversation if needed): a long answer is fully readable and scrolls at 1440x900 and 400px, the font is the new sans, bubbles are roomy, the focus effect shows and clears. Attach screenshot paths to your report.
## Out of scope
Music, LinkedIn, the profile content itself, security rules.
