import './ZoomButtons.css';

interface ZoomButtonsProps {
  /** What the third button does, e.g. "Show the whole region". */
  resetLabel: string;
  onZoomIn: () => void;
  onZoomOut: () => void;
  onReset: () => void;
}

/** The zoom buttons in a map's bottom-left corner; the map's box is positioned. */
function ZoomButtons({ resetLabel, onZoomIn, onZoomOut, onReset }: ZoomButtonsProps) {
  const buttons = [
    { label: 'Zoom in', action: onZoomIn, icon: 'M8 3v10M3 8h10' },
    { label: 'Zoom out', action: onZoomOut, icon: 'M3 8h10' },
    { label: resetLabel, action: onReset, icon: 'M2 6V2h4M10 2h4v4M14 10v4h-4M6 14H2v-4' },
  ];
  return (
    <div className="zoom-buttons" role="group" aria-label="Map zoom">
      {buttons.map(({ label, action, icon }) => (
        <button
          key={label}
          type="button"
          className="zoom-button"
          aria-label={label}
          title={label}
          onClick={action}
        >
          <svg aria-hidden="true" viewBox="0 0 16 16">
            <path d={icon} />
          </svg>
        </button>
      ))}
    </div>
  );
}

export default ZoomButtons;
