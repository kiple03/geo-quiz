import html from '../../index.html?raw';
import manifestText from '../../public/site.webmanifest?raw';
import { THEME_COLORS } from '../settings/theme';
import { HOME_TITLE } from '../ui/titles';

/**
 * `index.html` repeats a few things the app knows (ADR 0031), because link previews and
 * the first paint read it before any script runs: these keep the two in step.
 */
const head = new DOMParser().parseFromString(html, 'text/html').head;

afterEach(() => {
  document.head.replaceChildren();
  localStorage.clear();
  delete document.documentElement.dataset.theme;
});

/** index.html's head in this document, its inline script run as the page would. */
function loadHead(storedTheme: string | null) {
  if (storedTheme) localStorage.setItem('geoquiz.theme', storedTheme);
  document.head.replaceChildren(...[...head.children].map((node) => node.cloneNode(true)));
  const script = head.querySelector('script:not([src])')?.textContent ?? '';
  new Function(script)();
  return [...document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]')].map(
    (meta) => meta.content,
  );
}

describe('index.html', () => {
  it('has the home page’s title, also for link previews', () => {
    expect(head.querySelector('title')?.textContent).toBe(HOME_TITLE);
    expect(head.querySelector('meta[property="og:title"]')?.getAttribute('content')).toBe(
      HOME_TITLE,
    );
  });

  it('gives link previews the same description as search engines', () => {
    const description = head.querySelector('meta[name="description"]')?.getAttribute('content');
    expect(description?.length).toBeLessThanOrEqual(160);
    expect(head.querySelector('meta[property="og:description"]')?.getAttribute('content')).toBe(
      description,
    );
  });

  it('gives link previews the share image at the site’s own address', () => {
    // Vite puts the address in when it builds (ADR 0033); previews ignore a relative URL.
    expect(head.querySelector('meta[property="og:image"]')?.getAttribute('content')).toBe(
      '%VITE_SITE_URL%/og-image.png',
    );
  });

  it('describes the site in the manifest as in the page', () => {
    const manifest = JSON.parse(manifestText) as { description: string; theme_color: string };
    expect(manifest.description).toBe(
      head.querySelector('meta[name="description"]')?.getAttribute('content'),
    );
    expect(manifest.theme_color).toBe(THEME_COLORS.day);
  });

  it('paints the browser’s bar in the paper of the theme setting before the app runs', () => {
    // [light device, dark device]
    expect(loadHead(null)).toEqual([THEME_COLORS.day, THEME_COLORS.day]);
    expect(loadHead('night')).toEqual([THEME_COLORS.night, THEME_COLORS.night]);
    expect(loadHead('device')).toEqual([THEME_COLORS.day, THEME_COLORS.night]);
    expect(document.documentElement.dataset.theme).toBe('device');
  });
});
