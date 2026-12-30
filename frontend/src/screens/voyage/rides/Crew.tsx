import type { CSSProperties, SyntheticEvent } from 'react';
import type { Craft, Ride, Stop, Stretch } from '../../../data/voyage';
import {
  BOAT,
  CRAFTS,
  CREW,
  CREW_SHEET,
  LAND,
  ON_FOOT,
  RIDES,
  STILL,
  carrierOf,
  pictureAt,
  sheetSize,
  teamPicture,
  type Sheet,
} from './rides';
import './Crew.css';
import { PUFFS } from './film';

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

const boxStyle = ({ left, top, width, height }: (typeof CRAFTS)['train']['box']) =>
  ({ '--left': left, '--top': top, '--width': width, '--height': height }) as CSSProperties;

/** A picture that doesn't come leaves no broken one behind. */
const hide = ({ currentTarget }: SyntheticEvent<HTMLElement>) => {
  currentTarget.style.visibility = 'hidden';
};

/** A day's balloon or train. `lazy`: its pictures are only loaded where they are looked at. */
function CraftAt({
  craft,
  at,
  crew = false,
  lazy = true,
  part,
  onLoaded,
}: {
  craft: Craft;
  at: number;
  crew?: boolean;
  lazy?: boolean;
  part?: string;
  onLoaded?: () => void;
}) {
  const { box, crewBox, parts } = CRAFTS[craft.kind];
  const loading = lazy ? 'lazy' : 'eager';
  return (
    <span
      className={`journey-craft journey-craft--${craft.kind}`}
      data-part={part}
      style={{ '--at': at } as CSSProperties}
    >
      {craft.kind === 'balloon' && <span className="journey-shadow" data-craft="shadow" />}
      {craft.kind === 'train' &&
        part &&
        Array.from({ length: PUFFS }, (_, i) => (
          <span key={i} className="journey-puff" data-puff={i} />
        ))}
      <span className="journey-craft-body" data-craft="body">
        <img
          src={craft.url}
          alt=""
          draggable={false}
          loading={loading}
          onLoad={onLoaded}
          onError={hide}
          style={boxStyle(box)}
        />
        {/* Left behind it is empty for good. */}
        {part &&
          CREW.map((p) => (
            <img
              key={p}
              src={craft.crewUrl}
              alt=""
              draggable={false}
              loading={loading}
              onError={hide}
              data-craft={`crew-${p}`}
              style={{
                ...boxStyle(crewBox),
                clipPath: `inset(0 ${100 - parts[p][1]}% 0 ${parts[p][0]}%)`,
                opacity: crew ? undefined : 0,
              }}
            />
          ))}
      </span>
    </span>
  );
}

/** The rides the crew left where they changed, at a dock or a camp. */
export function LeftBehind({
  stops,
  onLoaded,
}: {
  stops: readonly Stop[];
  /** A picture that wasn't loaded beforehand is there. */
  onLoaded?: () => void;
}) {
  return stops.map(({ ride, craft, at }) =>
    craft ? (
      <CraftAt key={`${craft.kind} ${at}`} craft={craft} at={at} onLoaded={onLoaded} />
    ) : (
      ride && <RideAt key={`${ride} ${at}`} ride={ride} at={at} />
    ),
  );
}

/**
 * The crew and the rides of a day's journey, all standing: where it begins, or once `arrived`
 * where it ends. `filmTrip` moves them between the two.
 */
function Crew({
  way,
  arrived = false,
  setsOff = false,
}: {
  way: readonly Stretch[];
  arrived?: boolean;
  /** All of the way is about to be seen. */
  setsOff?: boolean;
}) {
  const here = arrived ? way.length - 1 : 0;
  const placeOf = ({ from, to }: Stretch) => (arrived ? to : from);
  return (
    <>
      {way.map((stretch, i) => {
        const given = { at: placeOf(stretch), crew: i === here, part: `ride-${i}` };
        if (stretch.craft) {
          return <CraftAt key={i} craft={stretch.craft} lazy={!setsOff} {...given} />;
        }
        return stretch.ride && <RideAt key={i} ride={stretch.ride} {...given} />;
      })}
      {CREW.map((p) => (
        <Sprite
          key={p}
          sheet={CREW_SHEET}
          row={STILL}
          column={p}
          at={[placeOf(way[here]) + ON_FOOT[p], LAND]}
          hidden={carrierOf(way[here]) !== null}
          data-part={`walker-${p}`}
        />
      ))}
    </>
  );
}

export default Crew;
