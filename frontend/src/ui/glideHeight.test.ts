import { GLIDE_MS } from './glideHeight';

type Watch = typeof import('./glideHeight').watchGlide;

/** A box and its content, whose sizes the test sets. */
function makeBox(parent: Element = document.body) {
  const box = document.createElement('div');
  const content = document.createElement('div');
  box.append(content);
  parent.append(box);
  const size = { width: 300, height: 100 };
  const rect = () => ({ ...size }) as DOMRect;
  content.getBoundingClientRect = rect;
  box.getBoundingClientRect = rect;
  const animations: { cancel: ReturnType<typeof vi.fn>; onfinish: (() => void) | null }[] = [];
  box.animate = vi.fn(() => {
    const animation = { cancel: vi.fn(), onfinish: null };
    animations.push(animation);
    return animation as unknown as Animation;
  });
  return { box, content, size, animations };
}

let resize: (...contents: Element[]) => void;
let watchGlide: Watch;

beforeEach(async () => {
  vi.resetModules();
  vi.stubGlobal(
    'ResizeObserver',
    class {
      constructor(callback: (entries: { target: Element }[]) => void) {
        resize = (...contents) => callback(contents.map((target) => ({ target })));
      }
      observe() {}
      unobserve() {}
    },
  );
  ({ watchGlide } = await import('./glideHeight'));
});

afterEach(() => {
  vi.unstubAllGlobals();
  document.body.innerHTML = '';
});

describe('watchGlide (ADR 0040)', () => {
  it('glides from the old height to the new one, not when it first shows', () => {
    const { box, content, size, animations } = makeBox();
    watchGlide(box, () => true);
    resize(content);
    expect(box.animate).not.toHaveBeenCalled();

    size.height = 260;
    resize(content);
    expect(box.animate).toHaveBeenCalledExactlyOnceWith(
      [{ height: '100px' }, { height: '260px' }],
      { duration: GLIDE_MS, easing: 'ease-out' },
    );
    expect(box).toHaveAttribute('data-gliding');
    animations[0].onfinish?.();
    expect(box).not.toHaveAttribute('data-gliding');
  });

  it('snaps with animations off, and when the width changed too', () => {
    const { box, content, size } = makeBox();
    let enabled = false;
    watchGlide(box, () => enabled);
    resize(content);
    size.height = 200;
    resize(content);
    enabled = true;
    size.width = 200;
    size.height = 300;
    resize(content);
    expect(box.animate).not.toHaveBeenCalled();
  });

  it('lets a box round a gliding one follow it, instead of gliding after it', () => {
    const outer = makeBox();
    const inner = makeBox(outer.content);
    // The outer one is watched first, as when a form opens in a box already there.
    watchGlide(outer.box, () => true);
    watchGlide(inner.box, () => true);
    resize(outer.content, inner.content);
    outer.size.height = 150;
    inner.size.height = 150;
    resize(outer.content, inner.content);
    expect(inner.box.animate).toHaveBeenCalledTimes(1);
    expect(outer.box.animate).not.toHaveBeenCalled();
  });

  it('brings the focused field into view once the box is open', () => {
    const { box, content, size, animations } = makeBox();
    const input = document.createElement('input');
    input.scrollIntoView = vi.fn();
    content.append(input);
    watchGlide(box, () => true);
    resize(content);
    input.focus();
    size.height = 400;
    resize(content);
    expect(input.scrollIntoView).not.toHaveBeenCalled();
    animations[0].onfinish?.();
    expect(input.scrollIntoView).toHaveBeenCalledWith({ block: 'nearest' });
  });

  it('stops watching', () => {
    const { box, content, size } = makeBox();
    const stop = watchGlide(box, () => true);
    resize(content);
    stop();
    size.height = 10;
    resize(content);
    expect(box.animate).not.toHaveBeenCalled();
  });
});
