import type { VoyageDay } from '../../data/voyage';
import { FlagImage } from '../../flags/CountryFlag';
import './AboutTag.css';

/** The two threads of the string, from the tag's hole up to the frame. */
const THREADS = 'M20 46C14 34 17 22 19.5 8M20 46C25 34 23 22 20.5 8';

/**
 * A leather luggage tag with the day's country on it, which opens its page. It hangs by its
 * string from the painting's frame.
 */
function AboutTag({ day, onClick }: { day: VoyageDay; onClick: () => void }) {
  return (
    <button type="button" className="about-tag" onClick={onClick}>
      <svg className="about-tag-string" viewBox="0 0 40 60" aria-hidden="true">
        <circle className="about-tag-eye" cx="20" cy="46" r="5.4" />
        <circle className="about-tag-eye-edge" cx="20" cy="46" r="7.3" />
        <path className="about-tag-shine" d="M15.1 44.4a5.4 5.4 0 0 1 4-3.7" />
        <path className="about-tag-thread" d={THREADS} />
        <path className="about-tag-thread about-tag-thread--red" d={THREADS} />
        <path className="about-tag-thread about-tag-thread--twist" d={THREADS} />
        <circle className="about-tag-nail" cx="20" cy="7" r="4.6" />
        <circle className="about-tag-nail-shine" cx="18.6" cy="5.6" r="1.4" />
      </svg>
      <FlagImage id={day.countryId} />
      <span>
        <small>About</small> {day.name.replace(/^The /, 'the ')}
      </span>
    </button>
  );
}

export default AboutTag;
