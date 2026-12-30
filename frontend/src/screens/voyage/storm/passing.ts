/**
 * How a Sunday's danger leaves: the back of it rolls over the page as one great cloud
 * (`StormBack`). Left of the middle of that cloud it is clear, right of it is still the danger,
 * and the cut between them is never seen: the cloud is as good as solid there. So no soft mask
 * has to move over the painting, and the crew goes from one weather to the other unseen.
 */

/** The cut, as a share of the great cloud's width: its picture is solid from 0.21 to 0.76. */
export const CUT = 0.56;
/** The great cloud's picture. */
export const TOWER = { width: 1500, height: 900 };
/** It takes so long to roll over the page, in seconds, and at least so long if the crew is soon ashore. */
const ROLLS_S = 5.2;
const AT_LEAST_S = 2.6;
/** The danger is seen for so long at least, and the crew is out of it by then, however far the way is. */
const SEEN_S = 0.4;
const OUT_BY_S = 9.5;
/** It picks up speed. */
const SPEEDING = 1.12;

export interface Passing {
  /** Where the cut is at a time of the way there (0 to 1), in screen px from the page's left side. */
  cut: (t: number) => number;
  /** How far the cloud has rolled then, 0 to 1. */
  rolled: (t: number) => number;
  /** When the cut comes to this place on the page, 0 to 1. */
  reaches: (x: number) => number;
}

/** All in screen px and seconds. */
export function passing({
  page,
  cloud,
  crew,
  by,
  duration,
}: {
  /** How wide the page is, and the great cloud. */
  page: number;
  cloud: number;
  /** The crew's place on the page. */
  crew: number;
  /** The crew is out of the cloud by then. */
  by: number;
  duration: number;
}): Passing {
  const from = -(1 - CUT) * cloud;
  const across = page + cloud;
  const shareTo = (x: number) => Math.min(1, Math.max(0, (x - from) / across)) ** (1 / SPEEDING);
  // The cloud's left side is a little further on than the crew.
  const out = shareTo(crew + CUT * cloud);
  const latest = duration - (1 - out) * ROLLS_S;
  const outBy = Math.max(SEEN_S, Math.min(by, OUT_BY_S, latest));
  const rolls = Math.min(ROLLS_S, Math.max(AT_LEAST_S, (outBy - SEEN_S) / out));
  const begins = Math.max(0, outBy - out * rolls);
  const rolled = (t: number) => Math.min(1, Math.max(0, (t * duration - begins) / rolls));
  return {
    cut: (t) => from + across * rolled(t) ** SPEEDING,
    rolled,
    reaches: (x) => (begins + shareTo(x) * rolls) / duration,
  };
}
