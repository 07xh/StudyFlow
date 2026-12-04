import {useEffect,useRef,useState,type ReactNode} from "react";
import {BookOpen,Check,ChevronDown,ChevronRight,Palette,PanelLeft,DownloadCloud,Info,ShieldCheck,X,RefreshCw} from "lucide-react";
import {providers,percentLabel,evidenceLabel,recordProgressLabel,lessonEvidenceLabel,type Lesson,type RecordItem,type ThemeMode,type TaskDetail} from "./model";
import {ProgressSurface} from "./progress";

/** JSX translation of the uploaded prototype's inset course row.
 * Source: renderCourseRow (2127–2177); selection and read-only display only. */
export function CourseRow({course,selected=false,showPlatform=false,onSelect}:{course:RecordItem;selected?:boolean;showPlatform?:boolean;onSelect:()=>void}){
 return <button type="button" aria-pressed={selected} className={"sf-row px-3 py-2.5 cursor-pointer w-full text-left "+(selected?"is-selected":"")} onClick={onSelect}>
  <span className="flex items-center justify-between gap-2.5">
   <span className="min-w-0 flex-1">
    <span className="flex items-baseline gap-1.5"><span className="text-left text-[15px] leading-snug font-medium sf-ink-2 line-clamp-2">{course.title}</span>{showPlatform&&<span className="text-[13px] sf-ink-3 flex-shrink-0">· {providers.find(p=>p.id===course.platform)?.name}</span>}</span>
    <span className="sf-meta mt-0.5 tabular-nums flex items-center gap-1.5"><span className="w-1.5 h-1.5 rounded-full flex-shrink-0" style={{background:"var(--sf-ink-3)"}}/><span>{evidenceLabel(course)}</span><span className="sf-ink-3">· {percentLabel(course.percent)}</span></span>
   </span><ChevronRight size={14} className="sf-ink-3 flex-shrink-0"/>
  </span>
 </button>;
}
export function EmptySurface({title,detail}:{title:string;detail:string}){
 return <section className="sf-t1 p-8 text-center"><BookOpen size={24} className="mx-auto sf-ink-3"/><h2 className="sf-h2 mt-3">{title}</h2><p className="sf-meta mt-2">{detail}</p></section>;
}
/** Source: renderFlatCourseDetail / renderChapterItemRow / renderChapterGroupsHtml.
 * The prototype's layout is reused; no automated playback or simulated server writes. */
