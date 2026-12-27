import {
  useEffect,
  useEffectEvent,
  useImperativeHandle,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type Ref,
  type RefObject,
} from 'react';
import { createPortal } from 'react-dom';
import type { ShapePath } from '../../map/detail';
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
/** A lifted country, px: how much larger in all, how far up, and where its shadow falls. */
const LIFT_GROW_PX = 7;
const LIFT_MAX_GROWTH = 0.25;
const LIFT_UP_PX = 2;
const LIFT_SHADOW_PX = [3, 4] as const;

export interface FillMapHandle {
  /** Lifts and names a found country from outside the map (its flag); undefined ends it. */
  point: (id: string | undefined) => void;
}

interface FillMapPointerProps {
  handleRef?: Ref<FillMapHandle>;
  svgRef: RefObject<SVGSVGElement | null>;
  /** The zoomed layer: the name goes when it moves. */
  layerRef: RefObject<SVGGElement | null>;
  viewRef: RefObject<MapView>;
  shapeById: ReadonlyMap<string, MapShape>;
  /** The width of a map that goes round, else Infinity. */
  around: number;
  /** The name to show for a country, or undefined while it must stay hidden. */
  named: (id: string) => string | undefined;
  /** A country's land and its outline, as fine as the map draws them. */
  fills: (shape: MapShape) => ShapePath[];
  outline: (shape: MapShape) => ShapePath[];
  /** The class that colours a country that can be lifted; undefined to only outline it. */
  liftedAs: (id: string) => string | undefined;
}

/** What is pointed at, and how the map stood then: any move of the map ends it. */
interface Pointed {
  id: string;
  /** Screen px per map unit. */
  scale: number;
  /** Where the lifted country is drawn: `.fill-map__lift` in each copy of the map. */
  hosts: Element[];
}

/**
 * The transforms of a lifted country and its shadow, in map units. It grows from the middle of
 * all its parts by the same px whatever its size, so far-off parts (Alaska) stay where they are.
 */
function liftOf({ bounds: [[x0, y0], [x1, y1]] }: MapShape, scale: number) {
  const size = Math.max(x1 - x0, y1 - y0, 1e-6) * scale;
  const k = 1 + Math.min(LIFT_MAX_GROWTH, LIFT_GROW_PX / size);
  const at = (dx: number, dy: number) => {
    const x = ((x0 + x1) / 2) * (1 - k) + dx / scale;
    const y = ((y0 + y1) / 2) * (1 - k) + dy / scale;
    return { '--lift': `translate(${x}px, ${y}px) scale(${k})` } as CSSProperties;
  };
  return { country: at(0, -LIFT_UP_PX), shadow: at(...LIFT_SHADOW_PX) };
}

/**
 * The found country under the mouse, or tapped (issue #138): its name lettered on it as in an
 * atlas, or beside a small one, and the country lifted off the map with an ink outline.
 * A component of its own, so pointing never draws the map again. Hidden from screen readers:
 * the map is one image for them (ADR 0047).
 */
