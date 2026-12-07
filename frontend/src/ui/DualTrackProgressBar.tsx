import React from "react";

interface DualTrackProgressBarProps {
  confirmedPct: number | null;
  sentPct: number | null;
  sentLabel?: string;
  lastSyncAt?: string;
  metricLabel?: string;
  completedUnits?: number;
  totalUnits?: number;
  tone?: "default" | "done" | "warn" | "readonly";
}

const normalize = (value: number | null) =>
  typeof value === "number" && Number.isFinite(value) && value >= 0 && value <= 100 ? value : null;
const percent = (value: number | null) => value === null ? "—" : value === 100 ? "100%" : (Math.floor(value * 10) / 10).toFixed(1) + "%";

export const DualTrackProgressBar: React.FC<DualTrackProgressBarProps> = ({
  confirmedPct,
  sentPct,
  sentLabel,
  lastSyncAt,
  metricLabel = "服务器已确认",
  completedUnits,
  totalUnits,
  tone = "default"
}) => {
  const confirmed = normalize(confirmedPct), sent = normalize(sentPct);
  const toneCls = tone === "done" && confirmed !== null ? "is-done" : tone === "warn" ? "is-warn" : "";
  const syncLabel = lastSyncAt && Number.isFinite(Date.parse(lastSyncAt))
    ? new Date(lastSyncAt).toLocaleTimeString([], {hour:"2-digit",minute:"2-digit"}) : lastSyncAt;
  const trackLabel=metricLabel+" "+percent(confirmed)+(tone!=="readonly"&&sent!==null?" · "+(sentLabel??"本机进度")+" "+percent(sent):"");
  return (
    <div className="sf-t2" style={{ padding: "12px 14px" }}>
      <div style={{ display: "flex", justifyContent: "space-between", flexWrap:"wrap", gap:6, fontSize: 13, fontVariantNumeric: "tabular-nums", marginBottom: 8 }}>
        <span style={{ color: "var(--sf-ink-2)" }}>
          {metricLabel} <strong style={{ color: "var(--sf-ink)" }}>{percent(confirmed)}</strong>
          {syncLabel ? " · " + syncLabel : ""}
        </span>
        {typeof completedUnits === "number" && typeof totalUnits === "number" && (
          <span style={{ color: "var(--sf-ink-3)" }}>{completedUnits}/{totalUnits} 节</span>
        )}
      </div>
      <div className="sf-track" role="img" aria-label={trackLabel} title={trackLabel}>
        {sent!==null&&!sentLabel&&tone!=="readonly"&&<div className="sf-track-sent" style={{ width: sent+"%" }} />}
        {confirmed!==null&&<div className={"sf-track-confirmed "+toneCls} style={{ width: confirmed+"%" }} />}
      </div>
      {sent !== null && tone!=="readonly" && (sentLabel||confirmed===null||sent>confirmed) && (
        <>
          <div style={{ marginTop: 6, fontSize: 12, color: "var(--sf-ink-3)", fontVariantNumeric: "tabular-nums" }}>
            {sentLabel?sentLabel+" "+percent(sent):"本机已上报 "+percent(sent)+" · 等待服务端核验"}
          </div>
          {sentLabel&&<div className="sf-track" aria-hidden="true" style={{marginTop:4}}>
            <div className="sf-track-sent" style={{width:sent+"%"}}/>
          </div>}
        </>
      )}
      {confirmed===null&&<div style={{marginTop:6,fontSize:12,color:"var(--sf-ink-3)"}}>暂无已核验百分比</div>}
    </div>
  );
};
