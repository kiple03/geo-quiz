import {
  useEffect,
  useEffectEvent,
  useLayoutEffect,
  useRef,
  useState,
  type RefObject,
} from 'react';
import { FlagImage } from '../../flags/CountryFlag';
import type { MapShape } from '../../map/geometry';
import type { MapView } from '../../map/useMapZoom';
import { nearestX } from '../../map/wrap';

/** A country this narrow on screen (px) is hard to hit: pointing near it is enough. */
const TINY_PX = 14;
/** How near, px: over the sea or a country without a name, and over a named one. */
const NEAR_PX = 10;
const NEAR_ON_NAMED_PX = 4;
/** Pointing this near the foot of the map (px) puts the plate at its top, out of the way. */
const PLATE_ROOM_PX = 80;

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
 * The found country under the mouse, or tapped (issue #138): its flag and name on a plate at the
 * foot of the map, and an ink outline on the map (`.fill-map__pointed-outline`, in each copy).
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
  const plateRef = useRef<HTMLParagraphElement>(null);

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

  const point = useEffectEvent((event: PointerEvent | MouseEvent) => {
    const svg = svgRef.current;
    if (!svg) return;
    const box = svg.getBoundingClientRect();
    const id = (event.target as Element).closest('[data-id]')?.getAttribute('data-id');
    const under = id && named(id) ? id : undefined;
    const x = event.clientX;
    const y = event.clientY;
    setPointed(tinyNear(x, y, box, under ? NEAR_ON_NAMED_PX : NEAR_PX) ?? under);
    plateRef.current?.toggleAttribute('data-top', y > box.bottom - PLATE_ROOM_PX);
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
    <p ref={plateRef} className="fill-map__plate" hidden={!name} aria-hidden="true">
      {name && <FlagImage id={pointed} />}
      <span>{name}</span>
    </p>
  );
}

export default FillMapPointer;
