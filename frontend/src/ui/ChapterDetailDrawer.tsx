import {useEffect,useRef,type KeyboardEvent,type MouseEvent} from "react";
import {X} from "lucide-react";
import {activateDialog,trapDialogTab} from "./modalInteraction";

export interface ChapterDrawerItem {
  id:string;
  courseTitle:string;
  platformLabel:string;
  group:string;
  title:string;
  kind:string;
  duration:string;
  percent:number|null;
  statusLabel:string;
  statusTone:"done"|"active"|"warn"|"neutral";
  verified:boolean;
  evidenceLabel?:string;
  lastSyncAt?:string;
  detail?:string;
}

interface ChapterDetailDrawerProps {
  item:ChapterDrawerItem|null;
  onClose:()=>void;
}

/** Read-only chapter evidence drawer. It never fabricates local or server progress. */
export function ChapterDetailDrawer({item,onClose}:ChapterDetailDrawerProps){
  const panelRef=useRef<HTMLElement>(null);
  const closeRef=useRef<HTMLButtonElement>(null);
  useEffect(()=>{
    if(!item)return;
    return activateDialog(()=>closeRef.current,()=>panelRef.current);
  },[Boolean(item)]);
  if(!item)return null;

  function onKeyDown(event:KeyboardEvent<HTMLElement>){
    if(event.key==="Escape"){
      event.preventDefault();event.stopPropagation();onClose();return;
    }
    trapDialogTab(event,panelRef.current);
  }
  function onBackdrop(event:MouseEvent<HTMLDivElement>){
    if(event.target===event.currentTarget)onClose();
  }
  const percent=item.verified&&typeof item.percent==="number"&&Number.isFinite(item.percent)
    ?Math.max(0,Math.min(100,item.percent)):null;
  const toneColor=item.statusTone==="done"?"var(--sf-ok)"
    :item.statusTone==="active"?"var(--sf-accent)"
    :item.statusTone==="warn"?"var(--sf-warn)":"var(--sf-ink-2)";
  const toneBg=item.statusTone==="done"?"var(--sf-ok-soft)"
    :item.statusTone==="active"?"var(--sf-accent-soft)"
    :item.statusTone==="warn"?"var(--sf-warn-soft)":"var(--sf-surface-2)";

  return <div className="sf-drawer-overlay" role="presentation" onMouseDown={onBackdrop}>
    <section ref={panelRef} className="sf-drawer-panel" role="dialog" aria-modal="true"
      aria-labelledby="sf-chapter-drawer-title" tabIndex={-1}
      onKeyDown={onKeyDown} style={{padding:20,display:"flex",flexDirection:"column",gap:18}}>
      <header style={{display:"flex",alignItems:"flex-start",justifyContent:"space-between",gap:12,
        paddingBottom:14,borderBottom:"1px solid var(--sf-border)"}}>
        <div style={{minWidth:0}}>
          <div style={{fontSize:12,color:"var(--sf-ink-2)"}}>
            {item.platformLabel} · {item.group}
          </div>
          <h2 id="sf-chapter-drawer-title" style={{margin:"5px 0 0",fontSize:17,fontWeight:720,
            lineHeight:1.45,color:"var(--sf-ink)",overflowWrap:"anywhere"}}>{item.title}</h2>
        </div>
        <button ref={closeRef} type="button" className="sf-toolbar-icon"
          aria-label="关闭章节详情" onClick={onClose}
          style={{width:32,height:32,display:"grid",placeItems:"center",flex:"none"}}>
          <X size={17}/>
        </button>
      </header>

      <div style={{display:"flex",alignItems:"center",gap:8,flexWrap:"wrap"}}>
        <span style={{padding:"5px 10px",borderRadius:999,color:toneColor,background:toneBg,
          fontSize:12,fontWeight:650}}>{item.statusLabel}</span>
        <span style={{padding:"5px 10px",borderRadius:999,color:"var(--sf-ink-2)",
          background:"var(--sf-surface-2)",fontSize:12}}>{item.kind} · {item.duration}</span>
        <span style={{padding:"5px 10px",borderRadius:999,
          color:item.verified?"var(--sf-ok)":"var(--sf-warn)",
          background:item.verified?"var(--sf-ok-soft)":"var(--sf-warn-soft)",fontSize:12}}>
          {item.evidenceLabel??(item.verified?"有服务器核验记录":"暂无新鲜服务器核验")}
        </span>
      </div>

      <div className="sf-t2" style={{padding:14,display:"grid",gap:12}}>
        <div style={{display:"flex",justifyContent:"space-between",gap:12,alignItems:"baseline"}}>
          <span style={{fontSize:13,color:"var(--sf-ink-2)"}}>服务器进度</span>
          <strong style={{fontSize:19,color:"var(--sf-ink)",fontVariantNumeric:"tabular-nums"}}>
            {percent===null?"暂无可确认数值":percent.toFixed(1)+"%"}
          </strong>
        </div>
        {percent!==null&&<div className="sf-track" role="progressbar"
          aria-label="服务器进度" aria-valuemin={0} aria-valuemax={100}
          aria-valuenow={percent}>
          <div className="sf-track-confirmed" style={{width:percent+"%"}}/>
        </div>}
        <p style={{margin:0,fontSize:12,lineHeight:1.6,color:"var(--sf-ink-2)"}}>
          {item.detail??"此面板只展示平台返回的章节记录，不根据本机播放状态推算完成进度。"}
        </p>
      </div>

      <div className="sf-t2" style={{padding:"4px 14px",fontSize:13}}>
        <div className="sf-drawer-meta-row"><span>所属课程</span><strong>{item.courseTitle}</strong></div>
        <div className="sf-drawer-meta-row"><span>所属章节</span><strong>{item.group}</strong></div>
        <div className="sf-drawer-meta-row"><span>资源类型</span><strong>{item.kind}</strong></div>
        <div className="sf-drawer-meta-row"><span>服务器记录时间</span><strong>{item.lastSyncAt?new Date(item.lastSyncAt).toLocaleString():"接口未提供时间"}</strong></div>
      </div>

      <footer style={{marginTop:"auto",paddingTop:14,borderTop:"1px solid var(--sf-border)",
        display:"flex",justifyContent:"flex-end"}}>
        <button type="button" className="sf-btn-ghost" onClick={onClose}
          style={{padding:"7px 17px",fontSize:13}}>关闭</button>
      </footer>
    </section>
  </div>;
}
