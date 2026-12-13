import type {ConnectionStatus,Platform} from "../types";
import {platformNames} from "../presentation";
import type {ActivityEntry} from "../activity";
import {useEffect,useState,type ReactNode,type Dispatch,type SetStateAction} from "react";
import {
  Activity,BookOpen,Database,LayoutDashboard,Maximize2,Minus,Moon,PanelLeftClose,PanelLeftOpen,RefreshCw,Search,Settings,Star,Sun,X
} from "lucide-react";
import type {LucideIcon} from "lucide-react";
import {getCurrentWindow} from "@tauri-apps/api/window";
import {NoticeBanner} from "./NoticeBanner";
import {CommandPalette,type CommandEntry} from "./CommandPalette";
import {NotificationCenter} from "./NotificationCenter";
import {PageSurface} from "./PageSurface";
import "./foundation.css";
import "./shell-2.0.30.css";
import "./command-palette.css";
import "./notification-center.css";

export type Page="home"|"tasks"|"platforms"|"platform-zhidao"|
  "platform-yuketang"|"platform-xuexitong"|"platform-ucampus"|
  "records"|"logs"|"engine"|"questionbank"|"settings";
const workspaceNavigation:{id:Page;label:string;icon:LucideIcon}[]=[
  {id:"home",label:"总览与并发",icon:LayoutDashboard}
];
const platformNavigation:{id:Page;label:string;icon:LucideIcon}[]=[
  {id:"platform-xuexitong",label:"学习通",icon:BookOpen},
  {id:"platform-zhidao",label:"知到",icon:BookOpen},
  {id:"platform-yuketang",label:"雨课堂",icon:BookOpen},
  {id:"platform-ucampus",label:"U校园",icon:BookOpen}
];
const titles:Record<Page,string>={
  home:"总览与并发",tasks:"学习任务",platforms:"全部平台",
  "platform-zhidao":"知到","platform-yuketang":"雨课堂","platform-xuexitong":"学习通","platform-ucampus":"U校园",
  records:"学习记录",logs:"日志中心",engine:"运行与诊断",questionbank:"题库中心",settings:"系统设置"
};

export function readSidebarCollapsed():boolean{
  try{return window.localStorage.getItem("studyflow.nav.sidebar-collapsed")==="true";}
  catch{return false;}
}
const platformStyle:Partial<Record<Page,{glyph:string;bg:string;fg:string}>>={
  "platform-xuexitong":{glyph:"学",bg:"var(--sf-brand-xuexitong)",fg:"#FFFFFF"},
  "platform-zhidao":{glyph:"知",bg:"var(--sf-brand-zhidao)",fg:"#FFFFFF"},
  "platform-yuketang":{glyph:"雨",bg:"var(--sf-brand-yuketang)",fg:"#FFFFFF"},
  "platform-ucampus":{glyph:"U",bg:"var(--sf-brand-ucampus)",fg:"#FFFFFF"}
};

const emptyCommands:CommandEntry[]=[];

