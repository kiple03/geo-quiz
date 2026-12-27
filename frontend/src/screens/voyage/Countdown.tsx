import { useEffect, useState, type ReactNode } from 'react';
import './Countdown.css';

interface CountdownProps {
  /** When the next voyage starts, in ms. */
  until: number;
  /** Hours and minutes only. */
  short?: boolean;
  /** In its place once it has run out. */
  over?: ReactNode;
}

/** An hourglass and the time until the next voyage: "05:44:50", or `short` "05:44". */
function Countdown({ until, short = false, over }: CountdownProps) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);
  const left = Math.max(0, Math.round((until - now) / 1000));
  if (left === 0 && over) return over;
  const parts = [Math.floor(left / 3600), Math.floor(left / 60) % 60, left % 60];
  return (
    <span className="voyage-next">
      <svg viewBox="0 0 20 24" aria-hidden="true" focusable="false">
        <path d="M3 1.5h14M3 22.5h14M4.5 2c0 6 5.5 6.5 5.5 10S4.5 16 4.5 22M15.5 2c0 6-5.5 6.5-5.5 10s5.5 4 5.5 10" />
        <path d="M7 21c0-3 6-3 6 0z" fill="currentColor" />
      </svg>
      <span className="visually-hidden">Next voyage in</span>{' '}
      <time>
        {parts
          .slice(0, short ? 2 : 3)
          .map((part) => String(part).padStart(2, '0'))
          .join(':')}
      </time>
    </span>
  );
}

export default Countdown;
