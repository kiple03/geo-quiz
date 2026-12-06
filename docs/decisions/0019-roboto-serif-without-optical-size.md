# 0019. Roboto Serif without its optical-size axis

- **Status:** Accepted. Supersedes one line of [ADR 0018](0018-design-system-atlas-page.md)
  (Type: "Roboto Serif needs its width, optical size and italic axes").
- **Date:** 2026-12-06

## Context

[ADR 0018](0018-design-system-atlas-page.md) chose Roboto Serif for the lettering (names,
titles, the asked country, in wide spaced capitals) and its italic for notes and hints,
and asked for its width, optical-size and italic axes. When it was built (issue #42),
the Fontsource files showed what the optical-size axis costs, for the Latin subset,
upright and italic:

| Fontsource CSS                     | Axes                        | Download |
| ---------------------------------- | --------------------------- | -------- |
| `wdth.css` + `wdth-italic.css`     | weight, width               | ~322 KB  |
| `standard.css` + `standard-italic` | weight, width, optical size | ~817 KB  |

Archivo, the text face, is ~192 KB. The client downloads everything it shows, and
[ADR 0001](0001-static-data-first.md) asks to watch its size.

## Decision

Load Roboto Serif with its **weight and width axes and its italic only**
(`@fontsource-variable/roboto-serif/wdth.css` and `wdth-italic.css`), without the
optical-size axis. The type is otherwise as ADR 0018 says.

Optical size would mostly change how the letters are drawn at very small or very large
sizes. Our lettering is set large, in wide capitals, and the italic notes at about body
size, where the font's default design works. That small a difference doesn't justify
2.5 times the download.

## Consequences

- About 0.5 MB less on the first visit (latin-ext and other subsets load only when a
  name needs them).
- Very large titles (the home page's title card) are drawn with the text-size design:
  slightly heavier hairlines than an optical-size font would give. If a later page
  needs it, `standard.css` can be swapped in with no other change.
