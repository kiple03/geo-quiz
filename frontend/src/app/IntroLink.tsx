import { useContext } from 'react';
import { Link } from 'react-router';
import { askForIntro, IntroContext } from '../screens/home/introState';
import { isPlainClick } from '../ui/isPlainClick';

interface IntroLinkProps {
  /** The round settings the home page keeps in its URL. */
  search: string;
  /** Already on the home page: no second history entry for it. */
  home: boolean;
}

/**
 * The header's folded map (ADR 0051): shows the home page's intro again, from any page.
 * While it is open it has the bar of an open page, and a press closes the intro (ADR 0058).
 * A round being played has none (AppHeader.css).
 */
function IntroLink({ search, home }: IntroLinkProps) {
  const { close } = useContext(IntroContext);
  return (
    <Link
      to={{ pathname: '/', search }}
      state={askForIntro(!home)}
      replace={home}
      className={`header-link header-link--icon header-intro${close ? ' is-current' : ''}`}
      aria-label={close ? 'Close the intro' : 'Show the intro'}
      onClick={(event) => {
        if (!close || !isPlainClick(event)) return;
        event.preventDefault();
        close();
      }}
    >
      <svg className="header-map" viewBox="0 0 24 20" aria-hidden="true" focusable="false">
        <path
          d="M1.5 3.5 8.5 1.3 15.5 3.5 22.5 1.3V16.5L15.5 18.7 8.5 16.5 1.5 18.7Z"
          fill="var(--color-sheet)"
          stroke="currentColor"
          strokeWidth="1.4"
          strokeLinejoin="round"
        />
        <path
          d="M8.5 1.3v15.2l7 2.2V3.5Z"
          fill="var(--color-found)"
          stroke="currentColor"
          strokeWidth="1"
        />
        <text x="12" y="14" textAnchor="middle" fill="currentColor">
          ?
        </text>
      </svg>
    </Link>
  );
}

export default IntroLink;
