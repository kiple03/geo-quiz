import { Fragment, type CSSProperties, type ReactNode, type SyntheticEvent } from 'react';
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
import { PUFFS, WAKES } from './film';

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

/** A craft's own pictures. `lazy`: only loaded where they are looked at. */
export function CraftBody({
  craft,
  crew = false,
  moves,
  lazy = false,
  onLoaded,
}: {
  craft: Craft;
  crew?: boolean;
  /** `filmTrip` moves it, or is about to. Otherwise nobody gets on or off, and it needs fewer pictures. */
  moves: boolean;
  lazy?: boolean;
  onLoaded?: () => void;
}) {
  const { box, crewBox, parts, steps } = CRAFTS[craft.kind];
  const loading = lazy ? 'lazy' : 'eager';
  const clip = (p: number) => `inset(0 ${100 - parts[p][1]}% 0 ${parts[p][0]}%)`;
  /** One of the six pictures of it on its way. */
  const step = (data: object, style: CSSProperties) => (
    <span
      className="journey-step"
      {...data}
      style={{ ...boxStyle(box), backgroundImage: `url(${craft.crewUrl})`, ...style }}
    />
  );
  return (
    <span className="journey-craft-body" data-craft="body">
      <img
        src={craft.url}
        alt=""
        draggable={false}
        loading={loading}
        onLoad={onLoaded}
        onError={hide}
        data-craft="empty"
        style={{ ...boxStyle(box), opacity: steps && crew ? 0 : undefined }}
      />
      {(moves || crew) &&
        steps &&
        step({ 'data-craft': 'team' }, { opacity: crew ? undefined : 0 })}
      {(moves || (crew && crewBox)) &&
        parts.map((_, p) =>
          crewBox ? (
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
                clipPath: clip(p),
                opacity: crew ? undefined : 0,
              }}
            />
          ) : (
            // Seen while only some of them are on it.
            <Fragment key={p}>
              {step({ 'data-craft': `crew-${p}` }, { clipPath: clip(p), opacity: 0 })}
            </Fragment>
          ),
        )}
    </span>
  );
}

const several = (count: number, one: (i: number) => ReactNode) =>
  Array.from({ length: count }, (_, i) => one(i));

const puffs = (first: number) =>
  several(PUFFS, (i) => <span key={i} className="journey-puff" data-puff={first + i} />);

/** A day's craft on the painting. */
function CraftAt({
  craft,
  at,
  crew = false,
  lazy = true,
  moves = false,
  part,
  onLoaded,
}: {
  craft: Craft;
  at: number;
  crew?: boolean;
  lazy?: boolean;
  moves?: boolean;
  part?: string;
  onLoaded?: () => void;
}) {
  const { chimney, feet = LAND } = CRAFTS[craft.kind];
  const body = <CraftBody {...{ craft, crew, lazy, moves, onLoaded }} />;
  return (
    <span
      className={`journey-craft journey-craft--${craft.kind}`}
      data-part={part}
      style={{ '--at': at, '--low': LAND - feet } as CSSProperties}
    >
      {craft.kind === 'balloon' && <span className="journey-shadow" data-craft="shadow" />}
      {moves && chimney && craft.kind !== 'steamer' && puffs(0)}
      {moves && craft.kind === 'steamer' && (
        <>
          <span data-craft="smoke-still">{puffs(0)}</span>
          <span data-craft="smoke-trails">{puffs(PUFFS)}</span>
          <span data-craft="wakes">
            {several(WAKES, (i) => (
              <span key={i} className="journey-wake" data-wake={i} />
            ))}
          </span>
        </>
      )}
      {craft.kind === 'submarine' ? <span className="journey-afloat">{body}</span> : body}
      {craft.kind === 'submarine' && (
        <span className="journey-foam" data-craft="foam">
          {several(9, (i) => (
            <span
              key={i}
              className="journey-wake"
              style={{ '--n': i, '--y': (i % 3) * 5 } as CSSProperties}
            />
          ))}
        </span>
      )}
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
  onLoaded,
}: {
  way: readonly Stretch[];
  arrived?: boolean;
  /** All of the way is about to be seen. */
  setsOff?: boolean;
  /** As in `LeftBehind`. */
  onLoaded?: () => void;
}) {
  const here = arrived ? way.length - 1 : 0;
  const placeOf = ({ from, to }: Stretch) => (arrived ? to : from);
  const rides = way.map((stretch, i) => {
    const { ride, craft, pack = [] } = stretch;
    const given = { at: placeOf(stretch), crew: i === here, part: `ride-${i}` };
    const drawn = { lazy: !setsOff, moves: !arrived, onLoaded };
    return {
      behind: craft !== undefined && CRAFTS[craft.kind].behind === true,
      shown: (
        <Fragment key={i}>
          {craft && <CraftAt craft={craft} {...drawn} {...given} />}
          {ride && <RideAt ride={ride} {...given} />}
          {/* Which of them is in front doesn't matter: they walk in a row. */}
          {pack.map((yak, n) => (
            <CraftAt
              key={n}
              craft={yak.craft}
              at={arrived ? yak.to : yak.from}
              {...drawn}
              part={`pack-${i}-${n}`}
            />
          ))}
        </Fragment>
      ),
    };
  });
  return (
    <>
      {rides.map(({ behind, shown }) => !behind && shown)}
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
      {/* On the pier the crew walks behind these. */}
      {rides.map(({ behind, shown }) => behind && shown)}
    </>
  );
}

export default Crew;
