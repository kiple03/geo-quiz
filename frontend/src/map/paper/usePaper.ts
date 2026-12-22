import { useCallback, useLayoutEffect, useMemo, useRef, useSyncExternalStore } from 'react';
import { motionEnabled } from '../../settings/motion';
import { useTheme } from '../../settings/theme';
import type { PaperColors } from './drawPaper';
import type { LandPath } from './land';
import { canDrawPaper, printPaper } from './paperPress';
import { letterSea } from './seaNames';
import { covers, placeSheet, sheetFor } from './sheet';
import type { PaperSize, PaperView, SheetArea } from './sheet';
import './paper.css';

/** A drawn piece of the map, with what it was drawn from. */
interface Sheet {
  area: SheetArea;
  land: readonly LandPath[];
  colors: string;
  under: HTMLCanvasElement;
  over: HTMLCanvasElement;
  names: HTMLElement;
}

const partsOf = ({ under, names, over }: Sheet) => [under, names, over];

/** The map has to be still this long before it is drawn again, ms: not between two flicks. */
const STILL_MS = 100;
/** Zoomed this much from what is drawn, its lines look wrong. */
const STRETCHED = 2;
/** The new drawing takes over from one of another zoom, and comes in on a bare map. */
const FADE_MS = 180;
/** Below this window width the glows are narrower and the names smaller. */
const PHONE_WIDTH = 640;

/**
 * The last drawing of a map that has gone. Every question has a map of its own, which mostly
 * starts where the last one was: it goes on with this.
 */
let lastSheet: Sheet | null = null;

const DARK_QUERY = '(prefers-color-scheme: dark)';
// jsdom has no matchMedia.
const darkQuery = () =>
  typeof window.matchMedia === 'function' ? window.matchMedia(DARK_QUERY) : null;
const listenToDevice = (listener: () => void) => {
  const query = darkQuery();
  query?.addEventListener('change', listener);
  return () => query?.removeEventListener('change', listener);
};

/** Whether the night theme shows, chosen or the device's. */
function useNight(): boolean {
  const { choice } = useTheme();
  const deviceDark = useSyncExternalStore(listenToDevice, () => darkQuery()?.matches ?? false);
  return choice === 'night' || (choice === 'device' && deviceDark);
}

/** The colour tokens as the canvas takes them: it knows neither variables nor light-dark(). */
function readColors(layer: HTMLElement, night: boolean): PaperColors {
  const probe = document.createElement('i');
  layer.append(probe);
  const read = (token: string) => {
    probe.style.color = `var(${token})`;
    return getComputedStyle(probe).color;
  };
  const colors = {
    coast: read('--map-coast'),
    seaGlow: read('--map-sea-glow'),
    landGlow: read('--map-land-glow'),
    grid: read('--map-lettering'),
    stain: read('--map-stain'),
    night,
  };
  probe.remove();
  return colors;
}

/** A canvas that shows a picture from the worker, without a copy. */
function canvasFor(picture: ImageBitmap, { density }: SheetArea) {
  const canvas = document.createElement('canvas');
  canvas.width = picture.width;
  canvas.height = picture.height;
  canvas.style.width = `${picture.width / density}px`;
  canvas.style.height = `${picture.height / density}px`;
  canvas.getContext('bitmaprenderer')?.transferFromImageBitmap(picture);
  return canvas;
}

const drop = (sheet: Sheet) => {
  sheet.names.remove();
  for (const canvas of [sheet.under, sheet.over]) {
    canvas.remove();
    // Safari keeps a canvas's memory for a while; an empty one has none.
    canvas.width = canvas.height = 0;
  }
};

/**
 * The look of an old printed map (ADR 0048) for a flat map: what lies under and over its SVG,
 * in two layers the map renders (`underRef`, `overRef`). Drawing takes far longer than a frame,
 * so a worker does it, and while the map moves the drawing (larger than the view) is only
 * moved along. It is drawn again once the map is still, or when it no longer covers the view.
 * Wire up `move` to every change of the view, and `hold`
 * and `settle` to the start and end of gestures and glides.
 */
