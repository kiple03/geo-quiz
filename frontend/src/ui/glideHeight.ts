/** How long a box takes to glide to its new height. */
export const GLIDE_MS = 220;

interface Watched {
  box: HTMLElement;
  enabled: () => boolean;
  /** The content's size when last looked at; null before the first look. */
  size: { width: number; height: number } | null;
  animation: Animation | null;
}

/** By the content element that is measured. */
const watched = new Map<Element, Watched>();
let observer: ResizeObserver | null = null;

/**
 * One observer for every box, so boxes inside each other are handled together, the inner
 * ones first: while an inner box glides, the ones round it just follow, instead of each
 * gliding on its own after the other.
 */
function onResize(entries: ResizeObserverEntry[]) {
  const contents = entries
    .map((entry) => entry.target)
    .sort((a, b) => (a.contains(b) ? 1 : b.contains(a) ? -1 : depth(b) - depth(a)));
  for (const content of contents) {
    const item = watched.get(content);
    if (item) resized(item, content);
  }
}

function depth(element: Element): number {
  let n = 0;
  for (let e = element.parentElement; e; e = e.parentElement) n++;
  return n;
}

function resized(item: Watched, content: Element) {
  const { width, height } = content.getBoundingClientRect();
  const before = item.size;
  item.size = { width, height };
  if (!before || before.height === height) return;
  // Where the box is now: partway, if it was still gliding.
  const from = item.animation ? item.box.getBoundingClientRect().height : before.height;
  item.animation?.cancel();
  stopped(item);
  // Another width (the window, a turned phone) is a new layout, not a change in this one.
  const follows = item.box.querySelector('[data-gliding]') !== null;
  if (before.width !== width || follows || !item.enabled() || !item.box.animate) {
    if (!follows) showFocused(item.box);
    return;
  }
  item.box.dataset.gliding = '';
  const animation = item.box.animate([{ height: `${from}px` }, { height: `${height}px` }], {
    duration: GLIDE_MS,
    easing: 'ease-out',
  });
  item.animation = animation;
  animation.onfinish = () => {
    stopped(item);
    showFocused(item.box);
  };
}

function stopped(item: Watched) {
  item.animation = null;
  delete item.box.dataset.gliding;
}

/**
 * A field focused in a box that was still opening may be off screen once it is open: the
 * page was too short to scroll to it.
 */
function showFocused(box: HTMLElement) {
  const focused = document.activeElement;
  if (focused && box.contains(focused)) focused.scrollIntoView?.({ block: 'nearest' });
}

/** Glides the box to its content's height whenever that changes. Returns the way to stop. */
export function watchGlide(box: HTMLElement, enabled: () => boolean): () => void {
  const content = box.firstElementChild;
  // jsdom has no ResizeObserver: a plain box there.
  if (!content || typeof ResizeObserver !== 'function') return () => {};
  observer ??= new ResizeObserver(onResize);
  const item: Watched = { box, enabled, size: null, animation: null };
  watched.set(content, item);
  observer.observe(content);
  return () => {
    observer?.unobserve(content);
    item.animation?.cancel();
    stopped(item);
    watched.delete(content);
  };
}
