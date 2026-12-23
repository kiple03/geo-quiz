import { geoGraticule10, geoPath, geoProjection } from 'd3-geo';
import type { WorldTopology } from '../../../data/types';
import { globeShapes } from '../../../game/start/globeDrawing';
import type { GlobeProjection, GlobeView } from '../globeView';
import { cssOf, type GlobeColors } from './landLook';
import { stateIn, type LandLook } from './paintLand';

/** The globe without WebGL: flat colours, and no flags. */
export function drawPlain(
  c: CanvasRenderingContext2D,
  world: WorldTopology,
  { centre, zoom }: GlobeView,
  { width, height, radius }: GlobeProjection,
  colors: GlobeColors,
  look: LandLook,
) {
  c.clearRect(0, 0, width, height);
  c.beginPath();
  c.arc(width / 2, height / 2, radius, 0, 2 * Math.PI);
  c.fillStyle = look.sea;
  c.fill();
  // The same stretched angles as in `project`.
  const projection = geoProjection((x, y) => {
    const angle = Math.acos(Math.min(1, Math.cos(x) * Math.cos(y)));
    const by = angle > 1e-9 ? Math.sin(angle * zoom) / Math.sin(angle) : zoom;
    return [Math.cos(y) * Math.sin(x) * by, Math.sin(y) * by];
  })
    .rotate([-centre[0], -centre[1]])
    .scale(radius)
    .translate([width / 2, height / 2])
    .clipAngle(90 / zoom - 1e-3)
    .precision(0.5);
  const path = geoPath(projection, c);
  c.beginPath();
  path(geoGraticule10());
  c.strokeStyle = cssOf(colors.grid, 0.25);
  c.lineWidth = 0.8;
  c.stroke();
  c.lineJoin = 'round';
  for (const shape of globeShapes(world)) {
    const id = String(shape.id);
    const state = stateIn(look, id);
    c.beginPath();
    path(shape);
    c.fillStyle = !(id in look.tints)
      ? look.quiet
      : state === 'discovered'
        ? look.tints[id]
        : look.ground;
    c.fill();
    if (id in look.tints && state === 'spotted') {
      c.fillStyle = cssOf(colors.pencil, 0.35);
      c.fill();
    }
    c.strokeStyle = look.ink;
    c.lineWidth = 0.7;
    c.stroke();
  }
}