export function CourseDetail({course,onLesson,chapterState,onRefresh}:{course:RecordItem;onLesson:(lesson:Lesson)=>void;chapterState?:{status:"loading"|"error";message?:string};onRefresh?:()=>void}){
 const [filter,setFilter]=useState<"all"|"unknown"|"read">("all");
 const [query,setQuery]=useState("");
 const [closed,setClosed]=useState<string[]>([]);
 const p=providers.find(p=>p.id===course.platform);
 const lessons=course.lessons.filter(l=>(filter==="all"||l.status===filter)&&[l.title,l.group,l.kind].join(" ").toLowerCase().includes(query.trim().toLowerCase()));
 const groups=Array.from(new Set(lessons.map(l=>l.group)));
 return <>
  <section className="sf-t1-stage p-5">
   <div className="flex flex-wrap items-start justify-between gap-3"><div className="min-w-0"><div className="flex items-center gap-2 text-[13px] sf-ink-2"><span className="sf-app-badge" style={{background:p?.bg,color:"#fff"}}>{p?.glyph}</span><span>{p?.name} · {evidenceLabel(course)}</span></div><h2 className="text-[16px] font-semibold sf-ink mt-1.5">{course.title}</h2></div><span className="sf-status-pill" style={{background:"var(--sf-surface-2)",color:"var(--sf-ink-2)"}}>{course.evidence==="sample"?"只读预览":"只读数据"}</span></div>
   <div className="mt-3.5"><ProgressSurface pct={course.percent} label={recordProgressLabel(course)} units={course.lessonsAvailable===false?undefined:course.lessons.length}/>{course.metricDetail&&<p className="sf-meta mt-2">{course.metricDetail}</p>}</div>
  </section>
  <section className="sf-t1 p-5 space-y-4">
   <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b sf-divider"><h2 className="sf-h2">章节与学习记录</h2><div className="flex items-center gap-2">{onRefresh&&<button type="button" className="sf-btn-ghost px-3 py-1.5 rounded-full text-[13px] inline-flex items-center gap-1.5 disabled:opacity-50" disabled={chapterState?.status==="loading"} onClick={onRefresh}><RefreshCw size={13} className={chapterState?.status==="loading"?"animate-spin":""}/>刷新目录</button>}<div className="sf-segment" role="group" aria-label="章节状态">{([{id:"all",label:"全部"},{id:"unknown",label:"待核验"},{id:"read",label:"已读取"}] as const).map(f=><button type="button" key={f.id} aria-pressed={filter===f.id} className={"sf-segment-btn "+(filter===f.id?"is-active":"")} onClick={()=>setFilter(f.id)}>{f.label}</button>)}</div></div></div>
   <input type="search" className="sf-input w-full" aria-label="搜索章节" placeholder="搜索章节…" value={query} onChange={e=>setQuery(e.target.value)}/>
   {groups.map(group=><div key={group}><button type="button" className="w-full flex items-center justify-between text-left px-1 pb-1 text-[13px] font-medium sf-ink-3" aria-expanded={!closed.includes(group)} onClick={()=>setClosed(c=>c.includes(group)?c.filter(x=>x!==group):[...c,group])}>{group}<ChevronDown size={14} className={"sf-chevron "+(closed.includes(group)?"is-rotated":"")}/></button><div className={"sf-collapse "+(closed.includes(group)?"is-closed":"")}><div className="sf-collapse-inner sf-inset-list">{lessons.filter(l=>l.group===group).map(l=><div className="sf-slot-row py-2.5 px-3 rounded-xl hover:bg-[var(--sf-surface-2)]" key={l.id}><div className="flex items-center justify-between gap-2.5"><div className="flex items-center gap-3 min-w-0 flex-1">{l.serverCompleted===true?<Check size={16} style={{color:"var(--sf-ok)"}}/>:<span className="w-2 h-2 rounded-full flex-shrink-0 mx-1" style={{background:"var(--sf-ink-3)",opacity:.5}}/>}<button type="button" className="min-w-0 flex-1 text-left group" onClick={()=>onLesson(l)}><span className="block text-[14px] sf-ink group-hover:text-[var(--sf-accent-text)] transition-colors truncate">{l.title}</span><span className="block text-[13px] sf-ink-3 tabular-nums truncate">{l.kind} · {l.duration} · {lessonEvidenceLabel(l)}</span></button></div><span className="text-[13px] sf-ink-3">{percentLabel(l.percent)}</span></div></div>)}</div></div></div>)}
   {!groups.length&&<div className="py-6 text-center sf-meta" role={chapterState?.status==="error"?"alert":"status"}>{chapterState?.status==="loading"?"正在读取真实章节目录…":chapterState?.status==="error"?"章节目录读取失败："+(chapterState.message||"请稍后重试"):course.lessonsAvailable===false?"选择课程后自动读取真实章节目录":course.lessons.length===0?"暂无学习项":"没有匹配的章节"}</div>}
  </section>
 </>;
}
/** Read-only UI Kit drawer geometry, adapted to nullable evidence and original CSS.
 * Unlike the demo, no derived server percentages or task actions. */
