import {useEffect,useMemo,useRef,useState} from "react";
import {AlertTriangle,Bell,CheckCircle2,Info,X} from "lucide-react";
import type {ActivityEntry} from "../activity";

type Filter="all"|"important"|"read";
type NotificationState={readIds:Set<string>;dismissedIds:Set<string>};
const STORAGE_KEY="studyflow.notifications.v1";

function readState(events:ActivityEntry[]):NotificationState{
  try{
    const raw=window.localStorage.getItem(STORAGE_KEY);
    if(raw&&raw.length<20000){
      const value:unknown=JSON.parse(raw);
      if(value&&typeof value==="object"){
        const data=value as {readIds?:unknown;dismissedIds?:unknown};
        const readIds=Array.isArray(data.readIds)?data.readIds.filter((id):id is string=>typeof id==="string").slice(0,200):[];
        const dismissedIds=Array.isArray(data.dismissedIds)?data.dismissedIds.filter((id):id is string=>typeof id==="string").slice(0,200):[];
        return {readIds:new Set(readIds),dismissedIds:new Set(dismissedIds)};
      }
    }
  }catch{/* Notification preferences are optional local UI state. */}
  // Existing history is not a backlog of unread alerts on first launch.
  return {readIds:new Set(events.map(event=>event.id)),dismissedIds:new Set()};
}
function timeLabel(value:string){
  const time=Date.parse(value);
  return Number.isFinite(time)?new Date(time).toLocaleTimeString([],{hour:"2-digit",minute:"2-digit"}):"—";
}
const ROUTINE_SILENT_ACTIONS=new Set([
  "检测平台连接","自动同步课程","同步课程","读取章节视频",
  "保存原版参数","保存课堂范围","同步学习进度"
]);
function isNotifiableEvent(event:ActivityEntry):boolean{
  if(event.result==="warning")return true;
  if(ROUTINE_SILENT_ACTIONS.has(event.action))return false;
  if(event.action==="自动只读核验"&&event.result==="success")return false;
  return true;
}
function dedupeNotifiable(events:ActivityEntry[]):ActivityEntry[]{
  const seen=new Set<string>();
  const result:ActivityEntry[]=[];
  const sorted=[...events].filter(isNotifiableEvent).sort((a,b)=>Date.parse(b.at)-Date.parse(a.at));
  for(const event of sorted){
    const key=`${event.platform}|${event.action}|${event.result}|${event.detail}`;
    if(seen.has(key))continue;
    seen.add(key);
    result.push(event);
    if(result.length>=30)break;
  }
  return result;
}
function EventIcon({result}:{result:ActivityEntry["result"]}){
  if(result==="warning")return <span className="sf-notification-icon is-warning"><AlertTriangle size={15}/></span>;
  if(result==="success")return <span className="sf-notification-icon is-success"><CheckCircle2 size={15}/></span>;
  return <span className="sf-notification-icon"><Info size={15}/></span>;
}

