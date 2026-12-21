import {
  useEffect,
  useEffectEvent,
  useLayoutEffect,
  useRef,
  useState,
  type RefObject,
} from 'react';
import type { MapShape } from '../../map/geometry';
import type { MapView } from '../../map/useMapZoom';
import { nearestX } from '../../map/wrap';

/** A country this narrow on screen (px) is hard to hit: pointing near it is enough. */
const TINY_PX = 14;
/** How near, px: over the sea or a country without a name, and over a named one. */
const NEAR_PX = 10;
const NEAR_ON_NAMED_PX = 4;
/** A country at most this wide on screen (px) has its name beside it, a larger one on it. */
const BESIDE_PX = 24;
/** From a country's middle to a name beside it, px. */
const BESIDE_GAP_PX = 12;
/** From the pointer to a name it would cover, and from a name to the map's edge, px. */
const CLEAR_PX = 8;

interface FillMapPointerProps {
  svgRef: RefObject<SVGSVGElement | null>;
  /** The zoomed layer: the name goes when it moves. */
  layerRef: RefObject<SVGGElement | null>;
  viewRef: RefObject<MapView>;
  shapeById: ReadonlyMap<string, MapShape>;
  /** The name to show for a country, or undefined while it must stay hidden. */
  named: (id: string) => string | undefined;
  /** The path of a country's outline. */
  outlineOf: (shape: MapShape) => string;
}

/**
 * The found country under the mouse, or tapped (issue #138): its name lettered on it as in an
 * atlas, or beside a small one, and an ink outline (`.fill-map__pointed-outline`, in each copy).
 * A component of its own, so pointing never draws the map again. Hidden from screen readers:
 * the map is one image for them (ADR 0047).
 */
function FillMapPointer({
  svgRef,
  layerRef,
  viewRef,
  shapeById,
  named,
  outlineOf,
}: FillMapPointerProps) {
  const [pointed, setPointed] = useState<string | undefined>();
  // Asked again on every draw: a country picked at the end has its name on the map already.
  const name = pointed && named(pointed);
  const nameRef = useRef<HTMLSpanElement>(null);
  /** Where the pointer is on the map, px. */
  const pointerRef = useRef<[number, number]>([0, 0]);

  /** The tiny country nearest the pointer, no further than `within` px. */
  const tinyNear = (x: number, y: number, box: DOMRect, within: number) => {
    const { transform: t, extent, pixelsPerUnit } = viewRef.current;
    if (!pixelsPerUnit) return undefined;
    const px = (x - box.left) / pixelsPerUnit + extent[0][0];
    const py = (y - box.top) / pixelsPerUnit + extent[0][1];
    let nearest: string | undefined;
    let least = within / pixelsPerUnit;
    for (const [id, shape] of shapeById) {
      if (shape.breadth * t.k * pixelsPerUnit > TINY_PX) continue;
      const [sx, sy] = t.apply([nearestX(shape.labelPoint[0], t.invertX(px)), shape.labelPoint[1]]);
      const away = Math.hypot(sx - px, sy - py);
      if (away > least) continue;
      if (!named(id)) continue;
      least = away;
      nearest = id;
    }
    return nearest;
  };

  const outlined = name ? shapeById.get(pointed) : undefined;
  const outline = outlined ? outlineOf(outlined) : '';
  // Set on the elements, as the map isn't drawn again.
  useLayoutEffect(() => {
    svgRef.current
      ?.querySelectorAll('.fill-map__pointed-outline')
      .forEach((path) => path.setAttribute('d', outline));
  }, [svgRef, outline]);

  // Placed once for each country, so it stays still while the pointer moves over it.
  const place = useEffectEvent(() => {
    const label = nameRef.current;
    const svg = svgRef.current;
    if (!label || !svg || !outlined) return;
    const [px, py] = pointerRef.current;
    const { width, height } = svg.getBoundingClientRect();
    const [w, h] = [label.offsetWidth, label.offsetHeight];
    const { transform: t, extent, pixelsPerUnit } = viewRef.current;
    const scale = pixelsPerUnit || 1;
    const [[left, top]] = extent;
    const [lx, ly] = outlined.labelPoint;
    const [sx, sy] = t.apply([nearestX(lx, t.invertX(px / scale + left)), ly]);
    // The country's middle on screen; the pointer when that is out of view (Russia, zoomed in).
    let [x, y] = [(sx - left) * scale, (sy - top) * scale];
    if (x < 0 || x > width || y < 0 || y > height) [x, y] = [px, py];
    const [[x0, y0], [x1, y1]] = outlined.labelBounds;
    if (Math.max(x1 - x0, y1 - y0) * t.k * scale <= BESIDE_PX) {
      const right = x + BESIDE_GAP_PX + w + CLEAR_PX <= width;
      x += (BESIDE_GAP_PX + w / 2) * (right ? 1 : -1);
    } else if (Math.abs(px - x) < w / 2 + CLEAR_PX && Math.abs(py - y) < h / 2 + CLEAR_PX) {
      // Above the pointer, which would cover it.
      y = py - CLEAR_PX - h / 2;
    }
    const within = (at: number, size: number, room: number) =>
      Math.max(size / 2 + CLEAR_PX, Math.min(room - size / 2 - CLEAR_PX, at));
    label.style.left = `${within(x, w, width) - w / 2}px`;
    label.style.top = `${within(y, h, height) - h / 2}px`;
  });
  useLayoutEffect(() => {
    if (name) place();
  }, [pointed, name]);

  const point = useEffectEvent((event: PointerEvent | MouseEvent) => {
    const svg = svgRef.current;
    if (!svg) return;
    const box = svg.getBoundingClientRect();
    const id = (event.target as Element).closest('[data-id]')?.getAttribute('data-id');
    const under = id && named(id) ? id : undefined;
    const x = event.clientX;
    const y = event.clientY;
    setPointed(tinyNear(x, y, box, under ? NEAR_ON_NAMED_PX : NEAR_PX) ?? under);
    pointerRef.current = [x - box.left, y - box.top];
  });

  useEffect(() => {
    const svg = svgRef.current;
    if (!svg) return;
    const hide = () => setPointed(undefined);
    // The map moved under the pointer, by the player or by itself (a country out of view).
    const moved = new MutationObserver(hide);
    if (layerRef.current) moved.observe(layerRef.current, { attributeFilter: ['transform'] });
    const onMove = (event: PointerEvent) => {
      if (event.pointerType === 'touch') return;
      // Not while the map is dragged.
      if (event.buttons) hide();
      else point(event);
    };
    const onLeave = (event: PointerEvent) => {
      if (event.pointerType !== 'touch') hide();
    };
    const onDown = () => hide();
    // A tap (or a click): d3-zoom gives none after a drag.
    const onClick = (event: MouseEvent) => point(event);
    svg.addEventListener('pointermove', onMove);
    svg.addEventListener('pointerleave', onLeave);
    svg.addEventListener('pointerdown', onDown);
    svg.addEventListener('click', onClick);
    return () => {
      svg.removeEventListener('pointermove', onMove);
      svg.removeEventListener('pointerleave', onLeave);
      svg.removeEventListener('pointerdown', onDown);
      moved.disconnect();
      svg.removeEventListener('click', onClick);
    };
  }, [svgRef, layerRef]);

  return (
    <span ref={nameRef} className="fill-map__pointed" hidden={!name} aria-hidden="true">
      {name}
    </span>
  );
}

export default FillMapPointer;
