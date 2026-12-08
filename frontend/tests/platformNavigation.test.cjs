const test=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs");
const path=require("node:path");
const source=p=>fs.readFileSync(path.join(__dirname,"..","src",p),"utf8");

test("2.0.30 sidebar follows overview → direct platforms → tools and system",()=>{
 const shell=source("ui/AppShell.tsx"),app=source("App.tsx");
 assert.match(shell,/workspaceNavigation:\{id:Page;label:string;icon:LucideIcon\}\[\]=\[\s*\{id:"home",label:"总览与并发"/);
 assert.match(shell,/platformNavigation\.map\(child=>renderItem\(child\)\)/);
 assert.match(shell,/sf-sidebar-section-label">学习平台/);
 assert.match(shell,/id:"platform-xuexitong"/);
 assert.match(shell,/id:"platform-zhidao"/);
 assert.match(shell,/id:"platform-yuketang"/);
 assert.match(shell,/id:"platform-ucampus"/);
 assert.match(shell,/title="运行与诊断"/);
 assert.match(shell,/title="题库中心"/);
 assert.match(shell,/title="系统设置"/);
 assert.match(shell,/sf-engine-status-card/);
 assert.match(shell,/收藏课程/);
 assert.match(shell,/platformStatuses/);
 assert.match(app,/onFavoriteCourseSelect=/);
 assert.doesNotMatch(shell,/sf-diagnostics-toggle|diagnosticNavigation|sf-sidebar-group-link/);
});

test("new dashboard keeps platform-owned login and task panels in the platform workspace",()=>{
 const app=source("App.tsx");
 assert.match(app,/page==="platform-zhidao"&&renderPlatformDetail\("zhidao"\)/);
 assert.match(app,/page==="platform-yuketang"&&renderPlatformDetail\("yuketang"\)/);
 assert.match(app,/renderPlatformLogin\(platform,state\.status/);
 const landing=app.slice(app.indexOf("const renderPlatformDetail="),app.indexOf("async function configureFromPanel"));
 assert.match(landing,/<PlatformAuthView/);
  assert.match(landing,/<SettingsDialog open=/);
 assert.match(landing,/platformLoginExpanded\[platform\]/);
 assert.match(landing,/onClose=\{\(\)=>setPlatformLoginExpanded/);
 assert.match(app,/scopeContent=\{mode==="reauth"\?<YuketangContentPanel/);
 assert.match(landing,/\{accountContent\}/);
 assert.match(landing,/\{renderCourses\(platform\)\}/);
 assert.match(landing,/selected\?renderCourseWorkspace\(selected\):/);
 assert.doesNotMatch(app,/platform-settings|renderPlatformSettings|sf-platform-settings-page/);
 assert.match(app,/function openPlatformAccount\(platform:Platform\)/);
 assert.match(app,/platformLoginExpanded/);
 assert.match(app,/YuketangLoginPanel/);
 assert.match(app,/ZhidaoLoginPanel/);
 assert.doesNotMatch(app,/ZhidaoOfficialPlayerPanel/);
 assert.match(app,/LegacyPlaybackPanel platform="zhidao"/);
 assert.match(app,/YuketangTaskArea courses=\{platforms\.yuketang\.courses\}/);
 const yuketang=source("components/YuketangTaskArea.tsx");
 assert.match(yuketang,/<LegacyPlaybackPanel platform="yuketang"/);
 assert.match(app,/onImported=/);
 assert.match(app,/ZhidaoAccountTools/);
 assert.match(app,/sf-course-verify-strip/);
 assert.doesNotMatch(app,/ZhidaoPlayerMonitor/);
});
test("original settings and cookie import use the Python bridge instead of localStorage",()=>{
 const panel=source("components/YuketangTaskArea.tsx");
 const legacy=source("components/LegacyPlaybackPanel.tsx");
 const login=source("components/ZhidaoMigration.tsx");
 assert.match(panel,/yuketang.settings.get/);
 assert.match(panel,/yuketang.settings.save/);
 assert.match(panel,/LegacyPlaybackPanel platform="yuketang"/);
 const stored=Array.from(panel.matchAll(/localStorage\.setItem\(([^;]+)\);/g),m=>m[1]);
 assert.deepEqual(stored,[],"Opening a second-level dialog must not persist an auto-open flag");
 assert.doesNotMatch(legacy,/localStorage/);
 assert.match(login,/zhidao.cookie.import/);
});


test("Zhidao course detail restores knowledge points and shared-video records",()=>{
 const detail=source("components/ZhidaoCourseDetailPanel.tsx");
 const bridge=source("bridge.ts");
 assert.match(detail,/zhidao\.course\.detail/);
 assert.match(detail,/knowledge-point|知识点/);
 assert.match(detail,/server_completed/);
 assert.match(bridge,/ZhidaoCourseDetail/);
});


test("first-run consent uses native bundled resources and blocks the desktop until accepted",()=>{
 const gate=source("components/StudyFlowConsentGate.tsx");
 const app=source("App.tsx");
 assert.match(gate,/studyflow_consent_status/);
 assert.match(gate,/studyflow_consent_accept/);
 assert.match(gate,/studyflow_read_document/);
 assert.match(gate,/点击“同意并继续使用”即表示你已阅读并同意/);
 assert.doesNotMatch(gate,/type="checkbox"/);
 assert.match(gate,/退出学序/);
 assert.match(gate,/studyflow_exit/);
 assert.doesNotMatch(gate,/studyflow\.consent\.status|studyflow\.consent\.accept|zhidao\.document\.read/);
 assert.match(app,/StudyFlowConsentGate desktop=\{desktop\}/);
 assert.doesNotMatch(app,/ZhidaoPlayerMonitor/);
 assert.match(app,/useRuntimeTasks\(desktop&&consentAccepted\)/);
});


test("2.0.30 sidebar is permanent, collapsible, and retains native window settings",()=>{
 const shell=source("ui/AppShell.tsx");
 const css=source("ui/shell-2.0.30.css");
 assert.match(shell,/<aside className="sf-sidebar-shell sf-sidebar-bg sf-floating-nav" aria-label="主导航">/);
 assert.match(shell,/sf-settings-button/);
 assert.match(shell,/setSidebarCollapsed/);
 assert.match(css,/grid-template-columns:216px minmax\(0,1fr\)/);
 assert.match(css,/grid-template-columns:68px minmax\(0,1fr\)/);
 assert.match(css,/grid-row:1 \/ -1/);
 assert.match(css,/\.sf-v2-shell \.sf-floating-nav \.nav/);
 assert.match(shell,/PanelLeftClose/);
 assert.doesNotMatch(shell,/handleTriggerClick|onPointerEnter/);
 assert.doesNotMatch(css,/sf-floating-nav__trigger|sf-floating-nav__panel/);
});

test("course details use one workspace and keep verified progress inside it",()=>{
 const app=source("App.tsx");
 const lesson=source("components/ZhidaoCourseDetailPanel.tsx");
 const server=source("components/ZhidaoProgressPanel.tsx");
 const simulation=source("components/LegacyPlaybackPanel.tsx");
 const log=source("components/ZhidaoActivityPanel.tsx");
 const yuketang=source("components/YuketangTaskArea.tsx");
 const css=source("ui/foundation.css"),shellCss=source("ui/shell-2.0.30.css");
 assert.match(app,/renderCourseWorkspace/);
 assert.doesNotMatch(app,/sf-course-total-progress/);
 assert.match(app,/<section className="sf-course-playback-stage" aria-label=\{catalogOnly\?"任务模块状态":"播放控制"\}>/);
 assert.match(app,/<DualTrackProgressBar confirmedPct=\{metric\.percent\} sentPct=\{sentPct\}/);
 assert.doesNotMatch(app,/hideCourseContext|currentCourseTitle=|courseProgress=/);
  assert.match(app,/const commandCourses=courses\.filter\(course=>!course\.stale&&platforms\[course\.platform\]\.status==="connected"\)/);
 assert.doesNotMatch(app,/headerTitle=\{workspaceCourse\?"课程详情":undefined\}/);
 assert.match(app,/activeSelectedCourse/);
 assert.match(app,/<ZhidaoActivityPanel embedded events=/);
 assert.match(app,/courseId=\{course\.course_id\}.*detailMode/s);
 assert.match(lesson,/zhidao\.course\.detail/);
 assert.match(lesson,/章节进度/);
 assert.doesNotMatch(lesson,/detail\.percent\.toFixed/);
 assert.match(server,/courseId\?:string/);
 assert.match(server,/detailMode/);
 assert.match(simulation,/sf-detail-simulation-only/);
 assert.match(simulation,/courseId\?:string/);
 assert.match(log,/expandedByDefault/);
 assert.doesNotMatch(yuketang,/open=\{detailMode\}/);
 assert.match(simulation,/sf-detail-live/);
 assert.match(css,/sf-ykt-live\.sf-detail-live \.sf-ykt-live-grid/);
 assert.match(css,/\.sf-course-workspace>section\{margin:0\}/);
 assert.match(shellCss,/\.sf-workspace-header/);
 assert.match(css,/\.sf-fold-body\[hidden\]/);
 assert.match(css,/sf-zd-detail-list-expanded/);
});


test("logout clears the selected course workspace for the affected platform",()=>{
 const app=source("App.tsx").replace(/\r\n/g,"\n");
 assert.ok(app.includes('setSelectedCourse(previous=>previous?.platform===platform?null:previous);'));
 assert.ok(app.includes('await request<{cleared:boolean}>({operation:"yuketang.clear"});\n      invalidatePlatform("yuketang",true);'));
 assert.ok(app.includes('      await refresh();\n      setNotice("已清除学序保存的雨课堂凭据；原版客户端不受影响。");'));
 assert.match(app,/function invalidatePlatform\(platform:Platform, resetStatus = false\)/);
 assert.match(app,/resetStatus\s*\?\s*initialPlatforms\[platform\]\s*:\s*\{\.\.\.previous\[platform\],courses:\[\]\}/);
 assert.ok(app.includes('onDataChanged={()=>{invalidatePlatform("zhidao",true);void refresh();}}'));
});


test("engine workspace consolidates runtime tasks, execution records and operation logs",()=>{
 const shell=source("ui/AppShell.tsx"),app=source("App.tsx");
 assert.match(shell,/id:"engine",category:"功能页面"/);
 assert.match(app,/page==="engine"&&<section className="sf-engine-workspace"/);
 assert.match(app,/engineTab==="tasks"&&renderTasks\(\)/);
 assert.match(app,/engineTab==="records"&&<ExecutionRecordsView/);
 assert.match(app,/engineTab==="logs"&&<OperationLogsView/);
 assert.match(app,/openEngineTab\("tasks"\)/);
});

test("live pill uses verified active task count while video slot evidence remains separate",()=>{
 const shell=source("ui/AppShell.tsx"),app=source("App.tsx");
 assert.match(shell,/runningTaskCount/);
 assert.match(shell,/正在运行 "\+runningTaskCount\+" 项/);
 assert.match(app,/runningTaskCount=\{desktop&&consentAccepted/);
 assert.match(app,/runtime\.tasks\.filter\(task=>task\.state==="running"&&!task\.unavailable\)\.length/);
 assert.match(app,/slotsFullyObserved/);
 assert.match(app,/item\.kind==="video"&&item\.state==="running"/);
});
