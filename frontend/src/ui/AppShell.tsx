import type {ConnectionStatus} from "../types";
import type {PlatformProgressOverview} from "../presentation";
import {useEffect,useState,type ReactNode,type Dispatch,type SetStateAction} from "react";
import {
  Activity,Bell,BookOpen,ChevronDown,History,LayoutDashboard,Layers3,ListChecks,
  Maximize2,Minus,Moon,PanelLeftClose,PanelLeftOpen,RefreshCw,Search,Settings,Star,Sun,X
} from "lucide-react";
import type {LucideIcon} from "lucide-react";
import {getCurrentWindow} from "@tauri-apps/api/window";
import {NoticeBanner} from "./NoticeBanner";
import {CommandPalette,type CommandEntry} from "./CommandPalette";
import {PageSurface} from "./PageSurface";
import "./foundation.css";
import "./command-palette.css";

export type Page="home"|"tasks"|"platforms"|"platform-zhidao"|
  "platform-yuketang"|"platform-xuexitong"|"platform-ucampus"|"records"|"logs"|"questionbank"|"settings"|"platform-settings";
const workspaceNavigation:{id:Page;label:string;icon:LucideIcon}[]=[
  {id:"home",label:"总览与并发",icon:LayoutDashboard},
  {id:"tasks",label:"学习任务",icon:ListChecks},
  {id:"platforms",label:"全部平台",icon:Layers3},
  {id:"records",label:"学习记录",icon:History},
  {id:"logs",label:"日志中心",icon:Activity}
];
const platformNavigation:{id:Page;label:string;icon:LucideIcon}[]=[
  {id:"platform-xuexitong",label:"学习通",icon:BookOpen},
  {id:"platform-zhidao",label:"知到",icon:BookOpen},
  {id:"platform-yuketang",label:"雨课堂",icon:BookOpen},
  {id:"platform-ucampus",label:"U校园",icon:BookOpen}
];
const diagnosticNavigation:{id:Page;label:string;icon:LucideIcon}[]=[
  {id:"tasks",label:"学习任务",icon:ListChecks},
  {id:"records",label:"学习记录",icon:History},
  {id:"logs",label:"日志中心",icon:Activity}
];
const titles:Record<Page,string>={
  home:"总览与并发",tasks:"学习任务",platforms:"全部平台",
  "platform-zhidao":"知到","platform-yuketang":"雨课堂","platform-xuexitong":"学习通","platform-ucampus":"U校园",
  records:"学习记录",logs:"日志中心",questionbank:"题库中心",settings:"系统设置","platform-settings":"平台设置"
};

function readPlatformExpanded():boolean{
  try{return window.localStorage.getItem("studyflow.nav.platform-expanded")!=="false";}
  catch{return true;}
}
function readDiagnosticsExpanded():boolean{
  try{return window.localStorage.getItem("studyflow.nav.diagnostics-expanded")==="true";}
  catch{return false;}
}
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

