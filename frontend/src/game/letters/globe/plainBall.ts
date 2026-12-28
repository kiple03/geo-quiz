import { geoGraticule10, geoOrthographic, geoPath } from 'd3-geo';
import type { WorldTopology } from '../../../data/types';
import { globeShapes } from '../../start/globeDrawing';
import type { Mark, SheetColors } from './sheet';

/** The printed globe without WebGL: the same in flat colours. */
export function drawPlainBall(
  canvas: HTMLCanvasElement,
  world: WorldTopology,
  centre: readonly [number, number],
  { colors, marks }: { colors: SheetColors; marks: readonly Mark[] },
) {
  const size = Math.round(canvas.clientWidth * window.devicePixelRatio);
  const c = size ? canvas.getContext('2d') : null;
  if (!c) return;
  if (canvas.width !== size) canvas.width = canvas.height = size;
  c.clearRect(0, 0, size, size);
  const projection = geoOrthographic()
    .rotate([-centre[0], -centre[1]])
    .scale(size / 2 - 1)
    .translate([size / 2, size / 2]);
  const path = geoPath(projection, c);
  c.beginPath();
  path({ type: 'Sphere' });
  c.fillStyle = colors.sea;
  c.fill();
  c.beginPath();
  path(geoGraticule10());
  c.strokeStyle = colors.lettering;
  c.globalAlpha = 0.3;
  c.stroke();
  c.globalAlpha = 1;
  const byId = new Map(marks.map((mark) => [mark.id, mark]));
  for (const shape of globeShapes(world)) {
    const mark = byId.get(String(shape.id));
    c.beginPath();
    path(shape);
    c.fillStyle = mark ? (mark.ink ?? colors.red) : colors.land;
    c.strokeStyle = mark ? colors.coast : colors.land;
    c.fill();
    c.stroke();
  }
  for (const { at, ink } of marks) {
    c.beginPath();
    path({ type: 'Point', coordinates: [...at] });
    c.fillStyle = ink ?? colors.red;
    c.fill();
  }
}
