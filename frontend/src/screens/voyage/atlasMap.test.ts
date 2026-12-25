import { atlasFrame } from './atlasMap';

describe('atlasFrame', () => {
  const frame = atlasFrame([0, 0, 10, 10]);

  it('puts the north-west corner at the origin', () => {
    expect(frame.place([0, 10])).toEqual([0, 0]);
    expect(frame.place([10, 0])).toEqual([frame.width, frame.height]);
  });

  it('leaves out land far from the frame, and cuts what reaches far past it', () => {
    const far = [
      [40, 40],
      [41, 40],
      [41, 41],
      [40, 40],
    ];
    const wide = [
      [-90, 5],
      [5, 9],
      [5, 1],
      [-90, 5],
    ];
    expect(frame.path([far])).toBe('');
    const [left] = frame.place([-4.5, 5]);
    expect(frame.path([wide])).toContain(`M${left} 300`);
  });
});
