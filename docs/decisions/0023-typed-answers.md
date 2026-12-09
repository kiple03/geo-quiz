# 0023. Typed answers: matched per mode, and the map game names the marked country

- **Status:** Accepted
- **Date:** 2026-12-09

## Context

[ADR 0022](0022-answer-methods.md) made typing an answer method: the client turns the
typed text into the country it names and sends that country's id (or `null`) with the
text; the server keeps its rule (right exactly when the answer is the country asked
about). It left the UI and the matching rules to their own issue. The design
([ADR 0018](0018-design-system-atlas-page.md)) asks for exact spelling first: case and
extra spaces ignored, accents count; spelling help and other names later (backlog
item 9).

Open questions:

- **What counts as "exact"** when the keyboard, not the player, changes the text: phones
  turn `'` into `’`, and an accented letter can be one character or two.
- **Which names count in each game.** A capital game asks for a capital, the others for a
  country's name. South Africa has three capitals; Kingston is the capital of Jamaica
  and of Norfolk Island.
- **The map game.** Its question is "Find France": typing "France" back would be no
  question at all.
- **Where the method is chosen.** The start screens (their own issue) will offer it;
  until then only the URL does.

## Decision

### One spelling rule, one matcher per mode

`game/typing/typedKey.ts` has the rule every mode uses: text is compared after Unicode
NFC, with curly apostrophes as straight ones, trimmed, inner spaces collapsed, lower
case. Accents and every other letter or mark count ("Bogota" is not "Bogotá", "Guinea
Bissau" not "Guinea-Bissau").

A mode that offers typing has `matchTyped(text, question, data)`: the country (id) the
text names, or `''` for none. A registry test checks that exactly the modes offering
`type` have one. `RoundView` calls it, so a mode's `Play` only passes the text on
(`onTypedAnswer`); the answer is then checked by the mode's `isCorrect` as any other.

- **Name the capital:** any of the asked country's capitals counts (Bloemfontein for
  South Africa), the asked country first, so "Kingston" is right for Norfolk Island too.
  Another country's capital is that country (a wrong answer the feedback can explain);
  anything else is `''`.
- **Whose capital?, Name the flag, the map game:** the country's name as the game shows
  it (`Country.name`). Other names ("UK") are backlog item 9.

### The map game, typed: name the marked country

With `?answer=type` the map marks one country (an ink tint and border, neither green
nor red, ringed while too small to see, its main part brought into view) and the player
types its name. The map can be zoomed and panned but not clicked; the field takes focus.
The answer is shown as a click's would be: right, the country fills green; wrong, the
named country is outlined, with the distance to the marked one. The flag stays hidden
until the answer, since it would give it away.

### The field

`game/typing/TypedAnswer`: one field and an Answer button, Enter answers (on release,
like the options, so a held key can't skip the feedback); an empty field is no answer.
Once answered the field keeps the text, green when right, struck through when wrong
with the right spelling in a green box under it; that box's space is always kept, so
nothing moves. Phones are asked not to autocorrect the field.

### The method in the URL

`?answer=type` (or `click`, `pick`) beside `?region=` in `game/settings.ts`, written only
when it isn't the mode's default; a method the mode doesn't offer is ignored. Links that
stand for a round keep it: the leaderboard link and the board itself (which gets
"Answer by" chips where a game has several methods), and the kept round of a logged-out
player. The menu, which is no game's, drops it.

## Consequences

- **Positive:** Every game but "Pick the flag" can be played by typing, and the spelling
  rule and the names that count are in one place each, ready for backlog item 9.
- **Negative:** The typed map game is only for players who can see the map: the marked
  country has no name a screen reader could be given without giving the answer. The
  other games stay fully playable without sight (ADR 0005). Look-alike flags (Chad and
  Romania) are never options together when picking, but a typed answer must name the
  exact one. Until the start screens exist, typing is reachable only through the URL
  (and the leaderboard).
- **Follow-up:** Spelling help, other names, and maybe accepting a look-alike flag's
  country are backlog item 9; the start screens add the method choice.
