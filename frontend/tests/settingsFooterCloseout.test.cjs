const test=require("node:test"),assert=require("node:assert/strict");
const fs=require("node:fs"),path=require("node:path");
const src=p=>fs.readFileSync(path.join(__dirname,"..","src",p),"utf8");

test("settings actions stay in a dedicated footer, independent of scrollable content",()=>{
 const dialog=src("ui/SettingsDialog.tsx"),css=src("ui/settingsDialog.css");
 assert.match(dialog,/footer\?:ReactNode/);
 assert.match(dialog,/\{footer&&<footer className="sf-settings-modal-footer">\{footer\}<\/footer>\}/);
 assert.match(dialog,/sf-settings-modal-body" ref=\{body\}>\{children\}<\/div>/);
 assert.match(css,/\.sf-settings-modal-body\{[^}]*overflow-y:auto/);
 assert.match(css,/\.sf-settings-modal-footer\{[^}]*flex:none/);
 assert.match(css,/@media\(max-width:650px\)\{/);
});

test("ZHS parameters retain original save handlers and show a single save button in the footer",()=>{
 const source=src("components/ZhsTaskSettingsPanel.tsx");
 assert.match(source,/<SettingsDialog open=\{opened\} dark=\{dark\} title="本课参数设置" drawer/);
 assert.match(source,/footer=\{<div className="actions">/);
 assert.equal((source.match(/<Save size=\{15\}\/>保存参数/g)||[]).length,1);
 assert.equal((source.match(/onClick=\{\(\)=>void load\(\)\}><RefreshCw size=\{15\}\/>重新读取/g)||[]).length,1);
 assert.match(source,/onClick=\{\(\)=>void restoreDefaults\(\)\}/);
 assert.match(source,/disabled=\{!desktop\|\|busy\|\|!valid\|\|!dirty\}/);
});

test("course diagnostics remain separate and the obsolete platform settings action is gone",()=>{
 const app=src("App.tsx");
 assert.doesNotMatch(app,/renderPlatformSettings|platform-settings|settingsDraft|sf-platform-settings-page/);
 assert.match(app,/openEngineTab\("logs"\)/);
 assert.match(app,/className="secondary sf-course-logs-action"/);
 assert.doesNotMatch(app,/className="sf-platform-toolbar actions"/);
 const list=src("ui/PlatformCourseList.tsx");
 assert.match(list,/sf-platform-sync-action/);
 assert.match(list,/<PlatformSessionFooter/);
 assert.doesNotMatch(app,/sf-platform-settings-action|sf-course-platform-settings-action/);
});
