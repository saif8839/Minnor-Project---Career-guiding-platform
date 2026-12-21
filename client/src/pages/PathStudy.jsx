// Fixed, illustrative routes: closely spaced strokes give each branch a ribbon edge.
const routes = [
  { x: 355, y: 76, bend: 122, label: 'Design' },
  { x: 434, y: 172, bend: 193, label: 'Technology' },
  { x: 398, y: 288, bend: 311, label: 'Science' },
];

export default function PathStudy() {
  return (
    <figure className="path-study">
      <svg viewBox="0 0 544 376" aria-hidden="true" focusable="false">
        <defs>
          <linearGradient id="atlas-thread" x1="0" x2="1" y1="1" y2="0">
            <stop stopColor="var(--color-crimson-deep)" />
            <stop offset=".32" stopColor="var(--color-coral)" />
            <stop offset=".68" stopColor="var(--color-pearl)" />
            <stop offset="1" stopColor="var(--color-coral)" />
          </linearGradient>
          <pattern id="atlas-grid" width="28" height="28" patternUnits="userSpaceOnUse">
            <circle cx="1" cy="1" r=".9" fill="var(--color-blush)" opacity=".28" />
          </pattern>
        </defs>
        <rect x="14" y="12" width="516" height="348" fill="url(#atlas-grid)" />
        <g fill="none" stroke="var(--color-blush)" opacity=".16" strokeDasharray="3 7">
          <ellipse cx="256" cy="210" rx="217" ry="116" transform="rotate(-21 256 210)" />
          <ellipse cx="256" cy="210" rx="162" ry="83" transform="rotate(-21 256 210)" />
        </g>
        {routes.map(({ x, y, bend, label }) => (
          <g key={label}>
            {Array.from({ length: 15 }, (_, i) => {
              const spread = i - 7;
              return (
                <path key={i} fill="none" stroke="url(#atlas-thread)" strokeWidth={i === 7 ? 2 : .9}
                  opacity={i === 7 ? 1 : .55}
                  d={`M 50 294 C ${120 + spread * 5} ${316 + spread * 3}, ${138 - spread * 4} ${213 + spread * 2}, 206 ${218 + spread}
                    S ${x - 88 + spread * 6} ${bend - spread * 8}, ${x} ${y}`} />
              );
            })}
            <circle cx={x} cy={y} r="10" fill="var(--color-background)" stroke="var(--color-coral)" />
            <circle cx={x} cy={y} r="3.5" fill="var(--color-pearl)" />
            <text x={x} y={y - 20} textAnchor="middle">{label}</text>
          </g>
        ))}
        <circle cx="50" cy="294" r="7" fill="var(--color-pearl)" />
        <circle cx="50" cy="294" r="15" fill="none" stroke="var(--color-blush)" opacity=".6" />
        <text x="34" y="333">You are here</text>
      </svg>
      <figcaption>Pathways from a single interest</figcaption>
    </figure>
  );
}
