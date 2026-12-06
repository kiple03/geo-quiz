import { useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import './DegreeFrame.css';

/** The frame's width outside the content, px: the outer rule's distance from it. */
export const FRAME_WIDTH = 11;
/** The gap between the content and the inner rule, px. */
const INNER_GAP = 3;
/** About how long one bar is, px; each side is split into bars of even length. */
const BAR_LENGTH = 22;

interface Size {
  width: number;
  height: number;
}

/** The bars, corner squares and rules round content of `size`, at (FRAME_WIDTH, FRAME_WIDTH). */
function frameShapes({ width: w, height: h }: Size): ReactNode {
  const o = FRAME_WIDTH;
  const bar = FRAME_WIDTH - INNER_GAP;
  const across = Math.max(2, Math.round(w / BAR_LENGTH));
  const down = Math.max(2, Math.round(h / BAR_LENGTH));
  const bx = w / across;
  const by = h / down;
  const rects: [number, number, number, number][] = [];
  // Alternate black and white along each side; opposite sides mirror each other.
  for (let i = 0; i < across; i += 2) {
    rects.push([o + i * bx, 0, bx, bar], [o + (across - 1 - i) * bx, o + h + INNER_GAP, bx, bar]);
  }
  for (let i = 1; i < down; i += 2) {
    rects.push([0, o + i * by, bar, by], [o + w + INNER_GAP, o + (down - 1 - i) * by, bar, by]);
  }
  // Solid corner squares.
  for (const x of [0, o + w + INNER_GAP]) {
    for (const y of [0, o + h + INNER_GAP]) rects.push([x, y, bar, bar]);
  }
  return (
    <>
      {/* Paper under the white bars, so nothing behind the frame shows through. */}
      <rect className="degree-frame-ground" width={w + 2 * o} height={h + 2 * o} />
      {rects.map(([x, y, rw, rh], i) => (
        <rect key={i} className="degree-frame-bar" x={x} y={y} width={rw} height={rh} />
      ))}
      <rect
        className="degree-frame-rule degree-frame-rule--outer"
        x={0}
        y={0}
        width={w + 2 * o}
        height={h + 2 * o}
      />
      <rect
        className="degree-frame-rule"
        x={o - INNER_GAP}
        y={o - INNER_GAP}
        width={w + 2 * INNER_GAP}
        height={h + 2 * INNER_GAP}
      />
    </>
  );
}

interface DegreeFrameProps {
  children: ReactNode;
  className?: string;
}

/**
 * A map's border of degree bars (ADR 0018, Frames): even black and white bars round the
 * content, solid corner squares, a rule outside and one inside, like the frame of an old
 * survey sheet. Decorative: the bars mark no real degrees. The bars are measured to the
 * content, so each side divides evenly at any size.
 */
function DegreeFrame({ children, className }: DegreeFrameProps) {
  const ref = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState<Size | null>(null);
  useLayoutEffect(() => {
    const element = ref.current;
    if (!element) return;
    const measure = () => {
      const { width, height } = element.getBoundingClientRect();
      // Whole pixels, so a sub-pixel change doesn't redraw the bars.
      const next = { width: Math.round(width), height: Math.round(height) };
      setSize((old) =>
        old && old.width === next.width && old.height === next.height ? old : next,
      );
    };
    measure();
    // jsdom has no ResizeObserver; sizes are 0 there anyway.
    if (typeof ResizeObserver !== 'function') return;
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  const ready = size && size.width > 0 && size.height > 0;
  return (
    <div ref={ref} className={`degree-frame${className ? ` ${className}` : ''}`}>
      {ready && (
        <svg
          className="degree-frame-bars"
          width={size.width + 2 * FRAME_WIDTH}
          height={size.height + 2 * FRAME_WIDTH}
          aria-hidden="true"
          focusable="false"
        >
          {frameShapes(size)}
        </svg>
      )}
      {children}
    </div>
  );
}

export default DegreeFrame;
