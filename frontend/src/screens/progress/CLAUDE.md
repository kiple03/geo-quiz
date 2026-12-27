# Discoveries and players' pages

`MyPageScreen` at `/me` ("My page" in the code, "Discoveries" for the player; ADRs 0057 to 0059), `PlayerScreen` at
`/players/:username` (ADR 0060, `screens/players/`).

- A country is `discovered`, `spotted` or `undiscovered`, per globe: countries, capitals, flags. Take the words from
  `states.ts`; never "ink". The rule itself is the backend's (`progress/Steps`).
- The globe is `aria-hidden`: `RegionList` must say all it shows.
- `PlayerGlobe` is shared by both pages, so its words never say whose it is.
- The player's own name leads to `/me`, not to their page.

## The globe (`globe/`)

- WebGL 2: a worker paints the land flat (`paintLand`), `renderer` uploads it a strip a frame. It draws only when
  something changed: keep it at 0 frames while still.
- `drawPlain` is the globe without WebGL 2, or once it was lost too often: a change to the look goes there too.
- Sizes and fading change smoothly with the zoom, never by a threshold.
- Zooming stretches the angles from the middle (`globeView.ts`), so it stays a globe.
- Colours are the `--globe-*` tokens.
- jsdom sees none of it: check a change in a browser, and in the built site, which has the CSP.
