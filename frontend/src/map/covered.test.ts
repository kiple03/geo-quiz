import { coveredBy } from './covered';

describe('what cards cover of a map', () => {
  const MAP = new DOMRect(10, 10, 300, 600);
  const card = (at: 'top' | 'bottom', box: DOMRect) => {
    const element = document.createElement('div');
    element.dataset.overMap = at;
    element.getBoundingClientRect = () => box;
    return element;
  };

  it('is up to the last card at its top, and from the first at its foot', () => {
    const cards = [
      card('top', new DOMRect(20, 20, 280, 40)),
      card('top', new DOMRect(20, 60, 280, 50)),
      card('bottom', new DOMRect(20, 480, 280, 60)),
      card('bottom', new DOMRect(20, 540, 280, 60)),
    ];
    expect(coveredBy(cards, MAP)).toEqual({ top: 100, bottom: 130 });
  });

  it('is nothing for a card beside or above it, or an empty one', () => {
    const cards = [
      card('top', new DOMRect(320, 20, 200, 300)),
      card('top', new DOMRect(10, 0, 300, 10)),
      card('bottom', new DOMRect(20, 600, 280, 0)),
    ];
    expect(coveredBy(cards, MAP)).toEqual({ top: 0, bottom: 0 });
  });
});
