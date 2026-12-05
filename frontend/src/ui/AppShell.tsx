import type {ConnectionStatus} from "../types";
import type {PlatformProgressOverview} from "../presentation";
import {useEffect,useState,type ReactNode} from "react";
import {Activity,History,LayoutDashboard,Layers3,ListChecks,Moon,Minus,Maximize2,X,RefreshCw,Settings,Sun,PanelLeftClose,PanelLeftOpen} from "lucide-react";
import type {LucideIcon} from "lucide-react";
import {getCurrentWindow} from "@tauri-apps/api/window";
import {NoticeBanner} from "./NoticeBanner";
import {PageSurface} from "./PageSurface";
import "./foundation.css";
import "./preview-shell.css";
import "./preview-pages.css";
import "./preview-details.css";
import "./preview-dialogs.css";
export type Page="home"|"tasks"|"platforms"|"platform-zhidao"|"platform-yuketang"|"platform-xuexitong"|"platform-ucampus"|"records"|"logs";
const titles:Record<Page,string>={home:"总览与学习",tasks:"学习任务",platforms:"学习平台","platform-zhidao":"知到","platform-yuketang":"雨课堂","platform-xuexitong":"学习通","platform-ucampus":"U校园",records:"学习记录",logs:"运行与诊断"};
const providers:{id:Page;glyph:string;color:string}[]=[{id:"platform-xuexitong",glyph:"学",color:"#007AFF"},{id:"platform-zhidao",glyph:"知",color:"#34C759"},{id:"platform-yuketang",glyph:"雨",color:"#5856D6"},{id:"platform-ucampus",glyph:"U",color:"#8E8E93"}];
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

