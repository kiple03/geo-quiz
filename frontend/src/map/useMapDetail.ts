import { useCallback, useEffect, useMemo, useRef, useState, type RefObject } from 'react';
import { detailLoaders, type DetailLoaders } from '../data/detail';
import type { DetailEntry, DetailIndex, DetailTopology } from '../data/types';
import { motionEnabled } from '../settings/motion';
import {
  DETAIL_DROP_PX,
  DETAIL_LOAD_PX,
  DETAIL_MARGIN,
  DETAIL_SHOW_PX,
  countryDetails,
  degreeBoxes,
  entriesIn,
  projectDetail,
  type CountryDetail,
  type DetailShape,
} from './detail';
import type { MapBounds } from './geometry';
import type { MapView } from './useMapZoom';
import './detail.css';

/** How long the map's own shapes take to fade out over the detail, ms (ADR 0042). */
export const DETAIL_FADE_MS = 200;

/** While the map moves, how often it checks what to load, ms. */
const LOAD_CHECK_MS = 150;

const NONE: ReadonlyMap<string, CountryDetail> = new Map();

/** How far in a map is: its zoom, and px per map unit at zoom 1 (1 for a map in px). */
type DetailView = Pick<MapView, 'k' | 'pixelsPerUnit'>;

/** Waits for a moment the browser has nothing else to do (soon, where it can't tell). */
const idle = () =>
  new Promise<void>((resolve) => {
    if (typeof requestIdleCallback === 'function') {
      requestIdleCallback(() => resolve(), { timeout: 200 });
    } else {
      setTimeout(resolve, 0);
    }
  });

/** What a fading copy keeps of its original's look. */
const COPIED_STYLES = [
  'fill',
  'fill-opacity',
  'stroke',
  'stroke-width',
  'stroke-dasharray',
  'stroke-opacity',
  'stroke-linejoin',
  'vector-effect',
  'opacity',
];

interface MapDetailOptions {
  svgRef: RefObject<SVGSVGElement | null>;
  /**
   * The zoomed layer: its screen matrix turns the screen into map units, and the shapes the
   * detail replaces (`path[data-id]`, hatching `[data-hatch-for]`) are in it. Each copy of
   * the map in it (`[data-copy]`, ADR 0043) has an empty group over its shapes
   * (`[data-fade]`), for the old ones to fade out in.
   */
  layerRef: RefObject<SVGGElement | null>;
  /** False for a map that has no detail: one country's areas (ADR 0069). */
  enabled?: boolean;
  loaders?: DetailLoaders;
}

/**
 * The map's detail (ADR 0042): finer shapes for the countries in view once the map is
 * zoomed in. Files are fetched as the player zooms in, and turned into paths while the map is
 * still; the shapes change only when a gesture or animation has ended, all those in view at
 * once, never piece by piece while the map moves.
 * Returns what to draw for each country with detail, and the zoom callbacks to wire up.
 */
