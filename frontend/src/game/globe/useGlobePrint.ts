import { useCallback, useEffect, useRef, useState, type RefObject } from 'react';
import type { WorldTopology } from '../../data/types';
import type { PaperColors } from '../../map/paper/drawPaper';
import { readColors } from '../../map/paper/paperColors';
import { RADIUS, SIZE, type Centre } from '../start/globeDrawing';
import { canPrintGlobe, printGlobe } from './globePress';
import type { GlobePaint } from './paintGlobe';

/** Room round the globe in its picture, in the globes' units. */
export const PAD = 24;
export const VIEW = SIZE + 2 * PAD;

/** A picture of the globe to have drawn. */
export interface Print {
  world: WorldTopology;
  centre: Centre;
  /** The picture's side, px; nothing is drawn at 0. */
  side: number;
  night: boolean;
  zoom?: number;
  paint?: GlobePaint;
  /** Drawn less finely, for a globe that is moving. */
  quick?: boolean;
}

interface GlobeLayers {
  /** Holds both canvases; gets `data-drawn` with the first picture. */
  layer: RefObject<HTMLElement | null>;
  globe: RefObject<HTMLCanvasElement | null>;
  /** The paper and shade, over the globe and its marks. */
  cover: RefObject<HTMLCanvasElement | null>;
}

/**
 * Printed globes on two canvases (ADR 0048): `print` has one drawn by the worker, or the last
 * one asked for once there is time, and `onShown` hears of each as it shows. `printed` is false
 * where there are no workers: the globe is then drawn plainly, in SVG.
 */
export function useGlobePrint(
  { layer, globe, cover }: GlobeLayers,
  onShown: (shown: Print) => void,
): { printed: boolean; print: (next: Print) => void } {
  const [printed, setPrinted] = useState(canPrintGlobe);
  const covered = useRef({ key: '', density: 0 });
  const colors = useRef<{ night: boolean; read: PaperColors } | null>(null);
  // The picture to draw next, while one is being drawn.
  const wanted = useRef<Print | null>(null);
  const printing = useRef(false);
  const shown = useRef(onShown);
  useEffect(() => {
    shown.current = onShown;
  });

  const print = useCallback(
    async (next: Print) => {
      wanted.current = next;
      if (printing.current) return;
      while (wanted.current) {
        const job: Print = wanted.current;
        wanted.current = null;
        if (!layer.current || job.side <= 0) return;
        const { world, centre, side, night, zoom, paint } = job;
        const finest = Math.min(2, Math.max(1, window.devicePixelRatio));
        const quick = job.quick ?? false;
        const box = { side, pad: PAD, zoom, quick, density: quick ? 1 : finest };
        const key = `${side} ${zoom} ${night}`;
        // A finer cover than asked for will do, a coarser one won't.
        const withCover = covered.current.key !== key || covered.current.density < box.density;
        if (colors.current?.night !== night) {
          colors.current = { night, read: readColors(layer.current, night) };
        }
        printing.current = true;
        const done = await printGlobe(world, {
          centre,
          box,
          colors: colors.current.read,
          cover: withCover,
          paint,
        });
        printing.current = false;
        if (!done) setPrinted(false);
        if (!done || !globe.current || !cover.current || !layer.current) return;
        put(globe.current, done.globe);
        if (done.cover) {
          put(cover.current, done.cover);
          covered.current = { key, density: box.density };
        }
        layer.current.setAttribute('data-drawn', '');
        shown.current(job);
      }
    },
    [layer, globe, cover],
  );
  return { printed, print: useCallback((next: Print) => void print(next), [print]) };
}

/** Shows a picture from the worker, without a copy. */
function put(canvas: HTMLCanvasElement, picture: ImageBitmap) {
  canvas.width = picture.width;
  canvas.height = picture.height;
  canvas.getContext('bitmaprenderer')?.transferFromImageBitmap(picture);
}

/** Degree marks round the globe, every 5°, longer every 30°; px at `unit` units a px. */
export function ticks(unit: number): string {
  return Array.from({ length: 72 }, (_, i) => {
    const [x, y] = [Math.cos((i * Math.PI) / 36), Math.sin((i * Math.PI) / 36)];
    const at = (r: number) => `${(SIZE / 2 + r * x).toFixed(1)},${(SIZE / 2 + r * y).toFixed(1)}`;
    return `M${at(RADIUS + 3 * unit)}L${at(RADIUS + (i % 6 ? 6 : 9) * unit)}`;
  }).join('');
}
