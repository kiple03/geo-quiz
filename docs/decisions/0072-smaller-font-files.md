# 0072. Font files with only the weights and widths the pages use

- **Status:** Accepted. Supersedes in part [ADR 0019](0019-roboto-serif-without-optical-size.md) (the
  letters come from the packages' CSS); its choice of axes still holds.
- **Date:** 2026-12-27

## Context

The letters were the heaviest part of a first visit: 403 KB, against 233 KB of JavaScript. The three
variable fonts (Archivo, Roboto Serif and its italic) hold every weight from 100 to 900 and widths down to 50 %.
The pages use weights from 400 up, nothing narrower than normal, and the italic at its normal width only.

## Decision

Keep our own, smaller files in `frontend/src/fonts/`, made from the Fontsource packages' files:

| Font                | Weights | Widths    | Latin file  |
| ------------------- | ------- | --------- | ----------- |
| Archivo             | 400–900 | 100–125 % | 88 → 59 KB  |
| Roboto Serif        | 400–900 | 100–150 % | 147 → 77 KB |
| Roboto Serif italic | 400–900 | 100 %     | 168 → 53 KB |

- `trim.py` makes them with fontTools, by hand, not in the build: the files are committed, with their licences (the
  SIL Open Font License allows changed versions). No letters are taken out.
- `fonts.css` has the `@font-face` rules. "latin-ext" is trimmed too; Vietnamese and Cyrillic, which
  hardly ever load, are the packages' own files.
- `fonts.test.ts` fails if a stylesheet or a canvas asks for a weight or width that was cut, as the
  browser would silently use the nearest one.

Not chosen: one file per weight (the pages use eight weights and several widths, so more to load), and
trimming during the build (Python or a large package in every build, for files that never change).

## Consequences

- 213 KB less on every first visit. On a slow connection (1.6 Mbit/s) the home page's games and Find the
  country come about one second sooner.
- A new version of a font package changes nothing until `trim.py` is run again.
- A lighter or narrower style, or a wide italic, needs wider ranges in `trim.py` and `fonts.css` first. The
  test can't see an italic that inherits a wide setting from its parent: such an element needs
  `font-stretch: 100%` anyway, as `.note` has.
