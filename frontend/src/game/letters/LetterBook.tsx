import { useLayoutEffect, useRef, type CSSProperties, type ReactNode } from 'react';
import { useNarrow } from '../../ui/useNarrow';
import BookEmblem from './BookEmblem';
import { pageShape, printedAt } from './bookPage';
import CompassRose from './CompassRose';
import { LETTERS_TITLE } from './letterGames';
import './LetterBook.css';

/** Room for two pages (LetterBook.css). */
const ONE_PAGE = '(max-width: 61rem)';
const SHAPES = {
  '--left-page': pageShape('left'),
  '--right-page': pageShape('right'),
} as CSSProperties;

interface LetterBookProps {
  /** How many are collected, e.g. "7 of 24". */
  count: ReactNode;
  /** The letters, a list item each. */
  children: ReactNode;
}

/**
 * The leather atlas that A to Z's letters are printed in (ADR 0077). On a wide screen it lies open:
 * the title page, and the letters on a page that curves into the fold. Else it is one flat page.
 */
function LetterBook({ count, children }: LetterBookProps) {
  const onePage = useNarrow(ONE_PAGE);
  return (
    <div className="letter-book" style={SHAPES}>
      <div className="letter-book-cover">
        {['tl', 'tr', 'bl', 'br'].map((corner) => (
          <i key={corner} className={`letter-book-corner letter-book-corner--${corner}`} />
        ))}
        {onePage ? (
          <>
            <i className="letter-book-hinge" />
            <div className="letter-book-leaves">
              {[3, 2, 1].map((under) => (
                <i
                  key={under}
                  className={`letter-book-under letter-book-under--${under} letter-book-under--one`}
                />
              ))}
              <div className="letter-book-page letter-book-page--one">
                <div className="letter-book-head">
                  <h1>{LETTERS_TITLE}</h1>
                  {count}
                </div>
                <ul className="letter-case">{children}</ul>
              </div>
            </div>
          </>
        ) : (
          <>
            <i className="letter-book-spine" />
            <div className="letter-book-leaves letter-book-leaves--open">
              {[3, 2, 1].flatMap((under) =>
                ['left', 'right'].map((side) => (
                  <i
                    key={`${under} ${side}`}
                    className={`letter-book-under letter-book-under--${under} letter-book-under--${side}`}
                  />
                )),
              )}
              <div className="letter-book-page letter-book-page--left">
                <h1 className="visually-hidden">{LETTERS_TITLE}</h1>
                <BookEmblem />
                {count}
              </div>
              <CurvedPage>{children}</CurvedPage>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

/** The right page: each letter is moved and slanted as the paper is under it. */
function CurvedPage({ children }: { children: ReactNode }) {
  const pageRef = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLUListElement>(null);
  useLayoutEffect(() => {
    const page = pageRef.current;
    const list = listRef.current;
    if (!page || !list) return;
    const bend = () => {
      const items = [...list.children] as HTMLElement[];
      // Where they are without it: offsets leave transforms out. All read, then all set.
      const places = items.map(({ offsetLeft, offsetWidth }) =>
        printedAt(offsetLeft, offsetWidth, page.offsetWidth || 1),
      );
      places.forEach(({ shift, slant }, i) => {
        items[i].style.transform =
          `translateY(${shift.toFixed(2)}px) skewY(${slant.toFixed(4)}rad)`;
      });
    };
    bend();
    // The page's size: another screen, or a low one, has smaller letters. jsdom has no observer.
    if (typeof ResizeObserver !== 'function') return;
    const resized = new ResizeObserver(bend);
    resized.observe(page);
    resized.observe(list);
    return () => resized.disconnect();
  }, [children]);

  return (
    <div ref={pageRef} className="letter-book-page letter-book-page--right">
      <ul ref={listRef} className="letter-case">
        {children}
        <li className="letter-case-rose" aria-hidden="true">
          <CompassRose />
        </li>
      </ul>
    </div>
  );
}

export default LetterBook;
