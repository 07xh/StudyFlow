import type {ConnectionStatus} from "../types";
import type {PlatformProgressOverview} from "../presentation";
import {useEffect,useRef,useState,type ReactNode} from "react";
import {
  Activity,BookOpen,History,
  LayoutDashboard,Layers3,ListChecks,Moon,Minus,Maximize2,X,Menu,PanelLeftClose,
  RefreshCw,Search,Settings,Sun
} from "lucide-react";
import type {LucideIcon} from "lucide-react";
import {getCurrentWindow} from "@tauri-apps/api/window";
import {NoticeBanner} from "./NoticeBanner";
import {PageSurface} from "./PageSurface";
import {CommandPalette,type CommandEntry} from "./CommandPalette";
import "./foundation.css";
import "./prototype-shell.css";

export type Page="home"|"tasks"|"platforms"|"platform-zhidao"|
  "platform-yuketang"|"platform-xuexitong"|"platform-ucampus"|"records"|"logs";
const workspaceNavigation:{id:Page;label:string;icon:LucideIcon}[]=[
  {id:"home",label:"总览与并发",icon:LayoutDashboard},
  {id:"tasks",label:"学习任务",icon:ListChecks},
  {id:"platforms",label:"学习平台",icon:Layers3},
  {id:"records",label:"学习记录",icon:History},
  {id:"logs",label:"日志中心",icon:Activity}
];
const platformNavigation:{id:Page;label:string;icon:LucideIcon}[]=[
  {id:"platform-xuexitong",label:"学习通",icon:BookOpen},
  {id:"platform-zhidao",label:"知到",icon:BookOpen},
  {id:"platform-yuketang",label:"雨课堂",icon:BookOpen},
  {id:"platform-ucampus",label:"U校园",icon:BookOpen}
];
const platformMarks:Partial<Record<Page,{label:string;background:string}>>={
  "platform-xuexitong":{label:"学",background:"#007AFF"},
  "platform-zhidao":{label:"知",background:"#34C759"},
  "platform-yuketang":{label:"雨",background:"#5856D6"},
  "platform-ucampus":{label:"U",background:"#8E8E93"}
};
const titles:Record<Page,string>={
  home:"总览与并发",tasks:"学习任务",platforms:"学习平台",
  "platform-zhidao":"知到","platform-yuketang":"雨课堂","platform-xuexitong":"学习通","platform-ucampus":"U校园",
  records:"学习记录",logs:"日志中心"
};

function readSidebarCollapsed():boolean{
  try{return window.localStorage.getItem("studyflow.prototype.sidebar-collapsed")==="true";}
  catch{return false;}
}

