# 0018. Design system: an atlas page

- **Status:** Accepted. Roboto Serif is loaded without its optical-size axis
  ([ADR 0019](0019-roboto-serif-without-optical-size.md)).
- **Date:** 2026-12-06

## Context

Phases 1 to 4 built the game, the accounts and the scores with a plain, tidy look: blue
water, cream land, Archivo, a magenta accent (`index.css`). It works, but looks like
many other apps. Before hosting, a design stage (issue #40) set out to give Geo Quiz a
look of its own, in small steps with the user, previewed as working pages (claude.ai
artifacts, private to the owner) before any app code:

- Home page and atlas mood: https://claude.ai/artifact/SFYbnd9U1PeHoPhcPRs34D
- Quiz page ("alive" touches): https://claude.ai/artifact/AZ7Z4XkmWQPa2YrFUqeFDR
- Start screens: https://claude.ai/artifact/PcpRP7m4bYPAzwwKdGDR4p
- Capital and flag questions: https://claude.ai/artifact/NqsHLPPpJ9xW8QCy6PwXz6
- Results screen: https://claude.ai/artifact/JPmvbte8zYRQ7XfBnRYpdW
- Score tables: https://claude.ai/artifact/8chbKWF8kymMQn1chG2Duu
- My scores for many games: https://claude.ai/artifact/KzuQrPE7wcjRb6xDop3i5L
- Account screens and header: https://claude.ai/artifact/6viEvubMFcViwgxtQ4NGFo
- Page ideas, a motif per page: https://claude.ai/artifact/9X7c5VkqzdWMkmKaA1Jc22
- Type specimen: https://claude.ai/artifact/AoC1Qys4VRQJdXSQMwpsUC

What the user asked for along the way:

- **Distinctive, not generic.** No look that could be any app; no blue start button.
- **Alive.** Things react to the player: pins drop, borders ink in, maps glide, tables
  draw in. And pages should not all feel the same.
- **About countries, not seas.** An earlier "sea chart" mood read as a detective's case
  file; the game is about land.
- **Time matters as much as score.** Many players will get 10 of 10; then the time
  decides, as on the leaderboards ([ADR 0014](0014-leaderboards.md)).
- **Room to grow:** many more game modes, answer methods, regions, and later medals and
  progress rewards.

Constraints that stay: the static data and its size budget ([ADR 0001](0001-static-data-first.md)),
the map with d3-geo and d3-zoom ([ADRs 0002](0002-map-click-core-mode.md) and
[0004](0004-map-zoom-and-markers.md)), keyboard and screen-reader play
([ADR 0005](0005-map-keyboard-and-screen-reader-play.md)), the modular frontend
([ADR 0003](0003-frontend-structure.md)), and the game never needing the API.

## Decision

### The idea: every page is an atlas page

The app looks like a page of a printed atlas: buff paper as the ground, land tinted like
countries on a political map, sepia ink, a survey red, a little blue-grey water. Names
are lettered in wide spaced capitals, notes in italic as on seas and rivers. Borders,
rules and frames come from maps: dash-dot borders, double rules, degree bars, graduated
frames, contour lines, spot heights, a lettered grid.

### Colour

Tokens in `index.css` (CSS custom properties with `light-dark()`, as today), replacing
today's colours:

| Token   | Day                                     | Night                                   | Used for                                             |
| ------- | --------------------------------------- | --------------------------------------- | ---------------------------------------------------- |
| `paper` | `#ebe1c8`                               | `#2b271e`                               | the ground of every page                             |
| `ink`   | `#2e2218`                               | `#ece2cc`                               | text, frames, solid buttons                          |
| `muted` | `#5c5446`                               | `#b3a98f`                               | secondary text, column heads                         |
| `line`  | `#a28b62`                               | `#6f6247`                               | decoration only: contours, leaders, graticules       |
| `red`   | `#a3301c`                               | `#e48a74`                               | survey red: wrong answers, errors, focus, the start  |
| `ok`    | `#4f6b33`                               | `#a7c987`                               | right answers (text, ✓)                              |
| `found` | `#bccd95`                               |                                         | a found country's fill                               |
| `you`   | `#dfbd4c`                               | `#b3913a`                               | ochre: the player's own row, best and mark           |
| `water` | `#c6d2cf`                               |                                         | water on maps                                        |
| tints   | `#e3b9a6` `#e4cd8c` `#bccd95` `#c9b8d6` | `#6f4a3e` `#6e5f33` `#4d5a36` `#574a62` | rose, ochre, sage, lilac: game tiles, islands, peaks |

Night values left out are taken from the previews when the theme is built. Night follows
the device's colour-scheme preference, as today.

- **Colours have one meaning each.** Green only for right, red only for wrong (and for
  errors, the focus ring and the start button's frame), ochre only for "you" (your row,
  your best, your mark), never red for the player. Neighbouring tiles never share a tint.
- **Colour is never the only sign.** Right gets ✓ and green hatching; wrong gets ✗, red
  hatching and a strike-through line.
- **Contrast.** Text colours reach 4.5:1 on paper in both themes (`ok` is the closest:
  4.6:1 by day). `line` (2.5:1) is never used for text or as the only edge of a control.

### Type

Chosen with fontpool from four pairings ("classic atlas"):

- **Roboto Serif** for lettering: country names, titles, headings, the asked country, in
  wide spaced capitals (width about 135, weight 700), as in old printed atlases. Its own
  italic for notes, hints, captions and water names.
- **Archivo** (kept) for running text, forms, tables, and the big figures: score and time
  at width 125, weight 850, tabular digits so times line up.
- Both variable, OFL, self-hosted from Fontsource npm packages (as Archivo is today).
  Roboto Serif needs its width, optical size and italic axes, not only weight.

### Texture and ornament

- **Paper grain** (an SVG `feTurbulence` noise, multiplied by day, screened by night) and
  **hatching** on every page.
- **Contour paper** on the pages outside the game (home, My scores, leaderboards,
  account screens, not found): contour lines with spot heights and
  a lettered grid in the margin, with terrain of its own per page, so pages look related
  but never the same. Made in the browser from seeded noise and d3-contour; behind the
  content and hidden from screen readers.
- **Game pages keep their background calm** (start screens, rounds, results): a
  large faint orthographic globe
  (graticule and outline only) in the corner of the round card, the same for every
  region and zoom. No contour lines there. A graticule matched to the map was rejected.
- **Frames:** the map's border is degree bars (even black-and-white bars, decorative);
  cards have a double frame; headings have a double rule.
- **Flags** stay the original files, with no filter.

### Motion

- **Every animation can be turned off** in a setting; by default it follows the
  device's reduced-motion preference. Off means the end state shows at once (the round's
  map complete, the inset map on the country, the highlighter drawn).
