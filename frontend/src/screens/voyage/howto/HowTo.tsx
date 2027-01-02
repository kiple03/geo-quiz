import { useRef, useState, type ReactNode } from 'react';
import askUrl from '../journal/ask-red.svg?no-inline';
import handStampUrl from '../journal/hand-stamp.webp';
import ticketUrl from '../journal/ticket-ship.webp';
import PaperPage from '../PaperPage';
import './HowTo.css';
import { midnightZone } from './midnight';

interface HowToProps {
  disabled: boolean;
  onOpen: () => void;
  onClose: () => void;
}

/** The red seal beside the journal, and what it opens: how the Daily voyage works. */
function HowTo({ disabled, onOpen, onClose }: HowToProps) {
  const pageRef = useRef<HTMLDialogElement>(null);
  /** Its pictures are loaded only for who opens it. */
  const [opened, setOpened] = useState(false);
  return (
    <>
      <button
        type="button"
        className="howto-seal"
        aria-label="How the voyage works"
        disabled={disabled}
        onClick={() => {
          setOpened(true);
          onOpen();
          pageRef.current?.showModal();
        }}
      >
        ?
      </button>
      <PaperPage
        ref={pageRef}
        titleId="howto-title"
        className="howto day-colours"
        onClose={onClose}
      >
        <h2 id="howto-title">
          <span>How the</span> voyage works
        </h2>
        {opened && <Route />}
      </PaperPage>
    </>
  );
}

/** The rules of ADR 0068 as stops on a red line, like the one in the journal. */
function Route() {
  return (
    <>
      <ol className="howto-route">
        <Stop
          title="A new country every day"
          text={`The same for everyone, from midnight ${midnightZone()}.`}
        >
          <div className="howto-frame howto-new">
            <img src={askUrl} alt="" />
          </div>
        </Stop>
        <Stop
          title="Ten questions, one try"
          text="The last is today’s country. The clock never stops."
        >
          <div className="howto-ten">
            {Array.from({ length: 10 }, (_, i) => (
              <b key={i}>{i < 9 ? i + 1 : '?'}</b>
            ))}
          </div>
        </Stop>
        <Stop title="Collect its stamp" text="Whatever your score.">
          <div className="howto-stamp">
            <img src={askUrl} alt="" />
            <img src={handStampUrl} alt="" />
          </div>
        </Stop>
        <Stop title="Race the others" text="Most right answers first, then the fastest.">
          <div className="howto-race" />
        </Stop>
        <Stop title="Miss a day?" text="Your lantern goes out. Your journal stays.">
          <div className="howto-missed" />
        </Stop>
        <Stop
          title="Stormy Sundays"
          text="Type all ten and earn a day off. It saves a day you miss."
        >
          <div className="howto-frame howto-sunday" />
          <img className="howto-ticket" src={ticketUrl} alt="" />
        </Stop>
      </ol>
      <p className="howto-guest">
        <b>No account?</b> Log in the same day to keep your stamp and streak.
      </p>
    </>
  );
}

function Stop({ title, text, children }: { title: string; text: string; children: ReactNode }) {
  return (
    <li>
      <div className="howto-picture" aria-hidden="true">
        {children}
      </div>
      <div>
        <h3>{title}</h3>
        <p>{text}</p>
      </div>
      {/* On to the next stop, on the other side. */}
      <svg viewBox="0 0 100 40" preserveAspectRatio="none" aria-hidden="true">
        <path d="M0 0C0 28 100 12 100 40" />
      </svg>
    </li>
  );
}

export default HowTo;
