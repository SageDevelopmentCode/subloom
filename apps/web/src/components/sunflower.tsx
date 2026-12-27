// Drawn in the V3 Garden art design.
const OUTER = Array.from({ length: 14 }, (_, i) => i * 25.7 + 12.6);
const INNER = Array.from({ length: 14 }, (_, i) => i * 25.7);

/** The sunflower from a sub's first flower in the app. The head has its own class, so a page can make it bloom. */
export function Sunflower({ size, headClass }: { size: number; headClass?: string }) {
  return (
    <svg viewBox="0 0 100 100" width={size} height={size} aria-hidden="true">
      <path d="M50 100V60" stroke="#3F8350" strokeWidth="5" strokeLinecap="round" />
      <g transform="translate(50 92) rotate(-28)">
        <path d="M0 0C7.5 -12.6 22.5 -11.4 30 0C22.5 9 7.5 9 0 0z" fill="#5DA35B" />
      </g>
      <g transform="translate(50 92) rotate(208)">
        <path d="M0 0C7.5 -12.6 22.5 -11.4 30 0C22.5 9 7.5 9 0 0z" fill="#8CC873" />
      </g>
      <g className={headClass}>
        {OUTER.map((turn) => (
          <ellipse key={turn} cx="50" cy="66.5" rx="5.3" ry="11.2" fill="#F2A81D" transform={`rotate(${turn} 50 46)`} />
        ))}
        {INNER.map((turn) => (
          <ellipse key={turn} cx="50" cy="65.2" rx="5.3" ry="11.2" fill="#FFC933" transform={`rotate(${turn} 50 46)`} />
        ))}
        <circle cx="50" cy="46" r="13" fill="#6B3F22" />
        <circle cx="50" cy="46" r="9.9" fill="#8A5530" />
      </g>
    </svg>
  );
}
