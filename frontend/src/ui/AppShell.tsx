import {useEffect,useState,type ReactNode} from "react";
import {
  Activity,BookOpen,ChevronDown,Globe,GraduationCap,History,Layers3,
  LayoutDashboard,ListChecks,Maximize2,Minus,Moon,ChevronsLeft,ChevronsRight,RefreshCw,Search,Settings,Sun,X
} from "lucide-react";
import type {LucideIcon} from "lucide-react";
import type {ConnectionStatus} from "../types";
import {getCurrentWindow} from "@tauri-apps/api/window";
import {NoticeBanner} from "./NoticeBanner";
import {PageSurface} from "./PageSurface";
import {CommandPalette,type CommandPaletteItem} from "./CommandPalette";
import "./foundation.css";

export type Page="home"|"tasks"|"platforms"|"platform-zhidao"|
  "platform-yuketang"|"platform-xuexitong"|"platform-ucampus"|"records"|"logs";
const workspaceNavigation:{id:Page;label:string;icon:LucideIcon}[]=[
  {id:"home",label:"首页",icon:LayoutDashboard},
  {id:"tasks",label:"学习任务",icon:ListChecks},
  {id:"platforms",label:"学习平台",icon:Layers3},
  {id:"records",label:"执行记录",icon:History},
  {id:"logs",label:"操作日志",icon:Activity}
];
const platformNavigation:{id:Page;label:string;icon:LucideIcon;glyph:string;badgeBg:string}[]=[
  {id:"platform-zhidao",label:"智慧树",icon:GraduationCap,glyph:"知",badgeBg:"linear-gradient(180deg,#1E8FFF 0%,#007AFF 100%)"},
  {id:"platform-yuketang",label:"雨课堂",icon:BookOpen,glyph:"雨",badgeBg:"linear-gradient(180deg,#6E6CE8 0%,#5856D6 100%)"},
  {id:"platform-xuexitong",label:"学习通",icon:BookOpen,glyph:"学",badgeBg:"linear-gradient(180deg,#34C759 0%,#24A148 100%)"},
  {id:"platform-ucampus",label:"U校园",icon:Globe,glyph:"U",badgeBg:"linear-gradient(180deg,#8E95A2 0%,#6B7280 100%)"}
];
const titles:Record<Page,string>={
  home:"学习总览",tasks:"学习任务",platforms:"学习平台",
  "platform-zhidao":"智慧树","platform-yuketang":"雨课堂",
  "platform-xuexitong":"学习通","platform-ucampus":"U校园",
  records:"执行记录",logs:"操作日志"
};

function readPlatformExpanded(){
  try{return window.localStorage.getItem("studyflow.nav.platform-expanded")!=="false";}
  catch{return true;}
}

function readSidebarCollapsed(){
  try{return window.localStorage.getItem("studyflow.nav.sidebar-collapsed")==="true";}
  catch{return false;}
}

export type SidebarBadge={label:string;tone:"running"|"ok"|"error"|"idle"};

type Props={
  page:Page;onNavigate:(page:Page)=>void;settingsOpen:boolean;onOpenSettings:()=>void;dark:boolean;onThemeToggle:()=>void;
  onRefresh:()=>void;refreshBusy?:boolean;refreshing?:boolean;desktop:boolean;notice:string;onDismissNotice:()=>void;
  compact:boolean;children:ReactNode;headerTitle?:string;currentPlatform?:string;
  currentCourseTitle?:string;courseProgress?:number|null;
  platformOverview?:{percent:number|null;label:string;detail:string}|null;
  selectedCourseId?:string;courseOptions?:{id:string;title:string}[];
  onCourseSelect?:(courseId:string)=>void;metricLabel?:string;
  courseEvidence?:string;courseVerifiedAt?:string|null;
  currentPlatformStatus?:ConnectionStatus;
  platformBadges?:Partial<Record<Page,SidebarBadge>>;
  runningTaskCount?:number;
  connectedPlatformCount?:number;
};

