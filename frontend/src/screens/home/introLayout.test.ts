import { introLayout } from './introLayout';

const card = { width: 390, height: 230 };
const laptop = { width: 1280, height: 720 };
const phone = { width: 375, height: 640 };
const phoneCard = { width: 343, height: 230 };

describe('introLayout (ADR 0051)', () => {
  it('puts the card beside the region book, without scrolling a page that shows it', () => {
    const book = { left: 500, top: 100, width: 700, height: 540 };
    const { lit, card: at, scrollTop } = introLayout('region', book, card, laptop);
    expect(lit).toEqual({ left: 492, top: 92, width: 716, height: 556 });
    expect(at).toEqual({ left: 96, top: 182 });
    expect(scrollTop).toBe(0);
  });

  it('puts it below the book on a phone, which scrolls to show both', () => {
    const book = { left: 14, top: 250, width: 347, height: 260 };
    const { card: at, scrollTop } = introLayout('region', book, phoneCard, phone);
    expect(at).toEqual({ left: 16, top: 534 });
    expect(scrollTop).toBe(228);
  });

  it('pins it to the bottom of a screen too low for both', () => {
    const book = { left: 14, top: 250, width: 700, height: 500 };
    const low = { width: 740, height: 360 };
    expect(introLayout('region', book, card, low).card).toEqual({ left: 175, pinned: true });
  });

  it('puts it over the globe there, beside the regions, all of them in sight', () => {
    const book = { left: 32, top: 250, width: 676, height: 490 };
    const regions = { left: 72, top: 330, width: 270, height: 330 };
    const low = { width: 740, height: 360 };
    const small = { width: 304, height: 200 };
    const { card: at, scrollTop } = introLayout('region', book, small, low, regions);
    expect(at).toEqual({ left: 396, pinned: true });
    expect(scrollTop).toBe(315);
    // Not where it would cover them.
    expect(introLayout('region', book, card, low, regions).card).toEqual({
      left: 175,
      pinned: true,
    });
  });

  it('puts it above the games, always on the screen, and on a phone at the bottom', () => {
    const games = { left: 60, top: 700, width: 1160, height: 900 };
    const wide = introLayout('games', games, card, laptop);
    expect(wide.card).toEqual({ left: 445, top: 438 });
    expect(wide.scrollTop).toBe(422);
    const narrow = introLayout('games', { ...games, left: 14, width: 347 }, phoneCard, phone);
    expect(narrow.card).toEqual({ left: 16, pinned: true });
    expect(narrow.scrollTop).toBe(678);
  });

  it('puts it below the header, inside the screen, at the top of the page', () => {
    const nav = { left: 60, top: 6, width: 170, height: 44 };
    const { card: at, scrollTop } = introLayout('header', nav, phoneCard, phone);
    expect(at).toEqual({ left: 16, top: 68 });
    expect(scrollTop).toBe(0);
  });
});
