const test=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs");
const path=require("node:path");
const source=file=>fs.readFileSync(path.join(__dirname,"..","src",file),"utf8");

test("platform course master pane keeps account, settings and sync controls in a clear order",()=>{
  const app=source("App.tsx");
  const css=source("ui/theme-2.0.30.css");
  const start=app.indexOf('className="sf-course-master-actions"');
  const end=app.indexOf("</footer>",start);
  const block=app.slice(start,end);
  assert.ok(start>=0&&end>start);
  const account=block.indexOf("账号与连接"),settings=block.indexOf("平台设置"),sync=block.indexOf("同步课程");
  assert.ok(account>=0&&settings>account&&sync>settings,"account, settings and synchronization remain ordered");
  assert.match(block,/role="group" aria-label="平台操作"/);
  assert.ok(block.includes("<SlidersHorizontal size={14}/>"));
  assert.match(css,/\.sf-course-master-actions\s*\{[\s\S]*?display:grid;grid-template-columns:repeat\(2,minmax\(0,1fr\)\)/);
  assert.match(css,/\.sf-course-master-actions button:last-child\s*\{[\s\S]*?grid-column:1\/-1/);
});


test("platform settings open separately without duplicating the main workspace controls",()=>{
  const app=source("App.tsx");
  const ykt=source("components/YuketangTaskArea.tsx");
  assert.match(app,/const renderPlatformSettings=\(platform:Platform\)=>/);
  assert.match(app,/<SettingsDialog open=\{platformSettingsOpen===platform\}/);
  assert.match(app,/platformSettingsOpen===platform&&renderPlatformSettings\(platform\)/);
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
  assert.match(landingBlock,/renderCourses\(platform,selected\?\.course_id\?\?""\)/);
  assert.match(landingBlock,/selected\?renderCourseWorkspace\(selected\):<div className="sf-course-empty-stage">/);
});

test("Prototype frame preserves native window controls and a unified topbar",()=>{
  const shell=source("ui/AppShell.tsx");
  const css=source("ui/prototype-shell.css");
  const windowConfig=JSON.parse(fs.readFileSync(path.join(__dirname,"..","..","src-tauri","tauri.conf.json"),"utf8"));
  const capabilities=JSON.parse(fs.readFileSync(path.join(__dirname,"..","..","src-tauri","capabilities","default.json"),"utf8"));
  assert.equal(windowConfig.app.windows[0].decorations,false,"Custom titlebar cannot coexist with native titlebar");
  for(const permission of ["core:window:allow-close","core:window:allow-minimize","core:window:allow-toggle-maximize","core:window:allow-start-dragging"])
    assert.ok(capabilities.permissions.includes(permission));
  assert.match(shell,/data-tauri-drag-region/);
  assert.match(shell,/sf-prototype-nativebar/);
  assert.equal((shell.match(/aria-label="应用设置"/g)||[]).length,1,"Global settings must not repeat");
  assert.match(shell,/getCurrentWindow\(\)\.minimize\(\)/);
  assert.match(shell,/getCurrentWindow\(\)\.toggleMaximize\(\)/);
  assert.match(shell,/getCurrentWindow\(\)\.close\(\)/);
  assert.match(shell,/sf-prototype-topbar/);
  assert.match(css,/\.sf-prototype-topbar\s*\{position:sticky/);
  assert.match(css,/#app-shell>main\s*\{[^}]*overflow:auto/);
});
