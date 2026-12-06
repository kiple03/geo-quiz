import { render } from '@testing-library/react';
import { PasswordScale } from './PasswordScale';

const segments = (container: HTMLElement, kind: string) =>
  container.querySelectorAll(`.scale-bar-segment--${kind}`).length;

describe('PasswordScale', () => {
  it('fills a segment per character up to the minimum', () => {
    const { container } = render(<PasswordScale password="abc" />);
    expect(segments(container, 'filled')).toBe(3);
    expect(segments(container, 'empty')).toBe(5);
    expect(container.querySelector('.scale-bar')).not.toHaveClass('scale-bar--complete');
    expect(container).toHaveTextContent('5 more characters');
  });

  it('turns solid once the password is long enough, and stays at the minimum', () => {
    const { container, rerender } = render(<PasswordScale password="1234567" />);
    expect(container).toHaveTextContent('1 more character');

    rerender(<PasswordScale password="a long passphrase" />);
    expect(segments(container, 'filled')).toBe(8);
    expect(container.querySelector('.scale-bar')).toHaveClass('scale-bar--complete');
    expect(container).toHaveTextContent('Long enough');
  });

  it('is hidden from screen readers: the hint says the rule', () => {
    const { container } = render(<PasswordScale password="" />);
    expect(container.firstChild).toHaveAttribute('aria-hidden', 'true');
  });
});
