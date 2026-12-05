import type {ConnectionStatus} from "../types";
import type {PlatformProgressOverview} from "../presentation";
import {useEffect,useState,type ReactNode,type Dispatch,type SetStateAction} from "react";
import {
  Activity,BookOpen,History,PanelLeftClose,PanelLeftOpen,
  LayoutDashboard,Layers3,ListChecks,Moon,Minus,Maximize2,X,
  RefreshCw,Settings,Sun
} from "lucide-react";
import type {LucideIcon} from "lucide-react";
import {getCurrentWindow} from "@tauri-apps/api/window";
import {NoticeBanner} from "./NoticeBanner";
import {CommandPalette,type CommandEntry} from "./CommandPalette";
import {Search} from "lucide-react";
import {PageSurface} from "./PageSurface";
import "./foundation.css";
import "./desktop-2.0.30.css";
import "./command-palette.css";

export type Page="home"|"tasks"|"platforms"|"platform-zhidao"|
  "platform-yuketang"|"platform-xuexitong"|"platform-ucampus"|"records"|"logs"|"questionbank"|"settings"|"platform-settings";
const workspaceNavigation:{id:Page;label:string;icon:LucideIcon}[]=[
  {id:"home",label:"学习总览",icon:LayoutDashboard},
  {id:"tasks",label:"学习任务",icon:ListChecks},
  {id:"platforms",label:"全部平台",icon:Layers3},
  {id:"records",label:"学习记录",icon:History},
  {id:"logs",label:"日志中心",icon:Activity}
];
const platformNavigation:{id:Page;label:string;icon:LucideIcon}[]=[
  {id:"platform-zhidao",label:"知到",icon:BookOpen},
  {id:"platform-yuketang",label:"雨课堂",icon:BookOpen},
  {id:"platform-xuexitong",label:"学习通",icon:BookOpen},
  {id:"platform-ucampus",label:"U校园",icon:BookOpen}
];
const titles:Record<Page,string>={
  home:"学习总览",tasks:"学习任务",platforms:"全部平台",
  "platform-zhidao":"知到","platform-yuketang":"雨课堂","platform-xuexitong":"学习通","platform-ucampus":"U校园",
  records:"学习记录",logs:"日志中心",questionbank:"题库中心",settings:"系统设置","platform-settings":"平台设置"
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

interface Props {
  onOpenQuestionBank?:()=>void;
  sidebarState?:[boolean,Dispatch<SetStateAction<boolean>>];
  page:Page;onNavigate:(next:Page)=>void;onOpenSettings:()=>void;dark:boolean;onThemeToggle:()=>void;
  onRefresh:()=>void;refreshBusy?:boolean;refreshing?:boolean;desktop:boolean;notice:string;onDismissNotice:()=>void;
  compact:boolean;children:ReactNode;
  headerTitle?:string;
  currentPlatform?:string;
  currentCourseTitle?:string;
  courseProgress?:number|null;platformOverview?:PlatformProgressOverview|null;selectedCourseId?:string;
  courseOptions?:{id:string;title:string}[];onCourseSelect?:(id:string)=>void;
  metricLabel?:string;courseEvidence?:string;courseVerifiedAt?:string|null;currentPlatformStatus?:ConnectionStatus;
}
export function AppShell({
  page,onNavigate,onOpenSettings,onOpenQuestionBank,sidebarState,dark,onThemeToggle,onRefresh,refreshBusy=false,refreshing=false,desktop,notice,onDismissNotice,compact,children,headerTitle,currentPlatform,currentCourseTitle,courseProgress,platformOverview,selectedCourseId="",courseOptions=[],onCourseSelect,metricLabel,courseEvidence,courseVerifiedAt,currentPlatformStatus
}:Props){
  const localSidebarState=useState(readSidebarCollapsed);
  const [sidebarCollapsed,setSidebarCollapsed]=sidebarState??localSidebarState;
  const [commandOpen,setCommandOpen]=useState(false);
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
    {id:"settings",category:"功能页面",title:"应用设置",description:"打开设置",onRun:onOpenSettings},
    ...(onCourseSelect?courseOptions.map(course=>({id:"course:"+course.id,category:"课程直达" as const,title:course.title,description:currentPlatform??"当前平台",onRun:()=>onCourseSelect(course.id)})):[]),
    {id:"theme",category:"界面偏好",title:dark?"切换浅色主题":"切换深色主题",description:"改变应用外观",onRun:onThemeToggle}
  ];

  useEffect(()=>{
    try{window.localStorage.setItem("studyflow.nav.sidebar-collapsed",String(sidebarCollapsed));}
    catch{/* session remains usable */}
  },[sidebarCollapsed]);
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
        if(next==="questionbank"&&onOpenQuestionBank)onOpenQuestionBank();
        else if(next==="settings")onOpenSettings();
        else onNavigate(next);
      }
    }
    window.addEventListener?.("keydown",handleWorkspaceKeyboard);
    return()=>window.removeEventListener?.("keydown",handleWorkspaceKeyboard);
  },[commandOpen,onNavigate,onOpenQuestionBank,onOpenSettings,setSidebarCollapsed]);
  // Reuse the prototype's flat, grouped navigation and platform badges.
  // Existing page IDs and navigation callbacks remain the integration contract.
  const renderItem=(item:{id:Page;label:string;icon:LucideIcon})=>{
    const style=platformStyle[item.id];
    const active=page===item.id||(page==="platform-settings"&&Boolean(style)&&item.label===currentPlatform);
    return <button key={item.id} type="button" title={item.label} aria-label={item.label}
      aria-current={active?"page":undefined}
      className={["sf-nav-btn",active?"is-active":""].filter(Boolean).join(" ")}
      onClick={()=>onNavigate(item.id)}>
      {style?<span className="sf-app-badge" style={{background:style.bg,color:style.fg}} aria-hidden="true">{style.glyph}</span>:<item.icon size={16} aria-hidden="true"/>}
      <span className="sf-nav-label">{item.label}</span>
    </button>;
  };

  return <div className={["app","sf-shell","sf-desktop-2030",dark?"dark":"",compact?"sf-compact":"",sidebarCollapsed?"sf-sidebar-collapsed":""].filter(Boolean).join(" ")}>
    <div className="sf-window-titlebar" data-tauri-drag-region aria-label="窗口标题栏">
      <div className="sf-window-titlebar-brand" data-tauri-drag-region>
        <Layers3 size={15} aria-hidden="true"/>
        <span data-tauri-drag-region>学序 · StudyFlow</span>
      </div>
      <div className="sf-window-titlebar-actions">
        <button className={"sf-window-control sf-settings-button"+(page==="settings"?" is-active":"")} type="button"
          title="系统设置" aria-label="系统设置" aria-current={page==="settings"?"page":undefined}
          onClick={onOpenSettings}><Settings size={15}/></button>
        <span className="sf-window-control-separator" aria-hidden="true"/>
        <button className="sf-window-control" type="button" disabled={!desktop}
          title="最小化" aria-label="最小化窗口"
          onClick={()=>{if(desktop)void getCurrentWindow().minimize();}}><Minus size={15}/></button>
        <button className="sf-window-control" type="button" disabled={!desktop}
          title="最大化或还原" aria-label="最大化或还原窗口"
          onClick={()=>{if(desktop)void getCurrentWindow().toggleMaximize();}}><Maximize2 size={14}/></button>
        <button className="sf-window-control sf-window-close" type="button" disabled={!desktop}
          title="收起到系统托盘（后台继续运行；从托盘选择完全退出）" aria-label="关闭窗口（收起到系统托盘）"
          onClick={()=>{if(desktop)void getCurrentWindow().close();}}><X size={17}/></button>
      </div>
    </div>
    <header className="sf-header sf-workspace-header sf-topbar-bg">
      <div className="sf-workspace-platform" aria-label="当前学习平台">
        <span className="sf-workspace-platform-icon" aria-hidden="true"><Layers3 size={21}/></span>
        <div className="sf-workspace-platform-copy">
          <small>{currentPlatform?"当前学习平台":"工作区"}</small>
          <strong>{currentPlatform??"学序工作区"}</strong>
          {currentPlatform&&<small className={currentPlatformStatus==="connected"?"sf-connection-confirmed":"sf-connection-pending"}>{currentPlatformStatus==="connected"?"已连接":currentPlatformStatus==="error"?"连接异常":currentPlatformStatus==="connecting"?"连接中":"未连接"}</small>}
        </div>
      </div>
      <div className="sf-workspace-progress" aria-label={currentCourseTitle?"当前课程进度":"平台进度概览"}>
        {(page==="platform-zhidao"||page==="platform-yuketang"||page==="platform-xuexitong"||page==="platform-ucampus")?<div className="sf-workspace-progress-layout">
          <div className="sf-workspace-progress-summary">
            <div className="sf-workspace-progress-head">
              <div className="sf-workspace-progress-course">
                <small>{currentCourseTitle?metricLabel??"当前课程进度":platformOverview?.label??"平台课程进度概览"}</small>
                <strong title={currentCourseTitle??currentPlatform??""}>{currentCourseTitle??"全部课程"}</strong>
              </div>
              <strong className="sf-workspace-progress-value">
                {(currentCourseTitle?courseProgress:platformOverview?.percent)==null
                  ?"—":(currentCourseTitle?courseProgress!:platformOverview!.percent!).toFixed(1)+"%"}
              </strong>
            </div>
            {(currentCourseTitle?courseProgress:platformOverview?.percent)!=null&&
              <div className="sf-workspace-progress-track" role="progressbar"
                aria-label={currentCourseTitle?metricLabel??"当前课程进度":platformOverview?.label??"平台课程进度"}
                aria-valuemin={0} aria-valuemax={100}
                aria-valuenow={(currentCourseTitle?courseProgress:platformOverview?.percent)??0}>
                <span style={{width:((currentCourseTitle?courseProgress:platformOverview?.percent)??0)+"%"}}/>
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
        </div>:<div className="sf-workspace-empty-progress">
          <div><small>当前页面</small><strong>{titles[page]}</strong></div>
        </div>}
      </div>
      <div className="sf-header-actions">
        <button type="button" className="theme-button" aria-label="打开快捷指令面板" title="快捷指令 Ctrl+K" onClick={()=>setCommandOpen(true)}><Search size={17}/></button>
        <span className="sf-mode">
          {desktop?"Windows 桌面":"浏览器预览"}
        </span>
        <button className="theme-button" type="button" title={refreshing?"正在检测平台连接":"检测平台连接"}
          aria-label={refreshing?"正在检测平台连接":"检测平台连接"} aria-busy={refreshing} disabled={!desktop||refreshBusy} onClick={onRefresh}>
          <RefreshCw size={17}/>
        </button>
        <button className="theme-button" type="button"
          aria-label={dark?"切换浅色主题":"切换深色主题"}
          onClick={onThemeToggle}>{dark?<Sun size={18}/>:<Moon size={18}/>}</button>
      </div>
    </header>
    <aside className="sf-sidebar-shell sf-sidebar-bg" aria-label="主导航">
      <div className="sf-sidebar-brand">
        <button className="sf-sidebar-mark" type="button" title={sidebarCollapsed?"展开侧边栏 ([)":"收起侧边栏 ([)"} aria-label={sidebarCollapsed?"展开侧边栏":"收起侧边栏"} aria-expanded={!sidebarCollapsed} onClick={()=>setSidebarCollapsed(v=>!v)}>学</button>
        <div className="sf-sidebar-brand-copy"><strong>学序</strong><small>StudyFlow</small></div>
        <button type="button" className="sf-toolbar-icon sf-sidebar-toggle" aria-label={sidebarCollapsed?"展开侧边栏":"收起侧边栏"} title="折叠侧边栏 ([)" onClick={()=>setSidebarCollapsed(v=>!v)}>
          {sidebarCollapsed?<PanelLeftOpen size={16}/>:<PanelLeftClose size={16}/>}
        </button>
      </div>
      <nav className="sf-sidebar-group" aria-label="主导航">
        {renderItem(workspaceNavigation[0])}
      </nav>
      <nav className="sf-sidebar-group" aria-label="学习平台">
        <div className="sf-sidebar-caption">学习平台</div>
        {renderItem(workspaceNavigation[2])}
        {[platformNavigation[2],platformNavigation[0],platformNavigation[1],platformNavigation[3]].map(renderItem)}
      </nav>
      <nav className="sf-sidebar-group" aria-label="工具与系统">
        <div className="sf-sidebar-caption">工具与系统</div>
        {renderItem(workspaceNavigation[1])}
        {onOpenQuestionBank&&<button type="button" className={"sf-nav-btn"+(page==="questionbank"?" is-active":"")} title="题库中心" aria-label="题库中心" aria-current={page==="questionbank"?"page":undefined} onClick={onOpenQuestionBank}><BookOpen size={16}/><span className="sf-nav-label">题库中心</span></button>}
        {workspaceNavigation.slice(3).map(renderItem)}
        <button type="button" className={"sf-nav-btn"+(page==="settings"?" is-active":"")} title="系统设置" aria-label="系统设置" aria-current={page==="settings"?"page":undefined} onClick={onOpenSettings}>
          <Settings size={16}/><span className="sf-nav-label">系统设置</span>
        </button>
      </nav>
    </aside>
    <main className="main" id="main-content">
      <div className="sf-page-heading sf-sr-only"><h1>{headerTitle??titles[page]}</h1></div>
      <NoticeBanner message={notice} onDismiss={onDismissNotice}/>
      <PageSurface page={page}>{children}</PageSurface>
    </main>
    <CommandPalette open={commandOpen} items={commands} onClose={()=>setCommandOpen(false)}/>
  </div>;
}