export function LessonDrawer({course,lesson,onClose,taskDetails,taskState}:{course:RecordItem;lesson:Lesson;onClose:()=>void;taskDetails?:TaskDetail[];taskState?:{status:"loading"|"error"|"ready";message?:string}}){
 const closeRef=useRef<HTMLButtonElement>(null),panelRef=useRef<HTMLDivElement>(null);
 const callback=useRef(onClose);callback.current=onClose;
 useEffect(()=>{
  const previous=document.activeElement instanceof HTMLElement?document.activeElement:null;
  const overflow=document.body.style.overflow;document.body.style.overflow="hidden";
  const frame=requestAnimationFrame(()=>closeRef.current?.focus());
  return()=>{cancelAnimationFrame(frame);document.body.style.overflow=overflow;previous?.focus();};
 },[]);
 return <div className="sf-drawer-overlay is-open fixed inset-0 z-50 flex justify-end" role="dialog" aria-modal="true" aria-label="章节详情" onClick={e=>{if(e.target===e.currentTarget)onClose();}} onKeyDown={e=>{if(e.nativeEvent.isComposing)return;if(e.key==="Escape"){e.stopPropagation();callback.current();}if(e.key==="Tab"){const els=panelRef.current?.querySelectorAll<HTMLButtonElement>("button:not([disabled])");if(!els?.length)return;const first=els[0],last=els[els.length-1];if(e.shiftKey&&document.activeElement===first){e.preventDefault();last.focus();}else if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first.focus();}}}}>
  <div ref={panelRef} className="sf-drawer-panel w-full max-w-[420px] h-full overflow-y-auto p-5 flex flex-col justify-between">
   <div style={{display:"flex",flexDirection:"column",gap:16}}><div style={{display:"flex",justifyContent:"space-between",alignItems:"flex-start",gap:12,paddingBottom:14,borderBottom:"1px solid var(--sf-border)"}}><div className="min-w-0"><div className="sf-meta">{providers.find(p=>p.id===course.platform)?.name} · {lesson.group}</div><h2 className="sf-h2 mt-1">{lesson.title}</h2></div><button ref={closeRef} type="button" className="sf-toolbar-icon w-7 h-7 flex items-center justify-center" onClick={onClose} aria-label="关闭"><X size={16}/></button></div>
   <ProgressSurface pct={lesson.percent} label={course.evidence==="sample"?"样例记录进度":"平台记录进度"}/>
   <div className="sf-t2 px-3.5 py-1 sf-inset-list">{[["所属课程",course.title],["资源类型与时长",lesson.kind+" · "+lesson.duration],["核验状态",lessonEvidenceLabel(lesson)],["核验时间",lesson.verifiedAt??"未知"]].map(([label,value])=><div className="flex justify-between gap-3 py-3 text-[13px]" key={label}><span className="sf-ink-2">{label}</span><span className="sf-ink text-right">{value}</span></div>)}</div></div>
   {taskState&&<section className="sf-t1 p-4 mt-4"><div className="flex items-center justify-between gap-2 mb-3"><h3 className="sf-h2">学习项明细</h3><span className="sf-meta">{taskState.status==="ready"?`共 ${taskDetails?.length??0} 项`:taskState.status==="loading"?"读取中":"读取失败"}</span></div>{taskState.status==="loading"?<p className="sf-meta" role="status">正在读取平台任务明细…</p>:taskState.status==="error"?<p className="sf-meta" role="alert">{taskState.message||"任务明细读取失败"}</p>:!taskDetails?.length?<p className="sf-meta">平台未返回学习项。</p>:<div className="sf-inset-list">{taskDetails.map(task=><div key={task.id} className="sf-slot-row flex items-center justify-between gap-3 py-2.5 px-2"><div className="min-w-0"><div className="text-[13px] sf-ink truncate">{task.title}</div><div className="sf-meta">{task.kind} · {task.required===true?"必做":task.required===false?"选做":"要求待核验"} · ID {task.id}</div></div><span className="sf-meta flex-shrink-0">{task.completed===true?"平台标记完成":task.completed===false?"平台标记未完成":"待核验"}</span></div>)}</div>}</section>}
   <div className="pt-3.5 border-t sf-divider"><button className="sf-btn-ghost px-4 py-1.5 rounded-full text-[13px]" type="button" onClick={onClose}>关闭</button></div>
  </div>
 </div>;
}
const cats=[{id:"appearance",label:"外观与桌面",sq:"sf-sq-blue",Icon:Palette},{id:"privacy",label:"连接与隐私",sq:"sf-sq-green",Icon:ShieldCheck},{id:"update",label:"版本与更新",sq:"sf-sq-indigo",Icon:DownloadCloud},{id:"about",label:"关于学序",sq:"sf-sq-gray",Icon:Info}] as const;
function SettingRow({title,detail,icon,children}:{title:string;detail:string;icon:ReactNode;children:ReactNode}){
 return <div className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"><div className="flex items-center gap-3 min-w-0">{icon}<div><div className="font-medium sf-ink">{title}</div><div className="sf-meta">{detail}</div></div></div>{children}</div>;
}
/** Source: renderSettingsView, original 236px master pane and preview thumbnails. */
export function SettingsView({theme,onTheme,collapsed,onCollapse}:{theme:ThemeMode;onTheme:(mode:ThemeMode)=>void;collapsed:boolean;onCollapse:()=>void}){
 const [cat,setCat]=useState<typeof cats[number]["id"]>("appearance");
 return <div className="grid grid-cols-1 lg:grid-cols-[236px_minmax(0,1fr)] gap-5 items-start max-w-[1040px]"><div className="sf-master-pane p-2.5 space-y-1">{cats.map(({id,label,sq,Icon})=><button key={id} type="button" aria-pressed={cat===id} className={"sf-nav-btn "+(cat===id?"is-active":"")+" w-full flex items-center justify-between px-3 py-2.5 text-[14px]"} onClick={()=>setCat(id)}><span className="flex items-center gap-2.5"><span className={"sf-icon-sq "+sq} style={{width:24,height:24,borderRadius:6.5}}><Icon size={14}/></span>{label}</span></button>)}</div><div className="min-w-0">
 {cat==="appearance"?<><div className="sf-section-label">外观与桌面体验</div><section className="sf-t1 px-5 py-2 sf-inset-list is-icon-indented">
 <SettingRow title="主题外观" detail="选择浅色、深色或自动跟随系统" icon={<span className="sf-icon-sq sf-sq-blue"><Palette size={16}/></span>}><div className="grid grid-cols-3 gap-2.5 w-full sm:w-[276px]">{(["light","dark","system"] as const).map(mode=><button type="button" key={mode} aria-pressed={theme===mode} className={"sf-theme-card "+(theme===mode?"is-active":"")} onClick={()=>onTheme(mode)}>{mode==="system"?<div className="sf-theme-preview flex" aria-hidden="true"><div className="w-1/2 h-full relative" style={{background:"#EEF1F6"}}><div className="absolute top-2.5 left-1.5 right-1 h-2 rounded-full" style={{background:"#007AFF"}}/></div><div className="w-1/2 h-full relative" style={{background:"#14161A"}}><div className="absolute top-2.5 left-1 right-1.5 h-2 rounded-full" style={{background:"#0A84FF"}}/></div></div>:<div className="sf-theme-preview" style={{background:mode==="light"?"#EEF1F6":"#14161A"}} aria-hidden="true"><div className="absolute inset-y-0 left-0 w-1/3" style={{background:mode==="light"?"#F7F9FC":"#1C1E23",borderRight:"1px solid var(--sf-border)"}}/><div className="absolute top-2.5 right-2 left-[40%] h-2 rounded-full" style={{background:mode==="light"?"#007AFF":"#0A84FF"}}/><div className="absolute top-6 right-2 left-[40%] h-3 rounded" style={{background:mode==="light"?"#FFFFFF":"#262930"}}/></div>}<div className="text-[13px] font-medium sf-ink mt-1.5">{mode==="light"?"浅色":mode==="dark"?"深色":"跟随系统"}</div></button>)}</div></SettingRow>
 <SettingRow title="紧凑侧边栏" detail="收起为图标栏（快捷键 [）" icon={<span className="sf-icon-sq sf-sq-teal"><PanelLeft size={16}/></span>}><button type="button" role="switch" aria-checked={collapsed} aria-label="收缩侧边栏" className="sf-switch" onClick={onCollapse}><span className="sf-switch-knob"/></button></SettingRow></section></>:<><div className="sf-section-label">{cats.find(x=>x.id===cat)?.label}</div><section className="sf-t1 p-5"><div className="sf-meta">{cat==="about"?"学序 StudyFlow 2.0 · 独立视觉验收分支":cat==="update"?"未连接正式更新服务。":"当前预览没有账号、凭据或外部连接。"}</div></section></>}
 </div></div>;
}
