import { formatKm } from '../../map/distance';

/** "1 240 km", on one line; at least 1, as nobody is exactly on it. */
export const kmText = (km: number) => `${formatKm(Math.max(1, Math.round(km)))}\u00a0km`;
