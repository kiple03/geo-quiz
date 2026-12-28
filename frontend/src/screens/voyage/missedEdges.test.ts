import type { VoyageDay } from '../../data/voyage';
import { underInk } from './missedEdges';

const picture = { url: 'day.webp', from: 0, width: 1000 };
const day = (missed: boolean, ink = picture) =>
  ({ picture, missed, ink: missed ? ink : null }) as VoyageDay;
const hidden = (days: VoyageDay[], inkBefore = false) =>
  days.map((_, i) => underInk(days, i, inkBefore));

describe('the pictures under the ink lines of missed days', () => {
  it('are out of sight for a new player, yesterday’s too', () => {
    expect(hidden([day(true), day(true), day(true)], true)).toEqual([true, true, true]);
  });

  it('are seen at the rough left end, beside a day that wasn’t missed', () => {
    expect(hidden([day(true), day(true)])).toEqual([false, true]);
    expect(hidden([day(false), day(true), day(true), day(false)], true)).toEqual([
      false,
      false,
      true,
      false,
    ]);
  });

  it('are seen where the ink lines don’t reach', () => {
    expect(hidden([day(true, { ...picture, width: 900 })], true)).toEqual([false]);
  });
});
