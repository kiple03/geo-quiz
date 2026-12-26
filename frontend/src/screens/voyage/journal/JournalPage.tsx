import type { Voyage, VoyageDay } from '../../../data/voyage';
import curlBackUrl from './curl-back.svg?no-inline';
import curlNextUrl from './curl-next.svg?no-inline';
import {
  PAGE_HEIGHT,
  PAGE_WIDTH,
  dayLabel,
  daysOn,
  firstWeek,
  lineTo,
  monthsOf,
  slotOf,
  weekLabel,
  weekOf,
  type Half,
  type Spread,
} from './layout';
import stormUrl from './storm.webp';
import ticketUrl from './ticket-ship.webp';
import stubUrl from './ticket-stub.webp';

/** What the journal's pages are made from. */
export interface JournalContent {
  voyage: Pick<Voyage, 'start' | 'length'>;
  /** Up to and with the last day travelled or missed. */
  days: VoyageDay[];
  /** Whose journal it is; null for a player without an account. */
  owner: string | null;
  /** The days off in its corners. */
  daysOff: number;
}

interface JournalPageProps {
  content: JournalContent;
  /** Null: an empty page. */
  spread: Spread | null;
  half: Half;
  /** The ring for the day to come; left out while today's stamp is being pressed. */
  next?: boolean;
  /** Storms from this day on are still to roll in. */
  stormsFrom?: number;
  /** The last day's ticket is still to be torn, and the red line to go past that day. */
  tearing?: boolean;
  /** It has just been torn: the red line comes. */
  torn?: boolean;
  /** A copy on a page in the air: nothing to press. */
  copy?: boolean;
  onStamp?: (day: VoyageDay) => void;
  onMonth?: (week: number) => void;
  onTicket?: () => void;
  /** The corner that turns the page is curled; left out where there is nothing to turn to. */
  onTurn?: () => void;
}

const place = (x: number, y: number, width?: number, turn = 0) => ({
  left: `${x}%`,
  top: `${y}%`,
  width: width && `${width}%`,
  rotate: `${turn}deg`,
});

/** One page of the journal, on the page's own paper. */
function JournalPage({ spread, half, onTurn, ...rest }: JournalPageProps) {
  return (
    <div className={`journal-page journal-page--${half}`}>
      {spread === 'months' && <Months half={half} {...rest} />}
      {typeof spread === 'number' && <Week week={spread} half={half} {...rest} />}
      {onTurn && <Curl half={half} copy={rest.copy} onTurn={onTurn} />}
    </div>
  );
}

/** The page's curled corner: the lower page's turns to what comes, the upper's back. */
function Curl({ half, copy, onTurn }: { half: Half; copy?: boolean; onTurn: () => void }) {
  const picture = (
    <img
      decoding="sync"
      src={half === 'low' ? curlNextUrl : curlBackUrl}
      alt=""
      draggable={false}
    />
  );
  return copy ? (
    <span className="journal-curl">{picture}</span>
  ) : (
    <button
      type="button"
      className="journal-curl"
      aria-label={half === 'low' ? 'Turn the page' : 'Page back'}
      onClick={onTurn}
    >
      {picture}
    </button>
  );
}

function Week({
  content: { voyage, days },
  week,
  half,
  next = true,
  stormsFrom = Infinity,
  tearing = false,
  torn = false,
  copy,
  onStamp,
}: Omit<JournalPageProps, 'spread'> & { week: number }) {
  const shown = daysOn(week, half, days.length);
  const lines = daysOn(week, 'top', days.length)
    .concat(daysOn(week, 'low', days.length))
    .flatMap((index) => lineTo(days, index, half) ?? []);
  const toCome = next && days.length < voyage.length ? days.length : -1;
  const ring = daysOn(week, half, toCome + 1).includes(toCome) ? slotOf(toCome).storm : null;
  // A new page begins with the line that leads on to it.
  if (ring && toCome % 7 === 0 && !days.at(-1)?.missed) lines.push('M-4 330C30 300 44 262 66 232');
  // Past a day off, on to the day to come.
  const past =
    next && !tearing && days.at(-1)?.dayOff && weekOf(days.length) === week
      ? lineTo(days, days.length, half)
      : undefined;
  return (
    <>
      <Lines paths={lines} />
      {past && <Lines paths={[past]} coming={torn} />}
      {shown.map((index) => {
        const day = days[index];
        const { stamp, storm } = slotOf(index);
        if (day.dayOff) {
          const coming = tearing && index === days.length - 1;
          return (
            <div
              key={index}
              className={`journal-stub${coming ? ' journal-stub--coming' : ''}`}
              style={place(storm.x, storm.y)}
            >
              <img
                decoding="sync"
                data-part={copy ? undefined : `stub-${index}`}
                src={stubUrl}
                alt={`${dayLabel(voyage.start, index)}, missed, saved by a day off`}
                draggable={false}
              />
              <span aria-hidden="true">{dayLabel(voyage.start, index)}</span>
            </div>
          );
        }
        if (!day.stamp) {
          return (
            <div key={index} className={index >= stormsFrom ? 'journal-storm--coming' : ''}>
              <img
                decoding="sync"
                className="journal-stamp"
                src={stormUrl}
                alt={`${dayLabel(voyage.start, index)}, missed`}
                draggable={false}
                style={place(storm.x, storm.y, 42, storm.turn)}
              />
              <span
                className="journal-storm-day"
                aria-hidden="true"
                style={place(storm.x, storm.y + 21)}
              >
                {dayLabel(voyage.start, index)}
              </span>
            </div>
          );
        }
        const picture = <img src={day.stamp.url} alt="" decoding="sync" draggable={false} />;
        const style = place(stamp.x, stamp.y, day.stamp.width, stamp.turn);
        return copy || !onStamp ? (
          <div key={index} className="journal-stamp" style={style}>
            {picture}
          </div>
        ) : (
          <button
            key={index}
            type="button"
            className="journal-stamp"
            aria-label={`${day.name}, ${dayLabel(voyage.start, index)}`}
            style={style}
            onClick={() => onStamp(day)}
          >
            {picture}
          </button>
        );
      })}
      {ring && (
        <span className="journal-next" style={place(ring.x, ring.y, 33)}>
          {dayLabel(voyage.start, toCome)}
        </span>
      )}
      {half === 'low' && <span className="journal-week">{weekLabel(voyage.start, week)}</span>}
    </>
  );
}

