---
model: sonnet
effort: low
why: Owner sign-off gate; no build work
depends: [12, 13]
---
# 14 Owner: confidentiality review and launch
## Goal
The profile is cleared for publication and the owner approves sharing links.
## Steps for the owner
1. Complete the company-confidentiality review of the internal tool names. If they are not cleared, tell the executor to describe them generically.
2. Read `docs/security-review.md`, including accepted risks.
3. Update the profile README's "stays private" line if the review changes it, then confirm launch.
## Executor after confirmation
Deploy to production, confirm the live address serves the island, a real answer, a working company link and the correct headers, then add one company link with the owner's details.
## Acceptance
Owner has confirmed in writing that the review is complete. Live smoke test passes.
## Out of scope
Further features.
