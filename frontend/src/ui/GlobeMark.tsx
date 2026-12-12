/**
 * The small globe beside "Paper Globe" in the header (ADR 0018, Components): an
 * orthographic globe seen from 30° N, 15° E with a 30° graticule. The path was worked
 * out once with d3-geo (and simplified), so the header doesn't need d3 to draw it.
 * Decoration only: the text beside it says what it is.
 */
const GRATICULE =
  'M12.3 1.1L11.7 1.4L11 2.3M9.7 1.1L10.3 1.4L11 2.3M6.5 2.1L8.6 1.7L11 2.3M2.2 6.3L3.7 4.4L5.7 3L8.3 2.3L11 2.3' +
  'M2.2 15.7L1.3 12.3L2.1 8.9L4.2 5.8L7.3 3.5L11 2.3M6.5 19.9L4.6 17.9L3.9 14.5L4.5 11L6 7.4L8.3 4.4L11 2.3' +
  'M9.7 20.9L8.7 19.5L8.4 15.8L8.6 12.1L9.2 8.3L10 4.8L11 2.3M12.3 20.9L13.3 19.5L13.6 15.8L13.4 12.1L12.8 8.3L12 4.8L11 2.3' +
  'M15.5 19.9L17.4 17.9L18.1 14.5L17.5 11L16 7.4L13.7 4.4L11 2.3M19.8 15.7L20.7 12.3L19.9 8.9L17.8 5.8L14.7 3.5L11 2.3' +
  'M19.8 6.3L18.3 4.4L16.3 3L13.7 2.3L11 2.3M15.5 2.1L13.4 1.7L11 2.3' +
  'M2.8 16.8L4.1 18L6 18.9L8.4 19.5L11 19.7L13.6 19.5L16 18.9L17.9 18L19.2 16.8' +
  'M1 11L1.2 11.9L1.8 12.9L2.8 13.9L3.9 14.5L7.2 15.6L11 16L14.8 15.6L18.1 14.5L19.4 13.7L20.2 12.9L20.8 11.9L21 11' +
  'M2.8 5.2L2.4 6.3L2.4 7.2L3 8.3L3.9 9.2L5.1 9.9L7 10.5L8.8 10.9L11 11L12.9 10.9L15 10.5L16.6 10L18.1 9.2L19 8.3L19.6 7.2L19.6 6.3L19.2 5.2';

function GlobeMark({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 22 22" aria-hidden="true" focusable="false">
      <path
        d={GRATICULE}
        fill="none"
        stroke="currentColor"
        strokeWidth="0.8"
        strokeLinejoin="round"
        opacity="0.7"
      />
      <circle cx="11" cy="11" r="10" fill="none" stroke="currentColor" strokeWidth="1.6" />
    </svg>
  );
}

export default GlobeMark;
