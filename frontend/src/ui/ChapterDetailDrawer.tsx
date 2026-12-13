import React, { useEffect, useRef, useState } from "react";
import { X } from "lucide-react";
import { createPortal } from "react-dom";
import { activateDialog, trapDialogTab } from "./modalInteraction";

export interface ChapterDrawerItem {
  id: string;
  courseTitle: string;
  platformLabel: string;
  group: string;
  title: string;
  kind: string;
  duration: string;
  pct: number | null;
  confirmedPct?: number | null;
  status: "running" | "done" | "queued" | "paused" | "locked" | "unknown";
  verified: boolean;
  lastSyncAt?: string;
  evidenceLabel?: string;
  verificationLabel?: string;
  recheckLabel?: string;
  progressLabel?: string;
  scopeLabel?: string;
}
interface ChapterDetailDrawerProps {
  item: ChapterDrawerItem | null;
  dark?: boolean;
  onClose: () => void;
  onRecheck?: (id: string) => void;
  recheckBusy?: boolean;
  recheckFeedback?: {text:string;error:boolean}|null;
}

function statusPresentation(status:ChapterDrawerItem["status"],platformLabel:string){
  switch(status){
    case "running":return {label:"正在运行",tone:"running"};
    case "done":return {label:platformLabel==="U校园"?"已通过":platformLabel==="学习通"?"已标记完成":"已完成",tone:"done"};
    case "queued":return {label:platformLabel==="U校园"?"未通过":"未完成",tone:"queued"};
    case "paused":return {label:"已暂停",tone:"paused"};
    case "locked":return {label:"未解锁",tone:"locked"};
    default:return {label:"状态待核实",tone:"unknown"};
  }
}
function dateLabel(value?:string){
  if(!value)return "暂无服务器核验时间";
  const timestamp=Date.parse(value);
  return Number.isFinite(timestamp)?new Date(timestamp).toLocaleString():value;
}

function normalizePercent(value:number|null|undefined):number|null{
  return typeof value==="number"&&Number.isFinite(value)&&value>=0&&value<=100?value:null;
}
function percentLabel(value:number|null):string{
  if(value===null)return "—";
  return value===100?"100%":(Math.floor(value*10)/10).toFixed(1)+"%";
}
const DrawerProgressRow:React.FC<{label:string;value:number|null|undefined;confirmed?:boolean}>=({label,value,confirmed=false})=>{
  const percent=normalizePercent(value);
  return <div className="sf-drawer-progress-row">
    <div className="sf-drawer-progress-heading">
      <span>{label}</span><strong>{percentLabel(percent)}</strong>
    </div>
    <div className="sf-track" role={percent===null?"img":"progressbar"}
      aria-label={label+" "+percentLabel(percent)}
      aria-valuemin={percent===null?undefined:0}
      aria-valuemax={percent===null?undefined:100}
      aria-valuenow={percent===null?undefined:percent}>
      {percent!==null&&<span className={"sf-track-confirmed"+(confirmed?" is-done":"")} style={{width:percent+"%"}}/>}
    </div>
  </div>;
};

