import React, { useEffect, useRef, useState } from "react";
import { X } from "lucide-react";
import { createPortal } from "react-dom";
import { activateDialog, trapDialogTab } from "./modalInteraction";
import { DualTrackProgressBar } from "./DualTrackProgressBar";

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
  progressLabel?: string;
  scopeLabel?: string;
}
interface ChapterDetailDrawerProps {
  item: ChapterDrawerItem | null;
  dark?: boolean;
  onClose: () => void;
  onRecheck?: (id: string) => void;
  recheckBusy?: boolean;
}

function statusPresentation(status:ChapterDrawerItem["status"],platformLabel:string){
  switch(status){
    case "running":return {label:"正在运行",tone:"running"};
    case "done":return {label:platformLabel==="U校园"?"已通过":"已完成",tone:"done"};
    case "queued":return {label:"未完成",tone:"queued"};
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

export const ChapterDetailDrawer: React.FC<ChapterDetailDrawerProps> = ({
  item, dark=false, onClose, onRecheck, recheckBusy=false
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
              title={item.evidenceLabel||undefined}>{item.verified?"服务端已核验":"待服务端核验"}</span>
          </div>
          <DualTrackProgressBar confirmedPct={item.confirmedPct??null} sentPct={item.pct} lastSyncAt={item.lastSyncAt}
            metricLabel={item.progressLabel} tone={item.pct===null?"readonly":item.status==="done"&&item.verified?"done":"default"}/>
          <dl className="sf-drawer-detail-list">
            <div className="sf-drawer-detail-row">
              <dt>所属课程</dt><dd>{item.courseTitle}</dd>
            </div>
            <div className="sf-drawer-detail-row">
              <dt>最近核验</dt><dd>{dateLabel(item.lastSyncAt)}</dd>
            </div>
            {item.scopeLabel&&<div className="sf-drawer-detail-row">
              <dt>当前范围</dt><dd>{item.scopeLabel}</dd>
            </div>}
            {item.evidenceLabel&&<div className="sf-drawer-detail-row">
              <dt>核验依据</dt><dd>{item.evidenceLabel}</dd>
            </div>}
          </dl>
        </div>
        <div className="sf-drawer-footer">
          <button type="button" onClick={requestClose} className="sf-btn-ghost">关闭</button>
          {onRecheck&&<button type="button" onClick={()=>onRecheck(item.id)} disabled={recheckBusy} className="sf-btn-primary">
            {recheckBusy?"复核中…":"复核本节"}
          </button>}
        </div>
      </div>
    </div>,document.body
  );
};
