import { loadOnce } from '../../ui/lazy';

/** The screens of Overland, in a file of their own (ADR 0080); the tile asks for it early. */
export const loadOverlandScreens = loadOnce(async () => {
  const [start, play] = await Promise.all([
    import('./OverlandStartScreen'),
    import('./OverlandScreen'),
  ]);
  return { Start: start.default, Play: play.default };
});

/** For who may be about to open them. A failure shows on the screens themselves. */
export const preloadOverlandScreens = () => void loadOverlandScreens().catch(() => undefined);