export function NotificationCenter({open,events,notice,onToggle,onClose,onDismissNotice,onOpenLogs}:{
  open:boolean;events:ActivityEntry[];notice:string;onToggle:()=>void;onClose:()=>void;onDismissNotice:()=>void;onOpenLogs:()=>void;
}){
  const rootRef=useRef<HTMLDivElement>(null);
  const [filter,setFilter]=useState<Filter>("all");
  const notifiableEvents=useMemo(()=>dedupeNotifiable(events),[events]);
  const [state,setState]=useState<NotificationState>(()=>readState(events));
  useEffect(()=>{
    try{window.localStorage.setItem(STORAGE_KEY,JSON.stringify({
      readIds:[...state.readIds].slice(-200),dismissedIds:[...state.dismissedIds].slice(-200)
    }));}catch{/* Notification state must never block the workspace. */}
  },[state]);
  useEffect(()=>{
    if(!open)return;
    const onPointerDown=(event:PointerEvent)=>{
      if(!rootRef.current?.contains(event.target as Node))onClose();
    };
    document.addEventListener("pointerdown",onPointerDown);
    return()=>document.removeEventListener("pointerdown",onPointerDown);
  },[open,onClose]);
  const visibleEvents=useMemo(()=>{
    const visible=notifiableEvents.filter(event=>!state.dismissedIds.has(event.id));
    return filter==="important"?visible.filter(event=>event.result==="warning"):
      filter==="read"?visible.filter(event=>state.readIds.has(event.id)):visible;
  },[notifiableEvents,filter,state.dismissedIds,state.readIds]);
  const unreadCount=notifiableEvents.filter(event=>!state.dismissedIds.has(event.id)&&!state.readIds.has(event.id)).length;
  const hasNotice=notice.trim().length>0;

  function markAllRead(){
    setState(previous=>({...previous,readIds:new Set([...previous.readIds,...notifiableEvents.filter(event=>!previous.dismissedIds.has(event.id)).map(event=>event.id)])}));
  }
  function clearNotifications(){
    setState(previous=>({...previous,dismissedIds:new Set([...previous.dismissedIds,...notifiableEvents.map(event=>event.id)])}));
    if(hasNotice)onDismissNotice();
  }
  function openEvent(event:ActivityEntry){
    setState(previous=>({...previous,readIds:new Set([...previous.readIds,event.id])}));
    onOpenLogs();
  }

  return <div ref={rootRef} className="sf-topbar-notices"
    onBlur={event=>{if(!event.currentTarget.contains(event.relatedTarget))onClose();}}
    onKeyDown={event=>{if(event.key==="Escape"){event.stopPropagation();onClose();event.currentTarget.querySelector("button")?.focus();}}}>
    <button className="theme-button sf-toolbar-icon" type="button" title="通知中心"
      aria-label={unreadCount?("通知中心，"+unreadCount+" 条未读"):"通知中心"} aria-expanded={open}
      onClick={onToggle}>
      <Bell size={16}/>
      {unreadCount>0&&<span className="sf-topbar-notice-count" aria-hidden="true">{unreadCount>9?"9+":unreadCount}</span>}
      {hasNotice&&<span className="sf-topbar-notice-dot" aria-hidden="true"/>}
    </button>
    {open&&<section className="sf-notification-panel" aria-label="通知中心">
      <header className="sf-notification-header">
        <strong>通知中心</strong>
        <div className="sf-notification-filters" role="group" aria-label="通知筛选">
          <button type="button" aria-pressed={filter==="all"} onClick={()=>setFilter("all")}>全部</button>
          <button type="button" aria-pressed={filter==="important"} onClick={()=>setFilter("important")}>重要</button>
          <button type="button" aria-pressed={filter==="read"} onClick={()=>setFilter("read")}>已读</button>
        </div>
        <div className="sf-notification-actions">
          <button type="button" disabled={unreadCount===0} onClick={markAllRead}>全部已读</button>
          <button type="button" disabled={!events.some(event=>!state.dismissedIds.has(event.id))&&!hasNotice} onClick={clearNotifications}>清空</button>
        </div>
      </header>
      <div className="sf-notification-list">
        {hasNotice&&<article className="sf-notification-current">
          <div className="sf-notification-current-head"><strong>当前提醒</strong>
            <button type="button" aria-label="关闭当前提醒" onClick={onDismissNotice}><X size={14}/></button>
          </div>
          <p>{notice}</p>
          <button type="button" className="sf-btn-ghost" onClick={onOpenLogs}>查看运行与诊断</button>
        </article>}
        {visibleEvents.map(event=>{
          const unread=!state.readIds.has(event.id);
          return <article className="sf-notification-row" key={event.id}>
            <EventIcon result={event.result}/>
            <button type="button" className="sf-notification-copy" onClick={()=>openEvent(event)}>
              <span className="sf-notification-row-head">
                <strong>{unread&&<i className="sf-notification-unread" aria-hidden="true"/>}{event.action}</strong>
                <time dateTime={event.at}>{timeLabel(event.at)}</time>
              </span>
              <span className="sf-notification-description">{event.detail}</span>
              <small>{event.platform}</small>
            </button>
          </article>;
        })}
        {!hasNotice&&visibleEvents.length===0&&<div className="sf-notification-empty" role="status">
          {filter==="important"?"暂无异常通知":filter==="read"?"暂无已读通知":"暂无通知记录"}
        </div>}
      </div>
      <footer className="sf-notification-footer">
        <span>清空仅隐藏通知，不删除操作记录</span>
        <button type="button" onClick={onOpenLogs}>查看运行与诊断</button>
      </footer>
    </section>}
  </div>;
}
