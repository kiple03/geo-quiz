import { loadOnce } from '../../ui/lazy';

/** The screens of Find the city, in a file of their own (ADR 0078); the tile asks for it early. */
export const loadCityScreens = loadOnce(async () => {
  const [start, play] = await Promise.all([import('./CityStartScreen'), import('./CityScreen')]);
  return { Start: start.default, Play: play.default };
});

/** For who may be about to open them. A failure shows on the screens themselves. */
export const preloadCityScreens = () => void loadCityScreens().catch(() => undefined);
