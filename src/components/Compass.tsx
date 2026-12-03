import { CAPACITIES, bandFor } from "@/lib/program";

type Scores = Record<"energy" | "emotional" | "decision" | "leadership" | "relationship", number>;

const BANDS = [
  { name: "Ready for Attention", from: 5, to: 9, key: "attention" },
  { name: "Feeling Stretched", from: 10, to: 14, key: "stretched" },
  { name: "Growing Capacity", from: 15, to: 19, key: "growing" },
  { name: "Current Strength", from: 20, to: 25, key: "strength" },
] as const;

function bandKey(score: number) {
  return BANDS.find((b) => score >= b.from && score <= b.to)?.key ?? "attention";
}

/** Five point chart of her capacity scores out of 25. A retake is drawn as a second, dashed shape. */
export function Compass({ scores, compare, compareLabel }: { scores: Scores; compare?: Scores | null; compareLabel?: string }) {
  const size = 300;
  const c = size / 2;
  const r = 104;
  const angle = (i: number) => -Math.PI / 2 + (i * 2 * Math.PI) / 5;
  const pt = (i: number, v: number) => {
    const rr = (r * v) / 25;
    return [c + rr * Math.cos(angle(i)), c + rr * Math.sin(angle(i))];
  };
  const ring = (v: number) => CAPACITIES.map((_, i) => pt(i, v).join(",")).join(" ");
  const shape = (s: Scores) => CAPACITIES.map((cap, i) => pt(i, s[cap.key]).join(",")).join(" ");
  const summary = CAPACITIES.map((cap) => `${cap.label} ${scores[cap.key]} of 25`).join(", ");
  return (
    <svg className="compass-chart" viewBox={`-56 -14 ${size + 112} ${size + 34}`} role="img" aria-label={`Becoming Compass: ${summary}`}>
      <defs>
        <radialGradient id="compass-fill" cx="50%" cy="50%" r="60%">
          <stop offset="0%" stopColor="#D9BD86" stopOpacity="0.55" />
          <stop offset="100%" stopColor="#A8875A" stopOpacity="0.32" />
        </radialGradient>
      </defs>
      {/* Soft band rings: the outer ring is Current Strength */}
      <polygon points={ring(25)} fill="#F6F0E4" stroke="none" />
      <polygon points={ring(19.5)} fill="#FBF8F2" stroke="none" />
      {[5, 10, 15, 20, 25].map((v) => (
        <polygon key={v} points={ring(v)} fill="none" stroke={v === 25 ? "#D9C7A4" : "#E6DAC4"} strokeWidth={v === 25 ? 1.2 : 0.8} strokeDasharray={v === 25 ? undefined : "2 3"} />
      ))}
      {CAPACITIES.map((_, i) => {
        const [x, y] = pt(i, 25);
        return <line key={i} x1={c} y1={c} x2={x} y2={y} stroke="#E6DAC4" strokeWidth="0.8" />;
      })}
      {compare && <polygon points={shape(compare)} fill="none" stroke="#8A6A3D" strokeWidth="1.5" strokeDasharray="4 4" />}
      <polygon className="compass-shape" points={shape(scores)} fill="url(#compass-fill)" stroke="#8A6A3D" strokeWidth="1.8" strokeLinejoin="round" />
      {CAPACITIES.map((cap, i) => {
        const [x, y] = pt(i, scores[cap.key]);
        return (
          <g key={cap.key}>
            <circle cx={x} cy={y} r="7" fill="#FFFDF8" stroke="#14233C" strokeWidth="1.2" />
            <circle cx={x} cy={y} r="3.2" fill="#14233C" />
          </g>
        );
      })}
      {CAPACITIES.map((cap, i) => {
        const [x, y] = pt(i, 31);
        return (
          <g key={cap.key}>
            <text x={x} y={y - 2} textAnchor="middle" fontSize="10" fontWeight="600" letterSpacing="1.6" fill="#8A6A3D" fontFamily="var(--sans)">
              {cap.label.toUpperCase()}
            </text>
            <text x={x} y={y + 17} textAnchor="middle" fontSize="19" fill="#14233C" fontFamily="var(--serif)">
              {scores[cap.key]}
            </text>
          </g>
        );
      })}
      {compare && compareLabel && <title>{`Dashed line: ${compareLabel}`}</title>}
    </svg>
  );
}

/** Each capacity as a bar out of 25, colored by its band. A retake shows the first score as a small tick. */
export function ScoreList({ scores, compare, compareLabel, firstLabel }: { scores: Scores; compare?: Scores | null; compareLabel?: string; firstLabel?: string }) {
  return (
    <ul className="score-list">
      {CAPACITIES.map((cap) => {
        const v = scores[cap.key];
        const before = compare?.[cap.key];
        return (
          <li key={cap.key} data-band={bandKey(v)}>
            <div className="score-top">
              <span className="score-name">{cap.full}</span>
              <span className="score-value">
                {v}
                <small> of 25</small>
              </span>
            </div>
            <div className="score-bar" aria-hidden="true">
              <i style={{ width: `${(v / 25) * 100}%` }} />
              {before !== undefined && <b style={{ left: `${(before / 25) * 100}%` }} />}
            </div>
            <div className="score-band">
              {bandFor(v)}
              {before !== undefined && (
                <span className="meta">
                  {" "}
                  · {firstLabel ?? "Then"}: {before} · {compareLabel ?? "Now"}: {v}
                </span>
              )}
            </div>
          </li>
        );
      })}
    </ul>
  );
}

export function BandLegend() {
  return (
    <ul className="band-legend" aria-label="What the scores mean">
      {BANDS.map((b) => (
        <li key={b.key} data-band={b.key}>
          <i aria-hidden="true" />
          <span>
            {b.name} <span className="meta">{b.from} to {b.to}</span>
          </span>
        </li>
      ))}
    </ul>
  );
}
