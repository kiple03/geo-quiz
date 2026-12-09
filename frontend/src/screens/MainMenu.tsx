import { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router';
import { bestAmong, type SettingsBest } from '../data/rounds';
import { gameTiles, tileGroups, type GameTile } from '../game/modes/tiles';
import { roundConfigFromSearch, roundSearchFor } from '../game/settings';
import { usePlayerBests } from '../game/usePlayerBests';
import ChipPicker from '../ui/ChipPicker';
import RoughBorder from '../ui/RoughBorder';
import { isAccountDeleted } from './accountDeleted';
import { formatScoreAndTime } from './format';
import HomeLegend from './home/HomeLegend';
import TilePicture from './home/TilePicture';
import './MainMenu.css';
import { REGION_OPTIONS, regionChoice, searchForRegionChoice } from './regionChoice';

/** The player's best on a tile for exactly these regions, over its modes and methods. */
function tileBest(bests: readonly SettingsBest[], tile: GameTile, regions: readonly string[]) {
  const wanted = [...regions].sort().join('\n');
  const modeIds = new Set(tile.modes.map((mode) => mode.id));
  return bestAmong(bests, (best) => modeIds.has(best.modeId) && best.regions.join('\n') === wanted);
}

/**
 * The home page, an atlas sheet (ADR 0018, Screens): a title card with the region
 * choice, a legend, then the games in groups, one tinted tile per game (reverse pairs
 * share one). A tile opens the game's start screen. The region lives in the URL
 * (`/?region=europe`), like the game's own settings (ADR 0006), so "Back" from a game
 * keeps it. After the player deleted their account, a note says so and takes the focus,
 * so screen readers read it.
 */
function MainMenu() {
  const [searchParams, setSearchParams] = useSearchParams();
  const location = useLocation();
  const navigate = useNavigate();
  const bests = usePlayerBests();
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
    <section className="home">
      <div className="home-hero">
        <div className="home-card">
          <span className="home-card-ticks" aria-hidden="true" />
          <p className="home-over note">An atlas of the world’s countries, capitals and flags</p>
          <h1 className="home-title">Geo Quiz</h1>
          {accountDeleted && (
            <p ref={deletedNote} className="main-menu-note" tabIndex={-1}>
              Your account was deleted.
            </p>
          )}
          <p className="home-intro note">
            How well do you know the world? Pick a region, then a game.
          </p>
          <ChipPicker
            legend="Region"
            name="region"
            options={REGION_OPTIONS}
            checked={checked}
            onChoose={choose}
          />
          <div className="home-scale" aria-hidden="true">
            <span className="home-scale-bar">
              {Array.from({ length: 6 }, (_, i) => (
                <span key={i} />
              ))}
            </span>
            <span className="note">Scale 1 : 50 000 000</span>
          </div>
        </div>
        <HomeLegend />
      </div>
      <div className="home-groups">
        {tileGroups().map(({ group, tiles }) => (
          <section key={group.id} className="home-group" aria-labelledby={`group-${group.id}`}>
            <h2 id={`group-${group.id}`} className="home-group-title">
              <span>{group.label}</span>
            </h2>
            <ul className="home-tiles">
              {tiles.map((tile) => {
                const best = bests && tileBest(bests, tile, regions);
                return (
                  <li key={tile.id} className={tiles.length === 1 ? 'home-tile-wide' : undefined}>
                    <Link
                      className={`home-tile tint-${tile.tint}`}
                      to={{ pathname: `/games/${tile.modes[0].id}`, search }}
                    >
                      <RoughBorder seed={gameTiles.indexOf(tile)} />
                      <TilePicture picture={tile.picture} />
                      <span className="home-tile-name">{tile.title}</span>
                      {bests !== null && (
                        <span className="home-tile-best note">
                          {best ? `Best ${formatScoreAndTime(best)}` : 'Not played here yet'}
                        </span>
                      )}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </section>
        ))}
      </div>
    </section>
  );
}

export default MainMenu;