const Lines = ({
  paths,
  faint = false,
  coming = false,
}: {
  paths: string[];
  faint?: boolean;
  coming?: boolean;
}) => (
  <svg
    className={`journal-line${faint ? ' journal-line--faint' : ''}${coming ? ' journal-line--coming' : ''}`}
    viewBox={`0 0 ${PAGE_WIDTH} ${PAGE_HEIGHT}`}
    aria-hidden="true"
    focusable="false"
  >
    {paths.map((d) => (
      <path key={d} d={d} />
    ))}
  </svg>
);

/** The middle of each month on the first spread, and the way to it from the one before. */
const MONTHS: readonly { half: Half; x: number; y: number; ways: Partial<Record<Half, string>> }[] =
  [
    { half: 'top', x: 22, y: 33, ways: {} },
    { half: 'top', x: 73, y: 29, ways: { top: 'M246 158C272 138 300 178 326 148' } },
    { half: 'top', x: 74, y: 74, ways: { top: 'M530 214C566 236 568 262 540 288' } },
    { half: 'top', x: 25, y: 77, ways: { top: 'M336 372C314 392 296 352 262 378' } },
    {
      half: 'low',
      x: 24,
      y: 24,
      ways: { top: 'M76 452C58 470 66 488 76 504', low: 'M76 -4C84 8 88 14 96 24' },
    },
    { half: 'low', x: 74, y: 27, ways: { low: 'M250 122C276 142 302 102 330 128' } },
    { half: 'low', x: 46, y: 72, ways: { low: 'M470 232C474 280 440 320 392 344' } },
  ];

/** Three of a month's stamps in a heap: percent of the heap. */
const HEAP = [
  { left: '2%', top: '30%', width: '62%', rotate: '-8deg' },
  { left: '38%', top: '2%', width: '58%', rotate: '7deg' },
  { left: '36%', top: '48%', width: '60%', rotate: '-4deg' },
];

function Months({
  content: { voyage, days, owner, daysOff },
  half,
  copy,
  onMonth,
  onTicket,
}: Omit<JournalPageProps, 'spread'>) {
  const months = monthsOf(voyage).slice(0, MONTHS.length);
  const now = months.findLastIndex(({ from }) => from < days.length);
  const ways = (reached: boolean) =>
    months.flatMap((_, i) => (i <= now === reached ? (MONTHS[i].ways[half] ?? []) : []));
  const stamps = days.filter((day) => day.stamp).length;
  return (
    <>
      <Lines paths={ways(true)} />
      <Lines paths={ways(false)} faint />
      {half === 'top' && (
        <p className="journal-owner">
          <span>{owner}</span>
          <b>{voyage.start.slice(0, 4)}</b>
          <span>
            {stamps} <small>of {voyage.length}</small>
          </span>
        </p>
      )}
      {months.map((month, i) => {
        if (MONTHS[i].half !== half) return null;
        const collected = days.slice(month.from, month.to).flatMap((day) => day.stamp ?? []);
        const heap = new Set([0, Math.floor(collected.length / 2), collected.length - 1]);
        return (
          <button
            key={month.name}
            type="button"
            className={`journal-month${i === now ? ' journal-month--now' : ''}`}
            aria-label={month.name}
            aria-current={i === now ? 'date' : undefined}
            disabled={copy || i > now}
            style={{ left: `${MONTHS[i].x}%`, top: `${MONTHS[i].y}%` }}
            onClick={() => onMonth?.(firstWeek(month))}
          >
            <span className="journal-heap">
              {collected.length > 0 &&
                [...heap].map((n, at) => (
                  <img
                    decoding="sync"
                    key={n}
                    src={collected[n].url}
                    alt=""
                    draggable={false}
                    style={HEAP[at]}
                  />
                ))}
            </span>
            {month.name.slice(0, 3)}
          </button>
        );
      })}
      {half === 'low' && <Ticket count={daysOff} copy={copy} onClick={onTicket} />}
    </>
  );
}

/** The days off, tucked into four corners on the page of the months. Without one, only its place. */
function Ticket({ count, copy, onClick }: { count: number; copy?: boolean; onClick?: () => void }) {
  if (count === 0) {
    return <span className="journal-kept" data-part={copy ? undefined : 'corners'} />;
  }
  return (
    <button
      type="button"
      className="journal-kept journal-kept--full"
      data-part={copy ? undefined : 'corners'}
      aria-label={count === 1 ? 'Your day off' : `Your ${count} days off`}
      disabled={copy}
      onClick={onClick}
    >
      {count > 1 && <img decoding="sync" src={ticketUrl} alt="" draggable={false} />}
      <img decoding="sync" src={ticketUrl} alt="" draggable={false} />
      <i />
      <i />
      <i />
      <i />
    </button>
  );
}

export default JournalPage;
