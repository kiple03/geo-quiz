import { fixtureWorld } from '../test/fixtures';
import { cull, culledPaths, playAgain, showSecondCopy } from './cull';
import { getMapGeometry } from './geometry';

it('hides the paths out of view, on each copy of the map', () => {
  const shapes = new Map(getMapGeometry(fixtureWorld).shapes.map((s) => [s.id, s]));
  const root = document.createElement('div');
  root.innerHTML = [0, 1]
    .map((copy) => `<g data-copy="${copy}"><path data-cull="AAA"/><path data-cull="XXX"/></g>`)
    .join('');
  const paths = culledPaths(root, shapes);
  expect(paths).toHaveLength(2);
  const shown = () => paths.map(({ el }) => el.getAttribute('display') !== 'none');
  const extent: [[number, number], [number, number]] = [
    [0, 0],
    [1000, 660],
  ];
  const x = shapes.get('AAA')!.labelPoint[0];
  const at = (middle: number) =>
    cull(paths, { x: 500 - middle * 4, y: 330 - 330 * 4, k: 4 }, extent);
  at(x);
  expect(shown()).toEqual([true, false]);
  at(x + 1000);
  expect(shown()).toEqual([false, true]);
  at(x + 500);
  expect(shown()).toEqual([false, false]);
});

it('stops the animations of a second copy that is shown again, until the next answer', () => {
  const root = document.createElement('div');
  root.innerHTML = '<g data-copy="0"></g><g data-copy="1"></g>';
  const second = root.querySelector('[data-copy="1"]')!;
  expect(showSecondCopy(root, false, true)).toBe(false);
  expect(second).toHaveAttribute('display', 'none');

  // While the answer is still drawing itself, it does so on both copies.
  expect(showSecondCopy(root, true, false)).toBe(true);
  expect(second).not.toHaveAttribute('display');
  expect(second).not.toHaveAttribute('data-still');

  showSecondCopy(root, false, true);
  expect(showSecondCopy(root, true, true)).toBe(true);
  expect(second).toHaveAttribute('data-still');
  expect(showSecondCopy(root, true, true)).toBe(false);

  playAgain(root);
  expect(second).not.toHaveAttribute('data-still');
});
