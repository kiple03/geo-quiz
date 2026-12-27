import type { HomeTile } from '../../../game/modes/tiles';
import Balloon from './Balloon';
import Globe from './Globe';
import type { Place } from './layout';
import Monument from './Monument';
import Ship from './Ship';
import Signpost from './Signpost';

/** What each game's picture is of, by its tile. */
const THINGS: Readonly<Record<string, typeof Globe>> = {
  country: Globe,
  fill: Balloon,
  capitals: Monument,
  flags: Ship,
  areas: Signpost,
};

/** One thing of a game's picture, as large as its place and where it stands in the drawing. */
export default function SceneThing({ game, place }: { game: HomeTile['id']; place: Place }) {
  const Thing = THINGS[game];
  return Thing ? <Thing place={place} /> : null;
}
