import { useDeferredValue, useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router';
import { bestAmong, type SettingsBest } from '../data/rounds';
import { OTHER_MODES } from '../game/areas/areaGames';
import { homeTiles, isFillTile, tileGroups, type GameTile } from '../game/modes/tiles';
import { roundConfigFromSearch, roundSearchFor } from '../game/settings';
import { usePlayerBests } from '../game/usePlayerBests';
import { roundProgress, useWaitingRound } from '../game/useWaitingRound';
import { useVoyage } from '../game/voyage/useVoyage';
import { useVoyagePlace } from '../game/voyage/voyagePlace';
import { introSeen, markIntroSeen } from '../settings/intro';
import { motionEnabled } from '../settings/motion';
import RoughBorder from '../ui/RoughBorder';
import { isAccountDeleted } from './accountDeleted';
import { formatScoreAndTime } from './format';
import AreasHomeTile from './home/AreasHomeTile';
import FillHomeTile from './home/FillHomeTile';
import Intro from './home/Intro';
import { introAsked } from './home/introState';
import RegionBook from './home/RegionBook';
import TilePicture from './home/TilePicture';
import VoyageStrip from './home/VoyageStrip';
import './MainMenu.css';
import { regionChoice, regionsForChoice, WORLD } from './regionChoice';
import PageTitle from '../ui/PageTitle';
import { HOME_TITLE } from '../ui/titles';

/**
 * The player's best on a tile for exactly these regions and territories setting, over
 * its modes and methods.
 */
function tileBest(
  bests: readonly SettingsBest[],
  tile: GameTile,
  regions: readonly string[],
  territories: boolean,
) {
  const wanted = [...regions].sort().join('\n');
  const modeIds = new Set(tile.modes.map((mode) => mode.id));
  return bestAmong(
    bests,
    (best) =>
      modeIds.has(best.modeId) &&
      best.regions.join('\n') === wanted &&
      best.territories === territories,
  );
}

/**
 * The home page, an atlas sheet (ADR 0018, Screens; ADR 0024): a title card beside the
 * region book, where the region is chosen, then the games in groups, one tinted tile per
 * game (reverse pairs share one), their pictures and bests for the chosen region. A tile
 * opens the game's start screen; a round the player left with this region and setting
 * is pinned to its game's tile, which then opens that round's start screen (ADR 0029).
 * The region lives in the URL
 * (`/?region=europe`), like the game's own settings (ADR 0006), so "Back" from a game
 * keeps it. After the player deleted their account, a note says so and takes the focus,
 * so screen readers read it. After the title card comes the way into the Daily voyage
 * (ADR 0067). The first visit starts with a short intro (ADR 0051).
 */
function MainMenu() {
  const [searchParams, setSearchParams] = useSearchParams();
  const location = useLocation();
  const navigate = useNavigate();
  const bests = usePlayerBests();
  const waiting = useWaitingRound();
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
  // The intro (ADR 0051): by itself once per browser (not over the note above), and
  // whenever the header's folded map asks for it. Null while it is closed.
  const asked = introAsked(location.state);
  const [intro, setIntro] = useState<number | null>(() =>
    introSeen() || accountDeleted ? null : 0,
  );
  if (asked !== undefined && asked !== intro) setIntro(asked);
  // Out of the history entry, so a reload or the browser's Back doesn't show it again.
  useEffect(() => {
    if (asked !== undefined) navigate({ search: location.search }, { replace: true, state: null });
  }, [asked, navigate, location.search]);
  // The Daily voyage (ADR 0067). If it can't be had, the picture still leads to its page.
  const voyage = useVoyage();
  const place = useVoyagePlace(voyage.status);
  // It lights parts of the page: once they are where they stay.
  const introOpen = intro !== null && place.settled;
  useEffect(() => {
    if (introOpen) markIntroSeen();
  }, [introOpen]);
  // The same parsing as the game screen. The menu offers one region at a time; a link
  // with several (e.g. back from such a round) checks none but keeps them all.
  const { regions, territories } = roundConfigFromSearch('', searchParams);
  const checked = regionChoice(regions);
  // The territories setting (ADR 0027) is chosen on a start screen; kept here, so a
  // player who turned it on finds it on in the next game too.
  const search = roundSearchFor({ regions, territories });
  // A waiting round shows on this page only with the same region and setting. Compared
  // without its mode, so the search has no answer method in it, like this page's.
  const kept = waiting?.state.config;
  const pinned =
    kept && roundSearchFor({ regions: kept.regions, territories: kept.territories }) === search
      ? waiting
      : undefined;
  // The tiles' pictures show one region: for several, the first. Drawn just after a
  // click, so the book answers it first.
  const pictured = useDeferredValue(checked ?? regionChoice(regions.slice(0, 1)) ?? WORLD);

  const choose = (value: string) =>
    setSearchParams(roundSearchFor({ regions: regionsForChoice(value), territories }), {
      replace: true,
    });

  // The games are below the book on most screens: the title card has a way down to them
  // (ADR 0040). The focus goes along, so Tab goes on to the first game.
  const games = useRef<HTMLDivElement>(null);
  const toGames = () => {
    games.current?.focus({ preventScroll: true });
    // jsdom has no scrollIntoView.
    games.current?.scrollIntoView?.({
      behavior: motionEnabled() ? 'smooth' : 'auto',
      block: 'start',
    });
  };

  return (
    <section className={`home${place.settled ? '' : ' home--waiting'}`}>
      <div className="home-hero">
        <div className="home-card">
          <span className="home-card-ticks" aria-hidden="true" />
          <p className="home-over note">An atlas of the world’s countries, capitals and flags</p>
          <PageTitle title={HOME_TITLE} />
          <h1 className="home-title">Paper Globe</h1>
          {accountDeleted && (
            <p
              ref={deletedNote}
              className="stamp-note stamp-note--red"
              data-stamp="Account deleted"
              tabIndex={-1}
            >
              Your account was deleted.
            </p>
          )}
          <p className="home-intro note">
            <span className="home-intro-question">How well do you know the world? </span>
            Pick a region<span className="home-intro-where"> in the atlas</span>, then a game.
          </p>
          <button type="button" className="button home-to-games" onClick={toGames}>
            Choose a game <span aria-hidden="true">↓</span>
          </button>
          <div className="home-scale" aria-hidden="true">
            <span className="home-scale-bar">
              {Array.from({ length: 6 }, (_, i) => (
                <span key={i} />
              ))}
            </span>
            <span className="note">Scale 1 : 50 000 000</span>
          </div>
        </div>
        {place.here && <VoyageStrip voyage={voyage.status === 'ready' ? voyage.voyage : null} />}
        <RegionBook
          checked={checked}
          regions={regions}
          territories={territories}
          onChoose={choose}
        />
      </div>
      <div
        className="home-groups"
        data-intro="games"
        ref={games}
        tabIndex={-1}
        role="group"
        aria-label="Games"
      >
        {tileGroups().map(({ group, tiles }) => (
          <section key={group.id} className="home-group" aria-labelledby={`group-${group.id}`}>
            <h2 id={`group-${group.id}`} className="home-group-title">
              <span>{group.label}</span>
            </h2>
            <ul className="home-tiles">
              {tiles.map((tile) => {
                if (isFillTile(tile)) {
                  return (
                    <li key={tile.id} className={tiles.length === 1 ? 'home-tile-wide' : undefined}>
                      <FillHomeTile tile={tile} regions={regions} pictured={pictured} />
                    </li>
                  );
                }
                const best = bests && tileBest(bests, tile, regions, territories);
                const round = pinned?.state.config;
                const pin = round && tile.modes.some((m) => m.id === round.modeId) && pinned;
                const to =
                  round && pin
                    ? { pathname: `/games/${round.modeId}`, search: roundSearchFor(round) }
                    : { pathname: `/games/${tile.modes[0].id}`, search };
                return (
                  <li key={tile.id} className={tiles.length === 1 ? 'home-tile-wide' : undefined}>
                    <Link className={`home-tile tint-${tile.tint}`} to={to}>
                      <RoughBorder seed={homeTiles.indexOf(tile)} />
                      <TilePicture picture={tile.picture} choice={pictured} />
                      <span className="home-tile-name">{tile.title}</span>
                      {bests !== null && (
                        <span className="home-tile-best note">
                          {best ? `Best ${formatScoreAndTime(best)}` : 'Not played here yet'}
                        </span>
                      )}
                      {pin && <RoundPin {...roundProgress(pin)} />}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </section>
        ))}
        {/* Games apart from the countries', which take no region (ADR 0069). */}
        <section className="home-group" aria-labelledby="group-other">
          <h2 id="group-other" className="home-group-title">
            <span>{OTHER_MODES}</span>
          </h2>
          <ul className="home-tiles">
            <li className="home-tile-wide">
              <AreasHomeTile />
            </li>
          </ul>
        </section>
      </div>
      {introOpen && <Intro key={intro} onClose={() => setIntro(null)} />}
    </section>
  );
}

/** A note pinned to a tile: the player's round there is waiting (ADR 0029). */
function RoundPin({ question, total }: { question: number; total: number }) {
  return (
    <span className="home-tile-pin figure">
      <span className="visually-hidden">Your round is waiting at </span>
      <span>Question</span> {question} of {total}
    </span>
  );
}

export default MainMenu;
