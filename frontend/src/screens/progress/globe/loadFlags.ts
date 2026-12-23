import { flagUrl } from '../../../data/load';

const WIDTH = 256;
const HEIGHT = 192;
/** This many are loaded at a time. */
const AT_ONCE = 8;

/**
 * These countries' flags as pictures; one that can't be loaded is left out. On the page, as
 * workers can't read SVG. `isWanted` false stops it.
 */
export async function loadFlags(
  ids: readonly string[],
  isWanted: () => boolean,
): Promise<[string, ImageBitmap][]> {
  const left = [...ids];
  const loaded: [string, ImageBitmap][] = [];
  const work = async () => {
    for (let id = left.shift(); id !== undefined && isWanted(); id = left.shift()) {
      const flag = await loadFlag(id).catch(() => null);
      if (flag) loaded.push([id, flag]);
    }
  };
  await Promise.all(Array.from({ length: AT_ONCE }, work));
  return loaded;
}

async function loadFlag(id: string): Promise<ImageBitmap> {
  // Its size makes the browser draw the SVG that large, instead of enlarging it.
  const image = new Image(WIDTH, HEIGHT);
  image.src = flagUrl(id);
  await image.decode();
  const canvas = new OffscreenCanvas(WIDTH, HEIGHT);
  canvas.getContext('2d')!.drawImage(image, 0, 0, WIDTH, HEIGHT);
  return canvas.transferToImageBitmap();
}