- What moves: borders inking in, the pin drop, the distance line, the inset map's glide,
  the round replaying on the results map, the highlighter drawing in, the contour paper
  drawing in, the page motifs below, the folding menu.
- **Animations never cost the player time or focus.** They run beside the game, never
  delay an answer or the next question, never take focus (results' "Play again" gets
  it at once).

### Components

- **Buttons.** The **map-frame button** (red outline with graduated ticks all round,
  red wide capitals, no tilt) only for starting a round and "Play again". Forms: a solid
  ink button in wide capitals. Removing and deleting: a red outline button.
- **Focus ring:** 2px survey red; on table rows inside the row on all four sides.
- **Chips** (region, game, answer method): outlined, solid ink when chosen.
- **Scale bar:** the round's progress (ten segments: green right, red-hatched wrong, the
  current one outlined; "Question N of 10" stays for screen readers), and under new
  password fields (a segment per character up to the minimum, solid green once long
  enough).
- **Tables: gazetteer index.** No rule under each row; dotted leaders run from the name
  to the figures; a double rule above the heads, a single one under them. Fixed column
  widths (`table-layout: fixed`, a `colgroup`), figures right-aligned in tabular digits,
  long names cut with "…", narrower widths and the date column hidden on phones. Time is
  bold, in tenths; under each perfect round but the first, how far behind it is
  ("+1.4 s"). The player's row gets a hand-drawn ochre highlighter (Rough.js), drawn in.
- **Forms: the ruled card.** A small card with a double frame; each field written on a
  rule that turns survey red while typing and dashed red when wrong; hints in italic;
  one full-width button. Pages with several forms (the account page) have no card.
- **Header: menu under your name.** "Geo Quiz" with a small globe mark, then Leaderboard
  and the player's name with their mark; the name opens a menu (My scores, Account, Log
  out) that unfolds like a folded map. Escape closes it and focus goes back to the
  name. Logged out: Leaderboard, Log in, an outlined Register. The current page is
  underlined. On the home page the title card carries the name, so the header shows only
  the links. The menu leaves room for more (settings, medals).
