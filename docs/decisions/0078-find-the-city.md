# 0078. Find the city

- **Status:** Accepted
- **Date:** 2026-12-28
- **Issue:** #207

## Context

The map games ask for countries, and Capitals only names a city. Pointing at a city on the map is something else: there
is no shape to recognise, and being close is worth something. The game gives a city's name, and you say where it is.

## Decision

- **A game of its own** (ADR 0074), `/games/find-the-city` and `/play/find-the-city?region=europe&level=hard`, under
  Other modes: ten cities, for the whole world or a region. It is `unranked`, as
  A to Z is: on no leaderboard, as it is there to get better at by yourself.
- **You place a marker, then guess.** It has an area round it, and the city is found if it is inside. A miss says how far
  off it was and which way to go, and there are three tries. After the last the map shows the city. A ring at that
  distance would give the city away: it is where two of them cross. The country can be shown after a miss, for free.
- **The levels** are the area and the cities: Easy 300 km and famous ones, Hard 200 km with more capitals and big ones,
  Extreme 100 km with less known ones. Three of ten on Hard and Extreme are from the level below. At most two are of
  one country and, in the whole world, three of one region. _Custom_ has the player's own rules, kept in the browser.
- **A city has a size**: a radius, 3 to 30 km (Hanoi 28, Bergen 5). Anywhere inside it is 0 km off, and every distance,
  the level's too, is to its edge, so the km shown always agree with whether it was found. The answer shows it as a
  soft circle. Real outlines would be much data for shapes that are a few pixels at most zooms.
- **The score** is how many were found, then the fewest tries, then the fewest km, of each city's last guess. The tries
  come first, or missing on purpose for the clue would pay. The account keeps the best per region and level (`city_bests`), none for Custom. The
  client sends the guesses and the server works the score out from the same cities; single rounds are not kept.
- **The cities** (464) are picked by hand in `data/cities.ts`, since size says little about how known a city is. Their
  places are from Natural Earth's populated places, already a source, and so are their sizes: a circle as large as the
  built-up area it gives, but for some that don't fit, set by hand (`RADIUS_KM`). The build checks that each is in its country.
- **A round left unfinished** waits in the tab like the other games' (ADRs 0029, 0052), with its rules, so that changing
  the custom ones doesn't change it.
- **The map** is a component of its own (`CityMap`) on what the flat maps share. `WorldMap` answers with a country, and
  its dots for small countries and its clicks are all about that. One map stays for the whole round, so the world isn't
  drawn again for every city. The arrow keys move the marker (ADR 0005).
- **The screens and the cities are files of their own**, loaded when the player goes to the game. The home page's first
  visit grew by about 3 kB of 696 (gzipped).

Rejected: a leaderboard; the city inside one country's outline (issue #111's first idea), which asks little of who
knows the country; the ring of a miss's distance on the map; the km of every guess added up, which showed a city found
close by on the third try as 1,700 km off.

## Consequences

- Moving or resizing a city or a level's distance changes what a saved score meant; old bests stay as they are. The levels'
  distances are in `game/cities/cityRules.ts` and the server's `CityLevel`.
- The privacy page says what is kept.
