# 0044. Fill the map: type every country until the map is full

- **Status:** Accepted for the game and its screens. How it is built, saved and ranked is left
  to the build (see "Left to the build"), which records it in an ADR of its own. Changes
  [ADR 0037](0037-small-countries-on-the-map.md) for this game only: no dots.
- **Date:** 2026-12-21
- **Issue:** #127, and #138 after the first games (names on hover, close spellings, parts of a
  region, grey land in hard mode)
- **Pictures:** [docs/previews/fill-the-map/](../previews/fill-the-map/README.md)

## Context

Every game so far asks questions one at a time, 10 a round. Players asked for a game that tests
how many countries they know at once: type every country they can think of, in any order, and
watch the map fill in. The rules were decided with the issue; the screens were drawn and agreed
in a design chat with mock-ups in the site's real colours, fonts and map data. This ADR holds
both, so the game can be built from the repository alone.

## Decision

### The game

- **The whole world (197 countries) or one region.** Countries only (`Country.isCountry`); no
  territories setting. Counts: Africa 54, Americas 35, Asia 47, Europe 47, Oceania 14.
- **One text field.** A country counts as soon as its name is typed, and the field empties for
  the next one. Names and spelling are those of the other typing games: `countryNames()` and
  `typedKey()` in `game/typing/` (ADR 0023, 0039), so "Turkey" and "uk" count.
- **A name that begins another country's name waits** for Enter or a pause of 2 s (0.8 s was too
  short for slow typists, #138), while the longer name could still come: Niger (Nigeria), Guinea (Guinea-Bissau), Congo, Dominica (Dominican
  Republic), UK (Ukraine). The list is worked out from the data, not hard-coded. A short name that
  begins the same country's full name (Bosnia, Trinidad, Antigua, St Vincent, St Kitts) waits
  too, or the rest of the name is left in the field. If Niger is found already and the player
  is typing Nigeria, nothing happens at "niger": no message, and the field isn't emptied.
