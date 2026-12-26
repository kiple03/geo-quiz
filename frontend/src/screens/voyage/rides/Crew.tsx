import type { CSSProperties } from 'react';
import type { Ride, Stop, Stretch } from '../../../data/voyage';
import {
  BOAT,
  CREW,
  CREW_SHEET,
  LAND,
  ON_FOOT,
  RIDES,
  STILL,
  pictureAt,
  sheetSize,
  teamPicture,
  type Sheet,
} from './rides';
import './Crew.css';

/** A picture of a sheet, standing at `x`, `y` in its box (`--px`). */
function Sprite({
  sheet,
  row,
  column = 0,
  at: [x, y],
  hidden = false,
  ...data
}: {
  sheet: Sheet;
  row: number;
  column?: number;
  at: readonly [x: number, y: number];
  hidden?: boolean;
  'data-part'?: string;
  'data-team'?: boolean;
  'data-animal'?: number;
  'data-rider'?: number;
}) {
  return (
    <span
      className="journey-sprite"
      {...data}
      style={
        {
          '--left': -sheet.middle,
          '--top': -sheet.foot,
          '--width': sheet.width,
          '--height': sheet.height,
          transform: `translate(calc(${x} * var(--px)), calc(${y} * var(--px)))`,
          backgroundImage: `url(${sheet.url})`,
          backgroundSize: sheetSize(sheet),
          backgroundPosition: pictureAt(sheet, row, column),
          opacity: hidden ? 0 : undefined,
        } as CSSProperties
      }
    />
  );
}

/** A ride on the painting (`--px`), with the crew on it or left behind. */
function RideAt({
  ride,
  at,
  crew = false,
  part,
}: {
  ride: Ride;
  at: number;
  crew?: boolean;
  part?: string;
}) {
  const { sheet, herd, car, seats, ground } = RIDES[ride];
  const rider = (p: number, hidden: boolean) => (
    <Sprite
      key={p}
      sheet={CREW_SHEET}
      row={STILL}
      column={p}
      at={[seats[p][0], seats[p][1] - ground]}
      hidden={hidden}
      data-rider={p}
    />
  );
  return (
    <span
      className={`journey-ride journey-ride--${ride}`}
      data-part={part}
      style={{ '--at': at, '--ground': ground } as CSSProperties}
    >
      {!sheet && (
        <span className="journey-boat">
          <img src={BOAT[0]} alt="" draggable={false} />
          {CREW.map((p) => rider(p, !crew))}
          <img src={BOAT[1]} alt="" draggable={false} />
        </span>
      )}
      {sheet && !herd && (
        <>
          <Sprite
            sheet={sheet}
            row={teamPicture(
              ride,
              CREW.map(() => crew),
              null,
            )}
            at={[0, 0]}
            data-team
          />
          {/* Seen while only some of them are on it. */}
          {!car && CREW.map((p) => rider(p, true))}
        </>
      )}
      {sheet &&
        herd &&
        // The first one is in front.
        CREW.toReversed().map((p) => (
          <Sprite
            key={p}
            sheet={sheet}
            row={crew ? 0 : STILL}
            column={p}
            at={[seats[p][0], 0]}
            data-animal={p}
          />
        ))}
    </span>
  );
}

/** The rides the crew left where they changed, at a dock or a camp. */
export function LeftBehind({ stops }: { stops: readonly Stop[] }) {
  return stops.map(({ ride, at }) => ride && <RideAt key={`${ride} ${at}`} ride={ride} at={at} />);
}

/**
 * The crew and the rides of a day's journey, all standing: where it begins, or once `arrived`
 * where it ends. `filmTrip` moves them between the two.
 */
function Crew({ way, arrived = false }: { way: readonly Stretch[]; arrived?: boolean }) {
  const here = arrived ? way.length - 1 : 0;
  const placeOf = ({ from, to }: Stretch) => (arrived ? to : from);
  return (
    <>
      {way.map(
        (stretch, i) =>
          stretch.ride && (
            <RideAt
              key={i}
              ride={stretch.ride}
              at={placeOf(stretch)}
              crew={i === here}
              part={`ride-${i}`}
            />
          ),
      )}
      {CREW.map((p) => (
        <Sprite
          key={p}
          sheet={CREW_SHEET}
          row={STILL}
          column={p}
          at={[placeOf(way[here]) + ON_FOOT[p], LAND]}
          hidden={way[here].ride !== null}
          data-part={`walker-${p}`}
        />
      ))}
    </>
  );
}

export default Crew;
