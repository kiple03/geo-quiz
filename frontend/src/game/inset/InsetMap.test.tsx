import { render } from '@testing-library/react';
import { fixtureWorld } from '../../test/fixtures';
import InsetMap from './InsetMap';

// jsdom lays nothing out: give every element a size, so the map is drawn.
beforeEach(() => {
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue(
    DOMRect.fromRect({ width: 400, height: 300 }),
  );
});

afterEach(() => {
  vi.restoreAllMocks();
});

const zoom = () => document.querySelector<SVGGElement>('.inset-map-zoom');

describe('InsetMap', () => {
  it('shows only the area while asking, never the answer', () => {
    render(
      <InsetMap
        world={fixtureWorld}
        frame={undefined}
        targetId="AAA"
        answer={undefined}
        capital={{ name: 'Alpha City', lonLat: [5, 5] }}
        caption="The world"
      />,
    );
    expect(document.querySelectorAll('.inset-map-land path')).toHaveLength(3);
    expect(document.querySelector('.inset-map-answer')).toBeNull();
    expect(document.querySelector('.inset-map-marks')).toBeNull();
    expect(document.querySelector('figcaption')).toHaveTextContent('The world');
    // Decoration: the feedback sentence says it in words.
    expect(document.querySelector('figure')).toHaveAttribute('aria-hidden', 'true');
  });

  it('zooms to the country once answered and marks it, glides back for the next', () => {
    const props = {
      world: fixtureWorld,
      frame: undefined,
      targetId: 'AAA',
      capital: { name: 'Alpha City', lonLat: [5, 5] as [number, number] },
    };
    const { rerender } = render(<InsetMap {...props} answer={undefined} caption="The world" />);
    const group = zoom();
    const rest = group?.style.transform;

    rerender(<InsetMap {...props} answer="wrong" caption="Alpha City, capital of Alphaland" />);
    // The same group, so its transform can glide.
    expect(zoom()).toBe(group);
    expect(group?.style.transform).not.toBe(rest);
    expect(document.querySelector('.inset-map-answer')).toHaveClass('inset-map-answer--wrong');
    expect(document.querySelector('.inset-map-capital-name')).toHaveTextContent('Alpha City');
    expect(document.querySelector('figcaption')).toHaveTextContent(
      'Alpha City, capital of Alphaland',
    );

    rerender(<InsetMap {...props} targetId="BBB" answer={undefined} caption="The world" />);
    expect(zoom()).toBe(group);
    expect(group?.style.transform).toBe(rest);
    expect(document.querySelector('.inset-map-answer')).toBeNull();
  });
});
