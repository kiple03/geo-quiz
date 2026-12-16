import { focusInPlace } from './focusInPlace';

afterEach(() => {
  document.body.innerHTML = '';
  delete (Element.prototype as Partial<Element>).scrollIntoView;
});

describe('focusInPlace', () => {
  it('focuses without the browser scrolling, and only brings in what is off screen', () => {
    const scrollIntoView = vi.fn();
    Element.prototype.scrollIntoView = scrollIntoView;
    const button = document.body.appendChild(document.createElement('button'));
    const focus = vi.spyOn(button, 'focus');
    focusInPlace(button);
    expect(button).toHaveFocus();
    expect(focus).toHaveBeenCalledWith({ preventScroll: true });
    // "nearest" doesn't move the page for an element that is in view.
    expect(scrollIntoView).toHaveBeenCalledWith({ block: 'nearest', inline: 'nearest' });
  });

  it('does nothing without an element', () => {
    expect(() => focusInPlace(null)).not.toThrow();
  });
});