export const ChapterDetailDrawer: React.FC<ChapterDetailDrawerProps> = ({
  item, dark=false, onClose, onRecheck, recheckBusy=false, recheckFeedback
}) => {
  const panelRef=useRef<HTMLDivElement>(null);
  const closeRef=useRef<HTMLButtonElement>(null);
  const [closing,setClosing]=useState(false);
  const closingRef=useRef(false);
  const timerRef=useRef<ReturnType<typeof setTimeout>|null>(null);
  const onCloseRef=useRef(onClose);
  onCloseRef.current=onClose;
  const open=Boolean(item);
  useEffect(()=>{
    if(!open){closingRef.current=false;setClosing(false);}
    return ()=>{if(timerRef.current!==null){clearTimeout(timerRef.current);timerRef.current=null;}closingRef.current=false;};
  },[open]);
  const requestClose=()=>{
    if(closingRef.current)return;
    if(typeof window==="undefined"||window.matchMedia?.("(prefers-reduced-motion: reduce)").matches){onCloseRef.current();return;}
    closingRef.current=true;
    setClosing(true);
    timerRef.current=setTimeout(()=>{timerRef.current=null;onCloseRef.current();},200);
  };
  useEffect(()=>{
    if(!open)return;
    return activateDialog(()=>closeRef.current,()=>panelRef.current);
  },[open]);
  if (!item) return null;
  const status=statusPresentation(item.status,item.platformLabel);
  return createPortal(
    <div className={"sf-drawer-overlay"+(closing?" is-closing":"")} data-theme={dark?"dark":"light"}
      onClick={(e) => { if (e.target === e.currentTarget) requestClose(); }}>
      <div ref={panelRef} className="sf-drawer-panel" role="dialog" aria-modal="true" aria-label="章节详情" tabIndex={-1}
        onKeyDown={e=>{if(e.key==="Escape"&&!e.nativeEvent.isComposing){e.preventDefault();e.stopPropagation();requestClose();}else trapDialogTab(e,panelRef.current);}}
        style={{ padding: 20, display: "flex", flexDirection: "column", gap: 16, overflowY: "auto" }}>
        <div className="sf-drawer-content">
          <div className="sf-drawer-heading">
            <div style={{minWidth:0}}>
              <div className="sf-drawer-eyebrow">{item.platformLabel} · {item.group}</div>
              <h2>{item.title}</h2>
            </div>
            <button ref={closeRef} type="button" onClick={requestClose} className="sf-toolbar-icon" aria-label="关闭"><X size={16}/></button>
          </div>
          <div className="sf-drawer-status-row" aria-label="章节状态与类型">
            <span className={"sf-drawer-chip is-"+status.tone}>{status.label}</span>
            <span className="sf-drawer-chip">{item.kind} · {item.duration}</span>
            <span className={"sf-drawer-chip is-"+(item.verified?"verified":"unverified")}
              title={item.evidenceLabel||undefined}>{item.verificationLabel??(item.verified?"服务端已核验":"待服务端核验")}</span>
          </div>
          {(normalizePercent(item.pct)!==null||normalizePercent(item.confirmedPct)!==null)&&
            <section className="sf-drawer-progress" aria-label="进度核验">
              <DrawerProgressRow label="本机上报进度" value={item.pct}/>
              <DrawerProgressRow label={item.progressLabel??"服务端确认进度"} value={item.confirmedPct??null} confirmed/>
            </section>}
          <dl className="sf-drawer-detail-list">
            <div className="sf-drawer-detail-row">
              <dt>所属课程</dt><dd>{item.courseTitle}</dd>
            </div>
            {item.lastSyncAt&&<div className="sf-drawer-detail-row">
              <dt>本课核验时间</dt><dd>{dateLabel(item.lastSyncAt)}</dd>
            </div>}
            {item.scopeLabel&&<div className="sf-drawer-detail-row">
              <dt>执行范围</dt><dd>{item.scopeLabel}</dd>
            </div>}
            {item.evidenceLabel&&<div className="sf-drawer-detail-row">
              <dt>核验依据</dt><dd>{item.evidenceLabel}</dd>
            </div>}
          </dl>
          {recheckFeedback&&<p className="sf-muted" role={recheckFeedback.error?"alert":"status"}>{recheckFeedback.text}</p>}
        </div>
        <div className="sf-drawer-footer">
          <button type="button" onClick={requestClose} className="sf-btn-ghost">关闭</button>
          {onRecheck&&<button type="button" onClick={()=>{
            // Disabling the pressed button during recheck can otherwise move focus to document.body.
            panelRef.current?.focus({preventScroll:true});
            onRecheck(item.id);
          }} disabled={recheckBusy} className="sf-btn-primary">
            {recheckBusy?"读取中…":item.recheckLabel??"复核本节"}
          </button>}
        </div>
      </div>
    </div>,document.body
  );
};
