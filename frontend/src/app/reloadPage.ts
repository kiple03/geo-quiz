/** Loads the page again, with fresh code (the error page's "Try again"). Its own module, so tests can mock it. */
export function reloadPage(): void {
  window.location.reload();
}
