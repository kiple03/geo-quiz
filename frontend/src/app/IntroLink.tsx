import { Link } from 'react-router';
import { askForIntro } from '../screens/home/introState';

interface IntroLinkProps {
  /** The round settings the home page keeps in its URL. */
  search: string;
  /** Already on the home page: no second history entry for it. */
  home: boolean;
}

/**
 * The header's "?" (ADR 0051): shows the home page's intro again, from any page. A round
 * being played has none (AppHeader.css).
 */
function IntroLink({ search, home }: IntroLinkProps) {
  return (
    <Link
      to={{ pathname: '/', search }}
      state={askForIntro()}
      replace={home}
      className="header-link header-link--icon header-intro"
      aria-label="Show the intro"
    >
      <span className="header-question" aria-hidden="true">
        ?
      </span>
    </Link>
  );
}

export default IntroLink;
