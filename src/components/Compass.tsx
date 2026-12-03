import { CAPACITIES, bandFor } from "@/lib/program";

type Scores = Record<"energy" | "emotional" | "decision" | "leadership" | "relationship", number>;

/** Five point chart of her capacity scores out of 25. A retake is drawn as a second, dashed shape. */
export function Compass({ scores, compare, compareLabel }: { scores: Scores; compare?: Scores | null; compareLabel?: string }) {
  const size = 300;
  const c = size / 2;
  const r = 100;
  const angle = (i: number) => -Math.PI / 2 + (i * 2 * Math.PI) / 5;
  const pt = (i: number, v: number) => {
    const rr = (r * v) / 25;
    return [c + rr * Math.cos(angle(i)), c + rr * Math.sin(angle(i))];
  };
  const shape = (s: Scores) => CAPACITIES.map((cap, i) => pt(i, s[cap.key]).join(",")).join(" ");
  const summary = CAPACITIES.map((cap) => `${cap.label} ${scores[cap.key]} of 25`).join(", ");
  return (
    <svg viewBox={`-44 -4 ${size + 88} ${size + 8}`} role="img" aria-label={`Becoming Compass: ${summary}`} style={{ width: "100%", maxWidth: 380, margin: "0 auto", display: "block" }}>
      {[5, 10, 15, 20, 25].map((ring) => (
        <polygon key={ring} points={CAPACITIES.map((_, i) => pt(i, ring).join(",")).join(" ")} fill="none" stroke="#E6DAC4" strokeWidth="1" />
      ))}
      {CAPACITIES.map((_, i) => {
        const [x, y] = pt(i, 25);
        return <line key={i} x1={c} y1={c} x2={x} y2={y} stroke="#E6DAC4" strokeWidth="1" />;
      })}
      {compare && <polygon points={shape(compare)} fill="none" stroke="#8A6A3D" strokeWidth="1.5" strokeDasharray="4 4" />}
      <polygon points={shape(scores)} fill="rgba(168,135,90,0.28)" stroke="#A8875A" strokeWidth="2" />
      {CAPACITIES.map((cap, i) => {
        const [x, y] = pt(i, scores[cap.key]);
        return <circle key={cap.key} cx={x} cy={y} r="4" fill="#14233C" />;
      })}
      {CAPACITIES.map((cap, i) => {
        const [x, y] = pt(i, 30);
        return (
          <text key={cap.key} x={x} y={y + 4} textAnchor="middle" fontSize="10.5" fontWeight="600" letterSpacing="1.4" fill="#8A6A3D" fontFamily="var(--sans)">
            {cap.label.toUpperCase()}
          </text>
        );
      })}
      {compare && compareLabel && <title>{`Dashed line: ${compareLabel}`}</title>}
    </svg>
  );
}

export function ScoreList({ scores, compare, compareLabel, firstLabel }: { scores: Scores; compare?: Scores | null; compareLabel?: string; firstLabel?: string }) {
  return (
    <ul style={{ listStyle: "none", padding: 0, margin: 0 }} className="stack-sm">
      {CAPACITIES.map((cap) => (
        <li key={cap.key} style={{ borderBottom: "1px solid var(--line)", paddingBottom: 10 }}>
          <div style={{ fontWeight: 600, color: "var(--navy)" }}>{cap.full}</div>
          <div className="meta">
            {compare ? `${firstLabel ?? "Then"}: ${compare[cap.key]} of 25 · ${compareLabel ?? "Now"}: ` : ""}
            {scores[cap.key]} of 25 · {bandFor(scores[cap.key])}
          </div>
        </li>
      ))}
    </ul>
  );
}