export function usePaper(land: readonly LandPath[]) {
  const underRef = useRef<HTMLDivElement>(null);
  const overRef = useRef<HTMLDivElement>(null);
  const night = useNight();
  const nowRef = useRef({ land, night });
  const viewRef = useRef<{ view: PaperView; size: PaperSize } | null>(null);
  const sheetRef = useRef<Sheet | null>(null);
  const fadingRef = useRef<Sheet[]>([]);
  const heldRef = useRef(false);
  const mountedRef = useRef(false);
  // One drawing at a time.
  const drawingRef = useRef(false);
  const timerRef = useRef<number | undefined>(undefined);

  const place = useCallback((sheet: Sheet) => {
    const at = viewRef.current;
    if (!at) return;
    const { x, y, scale } = placeSheet(sheet.area, at.view, at.size);
    const transform = `translate(${x}px, ${y}px) scale(${scale})`;
    for (const part of partsOf(sheet)) part.style.transform = transform;
  }, []);

  const attach = useCallback(
    (sheet: Sheet) => {
      sheetRef.current = sheet;
      underRef.current?.append(sheet.under, sheet.names);
      overRef.current?.append(sheet.over);
      place(sheet);
    },
    [place],
  );

  /** Shows a new drawing instead of the one there. */
  const swap = useCallback(
    (sheet: Sheet) => {
      const old = sheetRef.current;
      attach(sheet);
      const zoomed = !old || Math.abs(old.area.k / sheet.area.k - 1) > 0.01;
      const fades = zoomed && motionEnabled();
      if (fades) {
        for (const part of partsOf(sheet))
          part.animate([{ opacity: 0 }, {}], { duration: FADE_MS });
      }
      if (!old) return;
      if (!fades) {
        drop(old);
        return;
      }
      for (const part of partsOf(old))
        part.animate([{}, { opacity: 0 }], { duration: FADE_MS, fill: 'forwards' });
      fadingRef.current.push(old);
      window.setTimeout(() => {
        fadingRef.current = fadingRef.current.filter((s) => s !== old);
        drop(old);
      }, FADE_MS);
    },
    [attach],
  );

  /** Draws again if what is there no longer fits the view, the land or the theme. */
  const refresh = useCallback(
    async function redraw() {
      window.clearTimeout(timerRef.current);
      const at = viewRef.current;
      const layer = underRef.current;
      if (!at || !layer || drawingRef.current || !canDrawPaper()) return;
      const { land, night } = nowRef.current;
      const colors = readColors(layer, night);
      const colorKey = Object.values(colors).join();
      const sheet = sheetRef.current;
      const fits =
        sheet &&
        sheet.land === land &&
        sheet.colors === colorKey &&
        Math.abs(sheet.area.k / at.view.k - 1) < 1e-3 &&
        covers(sheet.area, at.view, at.size);
      if (fits) return;

      drawingRef.current = true;
      const area = sheetFor(at.view, at.size, window.devicePixelRatio);
      const phone = window.innerWidth < PHONE_WIDTH;
      const pictures = await printPaper(area, land, colors, phone);
      drawingRef.current = false;
      if (!pictures) return;
      if (!mountedRef.current) {
        pictures.under.close();
        pictures.over.close();
        return;
      }
      swap({
        area,
        land,
        colors: colorKey,
        under: canvasFor(pictures.under, area),
        over: canvasFor(pictures.over, area),
        names: letterSea(area, phone),
      });
      // The map may have moved on meanwhile.
      if (!heldRef.current) void redraw();
    },
    [swap],
  );

  const later = useCallback(() => {
    window.clearTimeout(timerRef.current);
    timerRef.current = window.setTimeout(() => void refresh(), STILL_MS);
  }, [refresh]);

  useLayoutEffect(() => {
    mountedRef.current = true;
    if (lastSheet && !sheetRef.current) {
      attach(lastSheet);
      lastSheet = null;
    }
    return () => {
      mountedRef.current = false;
      window.clearTimeout(timerRef.current);
      fadingRef.current.forEach(drop);
      fadingRef.current = [];
      if (lastSheet) drop(lastSheet);
      lastSheet = sheetRef.current;
      sheetRef.current = null;
    };
  }, [attach]);

  // New land (detail that came in) or the other theme.
  useLayoutEffect(() => {
    nowRef.current = { land, night };
    if (!heldRef.current) void refresh();
  }, [land, night, refresh]);

  const paper = useMemo(
    () => ({
      /** The map shows `view` now, in a box of `size` px (0 where it can't be measured). */
      move(view: PaperView, size: PaperSize) {
        if (!(view.k > 0 && size.width > 0 && size.height > 0)) return;
        viewRef.current = { view, size };
        const sheet = sheetRef.current;
        if (!sheet) {
          void refresh();
          return;
        }
        place(sheet);
        fadingRef.current.forEach(place);
        if (!heldRef.current) {
          later();
          return;
        }
        const stretch = view.k / sheet.area.k;
        if (stretch > STRETCHED || stretch < 1 / STRETCHED || !covers(sheet.area, view, size))
          void refresh();
      },
      hold() {
        heldRef.current = true;
        window.clearTimeout(timerRef.current);
      },
      settle() {
        heldRef.current = false;
        later();
      },
    }),
    [later, place, refresh],
  );
  return { underRef, overRef, paper };
}
