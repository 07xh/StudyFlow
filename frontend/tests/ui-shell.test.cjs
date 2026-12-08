const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const read = relative => fs.readFileSync(path.join(__dirname,"..",relative),"utf8");

test("2.0.30 sidebar is persistent, collapsible and grouped around the real workspaces",()=>{
  const shell=read("src/ui/AppShell.tsx"),css=read("src/ui/shell-2.0.30.css"),tokens=read("src/ui/tokens-2.0.30.css");
  assert.match(shell,/workspaceNavigation/);
  assert.match(shell,/platformNavigation/);
  for(const page of ["home","platform-zhidao","platform-yuketang","platform-xuexitong","platform-ucampus"])
    assert.match(shell,new RegExp('id:"'+page+'"'));
  assert.match(shell,/id:"engine",category:"功能页面" as const,title:"运行与诊断"/);
  assert.match(shell,/id:"questionbank"/);
  assert.match(shell,/id:"settings"/);
  assert.doesNotMatch(shell,/id:"tasks"|id:"platforms"|id:"records"|id:"logs"/);
  assert.match(shell,/sf-tools-section/);
  assert.match(shell,/sf-sidebar-update-card/);
  assert.match(shell,/sf-engine-status-card/);
  assert.match(shell,/sf-sidebar-collapse-btn/);
  assert.match(shell,/sf-sidebar-brand-toggle/);
  assert.match(shell,/sf-settings-button/);
  assert.match(shell,/aria-label="主导航"/);
  assert.match(shell,/onRefresh/);
  assert.match(tokens,/--sf-accent:\s*#0062CC/);
  for(const [platform,color] of [["xuexitong","#007AFF"],["zhidao","#34C759"],["yuketang","#5856D6"],["ucampus","#8E8E93"]])
    assert.match(tokens,new RegExp("--sf-brand-"+platform+":\\s*"+color));
  for(const [platform,glyph] of [["xuexitong","学"],["zhidao","知"],["yuketang","雨"],["ucampus","U"]])
    assert.ok(shell.includes('"platform-'+platform+'":{glyph:"'+glyph+'",bg:"var(--sf-brand-'+platform+')",fg:"#FFFFFF"}'));
  assert.ok(shell.includes('"sf-v2-nav-app-badge sf-brand-"+platform'));
  const app=read("src/App.tsx"),platformList=read("src/ui/PlatformCourseList.tsx");
  assert.match(shell,/import "\.\/foundation\.css";\s*import "\.\/shell-2\.0\.30\.css";/);
  assert.match(platformList,/import "\.\/workspace-2\.0\.30\.css";/);
  assert.ok(app.indexOf('import {AppShell')<app.indexOf('import {PlatformCourseList'));
  assert.match(css,/grid-template-columns:216px minmax\(0,1fr\)/);
  assert.match(css,/grid-template-columns:68px minmax\(0,1fr\)/);
  assert.match(css,/grid-template-rows:52px minmax\(0,1fr\)/);
  assert.match(css,/grid-row:1 \/ -1/);
  assert.match(css,/backdrop-filter:none/);
  assert.doesNotMatch(css,/sf-diagnostics-toggle|sf-sidebar-group-link|sf-sidebar-section-title-text/);
  assert.match(shell,/studyflow\.nav\.sidebar-collapsed/);
  assert.match(shell,/sf-v2-shell/);
  assert.doesNotMatch(shell,/onPointerEnter|onPointerLeave/);
});


test("dashboard only shows real course and server-verified live progress", () => {
  const app=read("src/App.tsx");
  assert.match(app,/fetchCoursesFromDesktop/);
  assert.match(app,/course\.progress_evidence==="server_verified"/);
  assert.match(app,/verified_at/);
  assert.match(app,/const metric=courseMetric\(course,courseSummary\)/);
  assert.match(app,/<DualTrackProgressBar confirmedPct=\{metric\.percent\} sentPct=\{sentPct\}/);
  assert.doesNotMatch(app,/62%|8 门|5 门|3 门|\*\*\*\*1234/);
  assert.doesNotMatch(app,/studyflow-footer|让学习井然有序/);
});

test("platform task and original runtime APIs are retained", () => {
  const app=read("src/App.tsx");
  const playback=read("src/components/LegacyPlaybackPanel.tsx");
  assert.match(app,/page==="platform-zhidao"/);
  assert.match(app,/page==="platform-yuketang"/);
  assert.match(app,/renderPlatformDetail\("zhidao"\)/);
  assert.match(app,/renderPlatformDetail\("yuketang"\)/);
  assert.doesNotMatch(app,/<ZhidaoOfficialPlayerPanel/);
  assert.match(app,/<LegacyPlaybackPanel platform="zhidao"/);
  assert.match(app,/<YuketangTaskArea courses=\{platforms\.yuketang\.courses\}/);
  assert.match(app,/<PlatformAuthView/);
  assert.match(app,/<SettingsDialog open=\{platformLoginExpanded\[platform\]\}/);
  assert.match(app,/onClose=\{\(\)=>setPlatformLoginExpanded\(previous=>\(\{\.{3}previous,\[platform\]:false\}\)\)\}/);
  assert.doesNotMatch(app,/openLegacyZhidao|openZhidao\(/);
  const yuketang=read("src/components/YuketangTaskArea.tsx");
  assert.match(yuketang,/<LegacyPlaybackPanel platform="yuketang"/);
  assert.match(yuketang,/yuketang\.settings\.get/);
  assert.match(yuketang,/yuketang\.settings\.save/);
  assert.match(playback,/startLegacy/);
  assert.match(playback,/stopLegacy/);
  assert.match(playback,/getLegacyStatus/);
});

test("Rain Classroom original progress has three distinct UI fields and a scoped IPC", () => {
  const view = read("src/components/LegacyPlaybackPanel.tsx");
  const bridge = read("src/bridge.ts");
  const task = read("src/legacyPlayback.ts");
  const rust = read("../src-tauri/src/legacy_tasks.rs");
  const router = read("../src-tauri/src/lib.rs");
  assert.match(view,/getYuketangLiveProgress\(next\.run_id\)/);
  assert.match(view,/simulation_percent/);
  assert.match(view,/server_percent/);
  assert.match(view,/processed/);
  assert.match(view,/并发模式下/);
  assert.match(task,/yuketang\.progress/);
  assert.match(bridge,/operation: "yuketang\.progress"/);
  assert.match(rust,/STUDYFLOW_YKT_RUN_ID/);
  assert.match(router,/yuketang\.progress/);
});

test("Zhidao QR session is rendered inline and retains its themed dialog fallback",()=>{
  const app=read("src/App.tsx");
  const login=read("src/components/ZhidaoMigration.tsx");
  const qr=read("src/ZhidaoQrDialog.tsx");
  assert.match(login,/<ZhidaoQrDialog inline dark=\{dark\}/);
  assert.match(qr,/inline\?:boolean/);
  assert.match(qr,/data-theme=\{dark\?"dark":"light"\}/);
  assert.doesNotMatch(app,/ZhidaoQrDialog dark=\{dark\}/);
  assert.match(app,/if\(platform==="zhidao"\)return <>\{mode!=="logout"&&<ZhidaoLoginPanel/);
});

test("platform login is available inline before course selection and worker status stays distinct from course totals",()=>{
  const app=read("src/App.tsx");
  const playback=read("src/components/LegacyPlaybackPanel.tsx");
  const start=app.indexOf("const renderPlatformDetail=");
  const end=app.indexOf("async function configureFromPanel",start);
  const detail=app.slice(start,end);
  assert.ok(start>=0&&end>start);
  assert.match(detail,/<PlatformAuthView/);
  assert.match(detail,/<SettingsDialog open=/);
  assert.match(app,/scopeContent=\{mode==="reauth"\?<YuketangContentPanel/);
  assert.match(detail,/renderCourses\(platform\)/);
  assert.doesNotMatch(detail,/<RuntimeTaskList/,"Platform landing must not mount a second task manager");
  assert.doesNotMatch(app,/platform-settings|renderPlatformSettings/);
  assert.match(app,/function openPlatformAccount\(platform:Platform\)/);
  assert.match(playback,/sf-live-progress-summary/);
  assert.match(playback,/workerSlots\.map/);
  assert.doesNotMatch(playback,/sf-live-course-progress/);
  assert.doesNotMatch(playback,/Math\.random\(\)|setInterval\([^,]+,\s*[1-9]\)/);
});
test("StudyFlow shared controls keep their own accessible interaction contracts",()=>{
  const toggle=read("src/ui/Switch.tsx");
  const empty=read("src/ui/EmptyState.tsx");
  const theme=read("src/ui/ThemeModeSelector.tsx");
  assert.match(toggle,/type="checkbox"/);
  assert.match(toggle,/role="switch"/);
  assert.match(toggle,/currentTarget\.checked/);
  assert.match(empty,/aria-live="polite"/);
  assert.match(empty,/aria-atomic="true"/);
  assert.match(empty,/sf-empty-action/);
  assert.match(theme,/role="group"/);
  assert.match(theme,/aria-pressed=\{mode===id\}/);
  assert.match(theme,/id:"dark"/);
  assert.match(theme,/id:"system"/);
  assert.match(theme,/onChange\(id\)/);
  for(const source of [toggle,empty,theme])
    assert.doesNotMatch(source,/LightC-UI|Evan Lau/);
});

test("consent requires one explicit decision and keeps a single exit action", () => {
  const gate=read("src/components/StudyFlowConsentGate.tsx");
  const css=read("src/ui/foundation.css");
  assert.doesNotMatch(gate,/type="checkbox"/);
  assert.match(gate,/sf-consent-exit/);
  assert.match(gate,/点击“同意并继续使用”即表示你已阅读并同意/);
  assert.match(gate,/退出学序/);
  assert.match(gate,/同意并继续使用/);
  assert.match(css,/--accent-text:var\(--sf-accent-text\)/);
  assert.match(css,/sf-consent-confirmation/);
  assert.match(css,/sf-zd-progress-grid/);
});

test("platform controls keep independent settings and per-platform login expansion", () => {
  const app=read("src/App.tsx");
  const progress=read("src/components/ZhidaoProgressPanel.tsx");
  const yuketang=read("src/components/YuketangTaskArea.tsx");
  assert.match(app,/Record<Platform,boolean>/);
  assert.match(app,/<PlatformAuthView/);
  assert.match(app,/<SettingsDialog open=\{platformLoginExpanded\[platform\]\}/);
  assert.match(app,/\[platform\]:platforms\[platform\]\.status==="connected"/);
  assert.match(progress,/onChange=\{checked=>onAutoVerifyChange\(selected,checked\)\}/);
  assert.match(yuketang,/update\(id,event\.currentTarget\.checked\)/);
});


test("confirmation dialogs retain icon and primary action styling", () => {
  const css=read("src/ui/interactions.css");
  assert.match(css,/\.sf-dialog-symbol\s*\{/);
  assert.match(css,/\.sf-dialog-actions \.sf-dialog-confirm\s*\{/);
});

test("workspace keyboard shortcuts preserve the prototype map and avoid text-entry interception",()=>{
  const shell=read("src/ui/AppShell.tsx");
  for(const [key,page] of [["1","home"],["2","platform-xuexitong"],["3","platform-zhidao"],["4","platform-yuketang"],["5","platform-ucampus"],["6","questionbank"],["7","engine"],["8","settings"]]){
    assert.match(shell,new RegExp('"'+key+'":"'+page+'"'));
  }
  assert.ok(shell.includes('event.key==="["'));
  assert.match(shell,/data-chapter-search/);
  assert.match(shell,/data-open-drawer/);
  assert.match(shell,/ArrowDown/);
  assert.match(shell,/ArrowUp/);
});


test("all provider chapter detail buttons use the shared keyboard navigation contract",()=>{
  const shared=read("src/ui/CourseRecordViews.tsx");
  assert.match(shared,/data-open-drawer/);
  assert.match(shared,/aria-keyshortcuts="ArrowUp ArrowDown Enter"/);
  for(const file of ["src/components/ZhidaoCourseDetailPanel.tsx","src/components/YuketangCourseDetailPanel.tsx","src/components/XuexitongPanels.tsx","src/components/UCampusCourseDetailPanel.tsx"]){
    const source=read(file);
    assert.match(source,/<CourseRecordRow/,file);
  }
});

test("command palette exposes a complete accessible combobox and listbox contract",()=>{
  const palette=read("src/ui/CommandPalette.tsx");
  assert.match(palette,/role="combobox"/);
  assert.match(palette,/aria-autocomplete="list"/);
  assert.match(palette,/aria-controls=\{listId\}/);
  assert.match(palette,/aria-activedescendant/);
  assert.match(palette,/role="listbox"/);
  assert.match(palette,/role="option"/);
  assert.match(palette,/aria-selected=\{idx === focusIdx\}/);
  assert.match(palette,/isComposing/);
});

test("sidebar follows overview / direct providers / tools and system grouping",()=>{
 const shell=read("src/ui/AppShell.tsx");
 const app=read("src/App.tsx");
 const navStart=shell.indexOf('<nav className="sf-floating-nav__nav" aria-label="主导航">');
 const footerStart=shell.indexOf('<div className="sf-sidebar-footer">');
 assert.ok(navStart>=0&&footerStart>navStart);
 const navigation=shell.slice(navStart,footerStart);
 const footer=shell.slice(footerStart);
 assert.match(navigation,/renderItem\(workspaceNavigation\[0\]\)/);
 assert.match(navigation,/sf-platform-nav/);
 assert.match(navigation,/sf-platform-list/);
 assert.match(navigation,/platformNavigation\.map\(child=>renderItem\(child\)\)/);
 assert.match(navigation,/favoriteCourses\.map/);
 assert.match(navigation,/sf-tools-section/);
 assert.match(navigation,/title="运行与诊断"/);
 assert.match(navigation,/title="题库中心"/);
 assert.match(navigation,/title="系统设置"/);
 assert.doesNotMatch(navigation,/diagnosticNavigation|sf-diagnostics-toggle/);
 assert.match(footer,/sf-sidebar-update-card/);
 assert.match(footer,/sf-engine-status-card/);
 assert.match(app,/onOpenUpdates=\{\(\)=>openSystemSettings\("updates"\)\}/);
 assert.match(shell,/sf-sidebar-brand-toggle/);
});

test("live task pill preserves an unverified browser-preview state and links active tasks",()=>{
 const shell=read("src/ui/AppShell.tsx"),app=read("src/App.tsx");
 assert.ok(shell.includes('(!isPlatformPage||currentPlatformStatus==="connected")&&(runningTaskCount===null||runningTaskCount>0)'));
 assert.ok(shell.includes('data-state={runningTaskCount===null?"pending":"active"}'));
 assert.ok(shell.includes('运行状态待核验，返回学习总览'));
 assert.ok(shell.includes('onClick={()=>onNavigate(runningTaskCount===null?"home":"tasks")}'));
 assert.ok(shell.includes('"正在运行 "+runningTaskCount+" 项'));
 assert.ok(app.includes("runningTaskCount={desktop&&consentAccepted"));
 assert.ok(app.includes('runtime.tasks.filter(task=>task.state==="running"&&!task.unavailable).length'));
});

test("live pill belongs to the left title context, not a separate center toolbar item",()=>{
 const shell=read("src/ui/AppShell.tsx");
 const context=shell.slice(shell.indexOf('<div className="sf-topbar-context"'),shell.indexOf('<div className="sf-header-actions sf-window-titlebar-actions"'));
 assert.ok(context.includes("<h1 className=\"sf-topbar-title\"")&&context.includes('className="sf-live-pill" role="status"'),"The active-task pill remains in the title context");
});


test("prototype toolbar groups search, theme, activity-backed notifications, refresh and native window controls",()=>{
 const shell=read("src/ui/AppShell.tsx"),shellCss=read("src/ui/shell-2.0.30.css");
 const toolbar=shell.slice(shell.indexOf('<div className="sf-header-actions sf-window-titlebar-actions"'),shell.indexOf('</header>'));
 const order=['className="sf-cmd-trigger"','aria-label={dark?','<NotificationCenter open={noticeOpen} events={activity}','aria-busy={refreshing}','className="sf-window-control-separator"'].map(value=>toolbar.indexOf(value));
 assert.ok(order.every((value,index)=>value>=0&&(index===0||value>order[index-1])));
 assert.doesNotMatch(toolbar,/全部暂停|演示模式|当前通知|sf-topbar-task-action|sf-topbar-primary-action/);
 assert.match(shell,/id:"engine",category:"功能页面" as const,title:"运行与诊断"/);
 assert.match(shellCss,/\.sf-v2-shell \.sf-cmd-trigger\{[^}]*border-radius:999px/);
});


test("sidebar version shortcut opens the real updates settings route without fabricating an update badge",()=>{
 const shell=read("src/ui/AppShell.tsx");
 const app=read("src/App.tsx");
 const shellCss=read("src/ui/shell-2.0.30.css");
 assert.match(shell,/onOpenUpdates\?:\(\)=>void/);
 assert.match(shell,/className="sf-sidebar-update-card"/);
 assert.match(shell,/onClick=\{onOpenUpdates\}/);
 assert.match(shell,/检查更新与查看发布记录/);
 assert.match(shell,/sf-engine-status-card/);
 assert.match(app,/onOpenUpdates=\{\(\)=>openSystemSettings\("updates"\)\}/);
 assert.match(shellCss,/sf-sidebar-update-card/);
 assert.doesNotMatch(shell,/发现新版本|有新版本/);
});


test("topbar live activity uses verified running-task count and opens the task list", () => {
  const shell=read("src/ui/AppShell.tsx");
  const status=shell.slice(shell.indexOf("const liveTaskStatus"),shell.indexOf("const commands"));
  assert.ok(status.includes('runningTaskCount===null'));
  assert.ok(status.includes('"正在运行 "+runningTaskCount+" 项"'));
  const pill=shell.slice(shell.indexOf("{(!isPlatformPage||currentPlatformStatus==="),shell.indexOf('<div className="sf-header-actions'));
  assert.ok(pill.includes('(runningTaskCount===null||runningTaskCount>0)'));
  assert.ok(pill.includes('data-state={runningTaskCount===null?"pending":"active"}'));
  assert.ok(pill.includes('onClick={()=>onNavigate(runningTaskCount===null?"home":"tasks")}'));
  assert.ok(pill.includes('title={runningTaskCount===null?"返回学习总览":"查看正在运行的任务"}'));
});
