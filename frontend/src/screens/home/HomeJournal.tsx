import { useRef, useState } from 'react';
import { useAuth } from '../../auth/authContext';
import type { Voyage } from '../../data/voyage';
import coverUrl from '../voyage/journal/cover.webp';
import Journal from '../voyage/journal/Journal';
import { journalReady } from '../voyage/journal/pictures';

/**
 * The player's voyage journal with their latest stamp beside it (ADR 0067), in the space beside
 * the strip: only where the title card stands beside the book (CSS). It opens the journal.
 */
function HomeJournal({ voyage }: { voyage: Voyage }) {
  const { state } = useAuth();
  const coverRef = useRef<HTMLImageElement>(null);
  const [open, setOpen] = useState(false);
  const days = voyage.arrival ? [...voyage.days, voyage.arrival.day] : voyage.days;
  const stamp = days.findLast((day) => day.stamp)?.stamp;
  return (
    <>
      <button
        type="button"
        className="home-journal day-colours"
        aria-label="Your journal"
        onPointerEnter={() => void journalReady(days)}
        onClick={() => setOpen(true)}
      >
        {/* Lazy: never loaded on a phone, where the button isn't shown. */}
        {stamp && <img src={stamp.url} alt="" className="home-journal-stamp" loading="lazy" />}
        <img ref={coverRef} src={coverUrl} alt="" className="home-journal-cover" loading="lazy" />
      </button>
      {open && (
        <Journal
          content={{
            voyage,
            days,
            daysOff: (voyage.arrival ?? voyage).daysOff,
            owner: state.status === 'user' ? state.user.username : null,
          }}
          button={coverRef}
          fromCover
          onClosed={() => setOpen(false)}
        />
      )}
    </>
  );
}

export default HomeJournal;
