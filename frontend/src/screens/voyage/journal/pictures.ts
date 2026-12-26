import type { VoyageDay } from '../../../data/voyage';
import buckle from './buckle.webp';
import cover from './cover.webp';
import curlBack from './curl-back.svg?no-inline';
import curlNext from './curl-next.svg?no-inline';
import handStamp from './hand-stamp.webp';
import open from './open.webp';
import pageLow from './page-low.webp';
import pageTop from './page-top.webp';
import ribbon from './ribbon.svg?no-inline';
import smallBook from './small-book.svg';
import storm from './storm.webp';
import strapOver from './strap-over.webp';
import strapUnder from './strap-under.webp';
import ticketRest from './ticket-rest.webp';
import ticket from './ticket-ship.webp';
import ticketStub from './ticket-stub.webp';

const BOOK = [
  smallBook,
  cover,
  open,
  pageTop,
  pageLow,
  strapUnder,
  strapOver,
  buckle,
  storm,
  handStamp,
  curlBack,
  curlNext,
  ribbon,
];

/** Go on without the pictures if they take longer than this. */
const PATIENCE_MS = 8000;

/** Kept, so the browser keeps them ready to draw. */
const ready = new Map<string, Promise<HTMLImageElement>>();

function load(url: string) {
  let promise = ready.get(url);
  if (!promise) {
    const image = new Image();
    image.src = url;
    promise = Promise.resolve(image.decode?.()).then(() => image);
    promise.catch(() => ready.delete(url));
    ready.set(url, promise);
  }
  return promise;
}

/** Resolves once the pictures can be drawn without a pause; a missing one doesn't matter. */
export function picturesReady(urls: readonly string[]): Promise<unknown> {
  const patience = new Promise((resolve) => setTimeout(resolve, PATIENCE_MS));
  return Promise.race([Promise.allSettled(urls.map(load)), patience]);
}

/** The ticket for a day off, whole and torn. */
export const ticketReady = () => picturesReady([ticket, ticketRest, ticketStub]);

/** The journal's pictures, with the stamps of the days given. */
export const journalReady = (days: readonly VoyageDay[]) =>
  picturesReady([...BOOK, ...days.flatMap((day) => day.stamp?.url ?? [])]);
