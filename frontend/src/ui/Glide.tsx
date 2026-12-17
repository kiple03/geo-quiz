import { useLayoutEffect, useRef, type ReactNode } from 'react';
import { motionEnabled } from '../settings/motion';
import './Glide.css';
import { watchGlide } from './glideHeight';

interface GlideProps {
  children: ReactNode;
  className?: string;
}

/**
 * Lets what is below it move smoothly (issue #100, ADR 0040): when the content changes
 * the box's height (a form opens, an error shows), the height glides there instead of
 * snapping. The content itself is there, or gone, at once: focus and screen readers never
 * wait. With animations off it is a plain box. Where a choice can keep a fixed height,
 * prefer that.
 */
function Glide({ children, className }: GlideProps) {
  const box = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => (box.current ? watchGlide(box.current, motionEnabled) : undefined), []);
  return (
    <div ref={box} className={className ? `glide ${className}` : 'glide'}>
      <div className="glide-inner">{children}</div>
    </div>
  );
}

export default Glide;
