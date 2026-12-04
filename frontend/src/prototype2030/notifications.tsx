import {useEffect,useRef,useState} from "react";
import {Bell,Info,DownloadCloud} from "lucide-react";

// Only locally generated visual-fixture notifications, never application or account data.
export function NotificationCenter({sample,onUpdate}:{sample:boolean;onUpdate:()=>void}){
 const [open,setOpen]=useState(false),[filter,setFilter]=useState<"all"|"important">("all"),[read,setRead]=useState(false),[cleared,setCleared]=useState(false);
 const root=useRef<HTMLDivElement>(null),trigger=useRef<HTMLButtonElement>(null);
 useEffect(()=>{setRead(false);setCleared(false);},[sample]);
 useEffect(()=>{
  if(!open)return;
  const pointer=(e:PointerEvent)=>{if(e.target instanceof Node&&!root.current?.contains(e.target))setOpen(false);};
  const key=(e:KeyboardEvent)=>{if(e.key==="Escape"){setOpen(false);trigger.current?.focus();}};
  document.addEventListener("pointerdown",pointer);document.addEventListener("keydown",key);
  return()=>{document.removeEventListener("pointerdown",pointer);document.removeEventListener("keydown",key);};
 },[open]);
 const messages=sample&&!cleared?[{id:"preview",title:"视觉测试样例已加载",detail:"仅当前独立预览，未连接真实账号。",important:false,Icon:Info,sq:"sf-sq-blue"},{id:"update",title:"版本信息界面",detail:"更新窗口视觉样例 · 未检查更新",important:true,Icon:DownloadCloud,sq:"sf-sq-indigo"}]:[];
 const visible=messages.filter(n=>filter==="all"||n.important);
 return <div className="relative" ref={root}>
 <button ref={trigger} type="button" id="notif-toggle-btn" className="sf-toolbar-icon w-8 h-8 flex items-center justify-center relative" title="通知中心" aria-label="打开通知中心" aria-expanded={open} onClick={()=>setOpen(v=>!v)}><Bell size={16}/>{!read&&messages.length>0&&<span className="sf-bell-badge tabular-nums">{messages.length}</span>}</button>
 {open&&<div id="notif-popover" role="region" aria-label="通知中心" className="sf-popover-shell is-open fixed left-3 right-3 top-14 lg:left-auto lg:top-full lg:right-0 lg:absolute lg:mt-2 lg:w-[372px] rounded-2xl overflow-hidden z-40">
 <div className="px-4 py-3 border-b sf-divider flex items-center justify-between gap-2"><div className="flex items-center gap-2"><span className="text-[14px] font-semibold sf-ink">通知中心</span><div className="sf-segment" style={{padding:2}}>{(["all","important"] as const).map(f=><button key={f} type="button" aria-pressed={filter===f} className={"sf-segment-btn "+(filter===f?"is-active":"")} style={{padding:"2px 8px"}} onClick={()=>setFilter(f)}>{f==="all"?"全部":"重要"}</button>)}</div></div><div className="flex items-center gap-2.5 text-[13px]"><button type="button" disabled={!messages.length||read} className="text-[var(--sf-accent-text)] hover:underline" onClick={()=>setRead(true)}>已读</button><button type="button" disabled={!messages.length} className="sf-ink-3" onClick={()=>setCleared(true)}>清空</button></div></div>
 <div className="max-h-[360px] overflow-y-auto sf-inset-list">{visible.map(n=><div key={n.id} className="px-4 py-3 flex items-start gap-3"><span className={"sf-icon-sq "+n.sq}><n.Icon size={14}/></span><div className="min-w-0 flex-1"><div className="flex items-center gap-1.5 text-[14px] font-semibold sf-ink">{!read&&<span className="w-1.5 h-1.5 rounded-full bg-[var(--sf-accent)] flex-shrink-0"/>}<span>{n.title}</span></div><div className="text-[13px] sf-ink-2 mt-0.5 leading-snug">{n.detail}</div>{n.id==="update"&&<button type="button" className="sf-btn-ghost px-3 py-1 rounded-full text-[13px] mt-2" onClick={()=>{setRead(true);setOpen(false);onUpdate();}}>查看版本信息</button>}</div></div>)}{!visible.length&&<div className="py-8 text-center sf-meta">暂无通知</div>}</div>
 </div>}
 </div>;
}
