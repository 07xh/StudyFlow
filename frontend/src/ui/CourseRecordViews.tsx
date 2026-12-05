import {useEffect,useId,useRef,useState} from "react";
import type {ReactNode} from "react";
import {ChevronDown,ChevronRight,Search,X} from "lucide-react";

export type RecordFilterOption={id:string;label:string;count:number};
type RecordToolbarProps={
  filters:RecordFilterOption[];
  activeFilter:string;
  onFilter:(id:string)=>void;
  search:string;
  onSearch:(value:string)=>void;
  chapters:string[];
  chapter:string;
  onChapter:(value:string)=>void;
  visibleCount:number;
  totalCount:number;
  onExpandAll:(open:boolean)=>void;
};

/** Shared, platform-neutral course-record controls. No IO or inferred progress. */
export function CourseRecordToolbar({
  filters,activeFilter,onFilter,search,onSearch,chapters,chapter,onChapter,
  visibleCount,totalCount,onExpandAll
}:RecordToolbarProps){
  const [searchOpen,setSearchOpen]=useState(false);
  const inputId=useId();
  const inputRef=useRef<HTMLInputElement>(null);
  useEffect(()=>{if(searchOpen)inputRef.current?.focus();},[searchOpen]);
  // Closing a compact search must not leave an invisible filter applied.
  const closeSearch=()=>{
    onSearch("");
    setSearchOpen(false);
  };
  const toggleSearch=()=>{
    if(searchOpen)closeSearch();
    else setSearchOpen(true);
  };
  return <div className="sf-record-toolbar" aria-label="章节学习记录筛选">
    <div className="sf-record-toolbar-main">
      <div className="sf-ykt-progress-filters sf-record-status-tabs" role="group" aria-label="筛选学习状态">
        {filters.map(option=><button key={option.id} type="button"
          className={activeFilter===option.id?"active":""}
          aria-pressed={activeFilter===option.id}
          onClick={()=>onFilter(option.id)}>
          {option.label}<span>{option.count}</span>
        </button>)}
      </div>
      <div className="sf-record-toolbar-actions">
        <label className="sf-record-chapter-select">
          <span className="sf-visually-hidden">章节筛选</span>
          <select aria-label="章节筛选" value={chapter} onChange={event=>onChapter(event.target.value)}>
            <option value="">全部章节</option>
            {chapters.map(name=><option value={name} key={name}>{name}</option>)}
          </select>
        </label>
        <button type="button" className={"secondary sf-record-search-toggle"+(searchOpen||search?" active":"")}
          aria-label={searchOpen?"收起搜索":"搜索学习记录"}
          aria-expanded={searchOpen} onClick={toggleSearch}>
          <Search size={15}/>{search&&!searchOpen&&<span className="sf-record-search-dot" aria-hidden="true"/>}
        </button>
        <div className="sf-ykt-expand-actions">
          <button type="button" className="secondary" onClick={()=>onExpandAll(true)}>展开全部</button>
          <button type="button" className="secondary" onClick={()=>onExpandAll(false)}>收起全部</button>
        </div>
      </div>
    </div>
    {searchOpen&&<div className="sf-record-search-field">
      <label htmlFor={inputId}>搜索章节与学习内容</label>
      <input ref={inputRef} id={inputId} type="search" autoComplete="off" placeholder="输入章节、知识点或视频名称"
        value={search} onChange={event=>onSearch(event.target.value)}
        onKeyDown={event=>{if(event.key==="Escape"){event.stopPropagation();closeSearch();}}}/>
      {search&&<button className="secondary" type="button" aria-label="清除搜索"
        onClick={()=>onSearch("")}><X size={15}/></button>}
    </div>}
    <div className="sf-record-filter-result" aria-live="polite">
      显示 {visibleCount} / {totalCount} 条已读取记录
      {search&&<span> · 正在搜索“{search}”</span>}
    </div>
  </div>;
}

type ChapterGroupProps={
  title:string;
  meta:string;
  expanded:boolean;
  onToggle:()=>void;
  children:ReactNode;
};

/** Same chapter accordion across providers, retaining provider-specific lesson rows. */
export function CourseChapterGroup({title,meta,expanded,onToggle,children}:ChapterGroupProps){
  const detailId=useId();
  return <section className="sf-ykt-chapter-group sf-record-chapter">
    <button type="button" className="sf-ykt-chapter-toggle"
      aria-expanded={expanded} aria-controls={detailId} onClick={onToggle}>
      <span className="sf-ykt-chapter-name">
        {expanded?<ChevronDown size={16}/>:<ChevronRight size={16}/>}
        <strong>{title}</strong>
      </span>
      <span className="sf-ykt-chapter-stats">{meta}</span>
    </button>
    {expanded&&<div className="sf-zd-detail-list sf-zd-detail-list-expanded sf-record-chapter-rows"
      id={detailId}>{children}</div>}
  </section>;
}