- **A name that wins nothing never interrupts a longer one** (#138): a country outside the region,
  a territory or one found already waits in the same way when any longer name begins with it, and
  always when it has at most three letters ("us", "uk" on the Asia map), which may begin a name in
  another spelling ("Usbekistan").
- **A close spelling gets the right one on Enter** (#138), and doesn't count by itself, so the
  player sees how the name is spelled: "Close! It’s spelled Azerbaijan. Press Tab, then Enter".
  Tab, or a tap on the name (phones), puts it in the field and Enter counts it; typing it right
  counts as always. It helps with "Azherbaijan", "Kirgistan", "Philipines". Names are
  compared by their sound (y as i, z as s, no h, doubled letters once), then one letter may be off,
  or two in a long name. After a pause the message line says "Nearly right: press Enter for
  the spelling", without the name. Not for short names (Iran, Iraq), a name as close to two countries, or one
  that only isn't finished. The other typing games stay exact (ADR 0039).
- **A territory** gives "Greenland is a territory" and costs nothing. **A country already
  found** gives "You already have Norway". Both empty the field. Neither is red.
- **The clock counts up from the first letter** of a new game. It ends when the map is full or
  on "Give up", which asks once more.
- **Leaving and going on later** works as in the other games (ADR 0029). The clock stops while
  away, and **runs again as soon as the player comes back**, not at the next letter.
- **The result** is how many were found and the time: "171 of 197 in 14:32". Most countries
  rank first, then the fastest time.
- **One leaderboard:** the whole world, normal mode. A full map isn't needed to be on it.
  Regions and hard mode keep only the player's own best. Anyone can play; saving a result needs
  an account.

### The map

- **Found countries take their region's colour** (`Region.tint`: Africa rose, Americas sage,
  Asia amber, Europe lilac, Oceania sky), so the world ends up looking like an atlas. Unfound
  countries are paper-coloured land. Pointing at a found country, or tapping it, letters its
  name on it as in an atlas (beside a small one) and lifts it off
  the map, a little larger with an ink outline and a shadow, in 0.12 s (#138); near a tiny one is enough. Zoomed in, the outline follows the finer borders (ADR 0042). No other names on the map while playing.
- **No dots for small countries, in normal or hard mode.** They looked wrong here, and there is
  nothing to click. A country that counts shows where it is instead (below).
- **Normal:** borders are shown. In a region game, land outside the region is greyer.
- **Hard:** one blank land with only its coast. Territories look the
  same as the rest. In a region game the land outside the region is greyer, as in normal mode
  (#138); the region's territories, and neutral land beside it, stay part of it. A found country gets its colour and its own outline. Borders inside the region
  must not be given away: no seams between countries, and nothing on hover or on a click for a
  country still to find, or in what screen readers are told.
- **Dragging, clicking or zooming the map keeps the focus in the text field** (#138), so the
  player types on; on a phone a tap on the map doesn't close the keyboard, nor open it.
- **When a country counts**, its colour washes in. A country that looks under about 24 px wide
  at the current zoom also gets a ring; a larger one gets a strong ink outline instead.
  Either stays about two seconds, then fades away (#138).
  "You already have …" pulses that ring or outline once.
- **The map moves only when the country is out of view**, only as far as needed, and **never
  zooms by itself**. The player can zoom and drag it (ADR 0043) at any time.
- **Nothing on the page moves** while playing: the message line keeps its height (two lines on
  a laptop, one on a phone), and "Give up" turns into "Give up? Yes / Keep going" in its own
  place, with the clock still running.
- French Guiana is part of France, so it turns lilac with France. That is right; leave it.

### The game on a laptop (picked: layout A)

- **A column on the left, the map on the right** in its degree frame, filling the height. Full
  page width, 16 px padding, 20 px gap. The site header (63 px) stays.
- 1280×650: column 296 px, map 910×533. 1920×950: column 352 px, map 1494×833.
- **The column, top to bottom:** "Fill the map"; the region in italics ("Whole world",
  "Whole world · Hard"); a large count "89 of 197" with the clock at its right (about 2.75rem and
  1.5rem; 3.5rem and 1.9rem on a large screen, so "1:02:14" fits beside "171 of 197"); the text
  field (52 px, "Type a country"); the message (room for two lines); the
  countries found, as flags; "Give up" at the foot.
- **The world game** has a row per region (#138): its newest flags and "14 of 54". Clicking the
  row opens it, one at a time: all its flags, then its unknown land (below). Typing never opens
  or closes one, so nothing moves. All 197 at once were too small, and a region that opened by
  itself made the column jump.
- **A region game** has all its countries as flags (#138): "Found", the flags of those
  found, the newest first; "Still hidden", a piece of unknown land (hatching and a question
  mark) for each one left, all alike so they give nothing away. Pointing at a flag, or tapping
  it, shows the country's name and lifts it on the map. Not on a phone while typing.

### The game on a phone (375×640, picked: layout 1)

- **Keyboard open** (about 320 px left above it): the text field (44 px) on top, with the count
  "89/197" and the clock stacked at its right; one message line (24 px, 15 px type, 13.5 px for
  long messages so "You already have Saint Vincent and the Grenadines" fits); the map edge to
  edge, 375×196; a slim row with each region's newest flag and count. The site header, the
  title and "Give up" are hidden while typing. With less room, the region row goes first. A
  region game has no row and a map 240 px high.
- **Keyboard closed:** the site header, then the same order; the map 375×300, the flags,
  "Give up" full width at the foot.
- **Held sideways** (561 px wide or more, 500 px high or less; #138): the column stays beside the
  map, without the title: the field (40 px) with the count and clock at its right, the message,
  the flags, which scroll, and "Give up". Keyboard open (about 150 px left): only the field, the
  message, the slim row and the map. The end has "Play again" and the links on one line.
- The field keeps the focus.

### The end

- **The page and the map stay where they were**, and so do the count and the clock. The text
  field, message and flags give way to the result.
- **After "Give up"**, missed countries are hatched in red. The column has "Your best: 176 in
  16:20", "12th on the world leaderboard.", then a list headed "26 missed / Pick one to find it",
  grouped by region (swatch, name, "43 of 54"). The list scrolls inside the column, so "Play
  again" (the map button) stays in view, with "Back to the atlas" and "Leaderboard" below it.
- **Picking a name** shows that country on the map with a ring and its name in italics (to the
  right of a small country), zooming in if it is small. Tapping a red country shows its name
  too.
- **A full map** has no list: the "New best" label if it is one, "The whole map. 21 more than
  your best before.", the place, and the five region rows.
- **Regions and hard mode** show only the player's own best, with no leaderboard line or link.
  Logged out: "This would be 12th on the world leaderboard", with a link to log in.
- **On a phone:** the count and time, best, place, "Play again" and the links come first, then
  the map (375×215), then the list. The map stays at the top while the list scrolls.

### Start screen and home page

- **Start screen** (`/games/<id>`, ADR 0024): the lilac sheet and the globe. One row of chips,
  "Map": Normal / Hard; the description changes with it. The region is read-only with "Change"
  (it is chosen on the home page's book). The best for these settings, then "Start the map". On a
  phone the button comes before the best.
- **A game left** (ADR 0029): "Your map is waiting: 89 of 197 countries, 6:41.", a bar in the
  five region colours, then "Go on with the map" and "Start a new map".
- **Home tile:** "Fill the map", second under "Map modes", lilac. Both groups are equally wide
  on a laptop, two tiles each; on a phone, two tiles a row. The picture is drawn like the other
  tiles: ink lines straight on the tile, found countries hatched in ink, the rest only outlined.
  No frame, no sea and no region colours (a framed blue map stood apart from the other three
  tiles). For a region, its own map, fading out at the edges. A game left is pinned to the tile:
  "89 of 197".

### Day and night

The existing tokens are enough. At night the five region colours stay apart, and the missed
red still reads.

## Left to the build

These were not decided here; the build decides them and writes them in its own ADR:

- Whether this is a game mode in the registry or a screen of its own sharing the map, the
  typing rules, the clock and the results. The round engine is built on one answer per
  question.
- How a result is saved and checked by the server (known countries, none twice, in the region,
  a possible time) and ranked, since rounds and boards are built on 10 questions. Size of what
  is sent, rate limits, account deletion, a place in My scores, and the privacy page if
  something new is stored. Save the countries found, so #107 (your atlas) can count them.
- What happens to another unfinished round, as the kept round has one slot in the tab.
- How hard mode draws one land without seams.
- What screen readers are told: each country found, and the count.

## Consequences

- A new kind of game with its own screens; the start screen and home tiles take it with small
  changes.
- `WorldMap` needs a way to draw without dots, to fill countries by colour, and a hard mode.
- A second way to save and rank results, next to rounds of 10.
