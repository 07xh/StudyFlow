interface DualTrackProgressBarProps {
  confirmedPct:number;
  sentPct:number;
  lastSyncAt?:string;
  completedUnits?:number;
  totalUnits?:number;
  tone?:"default"|"done"|"warn"|"readonly";
}

/** Render only when both values come from the same real progress contract. */
export function DualTrackProgressBar({
  confirmedPct,sentPct,lastSyncAt,completedUnits,totalUnits,tone="default"
}:DualTrackProgressBarProps){
  const confirmed=Math.max(0,Math.min(100,confirmedPct));
  const sent=Math.max(0,Math.min(100,sentPct));
  const toneClass=tone==="done"?"is-done":tone==="warn"?"is-warn":"";
  return <section className="sf-t2 sf-dual-progress" aria-label="双轨学习进度">
    <div className="sf-dual-progress-heading">
      <span>服务器已确认 <strong>{confirmed.toFixed(1)}%</strong>
        {lastSyncAt&&<small> · {lastSyncAt.slice(0,5)}</small>}
      </span>
      {typeof completedUnits==="number"&&typeof totalUnits==="number"&&
        <span>{completedUnits}/{totalUnits} 节</span>}
    </div>
    <div className="sf-track" role="img"
      aria-label={`服务器确认 ${confirmed.toFixed(1)}%，本机上报 ${sent.toFixed(1)}%`}>
      <div className="sf-track-sent" style={{width:sent+"%"}}/>
      <div className={"sf-track-confirmed "+toneClass} style={{width:confirmed+"%"}}/>
    </div>
    {sent>confirmed&&<p className="sf-dual-progress-note">
      本机已上报 {sent.toFixed(1)}% · 等待服务端核验
    </p>}
  </section>;
}
