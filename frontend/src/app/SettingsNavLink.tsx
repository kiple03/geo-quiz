import HeaderPageLink from './HeaderPageLink';
import type { WayBack } from './wayBack';

/**
 * The header's link to the settings page (ADR 0026): a small compass rose, named
 * "Settings" for screen readers. Shown to everyone, also when the API can't be reached:
 * the settings are kept in this browser.
 */
function SettingsNavLink({ back }: { back: WayBack | undefined }) {
  return (
    <HeaderPageLink to="/settings" back={back} className="header-link--icon" label="Settings">
      <svg className="header-rose" viewBox="0 0 20 20" aria-hidden="true" focusable="false">
        <circle cx="10" cy="10" r="6.2" fill="none" stroke="currentColor" strokeWidth="1" />
        <path
          d="M5 5 9 9M15 5 11 9M15 15 11 11M5 15 9 11"
          stroke="currentColor"
          strokeWidth="1.2"
          strokeLinecap="round"
        />
        <path
          d="M10 .8 11.6 8.4 19.2 10 11.6 11.6 10 19.2 8.4 11.6.8 10 8.4 8.4Z"
          fill="var(--color-paper)"
          stroke="currentColor"
          strokeWidth="1.2"
          strokeLinejoin="round"
        />
        {/* The shaded half of each point, as on a printed compass rose. */}
        <path
          d="M10 .8 11.6 8.4 10 10ZM19.2 10 11.6 11.6 10 10ZM10 19.2 8.4 11.6 10 10ZM.8 10 8.4 8.4 10 10Z"
          fill="currentColor"
        />
      </svg>
    </HeaderPageLink>
  );
}

export default SettingsNavLink;