interface Props {
  onOpenQuestionBank?:()=>void;
  onOpenUpdates?:()=>void;
  favoriteCourses?:{id:string;title:string}[];
  onFavoriteCourseSelect?:(id:string)=>void;
  engineStatus?:"ready"|"checking"|"unavailable"|"desktop-only";
  engineDetail?:string;
  sidebarState?:[boolean,Dispatch<SetStateAction<boolean>>];
  page:Page;onNavigate:(next:Page)=>void;onOpenSettings:()=>void;onOpenEngineLogs?:()=>void;dark:boolean;onThemeToggle:()=>void;
  onRefresh:()=>void;refreshBusy?:boolean;refreshing?:boolean;desktop:boolean;activity?:ActivityEntry[];notice:string;onDismissNotice:()=>void;
  compact:boolean;children:ReactNode;
  headerTitle?:string;
  runningTaskCount?:number|null;
  runningVideoCount?:number|null;
  platformStatuses?:Record<Platform,ConnectionStatus>;
  currentPlatform?:string;
  courseOptions?:{id:string;title:string;platform:Platform}[];onCourseSelect?:(id:string)=>void;
  currentPlatformStatus?:ConnectionStatus;
}
export function AppShell({
  page,onNavigate,onOpenSettings,onOpenEngineLogs,onOpenQuestionBank,onOpenUpdates,favoriteCourses=[],onFavoriteCourseSelect,
  engineStatus="checking",engineDetail="",sidebarState,dark,onThemeToggle,onRefresh,
  refreshBusy=false,refreshing=false,desktop,activity=[],notice,onDismissNotice,compact,children,headerTitle,runningTaskCount=null,runningVideoCount=null,platformStatuses,
  currentPlatform,courseOptions=[],onCourseSelect,currentPlatformStatus
}:Props){
  const localSidebarState=useState(readSidebarCollapsed);
  const [sidebarCollapsed,setSidebarCollapsed]=sidebarState??localSidebarState;
  const [commandOpen,setCommandOpen]=useState(false);
  const [noticeOpen,setNoticeOpen]=useState(false);
  useEffect(()=>{setNoticeOpen(false);},[page]);

  useEffect(()=>{
    function openCommand(event:KeyboardEvent){
      if(event.isComposing||event.defaultPrevented||document.querySelector('[aria-modal="true"]'))return;
      if((event.ctrlKey||event.metaKey)&&event.key.toLowerCase()==="k"){
        event.preventDefault();setCommandOpen(true);
      }
    }
    window.addEventListener?.("keydown",openCommand);
    return()=>window.removeEventListener?.("keydown",openCommand);
  },[]);

  const liveTaskStatus=runningTaskCount===null?"运行状态待核验":
    runningTaskCount===0?"当前无运行任务":"正在运行 "+runningTaskCount+" 项";
  const liveTaskAriaLabel=runningTaskCount===null?"运行状态待核验，返回学习总览":
    runningTaskCount===0?"当前无运行任务，返回学习总览":"正在运行 "+runningTaskCount+" 项，打开学习任务列表";
  const commands:CommandEntry[]=commandOpen?[
    ...workspaceNavigation.concat(platformNavigation).map(item=>({id:item.id,category:"功能页面" as const,title:titles[item.id],description:"打开 "+item.label,onRun:()=>onNavigate(item.id)})),
    {id:"engine",category:"功能页面" as const,title:"运行与诊断",description:"查看状态概览、运行任务、执行记录和操作日志",onRun:()=>onNavigate("engine")},
    ...(onOpenQuestionBank?[{id:"questionbank",category:"功能页面" as const,title:"题库中心",description:"打开已有题库管理界面",onRun:onOpenQuestionBank}]:[]),
    {id:"settings",category:"功能页面",title:"应用设置",description:"打开系统设置页面",onRun:onOpenSettings},
    ...(onCourseSelect?courseOptions.map(course=>({id:"course:"+course.id,category:"课程直达" as const,title:course.title,description:platformNames[course.platform],onRun:()=>onCourseSelect(course.id)})):[]),
    ...(desktop&&!refreshBusy?[{id:"connection-check",category:"批量操作" as const,
      title:"全平台连接检测",description:"重新检测已接入平台的登录会话",onRun:onRefresh}]:[]),
    {id:"theme",category:"界面偏好",title:dark?"切换浅色主题":"切换深色主题",description:"改变应用外观",onRun:onThemeToggle}
  ]:emptyCommands;

  useEffect(()=>{
    try{window.localStorage.setItem("studyflow.nav.sidebar-collapsed",String(sidebarCollapsed));}
    catch{/* session remains usable */}
  },[sidebarCollapsed]);
  useEffect(()=>{
    const pageShortcuts:Record<string,Page>={
      "1":"home","2":"platform-xuexitong","3":"platform-zhidao","4":"platform-yuketang",
      "5":"platform-ucampus","6":"questionbank","7":"engine","8":"settings"
    };
    function handleWorkspaceKeyboard(event:KeyboardEvent){
      const target=event.target instanceof HTMLElement?event.target:null;
      if(event.defaultPrevented||event.isComposing||event.ctrlKey||event.metaKey||event.altKey||commandOpen)return;
      if(document.querySelector('[aria-modal="true"]'))return;
      const chapterSearch=Boolean(target?.matches("[data-chapter-search]"));
      if(target&&chapterSearch&&event.key==="ArrowDown"){
        const queue=target.closest("[data-chapter-queue]");
        const first=queue?.querySelector<HTMLElement>("[data-open-drawer]");
        if(first){event.preventDefault();first.focus();first.scrollIntoView({block:"nearest"});}
        return;
      }
      const activeItem=target?.closest<HTMLElement>("[data-open-drawer]")??null;
      if(activeItem&&(event.key==="ArrowDown"||event.key==="ArrowUp")){
        const queue=activeItem.closest("[data-chapter-queue]");
        const items=queue?Array.from(queue.querySelectorAll<HTMLElement>("[data-open-drawer]")):[];
        const index=items.indexOf(activeItem);
        if(index>=0&&items.length){
          event.preventDefault();
          const nextIndex=event.key==="ArrowDown"?Math.min(items.length-1,index+1):Math.max(0,index-1);
          items[nextIndex].focus();
          items[nextIndex].scrollIntoView({block:"nearest"});
        }
        return;
      }
      if(target&&(target.isContentEditable||(!chapterSearch&&target.closest("input,textarea,select,[role=textbox]"))))return;
      if(event.key==="["){event.preventDefault();setSidebarCollapsed(value=>!value);return;}
      const next=pageShortcuts[event.key];
      if(next){
        event.preventDefault();
        if(next==="questionbank"&&onOpenQuestionBank)onOpenQuestionBank();
        else if(next==="settings")onOpenSettings();
        else onNavigate(next);
      }
    }
    window.addEventListener?.("keydown",handleWorkspaceKeyboard);
    return()=>window.removeEventListener?.("keydown",handleWorkspaceKeyboard);
  },[commandOpen,onNavigate,onOpenQuestionBank,onOpenSettings,setSidebarCollapsed]);

  const isPlatformPage=page.startsWith("platform-");
  const showPlatformMeta=!isPlatformPage||currentPlatformStatus==="connected";

  const renderItem=(item:{id:Page;label:string;icon:LucideIcon})=>{
    const style=platformStyle[item.id];
    const platform=item.id.startsWith("platform-")?item.id.slice("platform-".length) as Platform:undefined;
    const status=platform?platformStatuses?.[platform]:undefined;
    const statusClass=status==="connected"?"is-connected":status==="error"?"is-error":status==="connecting"?"is-connecting":"";
    const active=page===item.id;
    return <button key={item.id} type="button" title={item.label} aria-label={item.label}
      aria-current={active?"page":undefined}
      className={["nav","sf-nav-btn",active?"active":"",platform?"sf-platform-nav-item":""].filter(Boolean).join(" ")}
      onClick={()=>onNavigate(item.id)}>
      {style&&platform?<span className={"sf-v2-nav-app-badge sf-brand-"+platform} style={{background:style.bg,color:style.fg}} aria-hidden="true">{style.glyph}</span>:<item.icon size={16} aria-hidden="true"/>}
      <span className="nav-label sf-nav-label">{item.label}</span>
      {platform&&<span className={"sf-nav-status-dot "+statusClass} title={status==="connected"?"已连接":status==="error"?"连接异常":status==="connecting"?"连接中":"未连接"} aria-label={status==="connected"?"已连接":status==="error"?"连接异常":status==="connecting"?"连接中":"未连接"}/>}
    </button>;
  };

  return <div className={["app","sf-shell","sf-desktop-2030","sf-v2-shell",dark?"dark":"",compact?"sf-compact":"",sidebarCollapsed?"sf-sidebar-collapsed":""].filter(Boolean).join(" ")}>
    <aside className="sf-sidebar-shell sf-sidebar-bg sf-floating-nav" aria-label="主导航">
      <div className="sf-sidebar-brand" data-tauri-drag-region>
        <div className="sf-sidebar-brand-mark" aria-hidden="true">学</div>
        <div className="sf-sidebar-brand-copy" data-tauri-drag-region>
          <strong data-tauri-drag-region>学序</strong><small data-tauri-drag-region>StudyFlow 2.0</small>
        </div>
        <button type="button" className="sf-sidebar-brand-toggle sf-sidebar-collapse-btn"
          title={sidebarCollapsed?"展开侧边栏":"收起侧边栏"}
          aria-label={sidebarCollapsed?"展开侧边栏":"收起侧边栏"}
          aria-expanded={!sidebarCollapsed} onClick={()=>setSidebarCollapsed(value=>!value)}>
          {sidebarCollapsed?<PanelLeftOpen size={16}/>:<PanelLeftClose size={16}/>}
        </button>
      </div>

      <nav className="sf-floating-nav__nav" aria-label="主导航">
        {renderItem(workspaceNavigation[0])}
        <section className="sf-sidebar-nav-section sf-platform-nav" aria-label="学习平台">
          <div className="sf-sidebar-section-label">学习平台</div>
          <div className="sf-platform-list" role="group" aria-label="学习平台入口">
            {platformNavigation.map(child=>renderItem(child))}
          </div>
        </section>

        {favoriteCourses.length>0&&<section className="sf-sidebar-nav-section sf-favorites-section" aria-label="收藏课程">
          <div className="sf-sidebar-section-label">收藏课程</div>
          <div className="sf-favorites-list">
            {favoriteCourses.map(course=><button type="button" key={course.id}
              className="sf-favorite-course" title={course.title} aria-label={"打开收藏课程 "+course.title}
              onClick={()=>onFavoriteCourseSelect?.(course.id)}>
              <Star size={14} aria-hidden="true"/><span className="nav-label">{course.title}</span>
            </button>)}
          </div>
        </section>}

        <section className="sf-sidebar-nav-section sf-tools-section" aria-label="工具与系统">
          <div className="sf-sidebar-section-label">工具与系统</div>
          {onOpenQuestionBank&&<button type="button"
            className={["nav","sf-nav-btn",page==="questionbank"?"active":""] .filter(Boolean).join(" ")}
            title="题库中心" aria-label="题库中心" aria-current={page==="questionbank"?"page":undefined}
            onClick={onOpenQuestionBank}><Database size={16}/><span className="nav-label sf-nav-label">题库中心</span></button>}
          <button type="button" className={["nav","sf-nav-btn",page==="engine"?"active":""] .filter(Boolean).join(" ")}
            title="运行与诊断" aria-label="运行与诊断" aria-current={page==="engine"?"page":undefined}
            onClick={()=>onNavigate("engine")}><Activity size={16}/><span className="nav-label sf-nav-label">运行与诊断</span></button>
          <button type="button" className={["nav","sf-nav-btn","sf-settings-button",page==="settings"?"active is-active":""] .filter(Boolean).join(" ")}
            title="系统设置" aria-label="系统设置" aria-current={page==="settings"?"page":undefined}
            onClick={onOpenSettings}><Settings size={16}/><span className="nav-label sf-nav-label">系统设置</span></button>
        </section>
      </nav>

      <div className="sf-sidebar-footer">
        {onOpenUpdates&&<button type="button" className="sf-sidebar-update-card"
          title="打开版本与更新" aria-label="版本与更新" onClick={onOpenUpdates}>
          <span className="sf-sidebar-update-icon"><RefreshCw size={15}/></span>
          <span className="sf-sidebar-update-copy">
            <strong>版本与更新</strong>{showPlatformMeta&&<small>检查更新与查看发布记录</small>}
          </span>
        </button>}
        <button type="button" className={"sf-engine-status-card is-"+engineStatus}
          title="查看真实运行任务与诊断" aria-label={"运行与诊断："+(
            engineStatus==="ready"?"本地引擎正常":engineStatus==="unavailable"?"执行器状态异常":
            engineStatus==="desktop-only"?"Windows 桌面端可用":"正在核验本地引擎")}
          onClick={()=>onNavigate("engine")}>
          <span className="sf-engine-status-head">
            <span className={"sf-engine-status-dot is-"+engineStatus} aria-hidden="true"/>
            <strong>{engineStatus==="ready"?"本地引擎正常":engineStatus==="unavailable"?"执行器状态异常":
              engineStatus==="desktop-only"?"桌面端可用":"正在核验本地引擎"}</strong>
            <span className="sf-engine-status-count">{engineStatus==="desktop-only"?"—":runningTaskCount===null?"待核验":runningTaskCount+" 项"}</span>
          </span>
          {showPlatformMeta&&engineDetail&&<small>{engineDetail}</small>}
        </button>
      </div>
    </aside>

    <header className="sf-header sf-workspace-header" data-tauri-drag-region>
      <div className="sf-topbar-context" data-tauri-drag-region>
        <h1 className="sf-topbar-title" data-tauri-drag-region>{headerTitle??titles[page]}</h1>
        {isPlatformPage&&currentPlatform&&currentPlatformStatus==="connected"&&<span className="sf-topbar-status sf-connection-confirmed">
          {currentPlatformStatus==="connected"?"已连接":currentPlatformStatus==="error"?"连接异常":currentPlatformStatus==="connecting"?"连接中":"未连接"}
        </span>}
        {(!isPlatformPage||currentPlatformStatus==="connected")&&(runningTaskCount===null||runningTaskCount>0)&&<span className="sf-live-pill" role="status" data-state={runningTaskCount===null?"pending":"active"}
          title={runningTaskCount===null?"本地执行器状态待核验，不推断为正在运行":runningVideoCount===null?"执行器任务数已核验，视频槽位快照尚未完整":"其中视频运行 "+runningVideoCount+" 项"}>
          <span className={"sf-live-pill-dot"+(runningTaskCount!==null&&runningTaskCount>0?" is-active":"")} aria-hidden="true"/>
          <button className="sf-live-pill-text" type="button" title={runningTaskCount===null?"返回学习总览":"查看正在运行的任务"}
            aria-label={liveTaskAriaLabel} onClick={()=>onNavigate(runningTaskCount===null?"home":"tasks")}>{liveTaskStatus}</button>
        </span>}
      </div>
      <div className="sf-header-actions sf-window-titlebar-actions">
        <button className="sf-cmd-trigger" type="button" title="快捷指令与搜索 (Ctrl+K)"
          aria-label="打开快捷指令面板" onClick={()=>setCommandOpen(true)}>
          <Search size={14}/><span>聚焦搜索课程或命令…</span><kbd>Ctrl K</kbd>
        </button>
        <button className="theme-button sf-toolbar-icon" type="button" aria-label={dark?"切换浅色主题":"切换深色主题"}
          onClick={onThemeToggle}>{dark?<Moon size={16}/>:<Sun size={16}/>}</button>
        <NotificationCenter open={noticeOpen} events={activity} notice={notice}
          onToggle={()=>setNoticeOpen(value=>!value)} onClose={()=>setNoticeOpen(false)}
          onDismissNotice={onDismissNotice}
          onOpenLogs={()=>{setNoticeOpen(false);if(onOpenEngineLogs)onOpenEngineLogs();else onNavigate("engine");}}/>
        <button className="theme-button sf-toolbar-icon" type="button" title={refreshing?"正在检测平台连接":"检测平台连接"}
          aria-label={refreshing?"正在检测平台连接":"检测平台连接"} aria-busy={refreshing} disabled={!desktop||refreshBusy} onClick={onRefresh}>
          <RefreshCw size={16}/>
        </button>
        <span className="sf-window-control-separator" aria-hidden="true"/>
        <button className="sf-window-control" type="button" disabled={!desktop}
          title="最小化" aria-label="最小化窗口"
          onClick={()=>{if(desktop)void getCurrentWindow().minimize();}}><Minus size={15}/></button>
        <button className="sf-window-control" type="button" disabled={!desktop}
          title="最大化或还原" aria-label="最大化或还原窗口"
          onClick={()=>{if(desktop)void getCurrentWindow().toggleMaximize();}}><Maximize2 size={14}/></button>
        <button className="sf-window-control sf-window-close" type="button" disabled={!desktop}
          title="收起到系统托盘（后台继续运行；从托盘选择完全退出）" aria-label="关闭窗口（收起到系统托盘）"
          onClick={()=>{if(desktop)void getCurrentWindow().close();}}><X size={16}/></button>
      </div>
    </header>

    <main className="main" id="main-content">
      <div className="sf-page-heading sf-sr-only"><h1>{headerTitle??titles[page]}</h1></div>
      {!isPlatformPage&&<NoticeBanner message={notice} onDismiss={onDismissNotice}/>}
      <PageSurface page={page}>{children}</PageSurface>
    </main>
    <CommandPalette open={commandOpen} items={commands} onClose={()=>setCommandOpen(false)}/>
  </div>;
}