export type ChapterDrawerData={
  id:string;
  courseTitle:string;
  platformLabel:string;
  group:string;
  title:string;
  kind:string;
  duration?:string;
  localPct:number|null;
  serverPct:number|null;
  verified:boolean;
  verifiedAt?:string|null;
  note?:string;
};

export type ChapterDetailDrawerProps={
  item:ChapterDrawerData|null;
  onClose:()=>void;
  onRecheck?:(chapterId:string)=>void;
  recheckDisabled?:boolean;
};

export interface DualTrackProgressBarProps {
  confirmedPct: number;
  sentPct?: number;
  verifiedAt?: string | null;
  completedUnits?: number;
  totalUnits?: number;
  tone?: "default" | "done" | "warn";
}

/** 5px recessed dual-track bar separating server-confirmed vs local-reported progress. */
export function DualTrackProgressBar({
  confirmedPct,
  sentPct,
  verifiedAt,
  completedUnits,
  totalUnits,
  tone = "default"
}: DualTrackProgressBarProps) {
  const confirmed = Math.max(0, Math.min(100, confirmedPct));
  const sent = typeof sentPct === "number" ? Math.max(confirmed, Math.min(100, sentPct)) : confirmed;
  const toneCls = tone === "done" ? "is-done" : tone === "warn" ? "is-warn" : "";

  return <div className="sf-v2-dual-box sf-v2-track-tip-wrap" tabIndex={0}>
    <div className="sf-v2-track-tip" role="tooltip">
      <span>服务端确认 {confirmed.toFixed(1)}%</span>
      {sent > confirmed
        ? <span> · 本机已报 {sent.toFixed(1)}%（待核验 {(sent - confirmed).toFixed(1)}%）</span>
        : <span> · 已与服务端同步</span>}
    </div>
    <div style={{display:"flex",justifyContent:"space-between",fontSize:13,fontVariantNumeric:"tabular-nums",marginBottom:7}}>
      <span style={{color:"var(--muted)"}}>
        服务器已确认 <strong style={{color:"var(--text)"}}>{confirmed.toFixed(1)}%</strong>
        {verifiedAt ? ` · ${verifiedAt}` : ""}
      </span>
      {typeof completedUnits === "number" && typeof totalUnits === "number" &&
        <span style={{color:"var(--muted)"}}>{completedUnits}/{totalUnits} 节</span>}
    </div>
    <div className="sf-v2-track" role="progressbar" aria-label="服务器已核验进度" aria-valuemin={0} aria-valuemax={100} aria-valuenow={confirmed}>
      {sent > confirmed && <div className="sf-v2-track-sent" style={{width:`${sent}%`}} />}
      <div className={`sf-v2-track-confirmed ${toneCls}`} style={{width:`${confirmed}%`}} />
    </div>
    {sent > confirmed &&
      <div style={{marginTop:6,fontSize:12,color:"var(--muted)",fontVariantNumeric:"tabular-nums"}}>
        本机已上报 {sent.toFixed(1)}% · 等待服务端核验
      </div>}
  </div>;
}

function clampDrawerPct(value:number):number{return Math.max(0,Math.min(100,value));}

let drawerScrollLocks=0;
let savedBodyOverflow="";

