/** "3 days in a row": the player's streak, never the day of the voyage. */
function DaysInARow({ days }: { days: number }) {
  return (
    <>
      <strong key={days}>{days}</strong> {days === 1 ? 'day' : 'days'} in a row
    </>
  );
}

export default DaysInARow;
