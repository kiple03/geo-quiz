import { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router';
import { FlagImage } from '../flags/CountryFlag';
import { gameModes } from '../game/modes/registry';
import { roundConfigFromSearch, roundSearchFor } from '../game/settings';
import { isAccountDeleted } from './accountDeleted';
import ChipPicker from '../ui/ChipPicker';
import './MainMenu.css';
import { REGION_OPTIONS, regionChoice, searchForRegionChoice } from './regionChoice';

/**
 * Start screen: a region choice that applies to every game, then one entry per
 * registered game mode. The choice lives in the URL (`/?region=europe`), like the
 * game's own settings (ADR 0006), so "Back" from a game keeps it. After the player
 * deleted their account, a note says so and takes the focus, so screen readers read it.
 */
function MainMenu() {
  const [searchParams, setSearchParams] = useSearchParams();
  const location = useLocation();
  const navigate = useNavigate();
  // Kept here, and taken out of the history entry, so it shows once: not again after a
  // reload or when the player comes back with the browser's Back button.
  const [accountDeleted] = useState(() => isAccountDeleted(location.state));
  const deletedNote = useRef<HTMLParagraphElement>(null);
  useEffect(() => {
    if (!accountDeleted) return;
    deletedNote.current?.focus();
    navigate({ search: location.search }, { replace: true, state: null });
    // Only once, when the menu opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  // The same parsing as the game screen. The menu offers one region at a time; a link
  // with several (e.g. back from such a round) checks none but keeps them all.
  const { regions } = roundConfigFromSearch('', searchParams);
  const checked = regionChoice(regions);
  const search = roundSearchFor({ regions });

  const choose = (value: string) =>
    setSearchParams(searchForRegionChoice(value), { replace: true });

  return (
    <section className="main-menu">
      <h1>Geo Quiz</h1>
      {accountDeleted && (
        <p ref={deletedNote} className="main-menu-note" tabIndex={-1}>
          Your account was deleted.
        </p>
      )}
      <p className="main-menu-intro">How well do you know the world? Pick a game.</p>
      <ChipPicker
        legend="Region"
        name="region"
        options={REGION_OPTIONS}
        checked={checked}
        onChoose={choose}
      />
      <ul className="mode-list">
        {gameModes.map((mode) => (
          <li key={mode.id}>
            <Link className="mode-card" to={{ pathname: `/play/${mode.id}`, search }}>
              <span className="mode-card-title">{mode.title}</span>
              <span className="mode-card-description">{mode.description}</span>
              {mode.previewFlags && (
                // Decoration only: the card's text says what the mode is.
                <span className="mode-card-flags" aria-hidden="true">
                  {mode.previewFlags.map((id) => (
                    <FlagImage key={id} id={id} />
                  ))}
                </span>
              )}
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

export default MainMenu;