/** 420px right slide-over chapter inspector drawer with Escape/Tab focus trap, ref-counted scroll lock, and honest unverified state. */
export function ChapterDetailDrawer({item,onClose,onRecheck,recheckDisabled=false}:ChapterDetailDrawerProps){
  const panelRef=useRef<HTMLDivElement|null>(null);
  const closeBtnRef=useRef<HTMLButtonElement|null>(null);

  useEffect(()=>{
    if(!item||typeof document==="undefined")return;
    const prev=document.activeElement as HTMLElement|null;
    if(document.body?.style){
      if(drawerScrollLocks===0)savedBodyOverflow=document.body.style.overflow;
      drawerScrollLocks+=1;
      document.body.style.overflow="hidden";
    }
    (closeBtnRef.current??panelRef.current)?.focus?.();
    return ()=>{
      if(document.body?.style&&drawerScrollLocks>0){
        drawerScrollLocks-=1;
        if(drawerScrollLocks===0)document.body.style.overflow=savedBodyOverflow;
      }
      prev?.focus?.();
    };
  },[Boolean(item)]);

  if(!item)return null;

  const handleKeyDown=(e:React.KeyboardEvent<HTMLDivElement>)=>{
    if(e.key==="Escape"){e.stopPropagation();onClose();return;}
    if(e.key==="Tab"&&panelRef.current&&typeof panelRef.current.querySelectorAll==="function"){
      const focusable=Array.from(panelRef.current.querySelectorAll<HTMLElement>(
        'button:not([disabled]),[href],input:not([disabled]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])'
      ));
      if(!focusable.length){e.preventDefault();panelRef.current.focus();return;}
      const first=focusable[0],last=focusable[focusable.length-1];
      if(e.shiftKey&&document.activeElement===first){e.preventDefault();last.focus();}
      else if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first.focus();}
    }
  };

  return <div className="sf-v2-drawer-backdrop" role="dialog" aria-modal="true" aria-label="章节详情"
    onClick={e=>{if(e.target===e.currentTarget)onClose();}}
    onKeyDown={handleKeyDown}>
    <div ref={panelRef} tabIndex={-1} className="sf-v2-drawer">
      <div style={{display:"flex",flexDirection:"column",gap:14}}>
        <div style={{display:"flex",justifyContent:"space-between",alignItems:"flex-start",gap:12,paddingBottom:12,borderBottom:"1px solid var(--line)"}}>
          <div style={{minWidth:0}}>
            <div style={{fontSize:12,color:"var(--muted)"}}>{item.platformLabel} · {item.group}</div>
            <h2 style={{fontSize:16,fontWeight:700,margin:"4px 0 0"}}>{item.title}</h2>
          </div>
          <button ref={closeBtnRef} type="button" className="sf-v2-icon-btn" onClick={onClose} aria-label="关闭章节详情">
            <X size={16}/>
          </button>
        </div>
        {item.serverPct!==null
          ?<DualTrackProgressBar
            confirmedPct={clampDrawerPct(item.serverPct)}
            sentPct={item.localPct!==null?clampDrawerPct(item.localPct):undefined}
            verifiedAt={item.verifiedAt}
            tone={item.verified?"done":"default"}/>
          :<div className="sf-v2-dual-box" style={{display:"flex",flexDirection:"column",gap:10,fontVariantNumeric:"tabular-nums"}}>
            {item.localPct!==null&&<div>
              <div style={{display:"flex",justifyContent:"space-between",fontSize:13,marginBottom:4}}>
                <span style={{color:"var(--muted)"}}>本机上报进度</span>
                <strong>{Math.round(clampDrawerPct(item.localPct))}%</strong>
              </div>
              <div className="sf-v2-track"><div className="sf-v2-track-confirmed" style={{width:clampDrawerPct(item.localPct)+"%"}}/></div>
            </div>}
            <div style={{display:"flex",justifyContent:"space-between",fontSize:13}}>
              <span style={{color:"var(--muted)"}}>服务端确认进度</span>
              <strong style={{color:"var(--muted)"}}>未核验</strong>
            </div>
          </div>}
        <div className="sf-v2-dual-box" style={{padding:"4px 13px",fontSize:13}}>
          <div style={{padding:"9px 0",display:"flex",justifyContent:"space-between",borderBottom:"1px solid var(--line)"}}>
            <span style={{color:"var(--muted)"}}>所属课程</span><span>{item.courseTitle}</span>
          </div>
          <div style={{padding:"9px 0",display:"flex",justifyContent:"space-between",borderBottom:"1px solid var(--line)"}}>
            <span style={{color:"var(--muted)"}}>类型与时长</span><span>{item.kind}{item.duration?" · "+item.duration:""}</span>
          </div>
          <div style={{padding:"9px 0",display:"flex",justifyContent:"space-between"}}>
            <span style={{color:"var(--muted)"}}>核验状态</span>
            <span style={{color:item.verified?"var(--success)":"var(--warning)"}}>
              {item.verified?"已确认"+(item.verifiedAt?" ("+item.verifiedAt+")":""):"待服务端核验"}
            </span>
          </div>
          {item.note&&<div style={{padding:"9px 0",borderTop:"1px solid var(--line)",fontSize:12,color:"var(--muted)",lineHeight:1.5}}>{item.note}</div>}
        </div>
      </div>
      <div style={{paddingTop:14,borderTop:"1px solid var(--line)",display:"flex",justifyContent:"space-between",gap:8}}>
        <button type="button" className="secondary" onClick={onClose}>关闭</button>
        {onRecheck&&<button type="button" className="primary" disabled={recheckDisabled} onClick={()=>onRecheck(item.id)}>复核本节</button>}
      </div>
    </div>
  </div>;
}
