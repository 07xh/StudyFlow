const test=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs");
const path=require("node:path");
const source=file=>fs.readFileSync(path.join(__dirname,"..","src",file),"utf8");

test("platform account and sync actions are integrated into the master-detail course list",()=>{
  const app=source("App.tsx");
  const list=source("ui/PlatformCourseList.tsx");
  const css=source("ui/workspace-2.0.30.css");
  assert.doesNotMatch(app,/sf-platform-toolbar/);
  assert.match(app,/onSync=\{\(\)=>void sync\(platform,true\)\}/);
  assert.match(app,/onOpenAccount=\{\(\)=>setPlatformLoginExpanded/);
  assert.match(list,/sf-platform-course-heading/);
  assert.match(list,/sf-platform-sync-action/);
  assert.match(list,/sf-master-account-action/);
  assert.match(css,/\.sf-platform-course-heading/);
  assert.match(css,/\.sf-master-account-action/);
  assert.doesNotMatch(source("style.css"),/sf-platform-toolbar/);
});

test("platform account and classroom scope stay in a connection dialog; course parameters remain course-scoped",()=>{
  const app=source("App.tsx");
  const ykt=source("components/YuketangTaskArea.tsx");
  const landing=app.slice(app.indexOf("const renderPlatformDetail="),app.indexOf("async function configureFromPanel"));
  assert.match(app,/function openPlatformAccount\(platform:Platform\)/);
  assert.match(landing,/<SettingsDialog open=\{platformLoginExpanded\[platform\]\} dark=\{dark\}/);
  assert.match(landing,/renderPlatformLogin\(platform\)/);
  assert.match(landing,/<YuketangContentPanel/);
  assert.match(landing,/id="platform:yuketang:content"/);
  assert.match(landing,/\{renderCourses\(platform\)\}/);
  assert.match(landing,/selected\?renderCourseWorkspace\(selected\):/);
  assert.doesNotMatch(landing,/sf-platform-settings-action|>平台设置</);
  const course=app.slice(app.indexOf("const renderCourseWorkspace="),app.indexOf("const activeSelectedCourse="));
  assert.match(course,/sf-course-settings-action/);
  const courseToolbar=course.slice(course.indexOf('className="sf-course-detail-topline"'),course.indexOf('className="sf-course-playback-stage"'));
  assert.ok(courseToolbar.includes("sf-course-back")&&courseToolbar.includes("打开课程列表"));
  assert.ok(courseToolbar.includes("sf-course-settings-action")&&courseToolbar.includes("本课参数"));
  assert.ok(courseToolbar.includes("sf-course-sync-action")&&courseToolbar.includes("同步课程列表"));
  assert.ok(courseToolbar.includes("sync(course.platform,true)"));
  assert.ok(courseToolbar.indexOf("打开课程列表")<courseToolbar.indexOf("本课参数"));
  assert.ok(courseToolbar.indexOf("本课参数")<courseToolbar.indexOf("同步课程列表"));
  assert.doesNotMatch(course,/sf-course-platform-settings-action|>平台设置</);
  assert.match(app,/<YuketangTaskArea courses=\{platforms\.yuketang\.courses\} view="settings"/);
  assert.match(ykt,/view\?:\"player\"\|\"settings\"/);
  assert.match(ykt,/if\(view===\"player\"\)return <LegacyPlaybackPanel/);
  assert.doesNotMatch(ykt,/settingsOpen|view="both"|sf-inline-settings/);
  assert.match(ykt,/return <section className="sf-course-prototype-form sf-course-parameter-form sf-yuketang-settings-panel"/);
});

test("52px topbar keeps native window controls without a second platform progress strip",()=>{
  const shell=source("ui/AppShell.tsx");
  const css=source("ui/shell-2.0.30.css");
  const windowConfig=JSON.parse(fs.readFileSync(path.join(__dirname,"..","..","src-tauri","tauri.conf.json"),"utf8"));
  const capabilities=JSON.parse(fs.readFileSync(path.join(__dirname,"..","..","src-tauri","capabilities","default.json"),"utf8"));
  assert.equal(windowConfig.app.windows[0].decorations,false);
  for(const permission of ["core:window:allow-close","core:window:allow-minimize","core:window:allow-toggle-maximize","core:window:allow-start-dragging"])
    assert.ok(capabilities.permissions.includes(permission));
  assert.match(shell,/data-tauri-drag-region/);
  assert.match(shell,/sf-window-titlebar-actions/);
  assert.equal((shell.match(/sf-settings-button/g)||[]).length,1);
  assert.match(shell,/sf-settings-button[^>]*onClick=\{onOpenSettings\}/);
  assert.doesNotMatch(shell,/isPlatformCoursePage|sf-context-progress-strip|currentCourseTitle/);
  assert.match(shell,/!isPlatformPage&&<NoticeBanner/);
  assert.match(shell,/getCurrentWindow\(\)\.minimize\(\)/);
  assert.match(shell,/getCurrentWindow\(\)\.toggleMaximize\(\)/);
  assert.match(shell,/getCurrentWindow\(\)\.close\(\)/);
  assert.match(css,/grid-template-rows:52px minmax\(0,1fr\)/);
  assert.match(css,/\.sf-workspace-header\{[^}]*grid-column:2;grid-row:1/s);
  assert.match(css,/\.main\{[^}]*grid-column:2;grid-row:2/s);
  assert.match(css,/overflow-y:auto/);
});
