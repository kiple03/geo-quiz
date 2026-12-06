# Design stage: decisions and build notes

Working notes for the design stage (issue #40). They collect what has been decided in
the previews so far and what the build must take into account. When the design stage
ends, the decisions go into ADR 0018 (design system) and the build is split into issues;
then this file is removed. Items for later features are in [backlog.md](backlog.md)
(items 8 to 11).

Previews (claude.ai artifacts, private to the owner):

- Home page and atlas mood: https://claude.ai/artifact/SFYbnd9U1PeHoPhcPRs34D
- Quiz page ("alive" touches): https://claude.ai/artifact/AZ7Z4XkmWQPa2YrFUqeFDR
- Start screens: https://claude.ai/artifact/PcpRP7m4bYPAzwwKdGDR4p
- Capital and flag questions: https://claude.ai/artifact/NqsHLPPpJ9xW8QCy6PwXz6
- Results screen: https://claude.ai/artifact/JPmvbte8zYRQ7XfBnRYpdW
- Score tables: https://claude.ai/artifact/8chbKWF8kymMQn1chG2Duu
- My scores for many games: https://claude.ai/artifact/KzuQrPE7wcjRb6xDop3i5L
- Account screens and header: https://claude.ai/artifact/6viEvubMFcViwgxtQ4NGFo
- Type specimen: https://claude.ai/artifact/AoC1Qys4VRQJdXSQMwpsUC
- Page ideas, a motif per page: https://claude.ai/artifact/9X7c5VkqzdWMkmKaA1Jc22

## Overall look: an atlas page

- Palette "Survey sheet" moved onto land: buff paper as the ground, blue-grey water as an
  accent, sepia ink, survey red. Game tiles are tinted like countries on a political map
  (rose, ochre, sage, lilac; neighbours never share one) with dash-dot borders.
- Type (settled with fontpool, pairing "D, classic atlas", chosen over Archivo +
  Newsreader, Hubot Sans + Fraunces and Encode Sans + Piazzolla):
  - **Roboto Serif** for lettering: country names, titles, headings and the asked
    country, in wide spaced capitals (width about 135, weight 700, as in old printed
    atlases); its own italic for notes, hints and water names.
  - **Archivo** for running text, forms, tables and the big figures (score and time:
    width 125, weight 850, tabular digits).
  - Both are variable, OFL, from Fontsource. Newsreader is no longer used.
- Texture: paper grain (feTurbulence) and hatching on all pages. Contour lines (with spot
  heights and a lettered grid) on the home page and every other page that isn't a game,
  each with its own terrain (see "A motif per page"). Game pages keep the globe and no
  contour lines.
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

## Results screen

Layout "map and log" (the user liked the animations, the flow and the feedback). The
"survey log" layout was not chosen.

- **Score and time are the title, side by side and the same size**: "10 of 10" and
  "0:41.3". Many players will get every question right, and then the time decides, as on
  the leaderboards (tenths of a second). Under them: game, region and answer method; then
  the round's scale bar, full. Heading for screen readers: "Round complete: 10 of 10
  right in 0:41.3".
- **Map of the round** for every game, also capitals and flags: each asked country green
  or red-hatched with its question number (placed on the country's largest part). As the
  screen opens the round is replayed in order, about 0.16 s per question, in step with
  the scale bar. With animations off it is all there at once.
- **The log** beside the map: every question numbered like the map, with flag, what was
  asked and, for a wrong answer, what was answered (struck through). Pointing at or
  tabbing to a row highlights it in ochre and picks out its country and number on the
  map, and the other way round.
- **New best** (stays): an ochre cartouche, pressed in after the replay. For a faster
  perfect round: "New best time, 2.4 s faster than 0:43.7"; otherwise "New best" with the
  old score. Ochre means "you", never red.
- **Leaderboard place** (stays): logged in, the round saves by itself and the line says
  where it went: "That puts you 4th on the Europe leaderboard: three players got 10 of
  10 faster." Logged out: the offer to log in or create an account, which keeps the
  round, as today.
- Actions: "Play again" (map-frame button, gets the focus), "Back to the atlas",
  "Leaderboard".
- Medals or similar rewards come later (backlog item 11), not in this design.

## Tables

- Style: **gazetteer index** (chosen over the "ruled register"): no rule under each row;
  dotted leaders run from the name to the figures, like an atlas index. A double rule
  above the column heads, a single one under them.
- Leaderboard: the player's own row gets a hand-drawn ochre highlighter stroke (not red,
  which reads as negative), drawn in when the board appears. Also on My scores for the
  latest round. Below the top 20, the player's row comes after a "⋯" gap row.
- One board per game, answer method and region; the leaderboard's chips pick all three
  and the heading names them.
- Time is bold, in tenths; under each perfect round but the first, how far behind it is
  ("+1.4 s"). The same score and time share a rank.
- Fixed column widths (`table-layout: fixed`, a `colgroup`), figures right-aligned in
  tabular digits, long names cut with "…". On phones the date column is hidden and the
  other columns get narrower phone widths.
- Focus ring on a row: 2px survey red inside the row on all four sides. When the last
  column is hidden on phones, the right edge goes on the last cell still shown.
- **My scores must scale to many games** (the user's point): every game, answer method
  and region could give about a hundred best rounds. Chosen: **contents and game
  pages** (layout C). "One long record sheet" and "pick a game with chips" were not
  chosen.
  - `/scores` is a contents page: totals (rounds played, games tried, perfect rounds),
    then one line per game in the home page's groups, with the best round (score, time,
    where and how: "best: Europe, by clicking") and the number of rounds. A game never
    played says "not played yet". Below: the three latest rounds and an "All rounds"
    button.
  - Each game links to its own page (`/scores/<modeId>`): a record sheet with regions
    down and answer methods across (time bold, score under it, "—" where never played),
    then that game's rounds, newest first, five more at a time.
  - "All rounds" (every game, newest first) has a game filter.
  - Back from a game page puts the focus back on that game's line.
  - On phones the game names wrap instead of being cut, and the region "Whole world" is
    written "World" in the record sheet.
  - Later: make My scores more engaging, with medals and progress rewards (backlog item
    11). Not part of this design.

## Account screens and header

- Forms: the **ruled card** (chosen over the "printed form"): the form on a small card
  with a double frame; each field written on a rule that turns survey red while typing
  and dashed red when wrong; one full-width solid ink button. The account page has no
  card around it and normal-width buttons.
- Buttons: solid ink in wide capitals for forms; red outline for removing the address
  and deleting the account. The map-frame button stays for starting a game.
- Header: **menu under your name** (chosen over "all links"): the name with a small globe
  mark, then Leaderboard and your name with the ochre "you" diamond; your name opens a
  menu with My scores, Account and Log out (Escape closes it, focus goes back to the
  name). One line on a phone; room for more later. Logged out: Leaderboard, Log in and
  an outlined Register. The current page is underlined. On the home page the header
  shows only the links (the title card carries the name).

## A motif per page

The user wanted the pages to feel less alike, with more texture (as on the home page)
and more animation. All nine ideas in the "page ideas" preview were chosen:

1. **Your island** (Register, then your mark everywhere): as a username is typed, an
   island takes shape from it (coastline, contour lines, highest point, the name in
   spaced capitals under it), always the same for the same name, tinted with one of the
   four map tints. It then marks the player: in the menu under the name (instead of or
   beside the ochre diamond), on the account page and on their leaderboard row.
2. **Compass** (Log in): a compass rose in the card's corner. A wrong password spins the
   needle and shakes the card a little; logging in swings it to north.
3. **Message in a bottle** (Forgot password): a bottle bobbing on a hatched sea; sending
   corks it and it drifts off the card, then the note appears. The note still never says
   whether the account exists.
4. **Password scale bar** (Register, Set a new password, the account page): the quiz's
   scale bar under a new password field, one hatched green segment per character up to
   the 8 needed, solid green once long enough. Text for screen readers stays the hint.
5. **Postmark** (Confirm email): the mail as an envelope addressed to the address;
   confirming inks a round postmark (Geo Quiz, the date, "confirmed") and wavy lines over
   the stamp. A postal mark, not a rubber stamp (the user rejected stamps earlier).
6. **Off the map** (Not found): the land's contour lines run out into dashes and
   hatching, "Terra incognita" lettered across, and a way back to the atlas.
7. **Contour paper** (every page that isn't a game): contour lines, spot heights and the
   lettered grid behind the cards and tables, with terrain of its own per page, drawn
   in when the page opens.
8. **Folding map menu** (header): the menu under the name unfolds panel by panel like a
   folded map (alternate panels a shade darker) and folds back up.
9. **Three peaks** (Leaderboard): the top three as peaks above the table, the fastest the
   highest, each with the player and the time; they rise when the board opens or the
   region changes.

All of them follow the animation setting (off, or the device's reduced-motion
preference): then the end state shows at once.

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
- **Results screen extras.** "New best" needs the player's previous best for exactly
  these settings (mode, answer method, region) before the round is saved (`bests()` is
  per mode today), compared by score and then time, as the leaderboards rank. "Your
  place on the leaderboard" after saving needs the API to return the round's rank on its
  board, or a board lookup after the save.
- **My scores contents and game pages.** The contents page needs each game's best
  round and round count; a game page needs the best round for every region and answer
  method of that game, and that game's rounds paged (`listMine(before)` lists every
  game today, and `bests()` gives one per mode). The API needs a game (mode) filter on
  the rounds list and bests per mode, answer method and region, plus the totals. The
  "All rounds" game filter uses the same rounds filter.
- **Register text is out of date.** The register screen still says a forgotten password
  "can't be reset yet"; since ADR 0017 it can, once an email address is added. The
  preview's text: "No email needed to start. Add one on your account page later, so a
  forgotten password can be reset."
- **Account page line "playing since … · N rounds saved"** (in the step 5 preview) needs
  the account's creation date and round count from the API; drop it if not wanted.
- **Fonts.** Add `@fontsource-variable/roboto-serif` next to Archivo (which already
  loads its width axis with `@fontsource-variable/archivo/wdth.css` in `main.tsx`). The
  design uses Roboto Serif's width, optical size and italic as well as weight: import
  the Fontsource CSS that carries those axes (check the package) and check the download
  size.
- **Page motifs.** The islands and contour paper are made in the browser from seeded
  noise and d3-contour (no data files); the island's seed is the lower-cased username,
  so it is the same on every device. Draw them once per size (as the inset map), and keep
  the contour paper behind the content (`aria-hidden`). The island in the menu and on
  leaderboard rows is small: check that it still reads at that size, or use a simpler
  version there.
- **The country list may change.** Some of the tiny territories in today's list may
  leave the map games, perhaps for a game of their own (backlog item 10). Don't build
  anything in the design that assumes today's count.
