import type { BoardScene } from '../../data/voyage';
import city from './scenes/city.webp';
import cityWide from './scenes/city-wide.webp';
import desert from './scenes/desert.webp';
import desertWide from './scenes/desert-wide.webp';
import grass from './scenes/grass.webp';
import grassWide from './scenes/grass-wide.webp';
import jungle from './scenes/jungle.webp';
import jungleWide from './scenes/jungle-wide.webp';
import mountains from './scenes/mountains.webp';
import mountainsWide from './scenes/mountains-wide.webp';
import sea from './scenes/sea.webp';
import seaWide from './scenes/sea-wide.webp';
import snow from './scenes/snow.webp';
import snowWide from './scenes/snow-wide.webp';
import { WIDE } from './wide';

/** The leaderboard's paintings: twice as wide as high for a phone, five times for a wide screen. */
export const SCENES: Readonly<Record<BoardScene, { narrow: string; wide: string }>> = {
  city: { narrow: city, wide: cityWide },
  desert: { narrow: desert, wide: desertWide },
  grass: { narrow: grass, wide: grassWide },
  jungle: { narrow: jungle, wide: jungleWide },
  mountains: { narrow: mountains, wide: mountainsWide },
  sea: { narrow: sea, wide: seaWide },
  snow: { narrow: snow, wide: snowWide },
};

/** The picture of a scene that this screen shows. */
export const sceneUrl = (scene: BoardScene) =>
  window.matchMedia?.(WIDE).matches ? SCENES[scene].wide : SCENES[scene].narrow;
