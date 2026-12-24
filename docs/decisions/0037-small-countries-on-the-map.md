# 0037. Small countries get dots and room for a finger; every question starts on the region

- **Status:** Partly superseded by [ADR 0062](0062-a-smaller-zoom-out-between-questions.md) (the
  view a question starts on). Supersedes the markers of
  [ADR 0004](0004-map-zoom-and-markers.md), and its rule (kept in
  [ADR 0006](0006-region-quizzes.md) and [ADR 0036](0036-round-on-one-screen.md)) that the
  player's zoom carries over to the next question.
- **Date:** 2026-12-16

## Context

Small countries were hard to find and almost impossible to tap on a phone (issue #97):

- Markers were sized in map units, about 7 px across on a phone.
- Only the area decided who got one: Malta, Andorra, Singapore, Bahrain and the small
  Caribbean countries had none.
- Markers covered their neighbours and each other.
- Zoomed far in, the highlight under the pointer was too faint to see, or filled the screen.

Map rounds were slow (issue #98): the zoom was kept between questions, so nearly every
question began with "show the whole map"; ten
notches of the wheel zoomed only 4×; and speedrun was hidden on the settings page.

## Decision

### Which countries are small

A country is small when its **largest piece of land is under 12 500 km²** on the globe
(`MapShape.mainKm2`, `isSmallCountry`). That is every microstate, the island nations up to
Jamaica, and a few thin or tiny neighbours (Gambia, Brunei, Kosovo, Lebanon, Qatar). Not
Timor-Leste: a limit that includes it adds Montenegro, and its crowd with Kosovo covers the
Balkans. It is measured on the globe, not on our map, so another map (issue #107) has the same
list. `map/smallCountries.ts` holds this rule and the two below, without any drawing.

### Dots

A small country has a dot of 10 px **while it looks less than 10 px wide** (`breadth`: 4 × area
/ outline, so a thin strip counts as narrow). Dots have their size in screen px, sit on the
country's largest part, and **shrink rather than overlap**. Where even the smallest don't fit,
the group is one **crowd mark**, three dots together. The countries of the current question
(asked, right, wrong) always have a dot of their own.

### What a click means

- **The nearest small country within reach**: 20 px for a finger (a 40 px target), 8 px for a
  mouse. The pin then goes on the country.
- **On a neighbour's land, the neighbour keeps most of its width**: the reach is a fifth of it.
- **When a click could mean several countries, the map zooms in and nothing is answered**: on a
  crowd, between two small countries closer than 22 px (a finger), or on a neighbour too narrow
  to share (44 px for a finger, 12 px for a mouse). This never depends on the country asked, so
  it gives nothing away.
- At the deepest zoom nothing asks for more zoom: the nearest one gets the click.

A test taps every country at the size of a phone's and a laptop's map, in every region and the
world: each is reached in at most four taps, most in one.

### Under the pointer

The country a click would answer is highlighted more strongly. If the player has zoomed in and
it runs off the screen, a small picture in the corner shows all of it and what is in view.
**Never its name**: that would be the answer. Only for a mouse, as a finger doesn't hover.

### Map rounds

- **Every question starts on the region's view.** The map glides back from where the last
  question ended. The keyboard cursor stays where it was.
- **Earlier answers stay marked as before**, found in green and missed in red. Issue #98 asked
  whether they should. The map filling in shows how the round is going, a country is asked
  only once, and the current answer has its pin and line. A paler version was built and dropped.
- **The wheel zooms twice as fast** per notch: ten notches are 16×. A trackpad's pinch is as before.
- **The zoom buttons are at the bottom left**, which is sea or land outside the round in every
  region. At the top right they covered islands of the Pacific.
- **Speedrun is also on the start screen** ("After a right answer"). It is the same setting of
  the browser as on the settings page ([ADR 0026](0026-settings-page-and-answering-time.md)), so not in the URL.

## Consequences

- **Positive:** Every country can be found and tapped on a phone, and a miss is the player's,
  not the finger's.
- **Negative:** Countries in a crowd take an extra tap or two while the clock runs, mostly on
  phones; the same for everyone there. Work done per zoom frame grows with the number of dots
  (about 90 in a world round with territories).
- Samoa, Tonga and Kiribati still start outside Oceania's view (ADR 0006), now on every
  question. A map centred on the Pacific ([backlog](../backlog.md) item 2) or the globe of
  issue #107 would fix it.

Not chosen:

- **The nearest country always wins.** On a phone, a tap on the middle of Switzerland answered
  Liechtenstein.
- **Names under the pointer.** They would play the game for the player.
- **Keeping the zoom.** It helps only when the next country happens to be near the last one.
