import type { VoyageDay } from '../../../data/voyage';
import askRed from './ask-red.svg?no-inline';
import ask from './ask.svg?no-inline';
import buckle from './buckle.webp';
import cover from './cover.webp';
import curlBack from './curl-back.svg?no-inline';
import curlNext from './curl-next.svg?no-inline';
import handStamp from './hand-stamp.webp';
import letter from './letter.svg?no-inline';
import open from './open.webp';
import pageLow from './page-low.webp';
import pageTop from './page-top.webp';
import ribbon from './ribbon.svg?no-inline';
import smallBook from './small-book.webp';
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
  ask,
  askRed,
  letter,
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

/** Longest wait for `drawable`, e.g. in a tab in the background, which draws nothing. */
const DRAW_MS = 600;

/**
 * Resolves once every picture inside can be drawn, and the browser has had `spare` ms to draw it.
 * A new `<img>` is empty at first in Safari, also when its picture is loaded and `decoding` is
 * `sync`: on an iPhone the stamps were gone from a new page for up to 0.2 s.
 */
export function drawable(inside: Element, spare: number): Promise<unknown> {
  const frame = () => new Promise((resolve) => requestAnimationFrame(resolve));
  const after = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
  const pictures = [...inside.querySelectorAll('img')].map((image) => image.decode?.());
  return Promise.race([
    Promise.allSettled(pictures)
      .then(() => after(spare))
      .then(frame),
    after(DRAW_MS),
  ]);
}
