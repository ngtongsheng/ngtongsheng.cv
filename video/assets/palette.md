# Validated palette

One dark surface (D90). Tokens live in `kit.css`; change them there and here together,
and re-run the validator before shipping a change.

```bash
node <dataviz skill>/scripts/validate_palette.js "#4a8fd6,#d9773a" --mode dark --surface "#12141b"
```

Result (2026-12-06): all checks pass. Lightness band and chroma floor pass; worst
adjacent pair ΔE 22.0 under protanopia (tritan 28.3), normal vision ΔE 26.8; both
marks >= 3:1 against the surface.

| Slot         | Hex                               | Use                                                                                       |
| ------------ | --------------------------------- | ----------------------------------------------------------------------------------------- |
| surface      | `#12141b`                         | the one background every scene sits on                                                    |
| panel / line | `#1c1f29` at 84% / `#2a2e3a`      | box fill (the stage shows through, look.md) / hairline border and grid                    |
| 1            | `#4a8fd6`                         | the subject of the story (marks, rules, bullets)                                          |
| 2            | `#d9773a`                         | the alternative compared against it                                                       |
| de-emphasis  | `#4b5160`                         | non-subject marks; a tone, not a third slot                                               |
| ink          | `#f3efe6` / `#b9b4a8` / `#8c887e` | primary / secondary / muted text (16.0 / 8.9 / 5.2 :1)                                    |
| text accents | `#9cc3f0` / `#f0b48a`             | light steps of slots 1 / 2; kickers and headline spans only, never marks (10.1 / 10.2 :1) |