/** StudyFlow 2.0.30 shell: full-height Sequoia left rail + unified right header + contextual progress strip. */
export function AppShell({
  page,onNavigate,settingsOpen,onOpenSettings,dark,onThemeToggle,onRefresh,refreshBusy=false,refreshing=false,desktop,notice,onDismissNotice,compact,children,headerTitle,currentPlatform,currentCourseTitle,courseProgress,platformOverview,selectedCourseId="",courseOptions=[],onCourseSelect,metricLabel,courseEvidence,courseVerifiedAt,currentPlatformStatus,platformBadges,runningTaskCount=0,connectedPlatformCount=0
}:Props){
  const [platformExpanded,setPlatformExpanded]=useState(readPlatformExpanded);
  const [sidebarCollapsed,setSidebarCollapsed]=useState(readSidebarCollapsed);
  const [cmdOpen,setCmdOpen]=useState(false);

  const toggleSidebarCollapsed=()=>{
    setSidebarCollapsed(current=>{
      const next=!current;
      try{window.localStorage.setItem("studyflow.nav.sidebar-collapsed",String(next));}catch{}
      return next;
    });
  };

  useEffect(()=>{
    const shortcutPages:Page[]=[...workspaceNavigation.map(i=>i.id),...platformNavigation.map(i=>i.id)];
    const onGlobalKey=(event:KeyboardEvent)=>{
      if((event.ctrlKey||event.metaKey)&&event.key.toLowerCase()==="k"){
        if(settingsOpen)return;
        event.preventDefault();
        setCmdOpen(open=>!open);
        return;
      }
      if(settingsOpen||cmdOpen||event.ctrlKey||event.metaKey||event.altKey)return;
      const target=event.target as HTMLElement|null;
      const tag=target?.tagName?.toLowerCase();
      if(tag==="input"||tag==="textarea"||tag==="select"||target?.isContentEditable)return;
      if(event.key==="["){
        event.preventDefault();
        toggleSidebarCollapsed();
        return;
      }
      const digit=Number(event.key);
      if(Number.isInteger(digit)&&digit>=1&&digit<=shortcutPages.length){
        const next=shortcutPages[digit-1];
        if(next.startsWith("platform-"))setPlatformExpanded(true);
        onNavigate(next);
      }
    };
    if(typeof window==="undefined"||typeof window.addEventListener!=="function")return;
    window.addEventListener("keydown",onGlobalKey);
    return ()=>{if(typeof window.removeEventListener==="function")window.removeEventListener("keydown",onGlobalKey);};
  },[settingsOpen,cmdOpen,onNavigate]);

  const commandItems:CommandPaletteItem[]=[
    ...workspaceNavigation.map(item=>({id:"nav-"+item.id,category:"页面导航" as const,title:item.label,description:"切换到"+item.label,onRun:()=>onNavigate(item.id)})),
    ...platformNavigation.map(item=>({id:"nav-"+item.id,category:"页面导航" as const,title:item.label,description:"进入"+item.label+"学习平台",onRun:()=>{setPlatformExpanded(true);onNavigate(item.id);}})),
    ...courseOptions.map(c=>({id:"course-"+c.id,category:"课程直达" as const,title:c.title,description:currentPlatform?currentPlatform+"课程":"切换当前课程",onRun:()=>{if(onCourseSelect)onCourseSelect(c.id);}})),
    {id:"act-theme",category:"快捷操作",title:dark?"切换为浅色外观":"切换为深色外观",description:"立即切换工作台配色主题",onRun:onThemeToggle},
    {id:"act-settings",category:"快捷操作",title:"打开应用设置",description:"外观、题库中心、版本更新与关于",onRun:onOpenSettings}
  ];

  useEffect(()=>{
    try{window.localStorage.setItem("studyflow.nav.platform-expanded",String(platformExpanded));}
    catch{/* Ignore restricted browser storage. */}
  },[platformExpanded]);

  const platformActive=page==="platforms"||page.startsWith("platform-");
  const isPlatformPage=page.startsWith("platform-");
  const progressValue=currentCourseTitle?courseProgress:platformOverview?.percent;

  const renderItem=(item:{id:Page;label:string;icon:LucideIcon;glyph?:string;badgeBg?:string},nested=false)=>{
    const Icon=item.icon,active=page===item.id;
    const badge=platformBadges?.[item.id];
    return <button key={item.id} type="button" title={item.label} aria-label={item.label}
      className={["nav",active?"active":"",nested?"sf-subnav-item":""].filter(Boolean).join(" ")}
      aria-current={active?"page":undefined}
      onClick={()=>onNavigate(item.id)}>
      {item.glyph
        ?<span className="sf-v2-nav-app-badge" style={{background:item.badgeBg}} aria-hidden="true">{item.glyph}</span>
        :<Icon size={nested?16:17}/>}
      <span className="nav-label">{item.label}</span>
      {badge&&<span className={"sf-sidebar-badge is-"+badge.tone}>{badge.label}</span>}
      {active&&!badge&&<span className="sf-floating-nav__active-dot" aria-hidden="true"/>}
    </button>;
  };

  return <div className={["app","sf-shell","sf-v2-shell",dark?"dark":"",compact?"sf-compact":"",sidebarCollapsed?"sf-nav-collapsed":""].filter(Boolean).join(" ")}>
    <aside className="sf-floating-nav" aria-label="主导航">
      <div className="sf-sidebar-brand" data-tauri-drag-region aria-label="窗口标题栏">
        <span className="sf-sidebar-brand-mark" aria-hidden="true">学</span>
        <div className="sf-sidebar-brand-copy" data-tauri-drag-region>
          <strong data-tauri-drag-region>学序</strong>
          <small data-tauri-drag-region>StudyFlow 2.0</small>
        </div>
      </div>

      <nav className="sf-floating-nav__nav" aria-label="主导航">
        {workspaceNavigation.map(item=>item.id==="platforms"
          ?<div className="sf-platform-nav" key={item.id}>
            <div className="sf-platform-nav-parent">
              <button type="button" title="学习平台" aria-label="学习平台"
                className={["nav",platformActive?"active":""].filter(Boolean).join(" ")}
                aria-current={page==="platforms"?"page":undefined}
                onClick={()=>{setPlatformExpanded(true);onNavigate("platforms");}}>
                <Layers3 size={18}/><span className="nav-label">学习平台</span>
                {page==="platforms"&&<span className="sf-floating-nav__active-dot" aria-hidden="true"/>}
              </button>
              <button type="button" className="sf-nav-expand"
                aria-label={platformExpanded?"收起学习平台":"展开学习平台"}
                aria-expanded={platformExpanded} title={platformExpanded?"收起":"展开"}
                onClick={()=>setPlatformExpanded(current=>!current)}>
                <ChevronDown size={15} className={platformExpanded?"":"sf-chevron-closed"}/>
              </button>
            </div>
            {platformExpanded&&<div className="sf-subnav" role="group" aria-label="平台二级页面">
              {platformNavigation.map(child=>renderItem(child,true))}
            </div>}
          </div>
          :renderItem(item))}
      </nav>

      <div className="sf-sidebar-footer">
        <button className="sf-sidebar-engine-card" type="button"
          title={runningTaskCount>0?`运行中 ${runningTaskCount} 项任务 · 点击查看学习任务`:desktop?"本地引擎正常 · 点击查看学习任务":"浏览器预览模式"}
          aria-label="本地引擎状态"
          onClick={()=>onNavigate("tasks")}>
          <span className="sf-sidebar-engine-row">
            <span style={{display:"inline-flex",alignItems:"center",gap:7,minWidth:0}}>
              <span className={"sf-sidebar-engine-dot "+(runningTaskCount>0?"is-running":desktop?"":"is-warn")} aria-hidden="true"/>
              <span className="sf-sidebar-engine-detail">{runningTaskCount>0?"引擎运行中":desktop?"本地引擎正常":"浏览器预览"}</span>
            </span>
            {runningTaskCount>0&&<span className="sf-sidebar-engine-detail sf-sidebar-engine-meta">{runningTaskCount} 路</span>}
          </span>
          <span className="sf-sidebar-engine-detail sf-sidebar-engine-meta">已连接 {connectedPlatformCount} / 4 平台</span>
        </button>
        <button className="nav sf-sidebar-collapse-btn" type="button"
          title={sidebarCollapsed?"展开侧栏 ([)":"收起侧栏 ([)"}
          aria-label={sidebarCollapsed?"展开侧栏":"收起侧栏"}
          aria-expanded={!sidebarCollapsed}
          onClick={toggleSidebarCollapsed}>
          {sidebarCollapsed?<ChevronsRight size={17}/>:<ChevronsLeft size={17}/>}
          <span className="nav-label">{sidebarCollapsed?"展开侧栏":"收起侧栏"}</span>
        </button>
        <button className="nav sf-settings-button" type="button"
          title="应用设置（外观、更新与关于）" aria-label="应用设置" aria-haspopup="dialog" aria-expanded={settingsOpen}
          onClick={onOpenSettings}>
          <Settings size={17}/><span className="nav-label">应用设置</span>
        </button>
      </div>
    </aside>

    <header className="sf-header sf-workspace-header" data-tauri-drag-region>
      <div className="sf-topbar-context" data-tauri-drag-region>
        <h1 className="sf-topbar-title" data-tauri-drag-region>{headerTitle??titles[page]}</h1>
        {isPlatformPage&&currentPlatform&&<span className={"sf-topbar-status "+(currentPlatformStatus==="connected"?"sf-connection-confirmed":currentPlatformStatus==="error"?"sf-connection-error":"sf-connection-pending")}>
          {currentPlatformStatus==="connected"?"已连接":currentPlatformStatus==="error"?"连接异常":currentPlatformStatus==="connecting"?"连接中":"未连接"}
        </span>}
      </div>

      <div className="sf-header-actions sf-window-titlebar-actions">
        <button className="sf-cmd-trigger" type="button" title="快捷指令与搜索 (Ctrl+K)"
          aria-label="打开快捷指令面板" onClick={()=>setCmdOpen(true)}>
          <Search size={14}/><span>搜索</span><kbd>Ctrl K</kbd>
        </button>
        <span className="sf-mode">{desktop?"Windows 桌面":"浏览器预览"}</span>
        <button className="theme-button" type="button" title={refreshing?"正在检测平台连接":"检测平台连接"}
          aria-label={refreshing?"正在检测平台连接":"检测平台连接"} aria-busy={refreshing} disabled={!desktop||refreshBusy} onClick={onRefresh}>
          <RefreshCw size={16}/>
        </button>
        <button className="theme-button" type="button"
          aria-label={dark?"切换浅色主题":"切换深色主题"}
          onClick={onThemeToggle}>{dark?<Sun size={16}/>:<Moon size={16}/>}</button>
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
      {isPlatformPage&&<section className="sf-context-progress-strip" aria-label={currentCourseTitle?"当前课程进度":"平台进度概览"}>
        <div className="sf-workspace-progress-layout">
          <div className="sf-workspace-progress-summary">
            <div className="sf-workspace-progress-head">
              <div className="sf-workspace-progress-course">
                <small>{currentCourseTitle?metricLabel??"当前课程进度":platformOverview?.label??"平台课程进度概览"}</small>
                <strong title={currentCourseTitle??currentPlatform??""}>{currentCourseTitle??"全部课程"}</strong>
              </div>
              <strong className="sf-workspace-progress-value">
                {progressValue==null?"—":progressValue.toFixed(1)+"%"}
              </strong>
            </div>
            {progressValue!=null&&
              <div className="sf-workspace-progress-track sf-v2-track" role="progressbar"
                aria-label={currentCourseTitle?metricLabel??"当前课程进度":platformOverview?.label??"平台课程进度"}
                aria-valuemin={0} aria-valuemax={100}
                aria-valuenow={progressValue}>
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
      <NoticeBanner message={notice} onDismiss={onDismissNotice}/>
      <PageSurface page={page}>{children}</PageSurface>
    </main>
    <CommandPalette open={cmdOpen} items={commandItems} onClose={()=>setCmdOpen(false)}/>
  </div>;
}
