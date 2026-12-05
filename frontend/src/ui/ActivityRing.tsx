import type {FC} from "react";

export interface ActivityRingProps {
  pct: number;
  verifying?: boolean;
  size?: number;
}

const RING_RADIUS = 16;
const RING_CIRC = 2 * Math.PI * RING_RADIUS;

/** Apple Activity Ring for per-chapter / per-slot live progress. */
export const ActivityRing: FC<ActivityRingProps> = ({pct, verifying = false, size = 40}) => {
  const clamped = Math.max(0, Math.min(100, Number.isFinite(pct) ? pct : 0));
  const offset = RING_CIRC * (1 - clamped / 100);
  const strokeColor = verifying ? "var(--success)" : "var(--accent)";

  return (
    <div style={{position: "relative", width: size, height: size, flexShrink: 0}} aria-label={verifying ? "核验中" : `${Math.round(clamped)}%`}>
      <svg width={size} height={size} viewBox="0 0 40 40" style={{transform: "rotate(-90deg)"}}>
        <circle cx="20" cy="20" r={RING_RADIUS} fill="none" stroke="var(--sf-track-bg)" strokeOpacity="0.88" strokeWidth="3.25" />
        <circle
          cx="20"
          cy="20"
          r={RING_RADIUS}
          fill="none"
          stroke={strokeColor}
          strokeWidth="3.25"
          strokeLinecap="round"
          strokeDasharray={RING_CIRC.toFixed(2)}
          strokeDashoffset={offset.toFixed(2)}
        />
      </svg>
      <div style={{position: "absolute", inset: 0, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 12, fontWeight: 600, fontVariantNumeric: "tabular-nums", color: verifying ? "var(--success)" : "var(--text)"}}>
        {verifying ? (
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="var(--success)" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
            <path className="sf-v2-check-path" d="M5 13l4 4L19 7" />
          </svg>
        ) : (
          Math.round(clamped)
        )}
      </div>
    </div>
  );
};
