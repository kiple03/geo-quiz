import { render } from '@testing-library/react';
import DegreeFrame from './DegreeFrame';

describe('DegreeFrame', () => {
  afterEach(() => vi.restoreAllMocks());

  it('splits each side into bars of even length, hidden from screen readers', () => {
    // 220 × 110 px: 10 bars across (22 px each), 5 down.
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({
      width: 220,
      height: 110,
    } as DOMRect);
    const { container, getByText } = render(
      <DegreeFrame>
        <p>The map</p>
      </DegreeFrame>,
    );
    expect(getByText('The map')).toBeInTheDocument();
    const svg = container.querySelector('.degree-frame-bars')!;
    expect(svg).toHaveAttribute('aria-hidden', 'true');
    const bars = [...svg.querySelectorAll('.degree-frame-bar')];
    const across = bars.filter(
      (b) => b.getAttribute('height') === '8' && b.getAttribute('width') === '22',
    );
    const down = bars.filter(
      (b) => b.getAttribute('width') === '8' && b.getAttribute('height') === '22',
    );
    // Every other bar is black: 5 on the top and 5 on the bottom; 2 on each side.
    expect(across).toHaveLength(10);
    expect(down).toHaveLength(4);
  });

  it('draws no bars while its size is unknown', () => {
    const { container } = render(
      <DegreeFrame>
        <p>The map</p>
      </DegreeFrame>,
    );
    expect(container.querySelector('.degree-frame-bars')).toBeNull();
  });
});
