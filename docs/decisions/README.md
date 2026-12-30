# Architecture Decision Records

Short records of significant decisions and why they were made. Number them sequentially
(`NNNN-short-title.md`). An ADR can still be corrected in the PR that adds it (e.g. when
review finds a bug in the decision). Once it is merged to `main`, never rewrite it:
supersede it with a new one.

| ADR                                                   | Title                                                         | Status                                            |
| ----------------------------------------------------- | ------------------------------------------------------------- | ------------------------------------------------- |
| [0001](0001-static-data-first.md)                     | Static country data first                                     | Partly superseded by 0010                         |
| [0002](0002-map-click-core-mode.md)                   | Map-click quiz as core mode; Natural Earth + d3-geo           | Partly superseded by 0042, 0043                   |
| [0003](0003-frontend-structure.md)                    | Frontend structure: routing, mode registry, engine            | Accepted                                          |
| [0004](0004-map-zoom-and-markers.md)                  | Map zoom and pan with d3-zoom; markers for tiny countries     | Partly superseded by 0036, 0037, 0042             |
| [0005](0005-map-keyboard-and-screen-reader-play.md)   | Keyboard and screen-reader play for the map game              | Accepted                                          |
| [0006](0006-region-quizzes.md)                        | Region quizzes: settings in the URL, region as the field      | Partly superseded by 0037, 0043                   |
| [0007](0007-multiple-choice-and-datasets-per-mode.md) | Multiple-choice modes and datasets loaded per mode            | Partly superseded by 0039                         |
| [0008](0008-flag-images-and-flag-modes.md)            | Flag images and flag modes                                    | Accepted                                          |
| [0009](0009-reverse-capital-mode.md)                  | Reverse capital mode: name the country from its capital       | Accepted                                          |
| [0010](0010-backend-stack.md)                         | Backend stack: Spring Boot, Maven, PostgreSQL, `/api`         | Accepted                                          |
| [0011](0011-accounts-and-authentication.md)           | Accounts: session cookies, usernames, anonymous play          | Partly superseded by 0016, 0017, 0033, 0045       |
| [0012](0012-saved-rounds.md)                          | Saved rounds: answers stored, scored by the server            | Partly superseded by 0013, 0022, 0026, 0052       |
| [0013](0013-paged-rounds-and-bests.md)                | A player's rounds: paged by round, best round per mode        | Partly superseded by 0022                         |
| [0014](0014-leaderboards.md)                          | Leaderboards: a board per mode and region                     | Partly superseded by 0022, 0026, 0046             |
| [0015](0015-rate-limiting.md)                         | Rate limiting: token buckets per address and account          | Partly superseded by 0053                         |
| [0016](0016-account-deletion.md)                      | Account deletion: password again, all sessions end            | Accepted                                          |
| [0017](0017-email-and-password-reset.md)              | Email and password reset: confirmed addresses, one-time links | Accepted                                          |
| [0018](0018-design-system-atlas-page.md)              | Design system: an atlas page                                  | Partly superseded by 0019, 0020, 0021, 0036, 0038 |
| [0019](0019-roboto-serif-without-optical-size.md)     | Roboto Serif without its optical-size axis                    | Partly superseded by 0073                         |
| [0020](0020-day-theme-by-default.md)                  | Day by default, night as a choice                             | Partly superseded by 0026                         |
| [0021](0021-compass-without-swing-north.md)           | The login compass doesn't swing north                         | Accepted                                          |
| [0022](0022-answer-methods.md)                        | Answer methods: saved with rounds, own boards and bests       | Accepted                                          |
| [0023](0023-typed-answers.md)                         | Typed answers: one spelling rule, the map's marked country    | Partly superseded by 0039                         |
| [0024](0024-start-screens-and-game-tiles.md)          | Start screens at `/games/:modeId`, games grouped in tiles     | Partly superseded by 0028, 0050, 0051, 0074       |
| [0025](0025-inset-and-results-maps.md)                | Every round loads the world map; the round draws the inset    | Partly superseded by 0038                         |
| [0026](0026-settings-page-and-answering-time.md)      | A settings page; a round's time stops while an answer shows   | Partly superseded by 0061                         |
| [0027](0027-countries-and-territories.md)             | Rounds ask about countries; territories are a setting         | Partly superseded by 0046                         |
| [0028](0028-region-book-key-and-globe.md)             | The region book: a map key and the turning globe              | Partly superseded by 0040, 0051                   |
| [0029](0029-leaving-a-round-and-coming-back.md)       | Leaving a round and coming back to it                         | Partly superseded by 0052 and 0079                |
| [0030](0030-favicon.md)                               | The favicon: a small atlas globe                              | Accepted                                          |
| [0031](0031-page-titles-and-meta.md)                  | Page titles, description, theme-color, icons and share image  | Partly superseded by 0033                         |
| [0032](0032-error-page.md)                            | The error page: run aground, Try again reloads                | Accepted                                          |
| [0033](0033-hosting.md)                               | Hosting: one small server, Docker Compose, deploys from main  | Partly superseded by 0034, 0045                   |
| [0034](0034-server-at-netcup.md)                      | The server is at netcup, not OVHcloud                         | Accepted                                          |
| [0035](0035-watching-the-site.md)                     | Watching the site: Better Stack, and a monthly deploy         | Accepted                                          |
| [0036](0036-round-on-one-screen.md)                   | A round fits on one screen, and pages don't jump              | Partly superseded by 0037, 0041, 0081             |
| [0037](0037-small-countries-on-the-map.md)            | Small countries: dots, room for a finger, a fresh view        | Partly superseded by 0062                         |
| [0038](0038-globe-beside-the-question.md)             | A globe beside the question, and a map to explore after it    | Accepted                                          |
| [0039](0039-names-that-count-and-nearby-options.md)   | Typed answers take other names; wrong options from nearby     | Accepted                                          |
| [0040](0040-page-polish.md)                           | Page polish: fixed header, gliding boxes, leaderboard slip    | Partly superseded by 0063                         |
| [0041](0041-round-window-on-wide-screens.md)          | Capital and flag rounds: a window in the middle, plain flags  | Accepted                                          |
| [0042](0042-finer-map-shapes.md)                      | Finer map shapes from 1:10m, loaded per country when zoomed   | Partly superseded by 0043                         |
| [0043](0043-round-the-world-map.md)                   | The map goes all the way round, on the Miller projection      | Partly superseded by 0081                         |
| [0044](0044-fill-the-map.md)                          | Fill the map: type every country until the map is full        | Partly superseded by 0054, 0076                   |
| [0045](0045-logins-that-last.md)                      | Logins last 90 days without a visit, and outlast the browser  | Accepted                                          |
| [0046](0046-fewer-leaderboards.md)                    | Fewer leaderboards, and a first page with the world's nine    | Partly superseded by 0063                         |
| [0047](0047-fill-the-map-build.md)                    | Fill the map: a game of its own, its table and its board      | Partly superseded by 0050, 0054                   |
| [0048](0048-paper-map.md)                             | The flat maps look printed on old paper, drawn by a worker    | Accepted                                          |
| [0050](0050-turkey-in-asia.md)                        | Turkey counts as Asia                                         | Accepted                                          |
| [0051](0051-region-choice-and-intro.md)               | The region on start screens and results, and an intro         | Partly superseded by 0058                         |
| [0052](0052-ways-back-between-pages.md)               | Ways back between pages: a strip, a back line, kept results   | Partly superseded by 0058                         |
| [0053](0053-a-limit-on-every-request.md)              | One roomy rate limit on every API request                     | Accepted                                          |
| [0054](0054-fill-the-map-boards.md)                   | Fill the map: a board for every region, normal and hard       | Accepted                                          |
| [0055](0055-islands-on-leaderboards.md)               | Every player's island on the leaderboards                     | Partly superseded by 0063                         |
| [0056](0056-leaderboards-by-region.md)                | The leaderboards' first page shows one region at a time       | Withdrawn                                         |
| [0057](0057-my-page-and-the-progress-globe.md)        | My page: a globe of the countries a player has discovered     | Partly superseded by 0058, 0059 and 0064          |
| [0058](0058-discoveries-and-header-buttons.md)        | Discoveries in the header, and buttons that lead back         | Partly superseded by 0061                         |
| [0059](0059-the-progress-globe-in-webgl.md)           | A progress globe with flags, drawn with WebGL                 | Accepted                                          |
| [0060](0060-player-pages.md)                          | A public page for every player                                | Accepted                                          |
| [0061](0061-a-word-on-every-header-button.md)         | A word on every header button                                 | Accepted                                          |
| [0062](0062-a-smaller-zoom-out-between-questions.md)  | A smaller zoom out between questions                          | Accepted                                          |
| [0063](0063-atlas-leaderboards.md)                    | Leaderboards like pages of an old atlas                       | Accepted                                          |
| [0064](0064-the-globe-only-fills-up.md)               | The globe only fills up                                       | Accepted                                          |
| [0065](0065-names-passwords-and-odd-input.md)         | Refused names and passwords, and checks on odd input          | Accepted                                          |
| [0066](0066-words-no-username-may-have.md)            | Words no username may have                                    | Accepted                                          |
| [0067](0067-voyage-on-the-home-page.md)               | The Daily voyage on the home page                             | Accepted                                          |
| [0068](0068-the-daily-voyage.md)                      | The Daily voyage's round, days and pictures                   | Accepted                                          |
| [0069](0069-states-and-counties.md)                   | States and counties, a game of its own                        | Partly superseded by 0074, 0075                   |
| [0070](0070-totals-per-day.md)                        | Totals per day instead of visitor tracking                    | Accepted                                          |
| [0071](0071-statistics-page.md)                       | A statistics page for an admin account                        | Accepted                                          |
| [0072](0072-a-site-that-catches-its-own-outages.md)   | A site that catches its own outages                           | Accepted                                          |
| [0073](0073-smaller-font-files.md)                    | Font files with only the weights and widths the pages use     | Accepted                                          |
| [0074](0074-one-list-of-games.md)                     | One list of games that every page reads                       | Accepted                                          |
| [0075](0075-states-and-counties-board.md)             | The leaderboard of States and counties is for finding         | Accepted                                          |
| [0076](0076-outlines.md)                              | Outlines: a country from its shape alone                      | Partly superseded by 0081                         |
| [0077](0077-a-to-z.md)                                | A to Z: collect the letters                                   | Accepted                                          |
| [0078](0078-find-the-city.md)                         | Find the city: point at a city on the map                     | Accepted                                          |
| [0079](0079-log-out-hides-the-round.md)               | Log out hides the player's unfinished round                   | Accepted                                          |
| [0080](0080-overland.md)                              | Overland: travel by naming neighbouring countries             | Accepted                                          |
| [0081](0081-the-world-on-a-phone.md)                  | The whole world on a phone; two shapes after a wrong answer   | Accepted                                          |
| [0082](0082-outlines-names-no-territories.md)         | Outlines names no territories on its start page               | Accepted                                          |
| [0083](0083-no-http-3.md)                             | No HTTP/3 for now                                             | Accepted                                          |
| [0084](0084-five-more-rides.md)                       | Steamer, submarine, rope bridge, yaks and reindeer sledge     | Accepted                                          |
| [0085](0085-the-storm-rolls-away.md)                  | A Sunday’s storm rolls away as one great cloud                | Accepted                                          |
| [0086](0086-balloon-train-and-forest-walk.md)         | A balloon, a train and a walk through the forest              | Accepted                                          |
