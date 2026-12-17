# 0039. Typed answers take other names; wrong options come from nearby

- **Status:** Accepted. Supersedes the spelling rule and "which names count" of
  [ADR 0023](0023-typed-answers.md), and how
  [ADR 0007](0007-multiple-choice-and-datasets-per-mode.md) picks wrong options.
- **Date:** 2026-12-17

## Context

Typing took only the exact name the game shows (issue #104): "Turkey", "UK", "Czech
Republic" and "Bogota" were wrong. So were capitals players expect: the source has only
Sucre for Bolivia, Lobamba for Eswatini and Colombo for Sri Lanka.

In the pick games the wrong options were random places of the region (issue #105), so most
were easy to rule out. They came from every place with a capital or a flag: about 3 in 10
questions of a round without territories still offered one.

## Decision

### Spelling: the letters count, nothing else

`game/typing/typedKey.ts` ignores case, accents, spaces, hyphens, apostrophes and other
punctuation, reads "&" as "and" and "Saint" as "St", and drops a "the" in front. This makes
no two countries' names the same. Two pairs of capitals share one: Kingston, and
Georgetown with George Town; the asked country comes first, as before, then countries
before territories (Guyana before the Cayman Islands).

**No help with misspellings.** One letter separates Iran from Iraq, Gambia from Zambia and
Kingston from Kingstown. Help for everyone would need exceptions for those; help as a
setting would need its own boards and bests, like territories
([ADR 0027](0027-countries-and-territories.md)).

### Names: in the dataset

`data/build.ts` has the hand-kept lists and writes them to `countries.json`:

- `otherNames`: Turkey, UK, Burma, the short forms (Saint Kitts). The official name counts
  too, without being listed. Not names of the past nobody uses now (Ceylon), nor part of a
  country (England).
- `capitalNames`: other names of a capital, by capital (Kyiv: Kiev).
- `otherCities`: cities that count without being the capital shown: the capital until
  recently (Malabo), where the government mostly sits (Abidjan, Cotonou), where an abandoned
  capital's government went (Brades), and disputed capitals, where the game takes no side
  (Tel Aviv; Jerusalem for Palestine). Not The Hague and the like: knowing that it isn't the
  capital is part of the quiz.

A name that could be several places names none ("Korea", "Virgin Islands"). The build fails
when a name means two countries, or is listed though the spelling rule covers it
(`nameProblems` in `game/typing/names.ts`).

### Several capitals

Bolivia is Sucre and La Paz, Eswatini Mbabane and Lobamba, Sri Lanka Colombo and Sri
Jayawardenepura Kotte. The first is asked, shown and marked; all are named in the feedback,
as South Africa's are. After a right answer the map marks the capital the player typed. An
`otherCities` answer adds "Abidjan counts too."

Jerusalem counts for Israel and Palestine, so the two are never options together in the
capital games, and typing Palestine for "Whose capital is Jerusalem?" is right.

### The server

Unchanged. The browser turns the text into a country, the server scores that country's id and
stores the text ([ADR 0022](0022-answer-methods.md)). Saved rounds keep their scores, and the
boards go on.

### Wrong options: drawn from nearby

`Country.borders` (land neighbours, from mledoze; one-sided entries dropped) is new.
`pickOptions` draws the wrong options from the land neighbours and the target's subregion,
topped up with the closest countries of the region to at least 6. A neighbour is twice as
likely to be drawn. Options stay in the target's region, and territories are offered only in
a round that has them.

Always taking the closest three was rejected: the options would be the same every time, and
picking the country in the middle of the four would be right 47% of the time without knowing
the answer (37% as decided, 26% with random options). Two nearby and one from anywhere in the
region was no safer (37%), and easier.

## Consequences

- **Positive:** A player who knows the answer is rarely marked wrong for how they wrote it.
  Four options are a real test.
- **Negative:** Typed rounds are a little easier than those already on the boards, and picked
  ones a little harder. The lists are judgements, kept by hand. Their effect on the download is
  small: `countries.json` went from 13 to 15 KB gzipped, and is now one country per line.
- A round kept in the tab ([ADR 0029](0029-leaving-a-round-and-coming-back.md)) holds its own
  options, so it goes on as it was.
- **Open:** a look-alike flag's country (Chad for Romania) is still wrong in "Name the flag",
  typed.
