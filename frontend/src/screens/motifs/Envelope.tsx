import { useId } from 'react';
import './motifs.css';
import { postmarkDate } from './postmarkDate';

/** Room on the envelope for the address, in characters; a longer one is cut with "…". */
const ADDRESS_ROOM = 26;

/**
 * The envelope on the Confirm email card (ADR 0018, "A motif per page"): the mail the
 * link came in. Once confirmed (`postmarked`), a round postmark with the date cancels its
 * stamp, its rings and wavy lines inking in (at once with animations off), and the
 * address is written on it. Decoration only: the note says it in text.
 */
export function Envelope({ postmarked }: { postmarked: { address: string; date: Date } | null }) {
  const arc = useId();
  const address = postmarked?.address ?? '';
  const shown = address.length > ADDRESS_ROOM ? `${address.slice(0, ADDRESS_ROOM - 1)}…` : address;
  return (
    <svg className="envelope" viewBox="0 0 420 220" aria-hidden="true" focusable="false">
      <rect className="envelope-paper" x="6" y="6" width="408" height="208" />
      <path className="envelope-flap" d="M6 6l204 110L414 6" />
      <rect className="envelope-stamp" x="336" y="20" width="60" height="70" />
      <g className="envelope-stamp-globe" transform="translate(366 55)">
        <circle r="20" />
        <path d="M-20 0h40M0-20v40M-17-10h34M-17 10h34" />
      </g>
      {shown && (
        <text className="envelope-address" x="120" y="160">
          {shown}
        </text>
      )}
      <path className="envelope-line" d="M120 172h200M120 190h150" />
      {postmarked && (
        <g className="postmark" transform="translate(318 66) rotate(-12)">
          <circle className="postmark-ink" r="38" pathLength={1} />
          <circle className="postmark-ink postmark-ink--fine" r="30" pathLength={1} />
          <path id={arc} d="M-30 0a30 30 0 0 1 60 0" fill="none" />
          <text className="postmark-text postmark-text--arc">
            <textPath href={`#${arc}`} startOffset="50%" textAnchor="middle">
              PAPER GLOBE
            </textPath>
          </text>
          <text className="postmark-text postmark-text--date" y="4" textAnchor="middle">
            {postmarkDate(postmarked.date)}
          </text>
          <text className="postmark-text postmark-text--word" y="17" textAnchor="middle">
            CONFIRMED
          </text>
          {[0, 1, 2].map((i) => (
            <path
              key={i}
              className="postmark-ink postmark-wave"
              d={`M-130 ${-14 + i * 14}q12 -8 24 0t24 0t24 0t24 0`}
              pathLength={1}
            />
          ))}
        </g>
      )}
    </svg>
  );
}