function initialCollapsed(){try{return localStorage.getItem("studyflow.preview.sidebar-collapsed")==="true";}catch{return false;}}
export function AppShell({page,onNavigate,settingsOpen,onOpenSettings,dark,onThemeToggle,onRefresh,refreshBusy=false,refreshing=false,desktop,notice,onDismissNotice,compact,children,headerTitle,currentPlatform,currentCourseTitle,courseProgress,platformOverview,selectedCourseId="",courseOptions=[],onCourseSelect,metricLabel,courseEvidence,courseVerifiedAt,currentPlatformStatus}:Props){
 const [collapsed,setCollapsed]=useState(initialCollapsed);
 useEffect(()=>{try{localStorage.setItem("studyflow.preview.sidebar-collapsed",String(collapsed));}catch{/* session only */}},[collapsed]);
 const item=(id:Page,Icon?:LucideIcon,glyph?:string,color?:string)=><button key={id} type="button" title={titles[id]} aria-label={titles[id]} aria-current={page===id?"page":undefined} className={"sf-nav-btn"+(page===id?" is-active":"")} onClick={()=>onNavigate(id)}>{Icon?<Icon size={16}/>:<span className="sf-app-badge" style={{background:color,color:"#fff"}}>{glyph}</span>}{!collapsed&&<span className="sf-preview-nav-label">{titles[id]}</span>}</button>;
 const percent=currentCourseTitle?courseProgress:platformOverview?.percent;
 const evidence=currentCourseTitle?courseEvidence:platformOverview?.detail;
 const progressLabel=currentCourseTitle?(metricLabel??"课程进度"):(platformOverview?.label??"平台课程进度");
 return <div className={"app sf-shell sf-preview-shell"+(dark?" dark":"")+(compact?" sf-compact":"")+(collapsed?" is-collapsed":"")} data-theme={dark?"dark":"light"}>
  <aside className={"sf-sidebar-shell sf-sidebar-bg sf-preview-sidebar"+(collapsed?" is-collapsed":"")} aria-label="主导航">
   <div className="sf-preview-brand"><button type="button" className="sf-preview-logo" title={collapsed?"展开侧边栏":"返回总览"} aria-label={collapsed?"展开侧边栏":"返回总览"} onClick={()=>collapsed?setCollapsed(false):onNavigate("home")}>学</button>{!collapsed&&<><div className="sf-preview-brand-copy"><strong>学序</strong><small>StudyFlow 2.0</small></div><button type="button" className="sf-toolbar-icon sf-preview-collapse" aria-label="收起侧边栏" onClick={()=>setCollapsed(true)}><PanelLeftClose size={16}/></button></>}</div>
   <nav className="sf-preview-group" aria-label="工作台">{item("home",LayoutDashboard)}{item("tasks",ListChecks)}</nav>
   <nav className="sf-preview-group" aria-label="学习平台">{!collapsed&&<div className="sf-preview-group-title">学习平台</div>}{item("platforms",Layers3)}{providers.map(p=>item(p.id,undefined,p.glyph,p.color))}</nav>
   <nav className="sf-preview-group" aria-label="工具与系统">{!collapsed&&<div className="sf-preview-group-title">工具与系统</div>}{item("records",History)}{item("logs",Activity)}<button type="button" className="sf-nav-btn" title="系统设置" aria-label="应用设置" aria-haspopup="dialog" aria-expanded={settingsOpen} onClick={onOpenSettings}><Settings size={16}/>{!collapsed&&<span className="sf-preview-nav-label">系统设置</span>}</button></nav>
   <div className="sf-preview-bottom">{collapsed&&<button type="button" className="sf-nav-btn" aria-label="展开侧边栏" onClick={()=>setCollapsed(false)}><PanelLeftOpen size={16}/></button>}</div>
  </aside>
  <div className="sf-preview-workspace">
   <header className="sf-topbar-bg sf-preview-topbar" data-tauri-drag-region>
    <div className="sf-preview-topbar-inner" data-tauri-drag-region>
     <div className="sf-preview-title" data-tauri-drag-region><h1 className="sf-h1" data-tauri-drag-region>{headerTitle??titles[page]}</h1>{page.startsWith("platform-")&&<><span className="sf-preview-header-progress"><span className="sf-meta">{progressLabel} · {percent==null?"—":percent.toFixed(1)+"%"}</span>{percent!=null&&<span className="sf-track" role="progressbar" aria-label={progressLabel} aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent}><span className={"sf-track-confirmed"+(percent===100?" is-done":"")} style={{width:percent+"%"}}/></span>}</span><span className="sf-preview-status">{currentPlatformStatus==="connected"?"已连接":currentPlatformStatus==="connecting"?"连接中":currentPlatformStatus==="error"?"连接异常":"未连接"}</span><select className="sf-preview-course" aria-label="选择课程或全部课程" value={selectedCourseId} disabled={!courseOptions.length} onChange={e=>onCourseSelect?.(e.target.value)}><option value="">{courseOptions.length?"全部课程":"请先同步课程"}</option>{courseOptions.map(c=><option key={c.id} value={c.id}>{c.title}</option>)}</select>{evidence&&<span className="sf-preview-evidence" title={[currentPlatform,currentCourseTitle,evidence,courseVerifiedAt].filter(Boolean).join(" · ")}>{evidence}</span>}</>}</div>
     <div className="sf-preview-tools"><button type="button" className="sf-toolbar-icon" title={refreshing?"正在检测平台连接":"检测平台连接"} aria-label="检测平台连接" aria-busy={refreshing} disabled={!desktop||refreshBusy} onClick={onRefresh}><RefreshCw size={16}/></button><button type="button" className="sf-toolbar-icon" aria-label={dark?"切换浅色主题":"切换深色主题"} onClick={onThemeToggle}>{dark?<Sun size={16}/>:<Moon size={16}/>}</button>{<><button type="button" disabled={!desktop} className="sf-toolbar-icon" aria-label="最小化窗口" onClick={()=>void getCurrentWindow().minimize()}><Minus size={15}/></button><button type="button" disabled={!desktop} className="sf-toolbar-icon" aria-label="最大化或还原窗口" onClick={()=>void getCurrentWindow().toggleMaximize()}><Maximize2 size={14}/></button><button type="button" disabled={!desktop} className="sf-toolbar-icon" title="收起到系统托盘" aria-label="关闭窗口（收起到系统托盘）" onClick={()=>void getCurrentWindow().close()}><X size={16}/></button></>}</div>
    </div>
   </header>
   <main className="main sf-preview-content" id="main-content"><NoticeBanner message={notice} onDismiss={onDismissNotice}/><PageSurface page={page}>{children}</PageSurface></main>
  </div>
 </div>;
}
