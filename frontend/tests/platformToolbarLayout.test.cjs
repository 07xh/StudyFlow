const test=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs");
const path=require("node:path");
const source=file=>fs.readFileSync(path.join(__dirname,"..","src",file),"utf8");

test("platform toolbar keeps account and sync controls in one ordered row without legacy platform settings",()=>{
  const app=source("App.tsx");
  const css=source("style.css");
  const start=app.indexOf('className="sf-platform-toolbar actions"');
  const split=app.indexOf('className="sf-platform-split"',start);
  const block=app.slice(start,split);
  assert.ok(block.length>0);
  const account=block.indexOf("账号与连接"),sync=block.indexOf("同步课程列表");
  assert.ok(account>=0&&sync>account,"account and synchronization remain together");
  assert.doesNotMatch(block,/平台设置|sf-platform-settings-action/,"the obsolete platform-wide settings destination is removed");
  assert.doesNotMatch(block,/打开课程列表/,"the platform landing already contains the course list");
  assert.match(block,/role="group" aria-label="平台操作"/);
  assert.doesNotMatch(block,/>平台设置</);
  assert.match(css,/\.sf-shell \.sf-platform-toolbar\.actions\{[\s\S]*?flex-wrap:nowrap/);
  assert.match(css,/\.sf-shell \.sf-platform-toolbar\.actions>button\{[\s\S]*?white-space:nowrap/);
  assert.match(css,/\.sf-shell \.sf-platform-toolbar\.actions>button:first-child\{margin-left:auto\}/);
  assert.match(css,/overflow-x:auto/);
});

test("platform account and classroom scope stay inside the platform workspace; parameters stay course-scoped",()=>{
  const app=source("App.tsx");
  const ykt=source("components/YuketangTaskArea.tsx");
  assert.doesNotMatch(app,/renderPlatformSettings|platform-settings|sf-platform-settings-page|sf-settings-menu/);
  assert.match(app,/function openPlatformAccount\(platform:Platform\)/);
  const landing=app.slice(app.indexOf("const renderPlatformDetail="),app.indexOf("async function configureFromPanel"));
  assert.match(landing,/<PlatformCard[\s\S]*variant="account"/);
  assert.match(landing,/platformLoginExpanded\[platform\]/);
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
  assert.ok(courseToolbar.indexOf("本课参数")<courseToolbar.indexOf("同步课程列表"),
    "course parameters, list navigation and course sync share the same toolbar row");
  assert.doesNotMatch(course,/sf-course-platform-settings-action|>平台设置</);
  assert.match(app,/<YuketangTaskArea courses=\{platforms\.yuketang\.courses\} view="settings"/);
  assert.match(ykt,/view\?:"player"\|"settings"/);
  assert.match(ykt,/if\(view==="player"\)return <LegacyPlaybackPanel/);
  assert.doesNotMatch(ykt,/settingsOpen|view="both"|sf-inline-settings/);
  assert.match(ykt,/return <section className="sf-course-prototype-form sf-course-parameter-form sf-yuketang-settings-panel"/);
});
test("2.0.30 frame preserves native window controls inside the unified 52px topbar",()=>{
  const shell=source("ui/AppShell.tsx");
  const css=source("ui/shell-2.0.30.css");
  const windowConfig=JSON.parse(fs.readFileSync(path.join(__dirname,"..","..","src-tauri","tauri.conf.json"),"utf8"));
  const capabilities=JSON.parse(fs.readFileSync(path.join(__dirname,"..","..","src-tauri","capabilities","default.json"),"utf8"));
  assert.equal(windowConfig.app.windows[0].decorations,false,"Custom window controls require undecorated window chrome");
  for(const permission of ["core:window:allow-close","core:window:allow-minimize","core:window:allow-toggle-maximize","core:window:allow-start-dragging"])
    assert.ok(capabilities.permissions.includes(permission));
  assert.match(shell,/data-tauri-drag-region/);
  assert.match(shell,/sf-window-titlebar-actions/);
  assert.equal((shell.match(/sf-settings-button/g)||[]).length,1,"System settings has one dedicated navigation entry");
  assert.match(shell,/sf-settings-button[^>]*onClick=\{onOpenSettings\}/);
  assert.match(shell,/aria-label="系统设置"[^>]*onClick=\{onOpenSettings\}/);
  assert.match(shell,/const isPlatformCoursePage=/,"Course progress is restricted to platform course pages, not platform settings");
  assert.match(shell,/getCurrentWindow\(\)\.minimize\(\)/);
  assert.match(shell,/getCurrentWindow\(\)\.toggleMaximize\(\)/);
  assert.match(shell,/getCurrentWindow\(\)\.close\(\)/);
  assert.match(css,/grid-template-rows:52px minmax\(0,1fr\)/);
  assert.match(css,/\.sf-workspace-header\{[^}]*grid-column:2;grid-row:1/s);
  assert.match(css,/\.main\{[^}]*grid-column:2;grid-row:2/s);
  assert.match(css,/overflow-y:auto/);
});
