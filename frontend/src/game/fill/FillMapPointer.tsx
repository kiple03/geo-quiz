import { useEffect, useEffectEvent, useRef, useState, type RefObject } from 'react';
import type { MapShape } from '../../map/geometry';
import type { MapView } from '../../map/useMapZoom';
import { nearestX } from '../../map/wrap';

/** A country this narrow on screen (px) is hard to hit: pointing near it is enough. */
const TINY_PX = 14;
/** How near, px: over the sea or a country without a name, and over a named one. */
const NEAR_PX = 10;
const NEAR_ON_NAMED_PX = 4;

interface FillMapPointerProps {
  svgRef: RefObject<SVGSVGElement | null>;
  /** The zoomed layer: the name goes when it moves. */
  layerRef: RefObject<SVGGElement | null>;
  viewRef: RefObject<MapView>;
  shapeById: ReadonlyMap<string, MapShape>;
  /** The name to show for a country, or undefined while it must stay hidden. */
  named: (id: string) => string | undefined;
}

/**
 * The name of the found country under the mouse, or tapped, beside the pointer (issue #138).
 * A component of its own, so pointing never draws the map again. Hidden from screen readers:
 * the map is one image for them (ADR 0047).
 */
function FillMapPointer({ svgRef, layerRef, viewRef, shapeById, named }: FillMapPointerProps) {
  const [pointed, setPointed] = useState<string | undefined>();
  // Asked again on every draw: a country picked at the end has its name on the map already.
  const name = pointed && named(pointed);
  const labelRef = useRef<HTMLSpanElement>(null);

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

  const point = useEffectEvent((event: PointerEvent | MouseEvent) => {
    const svg = svgRef.current;
    if (!svg) return;
    const box = svg.getBoundingClientRect();
    const id = (event.target as Element).closest('[data-id]')?.getAttribute('data-id');
    const under = id && named(id) ? id : undefined;
    const x = event.clientX;
    const y = event.clientY;
    setPointed(tinyNear(x, y, box, under ? NEAR_ON_NAMED_PX : NEAR_PX) ?? under);
    const label = labelRef.current;
    if (!label) return;
    // On the pointer's side with room, so the name never runs off the map.
    label.style.left = `${x - box.left}px`;
    label.style.top = `${y - box.top}px`;
    label.toggleAttribute('data-left', x - box.left > box.width / 2);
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
    <span ref={labelRef} className="fill-map__pointed" hidden={!name} aria-hidden="true">
      {name}
    </span>
  );
}

export default FillMapPointer;
