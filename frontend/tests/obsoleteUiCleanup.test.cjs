const test=require("node:test"),assert=require("node:assert/strict");
const fs=require("node:fs"),path=require("node:path");
const src=p=>fs.readFileSync(path.join(__dirname,"..","src",p),"utf8");

test("legacy platform settings route is removed; course parameter drawers remain the only parameter entry",()=>{
 const app=src("App.tsx"),shell=src("ui/AppShell.tsx"),settings=src("ui/systemSettings.css");
 assert.doesNotMatch(app,/renderPlatformSettings|platform-settings|sf-platform-settings-page|sf-settings-menu/);
 assert.doesNotMatch(shell,/platform-settings/);
 assert.doesNotMatch(settings,/sf-platform-settings-page|sf-platform-settings-nav|sf-platform-settings-content/);
 assert.match(app,/function openPlatformAccount\(platform:Platform\)/);
 assert.match(app,/if\(state.status!=="connected"\)return <PlatformAuthView/);
 assert.match(app,/<SettingsDialog open=\{platformLoginExpanded\[platform\]\} dark=\{dark\}/);
 assert.match(app,/scopeContent=\{mode==="reauth"\?<YuketangContentPanel/);
 assert.match(app,/className="secondary sf-course-settings-action"/);
 assert.doesNotMatch(app,/sf-course-platform-settings-action/);
 assert.match(app,/const renderTasks=\(\)=> <RuntimeTaskList/);
 assert.match(app,/openEngineTab\("tasks"\)/);
});
test("Rain Classroom player and parameter drawer are mounted once each, without a duplicate platform settings view",()=>{
 const app=src("App.tsx"),area=src("components/YuketangTaskArea.tsx");
 assert.equal((app.match(/<YuketangTaskArea\b/g)||[]).length,2);
 assert.equal((app.match(/<YuketangTaskArea[^>]+view="settings"/g)||[]).length,1);
 assert.equal((app.match(/<YuketangTaskArea[^>]+view="player"/g)||[]).length,1);
 assert.match(app,/<YuketangTaskArea[^>]+view="settings"/);
 assert.match(app,/<YuketangTaskArea[^>]+view="player"/);
 assert.match(area,/view\?:"player"\|"settings"/);
 assert.match(area,/if\(view==="player"\)return <LegacyPlaybackPanel/);
 assert.doesNotMatch(area,/settingsOpen|view="both"|<SettingsDialog|sf-inline-settings/);
 assert.match(area,/yuketang\.settings\.get/);
 assert.match(area,/yuketang\.settings\.save/);
});
test("orphaned old inline player and route styles are removed",()=>{
 const shell=src("ui/foundation.css"),style=src("style.css");
 assert.doesNotMatch(shell,/sf-inline-settings>\.sf-yuketang-settings-panel/);
 assert.doesNotMatch(shell,/sf-inline-settings>\.sf-zd-player-settings/);
 assert.doesNotMatch(shell,/sf-inline-settings__toggle>svg:last-child\.is-open/);
 assert.doesNotMatch(style,/sf-platform-settings-action\.is-active/);
 assert.doesNotMatch(style,/sf-platform-settings-heading/);
});
