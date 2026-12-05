const test=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs");
const path=require("node:path");
const source=file=>fs.readFileSync(path.join(__dirname,"..","src",file),"utf8");

test("platform toolbar keeps settings and sync in one ordered row without a duplicate course-list button",()=>{
  const app=source("App.tsx");
  const css=source("style.css");
  const block=app.slice(app.indexOf('className="sf-platform-toolbar actions"'),app.indexOf('      <div className="sf-platform-split">'));
  assert.ok(block.length>0);
  const account=block.indexOf("账号与连接"),settings=block.indexOf("平台设置"),sync=block.indexOf("同步课程列表");
  assert.ok(account>=0&&settings>account&&sync>settings,"account, settings and synchronization remain together");
  assert.doesNotMatch(block,/打开课程列表/,"the platform landing already contains the course list");
  assert.match(block,/role="group" aria-label="平台操作"/);
  assert.ok(block.includes("<SlidersHorizontal size={15}/>"));
  assert.match(css,/\.sf-shell \.sf-platform-toolbar\.actions\{[\s\S]*?flex-wrap:nowrap/);
  assert.match(css,/\.sf-shell \.sf-platform-toolbar\.actions>button\{[\s\S]*?white-space:nowrap/);
  assert.match(css,/\.sf-shell \.sf-platform-toolbar\.actions>button:first-child\{margin-left:auto\}/);
  assert.match(css,/overflow-x:auto/);
});

test("platform settings open separately without duplicating the main workspace controls",()=>{
  const app=source("App.tsx");
  const ykt=source("components/YuketangTaskArea.tsx");
  assert.match(app,/const renderPlatformSettings=\(platform:Platform\)=>/);
  assert.doesNotMatch(app,/<SettingsDialog open=\{platformSettingsOpen===platform\}/,
    "platform-level settings must not render as a dialog");
  assert.match(app,/page==="platform-settings"&&platformSettingsOpen&&renderPlatformSettingsPage\(platformSettingsOpen\)/);
  assert.match(app,/className="sf-system-settings-page sf-platform-settings-page"/);
  assert.match(app,/id="platform:zhidao:defaults"/);
  assert.match(app,/id="platform:zhidao:progress"/);
  assert.match(app,/id="platform:zhidao:data"/);
  assert.match(app,/<YuketangTaskArea courses=\{platforms\.yuketang\.courses\} view="settings"/);
  assert.match(ykt,/view\?:"player"\|"settings"/);
  assert.match(ykt,/if\(view==="player"\)return <LegacyPlaybackPanel/);
  assert.doesNotMatch(ykt,/settingsOpen|view="both"|sf-inline-settings/);
  assert.match(ykt,/return <section className="legacy-playback-panel sf-yuketang-settings-panel"/);
  assert.doesNotMatch(app,/id="platform:yuketang:tasks"/);
  const settingsBlock=app.slice(app.indexOf('const renderPlatformSettings='),app.indexOf('const renderPlatformDetail='));
  const landingBlock=app.slice(app.indexOf('const renderPlatformDetail='),app.indexOf('async function configureFromPanel'));
  assert.match(settingsBlock,/<PlatformCard/);
  assert.doesNotMatch(settingsBlock,/id="platform:zhidao:tasks"/);
  assert.match(settingsBlock,/打开学习任务/);
  assert.match(settingsBlock,/id="platform:yuketang:content"/);
  assert.doesNotMatch(landingBlock,/<PlatformCard|<YuketangContentPanel|<RuntimeTaskList|<YuketangTaskArea/);
  assert.match(landingBlock,/\{renderCourses\(platform\)\}/);
  assert.match(landingBlock,/selected\?renderCourseWorkspace\(selected\):/);
});

test("2.0.30 frame preserves native window controls and fixed platform header",()=>{
  const shell=source("ui/AppShell.tsx");
  const css=source("ui/desktop-2.0.30.css");
  const windowConfig=JSON.parse(fs.readFileSync(path.join(__dirname,"..","..","src-tauri","tauri.conf.json"),"utf8"));
  const capabilities=JSON.parse(fs.readFileSync(path.join(__dirname,"..","..","src-tauri","capabilities","default.json"),"utf8"));
  assert.equal(windowConfig.app.windows[0].decorations,false,"Custom titlebar cannot coexist with native titlebar");
  for(const permission of ["core:window:allow-close","core:window:allow-minimize","core:window:allow-toggle-maximize","core:window:allow-start-dragging"])
    assert.ok(capabilities.permissions.includes(permission));
  assert.match(shell,/data-tauri-drag-region/);
  assert.match(shell,/sf-window-titlebar-actions/);
  assert.equal((shell.match(/sf-settings-button/g)||[]).length,1,"The titlebar keeps one settings shortcut");
  assert.match(shell,/sf-settings-button[^>]*onClick=\{onOpenSettings\}/);
  assert.match(shell,/aria-label="系统设置"[^>]*onClick=\{onOpenSettings\}/);
  assert.match(shell,/page==="platform-zhidao"\|\|page==="platform-yuketang"\|\|page==="platform-xuexitong"\|\|page==="platform-ucampus"/,
    "The top course picker must be hidden on the platform settings page");
  assert.match(shell,/getCurrentWindow\(\)\.minimize\(\)/);
  assert.match(shell,/getCurrentWindow\(\)\.toggleMaximize\(\)/);
  assert.match(shell,/getCurrentWindow\(\)\.close\(\)/);
  assert.match(shell,/sf-workspace-empty-progress/);
  assert.match(shell,/<small>\{currentPlatform\?"当前学习平台":"工作区"\}<\/small>/);
  assert.match(shell,/<strong>\{currentPlatform\?\?"学序工作区"\}<\/strong>/,
    "the top-left context must not repeat the all-platform page title");
  assert.match(css,/grid-template-rows:34px auto minmax\(0,1fr\)/);
  assert.match(css,/\.sf-workspace-header\{[^}]*grid-column:2;grid-row:2/s);
  assert.match(css,/\.main\{[^}]*grid-column:2;grid-row:3/s);
  assert.match(css,/overflow-y:auto/);
});
