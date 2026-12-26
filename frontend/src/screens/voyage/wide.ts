import type { BoardScene } from '../../data/voyage';

/** The voyage's page has its wide layout from here (VoyageScreen.css). */
export const WIDE = '(min-width: 900px)';

/** The picture of a scene that this screen shows. */
export const sceneUrl = ({ narrow, wide }: BoardScene) =>
  window.matchMedia?.(WIDE).matches ? wide : narrow;
