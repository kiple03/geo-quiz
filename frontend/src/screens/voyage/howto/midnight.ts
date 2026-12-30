/** What the time at which a new day opens is called: "CET", or "CEST" in summer. */
export const midnightZone = (now = new Date()) =>
  new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Oslo', timeZoneName: 'short' })
    .formatToParts(now)
    .find(({ type }) => type === 'timeZoneName')!.value;
