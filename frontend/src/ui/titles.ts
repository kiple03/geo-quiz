/** The site's name, last in every title but the home page's (ADR 0031). */
export const SITE_NAME = 'Paper Globe';

/** The home page's title, also in `index.html` for the first paint and link previews. */
export const HOME_TITLE = `${SITE_NAME} — An atlas of the world’s countries, capitals and flags`;

/**
 * A page's title from its parts, most specific first: "Find the country · Europe — Paper
 * Globe". Empty parts are left out.
 */
export function pageTitle(...parts: readonly (string | null | undefined | false)[]): string {
  const shown = parts.filter((part): part is string => Boolean(part));
  return shown.length === 0 ? HOME_TITLE : `${shown.join(' · ')} — ${SITE_NAME}`;
}
