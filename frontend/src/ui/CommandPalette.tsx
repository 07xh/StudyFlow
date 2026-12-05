import {useEffect,useMemo,useRef,useState,type KeyboardEvent,type MouseEvent} from "react";
import {Search} from "lucide-react";
import {activateDialog,trapDialogTab} from "./modalInteraction";

export interface CommandEntry {
  id:string;
  category:"课程直达"|"功能页面"|"批量操作"|"界面偏好";
  title:string;
  description:string;
  onRun:()=>void;
}
interface CommandPaletteProps {
  open:boolean;
  items:CommandEntry[];
  onClose:()=>void;
}

/** Spotlight-style navigation. IME composition is respected for Chinese input. */
export function CommandPalette({open,items,onClose}:CommandPaletteProps){
  const [query,setQuery]=useState("");
  const [focusIdx,setFocusIdx]=useState(0);
  const inputRef=useRef<HTMLInputElement>(null);
  const panelRef=useRef<HTMLElement>(null);
  useEffect(()=>{
    if(!open)return;
    setQuery("");setFocusIdx(0);
    return activateDialog(()=>inputRef.current,()=>panelRef.current);
  },[open]);
  const filtered=useMemo(()=>{
    const q=query.trim().toLocaleLowerCase();
    if(!q)return items.filter(item=>item.category!=="批量操作").slice(0,8);
    return items.filter(item=>
      (item.title+" "+item.description+" "+item.category).toLocaleLowerCase().includes(q));
  },[items,query]);
  useEffect(()=>{
    if(focusIdx>=filtered.length)setFocusIdx(Math.max(0,filtered.length-1));
  },[focusIdx,filtered.length]);
  if(!open)return null;

  function onKeyDown(event:KeyboardEvent<HTMLElement>){
    if(event.key==="Escape"){
      event.preventDefault();event.stopPropagation();onClose();return;
    }
    if(event.key==="Tab"){trapDialogTab(event,panelRef.current);return;}
    if(event.key==="ArrowDown"){
      event.preventDefault();setFocusIdx(index=>(index+1)%Math.max(1,filtered.length));
    }else if(event.key==="ArrowUp"){
      event.preventDefault();setFocusIdx(index=>(index-1+Math.max(1,filtered.length))%Math.max(1,filtered.length));
    }else if(event.key==="Enter"&&!event.nativeEvent.isComposing&&event.keyCode!==229&&filtered[focusIdx]){
      event.preventDefault();const selected=filtered[focusIdx];onClose();selected.onRun();
    }
  }
  function onBackdrop(event:MouseEvent<HTMLDivElement>){
    if(event.target===event.currentTarget)onClose();
  }
  return <div className="sf-modal-overlay sf-command-overlay" role="presentation" onMouseDown={onBackdrop}>
    <section ref={panelRef} className="sf-modal-dialog sf-command-dialog" role="dialog"
      aria-modal="true" aria-label="快捷指令面板" tabIndex={-1} onKeyDown={onKeyDown}>
      <div className="sf-command-search">
        <Search size={17} aria-hidden="true"/>
        <input ref={inputRef} type="search" value={query}
          onChange={event=>{setQuery(event.target.value);setFocusIdx(0);}}
          placeholder="搜索课程、功能或输入指令…" aria-label="搜索课程或功能" autoComplete="off"/>
        <button type="button" className="sf-command-esc" onClick={onClose}>Esc</button>
      </div>
      <div className="sf-command-results" role="listbox" aria-label="搜索结果">
        {filtered.length===0
          ?<p className="sf-command-empty">没有匹配「{query}」的结果</p>
          :filtered.map((item,index)=><button key={item.id} type="button" role="option"
            aria-selected={index===focusIdx} className={index===focusIdx?"is-active":""}
            onMouseEnter={()=>setFocusIdx(index)}
            onClick={()=>{onClose();item.onRun();}}>
            <span><strong>{item.title}</strong><small>{item.description}</small></span>
            <em>{item.category}</em>
          </button>)}
      </div>
      <footer className="sf-command-footer"><span>↑↓ 选择 · Enter 执行 · Esc 关闭</span><kbd>Ctrl K</kbd></footer>
    </section>
  </div>;
}