function FillMapPointer({
  handleRef,
  svgRef,
  layerRef,
  viewRef,
  shapeById,
  around,
  named,
  fills,
  outline,
  liftedAs,
}: FillMapPointerProps) {
  const [pointed, setPointed] = useState<Pointed | undefined>();
  // Asked again on every draw: a country picked at the end has its name on the map already.
  const id = pointed?.id;
  const name = id && named(id);
  const nameRef = useRef<HTMLSpanElement>(null);
  /** Where the pointer is on the map, px; null when it is on a flag instead. */
  const pointerRef = useRef<[number, number] | null>(null);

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
      const [sx, sy] = t.apply([
        nearestX(shape.labelPoint[0], t.invertX(px), around),
        shape.labelPoint[1],
      ]);
      const away = Math.hypot(sx - px, sy - py);
      if (away > least) continue;
      if (!named(id)) continue;
      least = away;
      nearest = id;
    }
    return nearest;
  };

  const outlined = name ? shapeById.get(id!) : undefined;

  // Placed once for each country, so it stays still while the pointer moves over it.
  const place = useEffectEvent(() => {
    const label = nameRef.current;
    const svg = svgRef.current;
    if (!label || !svg || !outlined) return;
    const { width, height } = svg.getBoundingClientRect();
    const pointer = pointerRef.current;
    const [px, py] = pointer ?? [width / 2, height / 2];
    const [w, h] = [label.offsetWidth, label.offsetHeight];
    const { transform: t, extent, pixelsPerUnit } = viewRef.current;
    const scale = pixelsPerUnit || 1;
    const [[left, top]] = extent;
    const [lx, ly] = outlined.labelPoint;
    const [sx, sy] = t.apply([nearestX(lx, t.invertX(px / scale + left), around), ly]);
    // The country's middle on screen; the pointer when that is out of view (Russia, zoomed in).
    let [x, y] = [(sx - left) * scale, (sy - top) * scale];
    const outside = x < 0 || x > width || y < 0 || y > height;
    label.style.visibility = outside && !pointer ? 'hidden' : '';
    if (outside) [x, y] = [px, py];
    const [[x0, y0], [x1, y1]] = outlined.labelBounds;
    if (Math.max(x1 - x0, y1 - y0) * t.k * scale <= BESIDE_PX) {
      const right = x + BESIDE_GAP_PX + w + CLEAR_PX <= width;
      x += (BESIDE_GAP_PX + w / 2) * (right ? 1 : -1);
    } else if (
      pointer &&
      Math.abs(px - x) < w / 2 + CLEAR_PX &&
      Math.abs(py - y) < h / 2 + CLEAR_PX
    ) {
      // Above the pointer, which would cover it.
      y = py - CLEAR_PX - h / 2;
    }
    const within = (at: number, size: number, room: number) =>
      Math.max(size / 2 + CLEAR_PX, Math.min(room - size / 2 - CLEAR_PX, at));
    label.style.left = `${within(x, w, width) - w / 2}px`;
    label.style.top = `${within(y, h, height) - h / 2}px`;
  });
  useLayoutEffect(() => {
    if (!name) return;
    place();
    // A name lettered on the map gives way to this one.
    const lettered = svgRef.current?.querySelector(`[data-letters="${id}"]`);
    lettered?.setAttribute('data-pointed', '');
    return () => lettered?.removeAttribute('data-pointed');
  }, [id, name, svgRef]);

  const show = (next: string | undefined) => {
    const { transform, pixelsPerUnit } = viewRef.current;
    setPointed((now) => {
      if (now?.id === next) return now;
      if (!next) return undefined;
      const hosts = [...(svgRef.current?.querySelectorAll('.fill-map__lift') ?? [])];
      return { id: next, scale: transform.k * (pixelsPerUnit || 1), hosts };
    });
  };

  const point = useEffectEvent((event: PointerEvent | MouseEvent) => {
    const svg = svgRef.current;
    if (!svg) return;
    const box = svg.getBoundingClientRect();
    const target = (event.target as Element).closest('[data-id]')?.getAttribute('data-id');
    const under = target && named(target) ? target : undefined;
    const x = event.clientX;
    const y = event.clientY;
    const next = tinyNear(x, y, box, under ? NEAR_ON_NAMED_PX : NEAR_PX) ?? under;
    show(next);
    pointerRef.current = [x - box.left, y - box.top];
  });

  useImperativeHandle(handleRef, () => ({
    point: (id) => {
      show(id);
      pointerRef.current = null;
    },
  }));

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

  const lifted = () => {
    if (!pointed || !outlined) return null;
    const land = fills(outlined).map(({ d, clip }, i) => <path key={i} d={d} clipPath={clip} />);
    const lines = outline(outlined).map(({ d, clip }, i) => (
      <path key={`line-${i}`} className="fill-map__outline" d={d} clipPath={clip} />
    ));
    const colour = liftedAs(pointed.id);
    if (!colour) return lines;
    const { country, shadow } = liftOf(outlined, pointed.scale);
    return (
      <>
        <g className="fill-map__lifted fill-map__lifted-shadow" style={shadow}>
          {land}
        </g>
        <g className={`fill-map__lifted ${colour}`} style={country}>
          {land}
          {lines}
        </g>
      </>
    );
  };

  return (
    <>
      <span ref={nameRef} className="fill-map__pointed" hidden={!name} aria-hidden="true">
        {name}
      </span>
      {/* Keyed by the country, so each one lifts anew. */}
      {pointed?.hosts.map((host, copy) =>
        createPortal(<g key={pointed.id}>{lifted()}</g>, host, String(copy)),
      )}
    </>
  );
}

export default FillMapPointer;
