import { defaultRoundConfig } from './engine/types';
import { leaderboardLink, roundConfigFromSearch, roundSearchFor } from './settings';

const parse = (search: string) => roundConfigFromSearch('map-click', new URLSearchParams(search));

describe('roundConfigFromSearch', () => {
  it('gives the defaults without search params', () => {
    expect(parse('')).toEqual(defaultRoundConfig('map-click', 'click'));
  });

  it('reads a region by its slug, ignoring case and spaces', () => {
    expect(parse('region=europe').regions).toEqual(['Europe']);
    expect(parse('region=%20Europe%20').regions).toEqual(['Europe']);
  });

  it('reads several regions, in menu order and without repeats', () => {
    expect(parse('region=asia&region=africa&region=asia').regions).toEqual(['Africa', 'Asia']);
  });

  it('ignores unknown regions and other params, so a bad link still plays the world', () => {
    expect(parse('region=atlantis&foo=bar')).toEqual(defaultRoundConfig('map-click', 'click'));
    expect(parse('region=atlantis&region=oceania').regions).toEqual(['Oceania']);
    // Not offered as a region (ADR 0006), though it is a `Country.region` value.
    expect(parse('region=antarctic').regions).toEqual([]);
  });

  it('reads the answer method, ignoring case and spaces', () => {
    expect(parse('answer=type').answerMethod).toBe('type');
    expect(parse('answer=%20Type%20').answerMethod).toBe('type');
    expect(parse('answer=click').answerMethod).toBe('click');
  });

  it('reads territories=on, ignoring case and spaces; anything else is countries only', () => {
    expect(parse('territories=on').territories).toBe(true);
    expect(parse('territories=%20ON%20').territories).toBe(true);
    expect(parse('territories=off').territories).toBe(false);
    expect(parse('territories=yes').territories).toBe(false);
    expect(parse('').territories).toBe(false);
  });

  it("falls back to the mode's default for a method it doesn't offer or a bad value", () => {
    expect(parse('answer=pick').answerMethod).toBe('click');
    expect(parse('answer=shout').answerMethod).toBe('click');
    const flagPick = (search: string) =>
      roundConfigFromSearch('flag-pick', new URLSearchParams(search));
    expect(flagPick('answer=type').answerMethod).toBe('pick');
    expect(roundConfigFromSearch('nope', new URLSearchParams('answer=type')).answerMethod).toBe(
      'pick',
    );
  });
});

describe('roundSearchFor', () => {
  it('writes nothing for the defaults', () => {
    expect(roundSearchFor(defaultRoundConfig('map-click', 'click'))).toBe('');
  });

  it('round-trips through the parser', () => {
    const search = roundSearchFor({ regions: ['Africa', 'Americas'] });
    expect(search).toBe('region=africa&region=americas');
    expect(parse(search).regions).toEqual(['Africa', 'Americas']);
  });

  it("writes the answer method only when it isn't the mode's default", () => {
    const typed = { modeId: 'map-click', answerMethod: 'type', regions: ['Europe'] } as const;
    expect(roundSearchFor(typed)).toBe('region=europe&answer=type');
    expect(parse(roundSearchFor(typed))).toEqual({
      ...defaultRoundConfig('map-click', 'type'),
      regions: ['Europe'],
    });
    expect(roundSearchFor({ ...typed, answerMethod: 'click' })).toBe('region=europe');
  });

  it('writes territories only when on, for any mode or none', () => {
    const withTerritories = { regions: ['Oceania'], territories: true };
    expect(roundSearchFor(withTerritories)).toBe('region=oceania&territories=on');
    expect(parse(roundSearchFor(withTerritories))).toEqual({
      ...defaultRoundConfig('map-click', 'click'),
      regions: ['Oceania'],
      territories: true,
    });
    expect(roundSearchFor({ ...withTerritories, territories: false })).toBe('region=oceania');
  });

  it('leaves the method out without a mode', () => {
    expect(roundSearchFor({ answerMethod: 'type', regions: [] })).toBe('');
  });
});

describe('leaderboardLink', () => {
  it("links to the mode's board on the whole world or one region", () => {
    expect(leaderboardLink('capital', 'pick', [], false)).toEqual({
      pathname: '/leaderboard/capital',
      search: '',
    });
    expect(leaderboardLink('capital', 'pick', ['Europe'], false)).toEqual({
      pathname: '/leaderboard/capital',
      search: 'region=europe',
    });
  });

  it('links to the board of the answer method (ADR 0022)', () => {
    expect(leaderboardLink('capital', 'type', ['Europe'], false)).toEqual({
      pathname: '/leaderboard/capital',
      search: 'region=europe&answer=type',
    });
  });

  it('links to the board with territories when the round had them (ADR 0027)', () => {
    expect(leaderboardLink('capital', 'pick', ['Europe'], true)).toEqual({
      pathname: '/leaderboard/capital',
      search: 'region=europe&territories=on',
    });
  });

  it('has no board for several regions', () => {
    expect(leaderboardLink('capital', 'type', ['Africa', 'Europe'], true)).toBeUndefined();
  });
});
