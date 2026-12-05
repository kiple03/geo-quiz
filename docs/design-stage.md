# Design stage: decisions and build notes

Working notes for the design stage (issue #40). They collect what has been decided in
the previews so far and what the build must take into account. When the design stage
ends, the decisions go into ADR 0018 (design system) and the build is split into issues;
then this file is removed. Items for later features are in [backlog.md](backlog.md)
(items 8 to 10).

Previews (claude.ai artifacts, private to the owner):

- Home page and atlas mood: https://claude.ai/artifact/SFYbnd9U1PeHoPhcPRs34D
- Quiz page ("alive" touches): https://claude.ai/artifact/AZ7Z4XkmWQPa2YrFUqeFDR
- Start screens: https://claude.ai/artifact/PcpRP7m4bYPAzwwKdGDR4p
- Capital and flag questions: https://claude.ai/artifact/NqsHLPPpJ9xW8QCy6PwXz6

## Overall look: an atlas page

- Palette "Survey sheet" moved onto land: buff paper as the ground, blue-grey water as an
  accent, sepia ink, survey red. Game tiles are tinted like countries on a political map
  (rose, ochre, sage, lilac; neighbours never share one) with dash-dot borders.
- Type: Archivo wide (spaced capitals) for names and titles, Newsreader italic for notes
  and water-style lettering. To be settled with fontpool before ADR 0018.
- Texture: paper grain (feTurbulence) and hatching on all pages. Contour lines (with spot
  heights, a lettered grid and a legend) only on the home page.
- Start button: the "map frame" button: red outline with graduated ticks all round, red
  uppercase wide text, no tilt.
- Night (dark) theme for every screen, the same idea at night.

## Home page

- One big title card (no second "Geo Quiz" in the header on the home page); scroll down
  to the games.
- Region chosen first, at the top. Games in groups: "Map modes" and "Capitals and
  flags", headings in bold wide type with a double rule and no description line. New
  kinds of games get new groups.
- Tiles: name, picture and best score only; the whole tile is clickable; no Play button
  and no description. Reverse pairs share a tile (backlog item 7).

## Start screen per game

- Find the country and Capitals (and the planned Find the capital): layout "sheet and
  globe". One column: back link, tinted square and title, a description that follows
  the choices, the rows Question / Answer by / Region, the best score for exactly these
  settings, and the start button. A faint globe in the corner turns to the chosen
  region (animated). Find the country tints the region's countries; Capitals marks the
  region's capitals with the small capital symbol instead.
- Flags: layout "specimen": a sample of the first question beside the choices, changing
  with the question, the answer method and the region.
- The region comes from the home page and can still be changed here.
- "Question" shows only for games with two directions (capitals, flags).
- Answer method is a round setting, not a separate mode: clicking the map or typing the
  name; picking from four or typing. "Pick the flag" has only picking, which is stated,
  not offered.

## Quiz page

- Background: a large faint orthographic globe (graticule and outline, no countries) in
  the corner of the quiz card, the same for every region and zoom. A graticule matched to
  the map was rejected.
- Map border: degree bars (even black-and-white bars, decorative, not real degrees).
- Zoom stays as in the app (wheel, drag, pinch, 1× to 32×, three buttons). Pin and
  distance label keep their size at any zoom.
- Cursor: the system pointing hand (`cursor: pointer`); the grab hand only while
  dragging.
- The asked country's flag beside its name (only where the flag isn't the answer).
- Right answer: pin drop, the country fills green with green hatching and its border
  inks in. Wrong answer: a dashed line to the nearest edge of the right country and
  "N km off", with the direction in the sentence below.
- Every asked country keeps its colour until the round ends: green if found, red
  hatching if missed.
- Scale-bar progress: ten segments, green for right, red hatching for wrong, the current
  one outlined; "Question N of 10" stays for screen readers.
- Colours: green for right, red only for wrong.
- Animations (inking in, pin drop, distance line, highlighter) can be turned off in the
  settings; by default they follow the device's reduced-motion preference.
