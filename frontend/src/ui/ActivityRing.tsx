import React from "react";

interface ActivityRingProps {
  pct: number | null;
  verifying?: boolean;
  size?: number;
  showCompletionCheck?: boolean;
  indeterminate?: boolean;
}

const RING_RADIUS = 16;
const RING_CIRC = 2 * Math.PI * RING_RADIUS;

// Geometry and visual style reused from StudyFlow 2.0.30 UI Kit.
export const ActivityRing: React.FC<ActivityRingProps> = ({ pct, verifying = false, size = 40, showCompletionCheck = true, indeterminate = false }) => {
  const known = typeof pct === "number" && Number.isFinite(pct) && pct >= 0 && pct <= 100;
  const spinning = !known && indeterminate;
  const clamped = known ? Math.max(0, Math.min(100, pct)) : 0;
  const done = known && clamped === 100 && !verifying && showCompletionCheck;
  const offset = RING_CIRC * (1 - clamped / 100);
  const strokeColor = done ? "var(--sf-ok)" : verifying ? "var(--sf-warn)" : "var(--sf-accent)";
  const label = known ? (verifying ? "待核验 · " : "") + (clamped===100?"100":(Math.floor(clamped*10)/10).toFixed(1)) + "%" : spinning ? "正在运行，暂无百分比" : "暂无进度";

  return (
    <span role="img" className="sf-activity-ring" aria-label={label} title={label} style={{ position: "relative", width: size, height: size, flexShrink: 0 }}>
      <svg aria-hidden="true" width={size} height={size} viewBox="0 0 40 40" style={{ transform: "rotate(-90deg)" }}>
        <circle cx="20" cy="20" r={RING_RADIUS} fill="none" stroke="var(--sf-track-bg)" strokeOpacity={known ? "0.88" : "0.72"} strokeWidth={known ? "3.25" : "2.25"} strokeDasharray={known ? undefined : "3.5 3.5"} />
        {spinning && <circle cx="20" cy="20" r={RING_RADIUS} fill="none" stroke="var(--sf-accent)"
          strokeWidth="3.25" strokeLinecap="round" strokeDasharray={`26 ${RING_CIRC}`}
          className="sf-activity-ring-spinner" />}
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
          className="sf-activity-ring-track"
        />}
      </svg>
      <span aria-hidden="true" style={{
          position: "absolute", inset: 0, display: "flex", alignItems: "center",
          justifyContent: "center", fontSize: 12, fontWeight: 600,
          fontVariantNumeric: "tabular-nums", color: done ? "var(--sf-ok)" : known ? "var(--sf-ink)" : "var(--sf-ink-3)"
      }}>
        {spinning ? null : done ? (
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="var(--sf-ok)" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
            <path className="sf-check-path" d="M5 13l4 4L19 7" />
          </svg>
        ) : known ? Math.floor(clamped) : (
          <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" opacity="0.65">
            <circle cx="6.5" cy="12" r="1.6" />
            <circle cx="12" cy="12" r="1.6" />
            <circle cx="17.5" cy="12" r="1.6" />
          </svg>
        )}
      </span>
    </span>
  );
};
