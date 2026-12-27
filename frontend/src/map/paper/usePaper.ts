import { useCallback, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { motionEnabled } from '../../settings/motion';
import { goesRound, type MapGeometry } from '../geometry';
import { readColors, useNight } from './paperColors';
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
/** The whole map comes in from the bare sea. */
const FIRST_FADE_MS = 250;
/** A map without its paper is better than none: shown if the drawing takes this long. */
const MOST_WAIT_MS = 3000;
/** Below this window width the glows are narrower and the names smaller. */
const PHONE_WIDTH = 640;

type PaperMap = Pick<MapGeometry, 'key' | 'around' | 'grid'>;

/**
 * The last drawing of each map that has gone. Every question has a map of its own, which mostly
 * starts where the last one was: it goes on with this. Only of maps shown together (the US with
 * Alaska and Hawaii), as they take a lot of memory.
 */
const lastSheets = new Map<PaperMap['key'], Sheet>();
const familyOf = (key: string) => key.split('/')[0];

/** A canvas that shows a picture from the worker, without a copy. */
function canvasFor(picture: ImageBitmap, density: number) {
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
 *
 * Until its first drawing is there the map (the SVG beside the layers) isn't shown, only the
 * sea; then all of it fades in. `onWaited` gets the time (`Date.now()`) that wait began. The
 * first drawing is just the view, to be quick; `unhurried` leaves that out, for a map that
 * isn't shown at first.
 */
export function usePaper(
  map: PaperMap,
  land: readonly LandPath[],
  { onWaited, unhurried = false }: { onWaited?: (from: number) => void; unhurried?: boolean } = {},
) {
  const underRef = useRef<HTMLDivElement>(null);
  const overRef = useRef<HTMLDivElement>(null);
  const night = useNight();
  // The map stays the same as long as the component does.
  const [{ key, around, grid }] = useState(map);
  const nowRef = useRef({ land, night });
  const viewRef = useRef<{ view: PaperView; size: PaperSize } | null>(null);
  const sheetRef = useRef<Sheet | null>(null);
  const fadingRef = useRef<Sheet[]>([]);
  const heldRef = useRef(false);
  const mountedRef = useRef(false);
  // One drawing at a time.
  const drawingRef = useRef(false);
  const timerRef = useRef<number | undefined>(undefined);
  // The map while it isn't shown, and since when.
  const waitRef = useRef<{ map: HTMLElement; from: number; timer: number } | null>(null);
  // Shown once, a map is never hidden again, with or without a drawing.
  const shownRef = useRef(false);
  const waitedRef = useRef(onWaited);
  useLayoutEffect(() => {
    waitedRef.current = onWaited;
  });

  /** Ends the wait: the map shows. */
  const show = useCallback(() => {
    const waited = waitRef.current;
    if (!waited) return;
    shownRef.current = true;
    window.clearTimeout(waited.timer);
    waitRef.current = null;
    delete waited.map.dataset.paperWaits;
    if (motionEnabled()) {
      for (const part of waited.map.querySelectorAll(':scope > svg, :scope > .paper-map'))
        part.animate([{ opacity: 0 }, {}], { duration: FIRST_FADE_MS, easing: 'ease-out' });
    }
    waitedRef.current?.(waited.from);
  }, []);

  const wait = useCallback(() => {
    const map = underRef.current?.parentElement;
    if (!map || shownRef.current || waitRef.current || sheetRef.current || !canDrawPaper()) return;
    map.dataset.paperWaits = '';
    waitRef.current = { map, from: Date.now(), timer: window.setTimeout(show, MOST_WAIT_MS) };
  }, [show]);

  const place = useCallback(
    (sheet: Sheet) => {
      const at = viewRef.current;
      if (!at) return;
      const { x, y, scale } = placeSheet(sheet.area, at.view, at.size, around);
      const transform = `translate(${x}px, ${y}px) scale(${scale})`;
      for (const part of partsOf(sheet)) part.style.transform = transform;
    },
    [around],
  );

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
      if (!old && waitRef.current) {
        show();
        return;
      }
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
    [attach, show],
  );

  /** Draws again if what is there no longer fits the view, the land or the theme. */
  const refresh = useCallback(
    async function redraw() {
      window.clearTimeout(timerRef.current);
      const at = viewRef.current;
      const layer = underRef.current;
      if (!canDrawPaper()) show();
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
        !sheet.area.bare &&
        covers(sheet.area, at.view, at.size, around);
      if (fits) return;

      drawingRef.current = true;
      const area = sheetFor(
        at.view,
        at.size,
        window.devicePixelRatio,
        !sheet && !unhurried,
        around,
      );
      const phone = window.innerWidth < PHONE_WIDTH;
      const pictures = await printPaper(area, land, colors, phone, { around, grid });
      drawingRef.current = false;
      if (!pictures) {
        show();
        return;
      }
      if (!mountedRef.current) {
        pictures.under.close();
        pictures.over.close();
        return;
      }
      swap({
        area,
        land,
        colors: colorKey,
        under: canvasFor(pictures.under, area.density),
        over: canvasFor(pictures.over, area.density),
        names: goesRound({ around }) ? letterSea(area, phone) : document.createElement('div'),
      });
      // The map may have moved on meanwhile.
      if (!heldRef.current) void redraw();
    },
    [swap, show, unhurried, around, grid],
  );

  const later = useCallback(() => {
    window.clearTimeout(timerRef.current);
    timerRef.current = window.setTimeout(() => void refresh(), STILL_MS);
  }, [refresh]);

  useLayoutEffect(() => {
    mountedRef.current = true;
    shownRef.current = false;
    if (!lastSheets.has(key)) wait();
    return () => {
      mountedRef.current = false;
      window.clearTimeout(waitRef.current?.timer);
      waitRef.current = null;
      window.clearTimeout(timerRef.current);
      fadingRef.current.forEach(drop);
      fadingRef.current = [];
      for (const [other, sheet] of lastSheets) {
        if (other !== key && familyOf(other) === familyOf(key)) continue;
        drop(sheet);
        lastSheets.delete(other);
      }
      if (sheetRef.current) lastSheets.set(key, sheetRef.current);
      sheetRef.current = null;
    };
  }, [wait, key]);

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
        const lastSheet = lastSheets.get(key);
        if (!sheetRef.current && lastSheet && underRef.current) {
          // Another map's drawing, if it does for this one.
          const { area } = lastSheet;
          const stretch = view.k / area.k;
          const does =
            covers(area, view, size, around) && stretch < STRETCHED && stretch > 1 / STRETCHED;
          if (does) attach(lastSheet);
          else drop(lastSheet);
          lastSheets.delete(key);
        }
        const sheet = sheetRef.current;
        if (!sheet) {
          wait();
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
        if (
          stretch > STRETCHED ||
          stretch < 1 / STRETCHED ||
          !covers(sheet.area, view, size, around)
        )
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
    [attach, later, place, refresh, wait, key, around],
  );
  return { underRef, overRef, paper };
}
