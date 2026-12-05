import React,{useEffect,useState,type ReactNode} from "react";
import {Activity,Database,LayoutDashboard,PanelLeftClose,Search,Settings,Sun,Moon,Menu,X,RefreshCw,ArrowLeft,Monitor,KeyRound,Minus,Maximize2} from "lucide-react";
import {getCurrentWindow} from "@tauri-apps/api/window";
import "./source-utilities.css";
import "./source-design.css";

// Isolated visual acceptance entry. No legacy CSS, IPC or production session.
import {providers,titles,courseIdentity,type Page,type RecordItem,type Lesson,type ThemeMode,type TaskDetail,type RuntimeSlot} from "./model";
import {connectionLabel,type DirectorySnapshot} from "./directoryAdapter";
import {readPreferences,savePreferences} from "./preferences";
import {CommandPalette,ConfirmPreview,UpdatePreview} from "./overlays";
import {NotificationCenter} from "./notifications";
import {DiagnosticsView} from "./diagnostics";
import {SourcesView} from "./sources";
import {CourseRow,CourseDetail,LessonDrawer,EmptySurface,SettingsView} from "./surfaces";
import {OverviewPanel} from "./overview";
export type WorkspaceEngineTab="tasks"|"records"|"logs";
type WorkspaceProps={
 snapshot?:DirectorySnapshot;previewCourses?:RecordItem[];localSnapshot?:boolean;desktop?:boolean;runtimeSlots?:RuntimeSlot[];
 onRefresh?:()=>void;refreshing?:boolean;connectionNotice?:string;lastRefreshLabel?:string;
 onCourseSelected?:(course:RecordItem)=>void;lessonDetails?:Record<string,TaskDetail[]>;
 lessonDetailStates?:Record<string,{status:"loading"|"error"|"ready";message?:string}>;
 onLessonSelected?:(course:RecordItem,lesson:Lesson)=>void;onRefreshCourse?:(course:RecordItem)=>void;
 renderConnectionPanel?:(platform:typeof providers[number]["id"])=>ReactNode;
 renderCourseOperations?:(course:RecordItem)=>ReactNode;
 renderEngine?:(tab:WorkspaceEngineTab)=>ReactNode;renderQuestionBank?:()=>ReactNode;
 page?:Page;initialPage?:Page;onPageChange?:(page:Page)=>void;selectedCourseId?:string;engineTab?:WorkspaceEngineTab;onEngineTabChange?:(tab:WorkspaceEngineTab)=>void;
 onOpenSettings?:()=>void;onOpenUpdates?:()=>void;
 onOpenPlatformSettings?:(platform:typeof providers[number]["id"])=>void;
 themeMode?:ThemeMode;onThemeModeChange?:(mode:ThemeMode)=>void;
};
export function Workspace({snapshot,previewCourses=[],localSnapshot=false,desktop=false,runtimeSlots=[],onRefresh,refreshing=false,connectionNotice,lastRefreshLabel,onCourseSelected,lessonDetails,lessonDetailStates,onLessonSelected,onRefreshCourse,renderConnectionPanel,renderCourseOperations,renderEngine,renderQuestionBank,page:controlledPage,initialPage="overview",onPageChange,selectedCourseId,onOpenSettings,onOpenUpdates,onOpenPlatformSettings,themeMode:controlledTheme,onThemeModeChange,engineTab:controlledEngineTab,onEngineTabChange}:WorkspaceProps){
 const preview=snapshot===undefined;
 const directoryLabel=localSnapshot?"本地快照 · 非实时":renderCourseOperations?"真实平台数据 · 原有业务模块复用":"只读目录";
 const displayConnection=(p:typeof providers[number]["id"])=>(snapshot?.courseErrors?.[p]?"课程读取失败":(localSnapshot?"快照状态：":"")+connectionLabel(snapshot?.platformStatus[p]));
 const [internalPage,setInternalPage]=useState<Page>(initialPage),[collapsed,setCollapsed]=useState(()=>readPreferences().collapsed),[mobile,setMobile]=useState(false);
 const page=controlledPage??internalPage;
 const [internalTheme,setInternalTheme]=useState<ThemeMode>(()=>readPreferences().theme),[sample,setSample]=useState(false),[internalSelected,setInternalSelected]=useState(""),[searchOpen,setSearchOpen]=useState(false);
 const theme=controlledTheme??internalTheme;
 const [internalEngineTab,setInternalEngineTab]=useState<WorkspaceEngineTab>("tasks");
 const engineTab=controlledEngineTab??internalEngineTab;
 function changeEngineTab(next:WorkspaceEngineTab){if(onEngineTabChange)onEngineTabChange(next);else setInternalEngineTab(next);}
 function changeTheme(next:ThemeMode){if(onThemeModeChange)onThemeModeChange(next);else setInternalTheme(next);}
 const [layout,setLayout]=useState<"cards"|"list">(()=>readPreferences().layout),[connectionsOpen,setConnectionsOpen]=useState(false);
 const [courseQuery,setCourseQuery]=useState(""),[mobileDetail,setMobileDetail]=useState(false);
 useEffect(()=>savePreferences({theme,collapsed,layout}),[theme,collapsed,layout]);
 const [confirm,setConfirm]=useState(false),[update,setUpdate]=useState(false);
 const [drawer,setDrawer]=useState<{courseKey:string;lessonId:string}|null>(null);
 useEffect(()=>{const media=window.matchMedia("(prefers-color-scheme: dark)");const apply=()=>{document.documentElement.dataset.theme=theme==="system"?(media.matches?"dark":"light"):theme;};apply();media.addEventListener("change",apply);return()=>media.removeEventListener("change",apply);},[theme]);
 const selected=selectedCourseId||internalSelected;
 const courses=snapshot?snapshot.courses:sample?previewCourses:[], provider=providers.find(p=>p.id===page), current=courses.filter(c=>c.platform===page), course=current.find(c=>c.id===selected);
 const drawerCourse=drawer?courses.find(c=>courseIdentity(c)===drawer.courseKey):undefined;
 const drawerLesson=drawerCourse?.lessons.find(l=>l.id===drawer?.lessonId);
 useEffect(()=>{if(drawer&&(!drawerCourse||!drawerLesson))setDrawer(null);},[drawer,drawerCourse,drawerLesson]);
 const filtered=current.filter(c=>c.title.toLowerCase().includes(courseQuery.trim().toLowerCase()));
 const visibleRuntimeSlots=preview&&!sample?[]:runtimeSlots;
 const runningCourseKeys=new Set(visibleRuntimeSlots.filter(slot=>slot.state==="running"&&slot.courseId).map(slot=>slot.platform+":"+slot.courseId));
 const runningFiltered=filtered.filter(c=>runningCourseKeys.has(courseIdentity(c)));
 const notRunningFiltered=filtered.filter(c=>!runningCourseKeys.has(courseIdentity(c)));
 function selectCourse(id:string){setInternalSelected(id);setMobileDetail(true);setDrawer(null);}
 function openConnection(platform:typeof providers[number]["id"]){if(!controlledPage)setInternalPage(platform);onPageChange?.(platform);setConnectionsOpen(true);setMobile(false);setInternalSelected("");setDrawer(null);setCourseQuery("");setMobileDetail(false);setSearchOpen(false);}
 function handleCourseListKeyDown(event:React.KeyboardEvent<HTMLDivElement>){if(event.key!=="ArrowDown"&&event.key!=="ArrowUp")return;const target=event.target;if(!(target instanceof HTMLButtonElement)||!target.hasAttribute("data-course-row"))return;const rows=Array.from(event.currentTarget.querySelectorAll<HTMLButtonElement>("[data-course-row]:not(:disabled)"));const index=rows.indexOf(target),next=rows[index+(event.key==="ArrowDown"?1:-1)];if(next){event.preventDefault();next.focus();}}
 useEffect(()=>{if(course)onCourseSelected?.(course);},[course?.platform,course?.id,onCourseSelected]);
 const desktopDetail=Boolean(course&&mobileDetail);
 function navigate(p:Page){setUpdate(false);setDrawer(null);setConnectionsOpen(false);if(!controlledPage)setInternalPage(p);onPageChange?.(p);setMobile(false);setInternalSelected("");setCourseQuery("");setMobileDetail(false);setSearchOpen(false);}
 useEffect(()=>{const handler=(e:KeyboardEvent)=>{if(e.isComposing||e.defaultPrevented||document.querySelector("[aria-modal=true]"))return;if(e.target instanceof HTMLInputElement||e.target instanceof HTMLTextAreaElement)return;if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==="k"){e.preventDefault();setSearchOpen(v=>!v);}else if(e.key==="["&&!e.ctrlKey&&!e.metaKey&&!e.altKey){e.preventDefault();setCollapsed(v=>!v);}else if(!e.ctrlKey&&!e.metaKey&&!e.altKey&&/^[1-8]$/.test(e.key)){e.preventDefault();navigate((Object.keys(titles) as Page[])[Number(e.key)-1]);}else if(e.key==="Escape"){setSearchOpen(false);setMobile(false);}};window.addEventListener("keydown",handler);return()=>window.removeEventListener("keydown",handler);},[controlledPage,onPageChange]);
 function nav(key:Page,label:string,icon:React.ReactNode){return <button key={key} type="button" title={label} aria-label={label} aria-current={page===key?"page":undefined} className={"sf-nav-btn w-full flex items-center py-2 text-[14px] "+(page===key?"is-active ":"")+(collapsed?"justify-center px-0":"justify-between px-2.5")} onClick={()=>navigate(key)}><span className="flex items-center gap-2.5 min-w-0">{icon}{!collapsed&&<span className="truncate">{label}</span>}</span></button>}
 const badge=(p:typeof providers[number])=><span className="sf-app-badge" style={{background:p.bg,color:"#fff"}}>{p.glyph}</span>;
 const courseRow=(c:RecordItem,action:()=>void)=><CourseRow key={courseIdentity(c)} course={c} selected={c.id===selected&&c.platform===page} running={runningCourseKeys.has(courseIdentity(c))} showPlatform={page==="overview"} onSelect={action}/>;
 const empty=(title:string,detail:string)=><EmptySurface title={title} detail={detail}/>;
 return <div id="app-shell" className="min-h-screen flex flex-col lg:flex-row">
  {desktop&&<div className="sf-window-titlebar" data-tauri-drag-region aria-label="窗口标题栏">
   <div className="sf-window-titlebar-brand" data-tauri-drag-region><LayoutDashboard size={15} aria-hidden="true"/><span data-tauri-drag-region>学序 · StudyFlow 2.0.30</span></div>
   <div className="sf-window-titlebar-actions">
    <button className="sf-window-control sf-settings-button" type="button" title="应用设置" aria-label="应用设置" onClick={()=>onOpenSettings?.()}><Settings size={15}/></button>
    <span className="sf-window-control-separator" aria-hidden="true"/>
    <button className="sf-window-control" type="button" title="最小化" aria-label="最小化窗口" onClick={()=>void getCurrentWindow().minimize()}><Minus size={15}/></button>
    <button className="sf-window-control" type="button" title="最大化或还原" aria-label="最大化或还原窗口" onClick={()=>void getCurrentWindow().toggleMaximize()}><Maximize2 size={14}/></button>
    <button className="sf-window-control sf-window-close" type="button" title="收起到系统托盘" aria-label="关闭窗口（收起到系统托盘）" onClick={()=>void getCurrentWindow().close()}><X size={17}/></button>
   </div>
  </div>}
  <header className="lg:hidden flex items-center justify-between px-4 py-3 sf-sidebar-bg border-b sf-divider sticky top-0 z-30"><div className="flex items-center gap-2.5"><span className="w-8 h-8 rounded-[9px] bg-[#007AFF] flex items-center justify-center text-white font-bold text-sm">学</span><span className="font-semibold text-[15px] tracking-tight sf-ink">学序 StudyFlow</span></div><button type="button" aria-label="打开菜单" onClick={()=>setMobile(true)}><Menu size={20}/></button></header>
  {mobile&&<button type="button" aria-label="关闭菜单遮罩" className="fixed inset-0 z-40 lg:hidden" style={{background:"var(--sf-backdrop)"}} onClick={()=>setMobile(false)}/>}
  <aside id="sidebar" className={"sf-sidebar-shell fixed inset-y-0 left-0 z-50 sf-sidebar-bg border-r sf-divider flex flex-col justify-between p-3 lg:translate-x-0 lg:sticky lg:top-0 lg:h-screen lg:overflow-y-auto lg:flex-shrink-0 "+(collapsed?"is-collapsed ":"")+(mobile?"translate-x-0":"-translate-x-full")}>
   <div className="space-y-4"><div className={"flex items-center pt-0.5 "+(collapsed?"justify-center":"justify-between px-1.5")}>{collapsed?<button type="button" className="w-9 h-9 rounded-[10px] bg-[#007AFF] text-white font-bold text-sm" aria-label="展开侧边栏" onClick={()=>setCollapsed(false)}>学</button>:<><div className="flex items-center gap-2.5"><span className="w-8 h-8 rounded-[9px] bg-[#007AFF] flex items-center justify-center text-white font-bold text-sm shadow-sm">学</span><div><div className="text-[15px] font-bold tracking-tight sf-ink leading-tight">学序</div><div className="text-[13px] sf-ink-3 leading-tight">StudyFlow 2.0</div></div></div><button type="button" className="hidden lg:flex p-1.5 rounded-lg sf-ink-3" aria-label="收起侧边栏" onClick={()=>setCollapsed(true)}><PanelLeftClose size={16}/></button><button type="button" className="lg:hidden p-1.5 rounded-lg sf-ink-3" aria-label="关闭菜单" onClick={()=>setMobile(false)}><X size={16}/></button></>}</div>
   <nav className="space-y-0.5" aria-label="主导航">{nav("overview",titles.overview,<LayoutDashboard size={16}/>)}</nav>
   <div>{!collapsed&&<div className="px-2.5 mb-1.5 text-[13px] font-medium sf-ink-3">学习平台</div>}<nav className="space-y-1" aria-label="学习平台">{providers.map(p=>nav(p.id,p.name,badge(p)))}</nav></div>
   <div>{!collapsed&&<div className="px-2.5 mb-1.5 text-[13px] font-medium sf-ink-3">工具与系统</div>}<nav className="space-y-0.5" aria-label="工具与系统">{nav("qbank",titles.qbank,<Database size={16}/>)}{nav("engine",titles.engine,<Activity size={16}/>)}{nav("settings",titles.settings,<Settings size={16}/>)}</nav></div></div>
   <div className="mt-4 sf-t1 px-3 py-2.5"><span className="sf-meta">{collapsed?(preview?"预览":"只读"):(preview?"独立视觉验收 · 无业务连接":directoryLabel+" · 无操作权限")}</span></div>
  </aside>
  <main className="flex-1 min-w-0 flex flex-col pb-6">
   <div className="sf-topbar-bg sticky top-0 z-20 px-4 sm:px-7 py-3 border-b sf-divider"><div className="max-w-[1320px] mx-auto flex flex-wrap items-center justify-between gap-3"><div className="flex items-center gap-3 min-w-0"><h1 className="sf-h1 truncate">{titles[page]}</h1><span className="sf-meta">{preview?"视觉验收":directoryLabel}</span></div><div className="flex items-center gap-2">{preview&&<button type="button" className="sf-btn-ghost px-3 py-1.5 rounded-full text-[13px]" onClick={()=>{if(sample)setConfirm(true);else setSample(true);}}>{sample?"切换空态":"查看测试样例"}</button>}{onRefresh&&<button type="button" aria-label="刷新真实数据" disabled={refreshing} className="sf-btn-ghost px-3 py-1.5 rounded-full text-[13px] flex items-center gap-1.5 disabled:opacity-50" onClick={onRefresh}><RefreshCw size={14} className={refreshing?"animate-spin":""}/><span>{refreshing?"读取中":"刷新数据"}</span></button>}<button type="button" className="sf-btn-ghost px-3.5 py-1.5 rounded-full text-[13px] flex items-center gap-2" onClick={()=>setSearchOpen(v=>!v)}><Search size={14}/><span>搜索页面</span><kbd className="sf-kbd">Ctrl K</kbd></button><button type="button" aria-label="切换主题" className="sf-toolbar-icon w-8 h-8 flex items-center justify-center" onClick={()=>changeTheme(theme==="light"?"dark":theme==="dark"?"system":"light")}>{theme==="light"?<Sun size={16}/>:theme==="dark"?<Moon size={16}/>:<Monitor size={16}/>}</button><button type="button" aria-label="应用设置" title="应用设置" className="sf-toolbar-icon w-8 h-8 flex items-center justify-center" onClick={()=>onOpenSettings?.()}><Settings size={16}/></button><NotificationCenter sample={preview&&sample} onUpdate={()=>onOpenUpdates?onOpenUpdates():setUpdate(true)}/></div></div></div>
   <div id="view-root" className="flex-1 px-4 sm:px-7 py-5 max-w-[1320px] w-full mx-auto">{connectionNotice&&<div role="status" className="sf-t2 px-4 py-3 mb-4 text-[13px] sf-ink-2">{connectionNotice}</div>}{lastRefreshLabel&&<div className="sf-meta mb-3">{lastRefreshLabel}</div>}
    {page==="overview"&&<OverviewPanel courses={courses} snapshot={snapshot} runtimeSlots={visibleRuntimeSlots} preview={preview} sample={sample} layout={layout} onLayoutChange={setLayout} displayConnection={displayConnection} onNavigate={navigate} onOpenCourse={item=>{navigate(item.platform);selectCourse(item.id);}} onOpenConnection={openConnection}/>}
    {provider&&<>{connectionsOpen&&<section id={"platform-connections-"+provider.id} className="sf-t1 p-4 sm:p-5 mb-4">{renderConnectionPanel?.(provider.id)??<p className="sf-meta">账号连接组件尚未加载。</p>}</section>}<section className="grid grid-cols-1 lg:grid-cols-[276px_minmax(0,1fr)] gap-5 items-start"><div id="platform-master-pane" className={"sf-master-pane p-3.5 "+(desktopDetail?"hidden lg:block":"block")}><div className="flex items-center justify-between gap-3 pb-3 border-b sf-divider"><h2 className="sf-h2">{provider.name}课程（{current.length}）</h2><span className="sf-meta">{preview?"预览":"只读"}</span></div><div className="flex flex-wrap justify-end gap-2 mb-3"><button type="button" className="sf-btn-ghost px-3 py-1.5 rounded-full text-[13px] inline-flex items-center gap-1.5" aria-expanded={connectionsOpen} aria-controls={"platform-connections-"+provider.id} onClick={()=>setConnectionsOpen(value=>!value)}><KeyRound size={14}/>{connectionsOpen?"收起账号与连接":"账号与连接"}</button><button type="button" className="sf-btn-ghost px-3 py-1.5 rounded-full text-[13px] inline-flex items-center gap-1.5" onClick={()=>onOpenPlatformSettings?.(provider.id)}><Settings size={14}/>平台设置</button></div>{current.length>0&&<div className="mt-3 sf-search-wrap"><Search size={14} className="sf-search-ico"/><input type="search" aria-label="搜索本平台课程" className="sf-input sf-search-pill w-full py-1.5 pr-3" placeholder="搜索本平台课程…" value={courseQuery} onChange={e=>setCourseQuery(e.target.value)}/></div>}<div id="platform-course-list" className="mt-2.5 space-y-3 max-h-[540px] overflow-y-auto" onKeyDown={handleCourseListKeyDown} aria-label={provider.name+"课程列表"}>{runningFiltered.length>0&&<section aria-label="正在进行"><h3 className="sf-section-label px-2 py-1">正在进行 · {runningFiltered.length}</h3><div className="space-y-1">{runningFiltered.map(c=>courseRow(c,()=>selectCourse(c.id)))}</div></section>}{notRunningFiltered.length>0&&<section aria-label="未在运行"><h3 className="sf-section-label px-2 py-1">未在运行 · {notRunningFiltered.length}</h3><div className="space-y-1">{notRunningFiltered.map(c=>courseRow(c,()=>selectCourse(c.id)))}</div></section>}{!filtered.length&&<div className="py-6 text-center sf-meta">{current.length?"没有匹配的课程":snapshot?.courseErrors?.[provider.id]?"课程读取失败："+snapshot.courseErrors[provider.id]:!preview&&snapshot?.platformStatus[provider.id]!=="connected"?"目录未连接或待刷新":"暂无已读取课程"}</div>}</div><div className="mt-3 pt-3 border-t sf-divider flex items-center justify-between gap-2 text-[13px]"><span className="inline-flex items-center gap-1.5 sf-ink-2"><span className="w-1.5 h-1.5 rounded-full" style={{background:"var(--sf-ink-3)"}}/>{preview?"未连接":displayConnection(provider.id)}</span><span className="sf-meta">{preview?"视觉验收":"只读目录"}</span></div></div><div id="detail-stage" className={"min-w-0 space-y-4 "+(desktopDetail?"block":"hidden lg:block")}><div className="lg:hidden mb-2"><button type="button" className="sf-btn-ghost px-3 py-1.5 rounded-full text-[13px] inline-flex items-center gap-1.5" onClick={()=>setMobileDetail(false)}><ArrowLeft size={14}/><span>返回{provider.name}课程列表</span></button></div>{course?<><CourseDetail key={courseIdentity(course)} course={course} chapterState={snapshot?.chapterStates?.[courseIdentity(course)]} onRefresh={onRefreshCourse?()=>onRefreshCourse(course):undefined} onLesson={(lesson:Lesson)=>{setDrawer({courseKey:courseIdentity(course),lessonId:lesson.id});onLessonSelected?.(course,lesson);}}/>{renderCourseOperations?.(course)}</>:empty("选择课程","在左侧选择一门课程查看学习记录。")}</div></section></>}
    {page==="settings"&&<SettingsView theme={theme} onTheme={changeTheme} collapsed={collapsed} onCollapse={()=>setCollapsed(v=>!v)}/>}
    {page==="engine"&&<>{renderEngine&&<div className="mb-4 flex flex-wrap gap-2" role="tablist" aria-label="运行与诊断分类">{([{id:"tasks",label:"运行任务"},{id:"records",label:"执行记录"},{id:"logs",label:"操作日志"}] as const).map(item=><button key={item.id} type="button" role="tab" aria-selected={engineTab===item.id} className={"sf-segment-btn "+(engineTab===item.id?"is-active":"")} onClick={()=>changeEngineTab(item.id)}>{item.label}</button>)}</div>}{renderEngine?renderEngine(engineTab):<DiagnosticsView sample={preview&&sample}/>}</>}
    {page==="qbank"&&(renderQuestionBank?.()??<SourcesView/>)}
    <p className="sf-meta mt-5 flex items-center gap-2"><RefreshCw size={14}/>{preview?"独立预览入口 · "+(sample?"测试样例":"空态")+" · 非正式应用":directoryLabel+" · 无平台操作能力"}</p>
   </div>
  </main>
  {searchOpen&&<CommandPalette courses={courses} onClose={()=>setSearchOpen(false)} onNavigate={(p,id)=>{navigate(p);if(id)selectCourse(id);}}/>}
  {update&&<UpdatePreview onClose={()=>setUpdate(false)}/>}
  {confirm&&<ConfirmPreview onClose={()=>setConfirm(false)} onConfirm={()=>{setConfirm(false);setSample(false);setInternalSelected("");setMobileDetail(false);setCourseQuery("");setDrawer(null);}}/>}
  {drawerCourse&&drawerLesson&&<LessonDrawer course={drawerCourse} lesson={drawerLesson} onClose={()=>setDrawer(null)} taskDetails={lessonDetails?.[courseIdentity(drawerCourse)+"|"+drawerLesson.id]} taskState={lessonDetailStates?.[courseIdentity(drawerCourse)+"|"+drawerLesson.id]}/>}
 </div>;
}

