interface DualTrackProgressBarProps {
  localPct:number|null;
  serverPct:number|null;
  serverCompleted:boolean;
}

/** Compare real local timing with the platform-returned timing/completion flag. */
export function DualTrackProgressBar({localPct,serverPct,serverCompleted}:DualTrackProgressBarProps){
  const clamp=(value:number|null)=>typeof value==="number"&&Number.isFinite(value)
    ?Math.max(0,Math.min(100,value)):null;
  const local=clamp(localPct);
  const server=clamp(serverPct);
  return <div className="sf-dual-progress" aria-label="本机计时与平台返回进度">
    <div className="sf-dual-progress-heading">
      <span>本机计时 <strong>{local===null?"—":local.toFixed(0)+"%"}</strong></span>
      <span>平台返回 <strong>{server===null?"—":server.toFixed(0)+"%"}</strong></span>
      {serverCompleted&&<span className="sf-dual-progress-confirmed">平台已确认完成</span>}
    </div>
    <div className="sf-track" role="img" aria-label={
      "本机计时 "+(local===null?"暂无":local.toFixed(0)+"%")+
      "，平台返回 "+(server===null?"暂无":server.toFixed(0)+"%")+
      (serverCompleted?"，平台已确认完成":"")
    }>
      {local!==null&&<div className="sf-track-sent" style={{width:local+"%"}}/>}
      {server!==null&&<div className={"sf-track-confirmed"+(serverCompleted?" is-done":"")}
        style={{width:server+"%"}}/>}
    </div>
    <small className="sf-dual-progress-note">
      本机计时不等于平台确认；完成状态以平台返回的标志为准。
    </small>
  </div>;
}
