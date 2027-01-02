import { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router';
import { authLinkState } from '../../auth/returnTo';
import './LoginNote.css';

/**
 * For a player who isn't logged in: their round is saved if they log in the same day. Gone once
 * that day is over (`until`, in ms).
 */
function LoginNote({ until }: { until: number }) {
  const location = useLocation();
  const [over, setOver] = useState(() => Date.now() >= until);
  useEffect(() => {
    const timer = setTimeout(() => setOver(true), until - Date.now());
    return () => clearTimeout(timer);
  }, [until]);
  if (over) return null;
  return (
    <aside className="voyage-login day-colours">
      <p>Log in today to keep your stamp and streak</p>
      <div>
        <Link to="/login" state={authLinkState(location)} className="voyage-login-main">
          Log in
        </Link>
        <Link to="/register" state={authLinkState(location)}>
          Register
        </Link>
      </div>
    </aside>
  );
}

export default LoginNote;
