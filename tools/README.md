# Advent calendar 2026: adding days

The answers live in a private `days.mjs` that is **never committed** (this repo is public).
`tools/build.mjs` turns it into `days.js`, which only holds salted hashes of the answers and
encrypted rewards, so viewing the page source gives nothing away.

```
node tools/build.mjs path/to/private/days.mjs days.js
```

Then commit and push `days.js`. The format for each day is documented at the top of `days.mjs`.

- Doors unlock at midnight Sydney time on their date. A door with no content shows
  "isn't wrapped yet", so push each day before midnight on its date.
- Do not change `phrase`, `seed` or `secret` once she has solved a door, or her saved letters
  stop matching the board.
- Test with `?preview=<previewKey>` (all doors unlocked, separate progress) or
  `?preview=<previewKey>&date=2026-12-10` to see the calendar as it will look on that date.
- Last year's calendar is at `/2025/`. It reuses the original files in `css/`, `js/` and `assets/`
  through `<base href="/">`, so leave those where they are.
