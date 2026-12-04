import React from "react";

interface ActivityRingProps {
  pct: number | null;
  verifying?: boolean;
  size?: number;
}

const RING_RADIUS = 16;
const RING_CIRC = 2 * Math.PI * RING_RADIUS;

// Geometry and visual style reused from StudyFlow 2.0.30 UI Kit.
export const ActivityRing: React.FC<ActivityRingProps> = ({ pct, verifying = false, size = 40 }) => {
  const known = typeof pct === "number" && Number.isFinite(pct);
  const clamped = known ? Math.max(0, Math.min(100, pct)) : 0;
  const done = known && clamped === 100 && !verifying;
  const offset = RING_CIRC * (1 - clamped / 100);
  const strokeColor = done ? "var(--sf-ok)" : verifying ? "var(--sf-warn)" : "var(--sf-accent)";
  const label = known ? (verifying ? "待核验 · " : "") + (clamped===100?"100":(Math.floor(clamped*10)/10).toFixed(1)) + "%" : "暂无进度";

  return (
    <div role="img" aria-label={label} title={label} style={{ position: "relative", width: size, height: size, flexShrink: 0 }}>
      <svg aria-hidden="true" width={size} height={size} viewBox="0 0 40 40" style={{ transform: "rotate(-90deg)" }}>
        <circle cx="20" cy="20" r={RING_RADIUS} fill="none" stroke="var(--sf-track-bg)" strokeOpacity="0.88" strokeWidth="3.25" />
        {known && clamped > 0 && <circle
          cx="20"
          cy="20"
          r={RING_RADIUS}
          fill="none"
          stroke={strokeColor}
          strokeWidth="3.25"
          strokeLinecap="round"
          strokeDasharray={RING_CIRC.toFixed(2)}
          strokeDashoffset={offset.toFixed(2)}
          style={{ transition: "stroke 220ms var(--sf-ease), stroke-dashoffset 420ms var(--sf-ease)" }}
        />}
      </svg>
      <div aria-hidden="true" style={{
          position: "absolute", inset: 0, display: "flex", alignItems: "center",
          justifyContent: "center", fontSize: 12, fontWeight: 600,
          fontVariantNumeric: "tabular-nums", color: done ? "var(--sf-ok)" : "var(--sf-ink)"
      }}>
        {done ? (
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="var(--sf-ok)" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
            <path className="sf-check-path" d="M5 13l4 4L19 7" />
          </svg>
        ) : known ? Math.floor(clamped) : "—"}
      </div>
    </div>
  );
};
