import { midnightZone } from './midnight';

it('names the zone of midnight as it is that day', () => {
  expect(midnightZone(new Date('2027-01-01T12:00:00Z'))).toBe('CET');
  expect(midnightZone(new Date('2027-07-01T12:00:00Z'))).toBe('CEST');
});
