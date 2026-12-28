import type { GameData } from '../../data/load';
import { OutlineShape } from './OutlineSheet';

/** The shape that was asked, beside the country's name in the results' log. */
function OutlineThumb({ data, id }: { data: GameData; id: string }) {
  // Not required: a Daily voyage or a kept round may show its log without the shapes.
  const outline = data.datasets.outlines?.get(id);
  return outline ? <OutlineShape outline={outline} className="outline-thumb" /> : null;
}

export default OutlineThumb;
