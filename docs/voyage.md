# The Daily voyage's folder

How the days of the Daily voyage get to the server ([ADR 0068](decisions/0068-the-daily-voyage.md)).

**Never put the real voyage in this repository, an issue or a pull request**: it is public, and the days to
come are a secret. Only the made-up week in `backend/dev-voyage` belongs here. It has no `start`, so its last
day is always today. The hosted site refuses a voyage without one (`geoquiz.voyage.try-out`): it would show
every day to come.

## What is in it

The server reads the folder in `geoquiz.voyage.dir` (`/voyage` in the container on the hosted site):

- `voyage.json`: the days. `VoyagePack.java` has every field with what it means, and checks them.
  - `start`: the first day, `YYYY-MM-DD`. `length`: the days of the whole voyage, also those not in it yet.
  - `departure`: what the first day sets out from. `ink` is its picture in ink lines, for a player who missed the
    first day; without it they see it in colour.
  - `days`: a country each, with pictures, stamp, rides, scene, the danger on a Sunday, and questions.
    `veil` is the mist the crew rides through on its way into the country, a see-through picture that lies in
    front of the crew and moves 18 px to each side. A day without it has no mist there.
    A stretch of the `way` with a `craft` (`balloon`, `train`, `steamer`, `submarine`, `yaks` or `reindeer`, with its two
    pictures, and the submarine's `reef`) has no ride, and `rest` may be on one; `pack` walks in front of the crew
    ([ADR 0084](decisions/0084-five-more-rides.md)); `front` lies in
    front of the crew on the way, and `ground` says how high it walks there ([ADR 0086](decisions/0086-balloon-train-and-forest-walk.md)).
    `places` names a landmark and seas on the country's map, and may be left out.
- `pictures/`: the pictures, `.webp`.

Places are in px of the painting (800 high), counted **from the left edge of that day's own country**. The
server adds up the widths. So a place on the way from the country before is negative.

A day's picture must cover the last 600 px of the `ink` of the day before without being see-through there. The
ink lines have a rough edge that shows what is under it, and the missed day's own picture isn't always loaded
(`underInk`).

**Names of pictures** must not be possible to guess, nor say what is on them: `[a-z0-9-]`, with at least 16
random characters or a hash of the picture. A picture that changes gets a new name, as browsers keep it for
good.

## Adding days

1. Add the days to `voyage.json`, without `questions`, and their pictures.
2. Pick the questions, from `frontend/`: `node voyage-rounds.mjs <the folder>`. Days that have them keep them.
3. Try it: start the backend with `GEOQUIZ_VOYAGE_DIR=<the folder>`. A mistake is in its log, naming the day by
   number.
4. Push them to `main` of the private repository, which has `voyage.json` and `pictures/` at its top. The server
   fetches it every ten minutes (`deploy/voyage.sh`; set up in [hosting.md](hosting.md), step 10). If the new
   `voyage.json` can't be used, the server keeps the one it has until it restarts, says why in the log, and
   Better Stack mails you within an hour. It also does when fewer than 30 days are left.

Never change a day that has been, nor the order of the days: players' journals are made from them.