export function useMapDetail({
  svgRef,
  layerRef,
  enabled = true,
  loaders = detailLoaders,
}: MapDetailOptions) {
  const [shown, setShown] = useState(NONE);
  // What is shown, for the callbacks; set together with the state.
  const shownRef = useRef(shown);
  const show = useCallback((next: ReadonlyMap<string, CountryDetail>) => {
    shownRef.current = next;
    setShown(next);
  }, []);
  const viewRef = useRef<DetailView | null>(null);
  const movingRef = useRef(false);
  // Bumped on every gesture start: a swap waiting for files checks it is still wanted.
  const turnRef = useRef(0);
  const indexRef = useRef<DetailIndex | null>(null);
  // Files fetched, then turned into paths (projected) once the map is still.
  const fetchedRef = useRef(new Map<string, DetailTopology>());
  const loadedRef = useRef(new Map<string, DetailShape>());
  const lastCheckRef = useRef(0);
  const mountedRef = useRef(true);
  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  /** The part of the map on screen, in map units, grown by `screens` on each side. */
  const visible = useCallback(
    (screens: number): MapBounds | null => {
      const svg = svgRef.current;
      const matrix = layerRef.current?.getScreenCTM?.();
      if (!svg || !matrix) return null;
      const box = svg.getBoundingClientRect();
      const inverse = matrix.inverse();
      const a = new DOMPoint(box.left, box.top).matrixTransform(inverse);
      const b = new DOMPoint(box.right, box.bottom).matrixTransform(inverse);
      const [dx, dy] = [(b.x - a.x) * screens, (b.y - a.y) * screens];
      return [
        [a.x - dx, a.y - dy],
        [b.x + dx, b.y + dy],
      ];
    },
    [svgRef, layerRef],
  );

  /** Fetches files (a failed one is left out, and asked for again next time). */
  const fetchFiles = useCallback(
    async (entries: readonly DetailEntry[]) => {
      await Promise.allSettled(
        entries.map(async (entry) => {
          if (fetchedRef.current.has(entry.file)) return;
          fetchedRef.current.set(entry.file, await loaders.file(entry));
        }),
      );
    },
    [loaders],
  );

  /**
   * Turns fetched files into paths, one at a moment the browser is idle, and only while the
   * map is still: a large file takes a while, which would cost a frame of a drag. Stops when
   * a gesture starts (`turn` is no longer the latest); true when all of them are done.
   */
  const project = useCallback(async (entries: readonly DetailEntry[], turn: number) => {
    for (const entry of entries) {
      if (loadedRef.current.has(entry.file) || !fetchedRef.current.has(entry.file)) continue;
      await idle();
      if (!mountedRef.current || movingRef.current || turnRef.current !== turn) return false;
      const topology = fetchedRef.current.get(entry.file)!;
      if (!loadedRef.current.has(entry.file)) {
        loadedRef.current.set(entry.file, projectDetail(entry, topology));
      }
    }
    return true;
  }, []);

  /** Fades the shapes about to change out over the new ones: copies, outside React. */
  const fadeOut = useCallback(
    (ids: Iterable<string>) => {
      const layer = layerRef.current;
      if (!layer || !motionEnabled()) return;
      const wanted = [...ids];
      const fadeIn = (map: Element, group: Element) => {
        const old = wanted.flatMap((id) => [
          ...map.querySelectorAll(`path[data-id="${id}"], [data-hatch-for="${id}"]`),
        ]);
        const copies: Element[] = [];
        for (const el of old) {
          const copy = el.cloneNode(false) as SVGElement;
          copy.removeAttribute('data-id');
          copy.removeAttribute('data-hatch-for');
          // Its colours, which may come from selectors that don't reach the copy. Through
          // CSSOM, which the site's CSP allows (a style attribute it would not).
          const style = getComputedStyle(el);
          for (const name of COPIED_STYLES) {
            copy.style.setProperty(name, style.getPropertyValue(name));
          }
          copies.push(copy);
        }
        if (copies.length === 0) return;
        const fading = document.createElementNS('http://www.w3.org/2000/svg', 'g');
        fading.setAttribute('class', 'map-detail-fading');
        fading.append(...copies);
        group.append(fading);
        window.setTimeout(() => fading.remove(), DETAIL_FADE_MS + 50);
      };
      for (const map of layer.querySelectorAll('[data-copy]')) {
        const group = map.querySelector('[data-fade]');
        // Not the copy out of view.
        if (group && map.getAttribute('display') !== 'none') fadeIn(map, group);
      }
    },
    [layerRef],
  );

  /**
   * Loads what the view needs and, when the map is still (`ended`), shows the detail of the
   * countries in view once all their files are there.
   */
  const check = useCallback(
    async (ended: boolean) => {
      const view = viewRef.current;
      if (!enabled || !view || !(view.pixelsPerUnit > 0)) return;
      const px = view.k * view.pixelsPerUnit;
      if (px < DETAIL_DROP_PX) {
        // Back to the map's own shapes: they look the same from here.
        if (ended && shownRef.current.size > 0) show(NONE);
        if (px < DETAIL_LOAD_PX) return;
      }
      const around = visible(DETAIL_MARGIN);
      const inView = visible(0);
      if (!around || !inView) return;
      const turn = turnRef.current;
      try {
        indexRef.current ??= await loaders.index();
      } catch {
        return; // no detail this time; the map keeps its own shapes
      }
      const entries = indexRef.current.files;
      const nearby = entriesIn(entries, degreeBoxes(around));
      const fetching = fetchFiles(nearby);
      if (!ended) return;
      if (px < DETAIL_SHOW_PX) {
        // Not shown yet: get the paths ready for when it is.
        void fetching.then(() => project(nearby, turn));
        return;
      }

      // All of the view at once: wait for its files (a failed one leaves its country as it is).
      const needed = entriesIn(entries, degreeBoxes(inView));
      await fetchFiles(needed);
      if (!(await project(needed, turn))) return;
      if (!mountedRef.current || movingRef.current || turnRef.current !== turn) return;

      const shapes = nearby.flatMap((entry) => loadedRef.current.get(entry.file) ?? []);
      const next = countryDetails(shapes);
      const now = shownRef.current;
      const changed = needed
        .map((entry) => entry.id)
        .filter((id) => next.get(id)?.fill !== now.get(id)?.fill);
      if (changed.length === 0 && next.size === now.size) {
        void fetching.then(() => project(nearby, turn));
        return;
      }
      fadeOut(new Set(changed));
      show(next);
      // The rest of the view's surroundings, ready for the next swap.
      void fetching.then(() => project(nearby, turn));
    },
    [enabled, fadeOut, fetchFiles, loaders, project, show, visible],
  );

  const callbacks = useMemo(
    () => ({
      onZoom(view: DetailView) {
        viewRef.current = view;
        const now = performance.now();
        if (now - lastCheckRef.current < LOAD_CHECK_MS) return;
        lastCheckRef.current = now;
        void check(!movingRef.current);
      },
      onZoomStart() {
        movingRef.current = true;
        turnRef.current++;
      },
      onZoomEnd() {
        movingRef.current = false;
        void check(true);
      },
    }),
    [check],
  );

  return { detail: shown, ...callbacks };
}
