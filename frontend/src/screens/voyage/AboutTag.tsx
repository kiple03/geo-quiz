import type { VoyageDay } from '../../data/voyage';
import { FlagImage } from '../../flags/CountryFlag';
import './AboutTag.css';

/** From this many letters on, a name is set smaller on the tag. */
const LONG_NAME = 11;

/** A paper luggage tag with the day's country on it, which opens its atlas page. */
function AboutTag({ day, onClick }: { day: VoyageDay; onClick: () => void }) {
  const name = day.name.replace(/^The /, 'the ');
  return (
    <button
      type="button"
      className={`about-tag${name.length > LONG_NAME ? ' about-tag--long' : ''}`}
      onClick={onClick}
    >
      <svg className="about-tag-string" viewBox="0 0 40 52" aria-hidden="true">
        <path d="M27 32C14 30 4 22 7 12S22 2 22 12S16 26 27 32" />
      </svg>
      <FlagImage id={day.countryId} />
      <span>
        <small>About</small> {name}
      </span>
    </button>
  );
}

export default AboutTag;
