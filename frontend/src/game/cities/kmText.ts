import { formatKm } from '../../map/distance';
import type { CityScore } from './cityRound';

/** "1 240 km", on one line. */
export const kmText = (km: number) => `${formatKm(Math.round(km))}\u00a0km`;

/** What a best is told by, beside how many were found: "in 14 tries, 340 km off". */
export const triesAndKm = ({ tries, km }: Pick<CityScore, 'tries' | 'km'>) =>
  `in ${tries}\u00a0tries, ${kmText(km)}\u00a0off`;
