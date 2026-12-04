import {percentLabel} from "./model";

// Visual primitives adapted from ActivityRing.tsx and DualTrackProgressBar.tsx
// in the supplied UI Kit. Preserve geometry; no inferred progress or reporting.
const RING_RADIUS=16;
const RING_CIRC=2*Math.PI*RING_RADIUS;
function normalize(pct:number|null){return pct!==null&&Number.isFinite(pct)&&pct>=0&&pct<=100?pct:null;}
export function ActivityRing({pct,size=40}:{pct:number|null;size?:number}){
 const value=normalize(pct),offset=RING_CIRC*(1-(value??0)/100);
 return <div role="img" aria-label={percentLabel(value)} style={{position:"relative",width:size,height:size,flexShrink:0}}>
  <svg aria-hidden="true" width={size} height={size} viewBox="0 0 40 40" style={{transform:"rotate(-90deg)"}}>
   <circle cx="20" cy="20" r={RING_RADIUS} fill="none" stroke="var(--sf-track-bg)" strokeOpacity="0.88" strokeWidth="3.25"/>
   {value!==null&&<circle cx="20" cy="20" r={RING_RADIUS} fill="none" stroke="var(--sf-accent)" strokeWidth="3.25" strokeLinecap="round" strokeDasharray={RING_CIRC.toFixed(2)} strokeDashoffset={offset.toFixed(2)} style={{transition:"stroke 220ms var(--sf-ease)"}}/>}
  </svg>
  <div aria-hidden="true" style={{position:"absolute",inset:0,display:"flex",alignItems:"center",justifyContent:"center",fontSize:12,fontWeight:600,fontVariantNumeric:"tabular-nums",color:"var(--sf-ink)"}}>{value===null?"—":Math.floor(value)}</div>
 </div>;
}
export function ProgressSurface({pct,label="样例进度",units}:{pct:number|null;label?:string;units?:number}){
 const value=normalize(pct);
 return <div className="sf-t2" style={{padding:"12px 14px"}}>
  <div style={{display:"flex",justifyContent:"space-between",fontSize:13,fontVariantNumeric:"tabular-nums",marginBottom:8,gap:8}}>
   <span style={{color:"var(--sf-ink-2)"}}>{label} <strong style={{color:"var(--sf-ink)"}}>{percentLabel(value)}</strong></span>
   {units!==undefined&&<span style={{color:"var(--sf-ink-3)"}}>{units} 节</span>}
  </div>
  <div className="sf-track" role="img" aria-label={label+" "+percentLabel(value)}>{value!==null&&<div className="sf-track-confirmed" style={{width:value+"%"}}/>}</div>
 </div>;
}
