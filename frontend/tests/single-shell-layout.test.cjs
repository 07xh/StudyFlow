const test=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs");
const path=require("node:path");

const read=relative=>fs.readFileSync(path.join(__dirname,"..","src",relative),"utf8");

test("2.0.30 workspace uses a 52px unified topbar and full-height collapsible sidebar",()=>{
  const shell=read("ui/AppShell.tsx");
  const css=read("ui/shell-2.0.30.css");
  const sidebar=shell.indexOf('<aside className="sf-sidebar-shell sf-sidebar-bg sf-floating-nav" aria-label="主导航">');
  const header=shell.indexOf('<header className="sf-header sf-workspace-header"');
  const main=shell.indexOf('<main className="main" id="main-content">');
  assert.ok(sidebar>=0&&header>sidebar&&main>header);
  assert.doesNotMatch(shell,/isPlatformCoursePage|sf-context-progress-strip|currentCourseTitle|platformOverview/);
  assert.match(shell,/!isPlatformPage&&<NoticeBanner/);
  assert.match(shell,/import "\.\/foundation\.css";\s*import "\.\/shell-2\.0\.30\.css";/);
  assert.match(css,/gap:0;width:100%;height:100vh/);
  assert.match(css,/grid-template-rows:52px minmax\(0,1fr\)/);
  assert.match(css,/border:0;border-right:1px solid var\(--sf-border\);border-radius:0/);
  assert.match(css,/height:52px;min-height:52px/);
  assert.match(css,/\.sf-floating-nav\{[^}]*grid-column:1;grid-row:1 \/ -1/s);
  assert.match(css,/\.sf-workspace-header\{[^}]*grid-column:2;grid-row:1/s);
  assert.match(css,/\.main\{[^}]*grid-column:2;grid-row:2/s);
});

test("selected course keeps progress evidence in its detail workspace without a duplicate global strip",()=>{
  const app=read("App.tsx");
  assert.match(app,/const metric=courseMetric\(course,courseSummary\)/);
  assert.match(app,/<DualTrackProgressBar confirmedPct=\{metric\.percent\} sentPct=\{sentPct\}/);
  assert.doesNotMatch(app,/hideCourseContext|currentCourseTitle=|courseProgress=|platformProgressOverview/);
  assert.doesNotMatch(app,/headerTitle=\{workspaceCourse\?"课程详情":undefined\}/);
  assert.match(app,/course\.platform==="zhidao"&&<ZhidaoProgressPanel key=\{"server:"\+course\.course_id\}/);
  assert.doesNotMatch(app,/sf-course-total-progress/);
  assert.match(app,/<section className="sf-course-playback-stage" aria-label=\{catalogOnly\?"任务模块状态":"播放控制"\}>/);
  assert.match(app,/<SettingsDialog open=\{courseLogsOpen\}/);
});
