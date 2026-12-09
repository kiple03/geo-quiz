/**
 * The home page's legend, as an atlas sheet has one (ADR 0018, Screens): the game's own
 * symbols and the paper's. A real list, since it explains what the pages show; the
 * symbols themselves are decoration.
 */
function HomeLegend() {
  return (
    <aside className="home-legend" aria-labelledby="home-legend-heading">
      <div className="home-legend-head">
        <h2 id="home-legend-heading" className="home-legend-title">
          Legend
        </h2>
        <svg className="home-north" viewBox="0 0 22 34" aria-hidden="true" focusable="false">
          <path d="M11 2l8 22-8-5-8 5z" className="home-north-dark" />
          <path d="M11 2l-8 22 8-5z" className="home-north-light" />
          <text x="11" y="33" textAnchor="middle">
            N
          </text>
        </svg>
      </div>
      <ul className="home-legend-list">
        <li>
          <svg viewBox="0 0 44 20" aria-hidden="true" focusable="false">
            <circle cx="22" cy="10" r="7" className="legend-ring" />
            <circle cx="22" cy="10" r="3" className="legend-dot" />
          </svg>
          Capital city
        </li>
        <li>
          <svg viewBox="0 0 44 20" aria-hidden="true" focusable="false">
            <path d="M2 10H42" className="legend-border" />
          </svg>
          International border
        </li>
        <li>
          <svg viewBox="0 0 44 20" aria-hidden="true" focusable="false">
            <circle cx="22" cy="10" r="6" className="legend-small" />
          </svg>
          Country too small to click
        </li>
        <li>
          <svg viewBox="0 0 44 20" aria-hidden="true" focusable="false">
            <path d="M2 14c10-10 18 4 40-6" className="legend-contour" />
          </svg>
          Contour line
        </li>
        <li>
          <svg viewBox="0 0 44 20" aria-hidden="true" focusable="false">
            <path d="M2 6h40v10H2z" className="legend-water" />
          </svg>
          Sea and lakes
        </li>
        <li>
          <svg viewBox="0 0 44 20" aria-hidden="true" focusable="false">
            <path d="M22 4l6 11H16z" className="legend-spot" />
          </svg>
          Spot height
        </li>
      </ul>
    </aside>
  );
}

export default HomeLegend;