- Flags stay as the original files, with no filter.

## Capital and flag questions

- Same round card as the quiz page: asked name in wide capitals (with its flag where the
  flag isn't the answer), "Question N of 10", the scale bar, the faint corner globe.
- Picking from four: "keyed boxes": two columns of large boxes, each with its key (1 to 4)
  in a small square; keys 1 to 4 pick, Enter goes on. After the answer the right one
  fills green with green hatching and its key becomes ✓; a wrong pick gets red hatching,
  ✗ and a red strike-through line; the others fade. One column on phones. The "legend
  list" style was not chosen.
- Pick the flag: four flags in a 2×2 grid, keys in the corner; the country names appear
  under the flags after the answer. Name the flag: the asked flag large above the
  options.
- Typing: one field and an Answer button, Enter answers, focus goes to the field. Exact
  spelling (case and extra spaces ignored, accents count). A wrong answer stays struck
  through in the field and the right spelling appears under it in a green box.
- **Inset map** beside the question (the user loved it): the round's region in a
  degree-bar frame; after each answer it zooms (animated) to the country: green if right,
  red hatching if wrong, with the capital marked and named in the capital games, and a
  ring around countries too small to see. Before the answer it shows only the region, so
  it never gives the answer away. Its caption names the answer ("Vaduz, capital of
  Liechtenstein").
- **The glide must survive the build.** After each answer the inset glides (0.8 s) from
  the region to the country, and glides back out for the next question; the user wants
  this in the final version. In the preview it once broke: answering changed the card's
  height, the inset was redrawn from scratch, and the redraw jumped to the end. So: build
  the inset map once per size; an answer or a new question only changes classes and the
  zoom transform; a resize rebuilds it without animation. Keep the column heights
  stable while answering (reserved space for the feedback line and the typed
  correction). With animations off, it jumps straight to the country.
- **Known inset bugs in the preview** (the user saw them; fix during the build):
  - In "Pick the flag" the glide to the country doesn't show. Not looked into yet; check
    whether the column height still changes there after an answer (names appearing
    under the flags, flag images loading), which would redraw the map.
  - Answering France glided to West Africa. Likely cause: France's shape includes its
    overseas parts (French Guiana, Réunion, ...), so the box around all of it centres
    in the Atlantic. Zoom to the largest part (the mainland) instead, and check other
    countries with far-away parts (Norway, Netherlands, Portugal, Spain, Denmark, the
    UK, the USA).
- The inset fills the height of the question column beside it, so both end together;
  below 760px it goes under the question at 4:3. Space for the typed answer's correction
  is reserved, so nothing jumps.

## Tables

- Leaderboard: the player's own row gets a hand-drawn ochre highlighter stroke (not red,
  which reads as negative), drawn in when the board appears. Also on My scores for the
  latest round.

## Build notes: data and backend

Things the build must handle that the previews only faked:

- **Capital positions.** `countries.json` has capital names but no coordinates. The
  capital globe, the inset map's capital mark and Find the capital need them. The preview took them from Natural
  Earth `ne_50m_populated_places_simple` (v5.1.2, the version `data/build.ts` already
  pins), matched by name and country: 210 of 234 capitals matched; small territories
  had none (The Valley, Tórshavn, Saint Helier, Yaren, Alofi, ...). The build needs a
  source and a rule for the rest (e.g. another source, or no capital mark).
- **Leaderboards and records per answer method.** Clicking and typing (and picking and
  typing) are different games for scoring: each gets its own leaderboards and bests.
  The answer method must be saved with a round (`round/GameModes`, ADR 0012 to 0014) and
  be part of the board key. Needs a new ADR.
- **Typed answers.** Exact spelling to start with. Spelling help and other names come
  later (backlog item 9).
- **Best score on the start screen** is for exactly the chosen settings (game,
  direction, answer method, region).
- **The country list may change.** Some of the tiny territories in today's list may
  leave the map games, perhaps for a game of their own (backlog item 10). Don't build
  anything in the design that assumes today's count.