- **Inset map** (capital and flag questions): the round's region in a degree-bar frame
  beside the question, filling the column's height (under it at 4:3 below 760px). After
  an answer it glides (0.8 s) to the country, green or red-hatched, with the capital
  marked in capital games and a ring round countries too small to see; it glides back
  for the next question. Before the answer it shows only the region, never the answer.
  **Built once per size:** answers and questions only change classes and the zoom
  transform, and space is reserved so heights don't change while answering (a redraw
  would kill the glide). It zooms to a country's largest part, not the box round all its
  parts (France's overseas parts put that box in the Atlantic).

### Screens

- **Home:** one big title card, then the region choice, then the games in groups ("Map
  modes", "Capitals and flags"; new kinds of games get new groups). Tiles are tinted like
  countries with dash-dot borders: name, picture and best score only, the whole tile
  clickable. Reverse pairs share a tile.
- **Start screen per game** (description and choices moved off the home page):
  "sheet and globe" for the map and capital games (one column of choices, the corner
  globe turning to the chosen region, tinting its countries or marking its capitals);
  "specimen" for flags (a sample of the first question beside the choices). Rows:
  Question (two-way games only), Answer by, Region; then the best score for exactly
  these settings and the start button.
- **Answer method is a round setting, not a mode:** clicking the map or typing the name;
  picking from four or typing. Each method has its own leaderboards and bests. Typed
  answers must be spelled exactly (case and extra spaces ignored, accents count) for
  now.
- **Quiz page (map):** the pointing-hand cursor (the grab hand only while dragging);
  a right answer drops a pin and fills the country green as its border inks in; a wrong
  one draws a dashed line to the right country with "N km off" and the direction. Every
  asked country keeps its colour until the round ends. Zoom stays as it is; the pin and
  labels keep their size at any zoom. The asked country's flag sits beside its name
  where the flag isn't the answer.
- **Capital and flag questions:** keyed boxes (two columns of large boxes, keys 1 to 4,
  one column on phones), four flags in a 2×2 grid for "Pick the flag", one field for
  typing (a wrong answer stays struck through, the right spelling under it in green),
  and the inset map.
- **Results: map and log.** Score and time side by side, the same size, as the title.
  A map of the round (every game) replays the questions in order; a numbered log beside
  it links to the map both ways. "New best" in an ochre cartouche ("New best time, 2.4 s
  faster than 0:43.7"); logged in, the line says where the round went on its leaderboard.
  "Play again" (focused), "Back to the atlas", "Leaderboard".
- **Leaderboard:** chips for game, answer method and region; the top three as peaks
  above the table (the fastest highest, with name and time), rising when the board
  changes; then the table; the player's row after a "⋯" gap when below the top 20.
- **My scores: contents and game pages.** `/scores` lists every game (in the home
  page's groups) with its best round, where and how, and the number of rounds, plus the
  three latest rounds and "All rounds" (with a game filter). Each game has its own page
  (`/scores/<modeId>`): a record sheet of regions by answer methods, then that game's
  rounds. It grows by one line per new game.
- **A motif per page**, so pages feel different:
  - Register: **your island.** An island grows from the username as it is typed
    (coastline, contours, highest point, one of the four tints), the same for the same
    name on every device. It then marks the player: menu, account page, leaderboard row.
  - Log in: a **compass** whose needle spins at a wrong password and swings north on
    success.
  - Forgot password: a **message in a bottle** that drifts off when the link is sent.
    The note still never says whether the account exists.
  - Confirm email: an **envelope** that gets a round **postmark** on confirming (a postal
    mark; rubber stamps were rejected).
  - Not found: **off the map**: contours run out into hatching and "Terra incognita",
    with a way back.

### Accessibility

Everything already promised stays: keyboard and screen-reader play
([ADR 0005](0005-map-keyboard-and-screen-reader-play.md)), focus management after
answers and "Show more", live notes that don't steal focus. Decorative layers (grain,
contours, globes, motifs, highlighter) are hidden from screen readers; what they show
is also said in text (the score, "N km off", "(you)", the hint under a password field).

## Consequences

- **The whole frontend is restyled**, screen by screen. Tokens, fonts and texture first,
  so every later piece builds on them; then the components (buttons, chips, tables,
  forms, header), then the screens. Each screen's look lives in its own CSS file, as
  today. The tests keep checking behaviour, not looks; the gestures, focus and motion
  are checked in headless Chrome.
- **New frontend dependencies:** `@fontsource-variable/roboto-serif`, `roughjs` (the
  highlighter) and `d3-contour` (contour paper, islands), next to the d3 modules already
  used. Watch the download size (ADR 0001).
- **New work outside the frontend**, each in its own issue:
  - Answer methods with their own leaderboards and bests: the method saved with a round
    and part of the board key (`round/GameModes`, ADRs 0012 to 0014). Needs its own ADR.
  - The API for the screens: a player's best for exactly a mode, method and region (New
    best, start screens), the round's place on its board after saving, a game filter on
    a player's rounds, bests per mode, method and region, and totals (My scores).
  - Capital positions in the dataset (capital globes, the inset map, Find the capital):
    Natural Earth's populated places match 210 of 234 capitals; the rest need another
    source or no mark (backlog item 8).
- **An animation setting needs a home**, also for logged-out players (who have no menu);
  to be decided in its issue.
- **Typed answers** are exact for now; spelling help and other names are backlog item 9.
  Medals and progress rewards come later (backlog item 11) and have a place: the results
  screen, a game's line on My scores and its record sheet.
- **Don't build on today's country count:** tiny territories may leave the map games
  (backlog item 10).
- **Texts to fix with the restyle:** the register screen still says a forgotten password
  "can't be reset yet" (ADR 0017 made that possible once an address is added).
- The working notes of the design stage were split into the build issues; this ADR
  keeps the decisions.
