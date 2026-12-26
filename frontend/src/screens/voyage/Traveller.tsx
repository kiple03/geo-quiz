import type { CSSProperties } from 'react';
import type { Ride } from '../../data/voyage';
import boatUrl from './boat.webp';
import { SHEETS } from './rides';
import './Traveller.css';

/** The boat, or what the player rides over land, on the painting (`--px`). */
function Traveller({ ride, at, part }: { ride: Ride; at: number; part?: 'ride' | 'ship' }) {
  if (ride === 'boat') {
    return (
      <span
        className="journey-boat"
        data-part={part ?? 'ride'}
        style={{ '--from': at } as CSSProperties}
      >
        <img src={boatUrl} alt="" width={254} height={150} draggable={false} />
      </span>
    );
  }
  const { url, width, height, frames, still, middle, top } = SHEETS[ride];
  return (
    <span
      className="journey-ride"
      data-part={part ?? 'ride'}
      data-frames={frames}
      style={
        {
          '--from': at - middle,
          '--top': top,
          '--width': width,
          '--height': height,
          backgroundImage: `url(${url})`,
          backgroundSize: `100% ${frames * 100}%`,
          backgroundPositionY: `${(still / (frames - 1)) * 100}%`,
        } as CSSProperties
      }
    />
  );
}

export default Traveller;
