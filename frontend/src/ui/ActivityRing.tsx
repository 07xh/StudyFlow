import {useId} from "react";

interface ActivityRingProps {
  pct: number;
  verifying?: boolean;
  size?: number;
  label?: string;
}

const RING_RADIUS = 16;
const RING_CIRC = 2 * Math.PI * RING_RADIUS;

/** Compact, evidence-neutral progress ring for a real course metric. */
export function ActivityRing({pct,verifying=false,size=40,label}:ActivityRingProps){
  const titleId=useId();
  const clamped=Math.max(0,Math.min(100,Number.isFinite(pct)?pct:0));
  const offset=RING_CIRC*(1-clamped/100);
  const color=verifying?"var(--sf-ok)":"var(--sf-accent)";
  return <div role="img" aria-labelledby={titleId}
    style={{position:"relative",width:size,height:size,flexShrink:0}}>
    <span id={titleId} style={{position:"absolute",width:1,height:1,overflow:"hidden",clip:"rect(0,0,0,0)"}}>
      {label??"进度"}：{Math.round(clamped)}%
    </span>
    <svg width={size} height={size} viewBox="0 0 40 40" aria-hidden="true"
      style={{display:"block",transform:"rotate(-90deg)"}}>
      <circle cx="20" cy="20" r={RING_RADIUS} fill="none"
        stroke="var(--sf-track-bg)" strokeWidth="3.25"/>
      <circle cx="20" cy="20" r={RING_RADIUS} fill="none"
        stroke={color} strokeWidth="3.25" strokeLinecap="round"
        strokeDasharray={RING_CIRC} strokeDashoffset={offset}
        style={{transition:"stroke-dashoffset 320ms var(--sf-ease),stroke 220ms var(--sf-ease)"}}/>
    </svg>
    <span aria-hidden="true" style={{position:"absolute",inset:0,display:"grid",placeItems:"center",
      color:verifying?"var(--sf-ok)":"var(--sf-ink)",fontSize:11,fontWeight:650,fontVariantNumeric:"tabular-nums"}}>
      {verifying?<svg width="15" height="15" viewBox="0 0 24 24" fill="none"
        stroke="var(--sf-ok)" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
        <path className="sf-check-path" d="M5 13l4 4L19 7"/>
      </svg>:Math.round(clamped)}
    </span>
  </div>;
}
