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
}
interface ChapterDetailDrawerProps {
  item: ChapterDrawerItem | null;
  dark?: boolean;
  onClose: () => void;
  onRecheck?: (id: string) => void;
}

export const ChapterDetailDrawer: React.FC<ChapterDetailDrawerProps> = ({
  item, dark=false, onClose, onRecheck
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
  return createPortal(
    <div className={"sf-drawer-overlay"+(closing?" is-closing":"")} data-theme={dark?"dark":"light"}
      onClick={(e) => { if (e.target === e.currentTarget) requestClose(); }}>
      <div ref={panelRef} className="sf-drawer-panel" role="dialog" aria-modal="true" aria-label="章节详情" tabIndex={-1}
        onKeyDown={e=>{if(e.key==="Escape"&&!e.nativeEvent.isComposing){e.preventDefault();e.stopPropagation();requestClose();}else trapDialogTab(e,panelRef.current);}}
        style={{ padding: 20, display: "flex", flexDirection: "column", gap: 16, overflowY: "auto" }}>
        <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 12, paddingBottom: 14, borderBottom: "1px solid var(--sf-border)" }}>
            <div style={{ minWidth: 0 }}>
              <div style={{ fontSize: 13, color: "var(--sf-ink-2)" }}>{item.platformLabel} · {item.group}</div>
              <h2 style={{ fontSize: 16, fontWeight: 700, color: "var(--sf-ink)", margin: "4px 0 0" }}>{item.title}</h2>
            </div>
            <button ref={closeRef} type="button" onClick={requestClose} className="sf-toolbar-icon" style={{ width: 28, height: 28, display: "inline-flex", alignItems: "center", justifyContent: "center" }} aria-label="关闭"><X size={16} /></button>
          </div>
          <DualTrackProgressBar confirmedPct={item.confirmedPct??null} sentPct={item.pct} lastSyncAt={item.lastSyncAt} metricLabel={item.progressLabel} tone={item.pct===null?"readonly":item.status==="done"&&item.verified?"done":"default"}/>
          <div className="sf-t2" style={{ padding: "4px 14px", fontSize: 13 }}>
            <div style={{ padding: "10px 0", display: "flex", justifyContent: "space-between", gap:12, borderBottom: "1px solid var(--sf-border)" }}>
              <span style={{ color: "var(--sf-ink-2)" }}>所属课程</span>
              <span style={{ color: "var(--sf-ink)", fontWeight: 500, textAlign: "right", minWidth: 0, overflowWrap: "anywhere" }}>{item.courseTitle}</span>
            </div>
            <div style={{ padding: "10px 0", display: "flex", justifyContent: "space-between", gap:12, borderBottom: "1px solid var(--sf-border)" }}>
              <span style={{ color: "var(--sf-ink-2)" }}>资源类型与时长</span>
              <span style={{ color: "var(--sf-ink)", textAlign: "right", minWidth: 0, overflowWrap: "anywhere" }}>{item.kind} · {item.duration}</span>
            </div>
            <div style={{ padding: "10px 0", display: "flex", justifyContent: "space-between", gap:12 }}>
              <span style={{ color: "var(--sf-ink-2)" }}>核验状态</span>
              <span style={{ color: item.verified ? "var(--sf-ok)" : "var(--sf-warn)" }}>
                {item.evidenceLabel ?? (item.verified ? (item.status==="done"?"已确认完成":"已读取状态") : "待服务端核验")}
              </span>
            </div>
          </div>
        </div>
        <div style={{ marginTop: "auto", flexShrink: 0, paddingTop: 14, borderTop: "1px solid var(--sf-border)", display: "flex", justifyContent: "space-between", flexWrap: "wrap", gap: 8 }}>
          <button type="button" onClick={requestClose} className="sf-btn-ghost" style={{ padding: "6px 16px", fontSize: 13 }}>关闭</button>
          {onRecheck&&<button type="button" onClick={() => onRecheck(item.id)} className="sf-btn-primary" style={{ padding: "6px 16px", fontSize: 13 }}>复核本节</button>}
        </div>
      </div>
    </div>,document.body
  );
};
