import type { ReactNode, RefObject } from 'react';
import './PaperPage.css';

interface PaperPageProps {
  ref: RefObject<HTMLDialogElement | null>;
  /** The id of the heading in it. */
  titleId: string;
  className: string;
  onClose?: () => void;
  children: ReactNode;
}

/** A long sheet of old paper over the voyage's page: `ref.current.showModal()` opens it. */
function PaperPage({ ref, titleId, className, onClose, children }: PaperPageProps) {
  return (
    <dialog
      ref={ref}
      className="paper-page"
      aria-labelledby={titleId}
      onClose={onClose}
      // Outside the page, on the shade.
      onClick={(event) => {
        if (event.target === event.currentTarget) event.currentTarget.close();
      }}
    >
      <button
        type="button"
        className="paper-page-close"
        aria-label="Close"
        onClick={() => ref.current?.close()}
      >
        ×
      </button>
      {/* Can be focused, so that the keyboard scrolls it. */}
      <div
        className={`paper-page-sheet ${className}`}
        tabIndex={0}
        role="group"
        aria-labelledby={titleId}
      >
        {children}
      </div>
    </dialog>
  );
}

export default PaperPage;