interface Props {
  page:Page;onNavigate:(next:Page)=>void;settingsOpen:boolean;onOpenSettings:()=>void;dark:boolean;onThemeToggle:()=>void;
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
  page,onNavigate,settingsOpen,onOpenSettings,dark,onThemeToggle,onRefresh,refreshBusy=false,refreshing=false,desktop,notice,onDismissNotice,compact,children,headerTitle,currentPlatform,currentCourseTitle,courseProgress,platformOverview,selectedCourseId="",courseOptions=[],onCourseSelect,metricLabel,courseEvidence,courseVerifiedAt,currentPlatformStatus
}:Props){
  const [collapsed,setCollapsed]=useState(readSidebarCollapsed);
  const [mobileOpen,setMobileOpen]=useState(false);
  const mobileMenuRef=useRef<HTMLButtonElement>(null);
  const closeMobile=()=>{setMobileOpen(false);mobileMenuRef.current?.focus();};
  const [commandPaletteOpen,setCommandPaletteOpen]=useState(false);

  useEffect(()=>{
    try{window.localStorage.setItem("studyflow.prototype.sidebar-collapsed",String(collapsed));}
    catch{/* Keep current session preference. */}
  },[collapsed]);
  useEffect(()=>{
    const handleShortcut=(event:KeyboardEvent)=>{
      if((event.ctrlKey||event.metaKey)&&event.key.toLowerCase()==="k"&&!event.isComposing){
        event.preventDefault();setCommandPaletteOpen(true);
      }
      if(event.key==="Escape"&&mobileOpen)closeMobile();
    };
    window.addEventListener("keydown",handleShortcut);
    return ()=>window.removeEventListener("keydown",handleShortcut);
  },[mobileOpen]);
  const navigate=(next:Page)=>{if(mobileOpen)closeMobile();onNavigate(next);};
  const renderItem=(item:{id:Page;label:string;icon:LucideIcon})=>
    <button key={item.id} type="button" title={item.label} aria-label={item.label}
      aria-current={page===item.id?"page":undefined}
      className={"sf-nav-btn w-full flex items-center py-2 text-[14px] "+
        (collapsed?"justify-center px-0":"justify-between px-2.5")+(page===item.id?" is-active":"")}
      onClick={()=>navigate(item.id)}>
      <span className="flex items-center gap-2.5 min-w-0">
        {platformMarks[item.id]
          ?<span className="sf-app-badge" style={{background:platformMarks[item.id]!.background,color:"#fff"}} aria-hidden="true">{platformMarks[item.id]!.label}</span>
          :<item.icon size={16} className="flex-shrink-0"/>}
        {!collapsed&&<span className="truncate">{item.label}</span>}
      </span>
    </button>;
  const commandItems:CommandEntry[]=[
    {id:"page-home",category:"功能页面",title:"总览与并发",description:"查看课程与平台概览",onRun:()=>onNavigate("home")},
    {id:"page-tasks",category:"功能页面",title:"学习任务",description:"查看当前运行与排队任务",onRun:()=>onNavigate("tasks")},
    {id:"page-platforms",category:"功能页面",title:"学习平台",description:"管理四个平台的连接与课程",onRun:()=>onNavigate("platforms")},
    {id:"page-zhidao",category:"功能页面",title:"知到",description:"打开知到课程工作区",onRun:()=>onNavigate("platform-zhidao")},
    {id:"page-yuketang",category:"功能页面",title:"雨课堂",description:"打开雨课堂课程工作区",onRun:()=>onNavigate("platform-yuketang")},
    {id:"page-xuexitong",category:"功能页面",title:"学习通",description:"打开学习通课程工作区",onRun:()=>onNavigate("platform-xuexitong")},
    {id:"page-ucampus",category:"功能页面",title:"U校园",description:"打开 U 校园只读工作区",onRun:()=>onNavigate("platform-ucampus")},
    {id:"page-records",category:"功能页面",title:"学习记录",description:"查看执行与核验记录",onRun:()=>onNavigate("records")},
    {id:"page-logs",category:"功能页面",title:"日志中心",description:"查看本机操作日志",onRun:()=>onNavigate("logs")},
    ...courseOptions.map(course=>({
      id:"course-"+course.id,category:"课程直达" as const,title:course.title,
      description:"打开当前平台课程详情",onRun:()=>onCourseSelect?.(course.id)
    })),
    {id:"settings",category:"界面偏好",title:"打开设置",description:"外观、题库、更新与关于",onRun:onOpenSettings},
    {id:"refresh",category:"批量操作",title:"检测平台连接",description:"重新读取各平台真实登录状态",onRun:onRefresh}
  ];
  const progress=currentCourseTitle?courseProgress:platformOverview?.percent;
  return <div data-theme={dark?"dark":"light"} className={["app","sf-shell","sf-prototype-root",dark?"dark":"",compact?"sf-compact":""].filter(Boolean).join(" ")}>
    {desktop&&<div className="sf-prototype-nativebar" data-tauri-drag-region aria-label="窗口标题栏">
      <span data-tauri-drag-region style={{marginRight:"auto",paddingLeft:8,color:"var(--sf-ink-3)",fontSize:12}}>学序 · StudyFlow</span>
      <button type="button" title="最小化" aria-label="最小化窗口" onClick={()=>void getCurrentWindow().minimize()}><Minus size={15}/></button>
      <button type="button" title="最大化或还原" aria-label="最大化或还原窗口" onClick={()=>void getCurrentWindow().toggleMaximize()}><Maximize2 size={14}/></button>
      <button type="button" title="收起到系统托盘" aria-label="关闭窗口（收起到系统托盘）" onClick={()=>void getCurrentWindow().close()}><X size={17}/></button>
    </div>}
    <div id="app-shell" className="min-h-screen flex flex-col lg:flex-row">
      <header className="sf-prototype-chrome lg:hidden flex items-center justify-between px-4 py-3 sf-sidebar-bg border-b sf-divider">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-[9px] bg-[#007AFF] flex items-center justify-center text-white font-bold text-sm">学</div>
          <span className="font-semibold text-[15px] tracking-tight sf-ink">学序 StudyFlow</span>
        </div>
        <div className="flex items-center gap-1.5">
          <button type="button" className="p-2 rounded-lg sf-ink-2 hover:bg-slate-500/10" aria-label="快捷搜索" onClick={()=>setCommandPaletteOpen(true)}><Search size={20}/></button>
          <button type="button" className="p-2 rounded-lg sf-ink-2 hover:bg-slate-500/10" ref={mobileMenuRef} aria-label="打开菜单" aria-expanded={mobileOpen} onClick={()=>setMobileOpen(true)}><Menu size={20}/></button>
        </div>
      </header>
      {mobileOpen&&<button type="button" className="sf-prototype-mobile-backdrop" aria-label="关闭菜单背景" onClick={closeMobile}/>}
      <aside id="sidebar" className={"sf-prototype-chrome sf-sidebar-shell sf-sidebar-bg border-r sf-divider flex flex-col justify-between p-3"+(collapsed?" is-collapsed":"")+(mobileOpen?" is-mobile-open":"")}>
        <div id="sidebar-top-content" className="space-y-4">
          <div className={"flex items-center pt-0.5 "+(collapsed?"justify-center":"justify-between px-1.5")}>
            {collapsed?<button type="button" title="展开侧边栏" aria-label="展开侧边栏" className="w-9 h-9 rounded-[10px] bg-[#007AFF] text-white flex items-center justify-center font-bold text-sm shadow-sm" onClick={()=>setCollapsed(false)}>学</button>
              :<>
                <div className="flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded-[9px] bg-[#007AFF] flex items-center justify-center text-white font-bold text-sm shadow-sm">学</div>
                  <div><div className="text-[15px] font-bold tracking-tight sf-ink leading-tight">学序</div><div className="text-[13px] sf-ink-3 leading-tight">StudyFlow 2.0</div></div>
                </div>
                <button type="button" aria-label="收起侧边栏" className="hidden lg:flex p-1.5 rounded-lg sf-ink-3" onClick={()=>setCollapsed(true)}><PanelLeftClose size={16}/></button>
                <button type="button" aria-label="关闭菜单" className="lg:hidden p-1.5 rounded-lg sf-ink-3" onClick={()=>setMobileOpen(false)}><X size={16}/></button>
              </>}
          </div>
          <nav className="space-y-0.5" aria-label="主导航">{workspaceNavigation.filter(item=>item.id==="home").map(renderItem)}</nav>
          <div>
            {collapsed?<div className="border-t sf-divider my-2"/>:<div className="px-2.5 mb-1.5 text-[13px] font-medium sf-ink-3">学习平台</div>}
            <nav className="space-y-1" aria-label="学习平台">
              {platformNavigation.map(renderItem)}
              {workspaceNavigation.filter(item=>item.id==="platforms").map(renderItem)}
            </nav>
          </div>
          <div>
            {collapsed?<div className="border-t sf-divider my-2"/>:<div className="px-2.5 mb-1.5 text-[13px] font-medium sf-ink-3">工具与系统</div>}
            <nav className="space-y-0.5" aria-label="工具与系统">
              {workspaceNavigation.filter(item=>item.id==="tasks"||item.id==="records"||item.id==="logs").map(renderItem)}
              <button type="button" title="系统设置" aria-label="应用设置" aria-haspopup="dialog" aria-expanded={settingsOpen}
                className={"sf-nav-btn w-full flex items-center py-2 text-[14px] "+(collapsed?"justify-center px-0":"px-2.5 gap-2.5")}
                onClick={()=>{if(mobileOpen)closeMobile();onOpenSettings();}}><Settings size={16}/>{!collapsed&&"系统设置"}</button>
            </nav>
          </div>
        </div>
        <div id="sidebar-bottom-content" className="mt-4">
          <button type="button" className={"sf-t1 w-full flex items-center "+(collapsed?"justify-center py-2":"justify-between px-3 py-2.5")} onClick={()=>navigate("logs")} title="查看本地运行与诊断">
            <Activity size={16}/>{!collapsed&&<span className="text-[13px] font-medium sf-ink">运行与诊断</span>}
          </button>
        </div>
      </aside>
      <main id="main-content" className="flex-1 min-w-0 flex flex-col pb-6">
        <header className="sf-prototype-chrome sf-prototype-topbar sf-topbar-bg px-4 sm:px-7 py-3 border-b sf-divider">
          <div className="max-w-[1320px] mx-auto flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <h1 id="page-title" className="sf-h1 truncate">{headerTitle??titles[page]}</h1>
              {currentPlatform&&<span className="sf-meta sf-prototype-meta">{currentPlatformStatus==="connected"?"已连接":currentPlatformStatus==="error"?"连接异常":currentPlatformStatus==="connecting"?"连接中":"未连接"}</span>}
            </div>
            <div className="flex items-center gap-2">
              <button type="button" className="hidden sm:flex items-center gap-2.5 px-3.5 py-1.5 rounded-full sf-btn-ghost text-[13px] min-w-[175px] justify-between" aria-label="打开快捷指令" aria-haspopup="dialog" onClick={()=>setCommandPaletteOpen(true)}>
                <span className="flex items-center gap-2"><Search size={14} className="opacity-60"/><span>聚焦搜索课程或命令…</span></span><kbd className="sf-kbd">Ctrl K</kbd>
              </button>
              <button type="button" className="sf-toolbar-icon w-8 h-8 flex items-center justify-center" aria-label={dark?"切换浅色主题":"切换深色主题"} onClick={onThemeToggle}>{dark?<Sun size={16}/>:<Moon size={16}/>}</button>
              <button type="button" className="sf-toolbar-icon w-8 h-8 flex items-center justify-center" aria-label={refreshing?"正在检测平台连接":"检测平台连接"} aria-busy={refreshing} disabled={!desktop||refreshBusy} onClick={onRefresh}><RefreshCw size={16}/></button>
            </div>
          </div>
          {page.startsWith("platform-")&&<div className="max-w-[1320px] mx-auto flex flex-wrap items-center justify-between gap-3 mt-2">
            <div className="sf-meta sf-prototype-meta" aria-label={currentCourseTitle?"当前课程进度":"平台进度概览"}>
              {currentCourseTitle??platformOverview?.label??"全部课程"} · {progress==null?"—":progress.toFixed(1)+"%"}
              {currentCourseTitle&&<> · {metricLabel??"进度"} · {courseEvidence??"待核验"}{courseVerifiedAt&&Number.isFinite(Date.parse(courseVerifiedAt))?" · "+new Date(courseVerifiedAt).toLocaleString():""}</>}
            </div>
            {typeof progress==="number"&&Number.isFinite(progress)&&<div className="sf-prototype-header-track" role="progressbar"
              aria-label={currentCourseTitle?metricLabel??"当前课程进度":platformOverview?.label??"平台课程进度"}
              aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.max(0,Math.min(100,progress))}>
              <span style={{width:Math.max(0,Math.min(100,progress))+"%"}}/>
            </div>}
            <label className="sf-meta">选择课程 <select aria-label="选择课程或全部课程" value={selectedCourseId} disabled={!courseOptions.length} onChange={event=>onCourseSelect?.(event.target.value)}>
              <option value="">{courseOptions.length?"全部课程":"请先同步课程"}</option>
              {courseOptions.map(course=><option key={course.id} value={course.id}>{course.title}</option>)}
            </select></label>
          </div>}
        </header>
        <div id="view-root">
          <NoticeBanner message={notice} onDismiss={onDismissNotice}/>
          <PageSurface page={page}>{children}</PageSurface>
        </div>
      </main>
    </div>
    <CommandPalette open={commandPaletteOpen} items={commandItems} onClose={()=>setCommandPaletteOpen(false)}/>
  </div>;
}