interface Props {
  onOpenQuestionBank?:()=>void;
  favoriteCourses?:{id:string;title:string}[];
  onFavoriteCourseSelect?:(id:string)=>void;
  engineStatus?:"ready"|"checking"|"unavailable"|"desktop-only";
  engineDetail?:string;
  sidebarState?:[boolean,Dispatch<SetStateAction<boolean>>];
  page:Page;onNavigate:(next:Page)=>void;onOpenSettings:()=>void;dark:boolean;onThemeToggle:()=>void;
  onRefresh:()=>void;refreshBusy?:boolean;refreshing?:boolean;desktop:boolean;notice:string;onDismissNotice:()=>void;
  compact:boolean;children:ReactNode;
  headerTitle?:string;
  runningTaskCount?:number|null;
  currentPlatform?:string;
  currentCourseTitle?:string;
  courseProgress?:number|null;platformOverview?:PlatformProgressOverview|null;selectedCourseId?:string;
  courseOptions?:{id:string;title:string}[];onCourseSelect?:(id:string)=>void;
  metricLabel?:string;courseEvidence?:string;courseVerifiedAt?:string|null;currentPlatformStatus?:ConnectionStatus;
}
export function AppShell({
  page,onNavigate,onOpenSettings,onOpenQuestionBank,favoriteCourses=[],onFavoriteCourseSelect,
  engineStatus="checking",engineDetail="",sidebarState,dark,onThemeToggle,onRefresh,
  refreshBusy=false,refreshing=false,desktop,notice,onDismissNotice,compact,children,headerTitle,runningTaskCount=null,
  currentPlatform,currentCourseTitle,courseProgress,platformOverview,selectedCourseId="",courseOptions=[],
  onCourseSelect,metricLabel,courseEvidence,courseVerifiedAt,currentPlatformStatus
}:Props){
  const localSidebarState=useState(readSidebarCollapsed);
  const [sidebarCollapsed,setSidebarCollapsed]=sidebarState??localSidebarState;
  const [platformExpanded,setPlatformExpanded]=useState(readPlatformExpanded);
  const [diagnosticsExpanded,setDiagnosticsExpanded]=useState(readDiagnosticsExpanded);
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

  const commands:CommandEntry[]=[
    ...workspaceNavigation.concat(platformNavigation).map(item=>({id:item.id,category:"功能页面" as const,title:titles[item.id],description:"打开 "+item.label,onRun:()=>onNavigate(item.id)})),
    ...(onOpenQuestionBank?[{id:"questionbank",category:"功能页面" as const,title:"题库中心",description:"打开已有题库管理界面",onRun:onOpenQuestionBank}]:[]),
    {id:"settings",category:"功能页面",title:"应用设置",description:"打开系统设置页面",onRun:onOpenSettings},
    ...(onCourseSelect?courseOptions.map(course=>({id:"course:"+course.id,category:"课程直达" as const,title:course.title,description:currentPlatform??"当前平台",onRun:()=>onCourseSelect(course.id)})):[]),
    {id:"theme",category:"界面偏好",title:dark?"切换浅色主题":"切换深色主题",description:"改变应用外观",onRun:onThemeToggle}
  ];

  useEffect(()=>{
    try{window.localStorage.setItem("studyflow.nav.sidebar-collapsed",String(sidebarCollapsed));}
    catch{/* session remains usable */}
  },[sidebarCollapsed]);
  useEffect(()=>{
    try{window.localStorage.setItem("studyflow.nav.platform-expanded",String(platformExpanded));}
    catch{/* session remains usable */}
  },[platformExpanded]);
  useEffect(()=>{
    try{window.localStorage.setItem("studyflow.nav.diagnostics-expanded",String(diagnosticsExpanded));}
    catch{/* session remains usable */}
  },[diagnosticsExpanded]);
  useEffect(()=>{
    if(page==="platforms"||page.startsWith("platform-"))setPlatformExpanded(true);
    if(page==="tasks"||page==="records"||page==="logs")setDiagnosticsExpanded(true);
  },[page]);

  useEffect(()=>{
    const pageShortcuts:Record<string,Page>={
      "1":"home","2":"platform-xuexitong","3":"platform-zhidao","4":"platform-yuketang",
      "5":"platform-ucampus","6":"questionbank","7":"tasks","8":"settings"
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
        if(next.startsWith("platform-"))setPlatformExpanded(true);
        if(next==="questionbank"&&onOpenQuestionBank)onOpenQuestionBank();
        else if(next==="settings")onOpenSettings();
        else onNavigate(next);
      }
    }
    window.addEventListener?.("keydown",handleWorkspaceKeyboard);
    return()=>window.removeEventListener?.("keydown",handleWorkspaceKeyboard);
  },[commandOpen,onNavigate,onOpenQuestionBank,onOpenSettings,setSidebarCollapsed]);

  const platformActive=page==="platforms";
  const isPlatformPage=page.startsWith("platform-");
  const isPlatformCoursePage=page==="platform-zhidao"||page==="platform-yuketang"||page==="platform-xuexitong"||page==="platform-ucampus";
  const progressValue=currentCourseTitle?courseProgress:platformOverview?.percent;

  const renderItem=(item:{id:Page;label:string;icon:LucideIcon},nested=false)=>{
    const style=platformStyle[item.id];
    const active=page===item.id||(page==="platform-settings"&&Boolean(style)&&item.label===currentPlatform);
    return <button key={item.id} type="button" title={item.label} aria-label={item.label}
      aria-current={active?"page":undefined}
      className={["nav","sf-nav-btn",active?"active":"",nested?"sf-subnav-item":""].filter(Boolean).join(" ")}
      onClick={()=>onNavigate(item.id)}>
      {style?<span className="sf-v2-nav-app-badge" style={{background:style.bg,color:style.fg}} aria-hidden="true">{style.glyph}</span>:<item.icon size={16} aria-hidden="true"/>}
      <span className="nav-label sf-nav-label">{item.label}</span>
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
          <div className="sf-sidebar-section-heading">
            <button type="button" className={["sf-sidebar-group-link","nav",page==="platforms"?"active":""] .filter(Boolean).join(" ")}
              title="学习平台" aria-label="学习平台" aria-current={page==="platforms"?"page":undefined}
              onClick={()=>{setPlatformExpanded(true);onNavigate("platforms");}}>
              <span className="sf-sidebar-section-title-text">学习平台</span>
            </button>
            <button type="button" className="sf-nav-expand"
              aria-label={platformExpanded?"收起学习平台":"展开学习平台"} aria-expanded={platformExpanded}
              title={platformExpanded?"收起学习平台":"展开学习平台"}
              onClick={()=>setPlatformExpanded(value=>!value)}>
              <ChevronDown size={14} className={platformExpanded?"":"sf-chevron-closed"}/>
            </button>
          </div>
          {platformExpanded&&<div className="sf-platform-list" role="group" aria-label="学习平台入口">
            {platformNavigation.map(child=>renderItem(child,true))}
          </div>}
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
            onClick={onOpenQuestionBank}><BookOpen size={17}/><span className="nav-label sf-nav-label">题库中心</span></button>}
          <div className="sf-diagnostics-nav">
            <button type="button" className="sf-diagnostics-toggle"
              title="运行与诊断" aria-label="运行与诊断" aria-expanded={diagnosticsExpanded}
              onClick={()=>setDiagnosticsExpanded(value=>!value)}>
              <Activity size={17}/><span className="nav-label">运行与诊断</span>
              <ChevronDown size={14} className={diagnosticsExpanded?"":"sf-chevron-closed"}/>
            </button>
            {diagnosticsExpanded&&<div className="sf-subnav sf-diagnostics-subnav" role="group" aria-label="运行与诊断页面">
              {diagnosticNavigation.map(child=>renderItem(child,true))}
            </div>}
          </div>
          <button type="button" className={["nav","sf-nav-btn","sf-settings-button",page==="settings"?"active is-active":""] .filter(Boolean).join(" ")}
            title="系统设置" aria-label="系统设置" aria-current={page==="settings"?"page":undefined}
            onClick={onOpenSettings}><Settings size={17}/><span className="nav-label sf-nav-label">系统设置</span></button>
        </section>
      </nav>

      <div className="sf-sidebar-footer">
        <button type="button" className={"sf-engine-status-card is-"+engineStatus}
          title="查看真实运行任务与诊断" aria-label={"运行与诊断："+(
            engineStatus==="ready"?"本地引擎正常":engineStatus==="unavailable"?"执行器状态异常":
            engineStatus==="desktop-only"?"Windows 桌面端可用":"正在核验本地引擎")}
          onClick={()=>onNavigate("tasks")}>
          <span className="sf-engine-status-head">
            <span className={"sf-engine-status-dot is-"+engineStatus} aria-hidden="true"/>
            <strong>{engineStatus==="ready"?"本地引擎正常":engineStatus==="unavailable"?"执行器状态异常":
              engineStatus==="desktop-only"?"Windows 桌面端可用":"正在核验本地引擎"}</strong>
            <span className="sf-engine-status-count">{runningTaskCount===null?"待核验":runningTaskCount+" 项"}</span>
          </span>
          {engineDetail&&<small>{engineDetail}</small>}
        </button>
      </div>
    </aside>

    <header className="sf-header sf-workspace-header" data-tauri-drag-region>
      <div className="sf-topbar-context" data-tauri-drag-region>
        <h1 className="sf-topbar-title" data-tauri-drag-region>{headerTitle??titles[page]}</h1>
        {isPlatformPage&&currentPlatform&&<span className={"sf-topbar-status "+(currentPlatformStatus==="connected"?"sf-connection-confirmed":currentPlatformStatus==="error"?"sf-connection-error":"sf-connection-pending")}>
          {currentPlatformStatus==="connected"?"已连接":currentPlatformStatus==="error"?"连接异常":currentPlatformStatus==="connecting"?"连接中":"未连接"}
        </span>}
        <button type="button" className="sf-live-pill" onClick={()=>onNavigate("home")}
          title="已接入执行器的真实运行任务数；点击返回学习总览"
          aria-label={runningTaskCount===null?"正在运行：状态待核实，返回学习总览":"正在运行 "+runningTaskCount+" 个已接入任务，返回学习总览"}>
          <span className={"sf-live-pill-dot"+(runningTaskCount!==null&&runningTaskCount>0?" is-active":"")} aria-hidden="true"/>
          <span className="sf-live-pill-text" aria-live="polite">正在运行 {runningTaskCount===null?"—":runningTaskCount}<span className="sf-live-pill-unit">{runningTaskCount===null?"":" 个任务"}</span></span>
        </button>
      </div>
      <div className="sf-header-actions sf-window-titlebar-actions">
        <button className="sf-cmd-trigger" type="button" title="快捷指令与搜索 (Ctrl+K)"
          aria-label="打开快捷指令面板" onClick={()=>setCommandOpen(true)}>
          <Search size={14}/><span>聚焦搜索课程或命令…</span><kbd>Ctrl K</kbd>
        </button>
        <button className="theme-button sf-toolbar-icon" type="button" aria-label={dark?"切换浅色主题":"切换深色主题"}
          onClick={onThemeToggle}>{dark?<Moon size={16}/>:<Sun size={16}/>}</button>
        <div className="sf-topbar-notices" onBlur={event=>{if(!event.currentTarget.contains(event.relatedTarget))setNoticeOpen(false);}}
          onKeyDown={event=>{if(event.key==="Escape"){event.stopPropagation();setNoticeOpen(false);event.currentTarget.querySelector("button")?.focus();}}}>
          <button className="theme-button sf-toolbar-icon" type="button" title="当前通知" aria-label="当前通知" aria-expanded={noticeOpen}
            onClick={()=>setNoticeOpen(value=>!value)}>
            <Bell size={16}/>{notice&&<span className="sf-topbar-notice-dot" aria-hidden="true"/>}
          </button>
          {noticeOpen&&<section className="sf-topbar-notice-panel" aria-label="当前通知">
            <strong>当前通知</strong>
            <p>{notice||"暂无当前通知"}</p>
            <button type="button" className="sf-btn-ghost" onClick={()=>{setNoticeOpen(false);onNavigate("logs");}}>查看日志中心</button>
          </section>}
        </div>
        <button className="theme-button sf-toolbar-icon" type="button" title={refreshing?"正在检测平台连接":"检测平台连接"}
          aria-label={refreshing?"正在检测平台连接":"检测平台连接"} aria-busy={refreshing} disabled={!desktop||refreshBusy} onClick={onRefresh}>
          <RefreshCw size={16}/>
        </button>
        <button className="sf-topbar-task-action" type="button" title="查看真实运行任务" aria-label="查看运行任务" onClick={()=>onNavigate("tasks")}>
          <ListChecks size={15}/><span>运行任务{runningTaskCount===null?"":" ("+runningTaskCount+")"}</span>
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
      {isPlatformCoursePage&&(Boolean(currentCourseTitle)||courseOptions.length>0)&&<section className="sf-context-progress-strip" aria-label={currentCourseTitle?"当前课程进度":"平台进度概览"}>
        <div className="sf-workspace-progress-layout">
          <div className="sf-workspace-progress-summary">
            <div className="sf-workspace-progress-head">
              <div className="sf-workspace-progress-course">
                <small>{currentCourseTitle?metricLabel??"当前课程进度":platformOverview?.label??"平台课程进度概览"}</small>
                <strong title={currentCourseTitle??currentPlatform??""}>{currentCourseTitle??"全部课程"}</strong>
              </div>
              <strong className="sf-workspace-progress-value">{progressValue==null?"—":progressValue.toFixed(1)+"%"}</strong>
            </div>
            {progressValue!=null&&<div className="sf-workspace-progress-track sf-v2-track" role="progressbar"
              aria-label={currentCourseTitle?metricLabel??"当前课程进度":platformOverview?.label??"平台课程进度"}
              aria-valuemin={0} aria-valuemax={100} aria-valuenow={progressValue}>
              <span className={"sf-v2-track-confirmed"+(progressValue>=100?" is-done":"")} style={{width:progressValue+"%"}}/>
            </div>}
            <div className="sf-header-evidence">
              <span>{currentCourseTitle?courseEvidence??"待核验":platformOverview?.detail??"暂无课程进度数据"}</span>
              {currentCourseTitle&&<time>{courseVerifiedAt&&Number.isFinite(Date.parse(courseVerifiedAt))
                ?new Date(courseVerifiedAt).toLocaleString():"暂无核验时间"}</time>}
            </div>
          </div>
          <label className="sf-header-course-picker">选择课程
            <select aria-label="选择课程或全部课程" value={selectedCourseId}
              disabled={!courseOptions.length} onChange={event=>onCourseSelect?.(event.target.value)}>
              <option value="">{courseOptions.length?"全部课程":"请先同步课程"}</option>
              {courseOptions.map(course=><option key={course.id} value={course.id}>{course.title}</option>)}
            </select>
          </label>
        </div>
      </section>}
      <div className="sf-page-heading sf-sr-only"><h1>{headerTitle??titles[page]}</h1></div>
      <NoticeBanner message={notice} onDismiss={onDismissNotice}/>
      <PageSurface page={page}>{children}</PageSurface>
    </main>
    <CommandPalette open={commandOpen} items={commands} onClose={()=>setCommandOpen(false)}/>
  </div>;
}
