import {useEffect,useRef,useState,type ReactNode,type KeyboardEvent} from "react";
import {createPortal} from "react-dom";
import {Search,AlertTriangle,LayoutDashboard,BookOpen,Settings,Activity,Database} from "lucide-react";
import {titles,providers,type Page,type RecordItem} from "./model";

// Original HTML modal wrappers and 560px/400px dimensions. Only preview-local actions.
function Modal({label,command=false,children,onClose,onKeys}:{label:string;command?:boolean;children:ReactNode;onClose:()=>void;onKeys?:(e:KeyboardEvent<HTMLDivElement>)=>void}){
 const panel=useRef<HTMLDivElement>(null);
 const callback=useRef(onClose);callback.current=onClose;
 const [open,setOpen]=useState(false);
 useEffect(()=>{
  const previous=document.activeElement instanceof HTMLElement?document.activeElement:null;
  const overflow=document.body.style.overflow;document.body.style.overflow="hidden";
  const frame=requestAnimationFrame(()=>{setOpen(true);panel.current?.querySelector<HTMLElement>("[data-initial-focus]")?.focus();});
  return()=>{cancelAnimationFrame(frame);document.body.style.overflow=overflow;previous?.focus();};
 },[]);
 return createPortal(<div className={"sf-modal-overlay fixed inset-0 z-50 flex justify-center px-4 "+(command?"items-start pt-[11vh]":"items-center")+(open?" is-open":"")} role="dialog" aria-modal="true" aria-label={label}
 onMouseDown={e=>{if(e.target===e.currentTarget)callback.current();}} onKeyDown={e=>{
  if(e.nativeEvent.isComposing||e.keyCode===229)return;
  if(e.key==="Escape"){e.preventDefault();e.stopPropagation();callback.current();return;}
  if(e.key==="Tab"){const els=panel.current?.querySelectorAll<HTMLElement>("input:not([disabled]),button:not([disabled])");if(els?.length){const first=els[0],last=els[els.length-1];if(e.shiftKey&&document.activeElement===first){e.preventDefault();last.focus();}else if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first.focus();}}}
  onKeys?.(e);
 }}>
 <div ref={panel} className={"sf-modal-dialog w-full rounded-2xl overflow-hidden "+(command?"max-w-[560px]":"max-w-[400px] p-5")}>{children}</div></div>,document.body);
}
export function ConfirmPreview({onClose,onConfirm}:{onClose:()=>void;onConfirm:()=>void}){
 return <Modal label="操作确认" onClose={onClose}><div className="flex items-start gap-3.5"><span className="sf-icon-sq sf-icon-sq-lg sf-sq-orange"><AlertTriangle size={20}/></span><div className="min-w-0 flex-1"><h2 className="text-[16px] font-bold sf-ink">切换为空态？</h2><p className="sf-meta mt-1 leading-relaxed">仅隐藏本页的视觉测试样例，不影响正式课程记录或账号。</p></div></div><div className="mt-5 flex items-center justify-end gap-2"><button type="button" data-initial-focus className="sf-btn-ghost px-4 py-1.5 rounded-full text-[13px]" onClick={onClose}>取消</button><button type="button" className="sf-btn-primary px-4 py-1.5 rounded-full text-[13px]" onClick={onConfirm}>确认切换</button></div></Modal>;
}
export function CommandPalette({courses,onNavigate,onClose}:{courses:RecordItem[];onNavigate:(page:Page,id?:string)=>void;onClose:()=>void}){
 const [query,setQuery]=useState(""),[active,setActive]=useState(0);const selected=useRef<HTMLButtonElement>(null);const input=useRef<HTMLInputElement>(null);
 const items=[...(Object.keys(titles) as Page[]).map(page=>({id:page,page,title:titles[page],desc:"打开功能页面",category:"功能页面",courseId:undefined as string|undefined})),...courses.map(c=>({id:c.platform+":"+c.id,page:c.platform as Page,title:c.title,desc:"视觉测试 · "+titles[c.platform],category:"课程直达",courseId:c.id}))].filter(i=>[i.title,i.desc,i.category].join(" ").toLowerCase().includes(query.trim().toLowerCase()));
 useEffect(()=>{selected.current?.scrollIntoView({block:"nearest"});},[active,query]);
 const run=(i:typeof items[number])=>{onClose();onNavigate(i.page,i.courseId);};
 return <Modal command label="快捷指令面板" onClose={onClose} onKeys={e=>{
  if(e.key==="ArrowDown"||e.key==="ArrowUp"){e.preventDefault();input.current?.focus();setActive(i=>(i+(e.key==="ArrowDown"?1:-1)+Math.max(1,items.length))%Math.max(1,items.length));}
  else if(e.key==="Enter"&&e.target===input.current&&items[active]){e.preventDefault();run(items[active]);}
 }}>
 <div className="flex items-center gap-3 px-4 py-3.5 border-b sf-divider"><Search size={16} className="sf-ink-3 flex-shrink-0"/><input ref={input} data-initial-focus type="text" aria-label="搜索快捷指令" placeholder="搜索课程或功能…" className="flex-1 min-w-0 bg-transparent text-[14px] sf-ink focus:outline-none" autoComplete="off" value={query} onChange={e=>{setQuery(e.target.value);setActive(0);}}/><button type="button" className="text-[13px] sf-ink-3 px-1.5 py-0.5 rounded" onClick={onClose}>Esc</button></div>
 <div className="max-h-[360px] overflow-y-auto p-2 space-y-0.5">{items.map((item,i)=>{const p=providers.find(p=>p.id===item.page);const Icon=item.page==="overview"?LayoutDashboard:item.page==="engine"?Activity:item.page==="settings"?Settings:item.page==="qbank"?Database:BookOpen;return <button type="button" key={item.id} ref={i===active?selected:undefined} className={"sf-cmd-item w-full text-left px-3 py-2.5 rounded-xl flex items-center justify-between gap-3 "+(i===active?"is-focused":"")} onMouseEnter={()=>setActive(i)} onFocus={()=>setActive(i)} onClick={()=>run(item)}><span className="flex items-center gap-3 min-w-0">{p?<span className="sf-app-badge" style={{width:28,height:28,borderRadius:7.5,background:p.bg,color:"#fff"}}>{p.glyph}</span>:<span className="sf-icon-sq sf-sq-blue"><Icon size={14}/></span>}<span className="min-w-0"><span className="block text-[14px] font-medium sf-ink truncate">{item.title}</span><span className="block text-[13px] sf-ink-2 truncate">{item.desc}</span></span></span><span className="text-[13px] sf-ink-3 flex-shrink-0">{item.category}</span></button>})}{!items.length&&<div className="py-8 text-center sf-meta">没有匹配的指令或课程</div>}</div>
 <div className="px-4 py-2.5 border-t sf-divider flex flex-wrap items-center justify-between text-[13px] sf-ink-3"><span>↑↓ 选择 · Enter 执行 · Esc 关闭</span><span>快捷键：[ 收缩栏</span></div></Modal>;
}
