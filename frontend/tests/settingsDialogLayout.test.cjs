const test=require("node:test"),assert=require("node:assert/strict");
const fs=require("node:fs"),path=require("node:path");
const source=file=>fs.readFileSync(path.join(__dirname,"..","src",file),"utf8");

test("platform account and course parameters use their owning workspace; no legacy settings route remains",()=>{
 const app=source("App.tsx"),shell=source("ui/AppShell.tsx");
 assert.doesNotMatch(app,/platform-settings|renderPlatformSettings|sf-platform-settings-page/);
 assert.doesNotMatch(shell,/platform-settings/);
 assert.match(app,/function openPlatformAccount\(platform:Platform\)/);
 assert.match(app,/<PlatformAuthView/);
  assert.match(app,/<SettingsDialog open=\{platformLoginExpanded\[platform\]\}/);
 assert.match(app,/scopeContent=\{mode==="reauth"\?<YuketangContentPanel/);
 assert.match(app,/className="secondary sf-course-settings-action"/);
 assert.doesNotMatch(app,/sf-course-platform-settings-action/);
});
test("course parameters use a right drawer and platform settings retain their workspace",()=>{
  const zhs=source("components/ZhsTaskSettingsPanel.tsx");
  const ykt=source("components/YuketangTaskArea.tsx");
  const legacy=source("components/LegacyPlaybackPanel.tsx");
  assert.match(zhs,/<SettingsDialog open=\{opened\} dark=\{dark\} title="本课参数设置" drawer/);
  assert.match(source("components/XuexitongHeartbeatPanel.tsx"),/<SettingsDialog open=\{parametersOpen\} dark=\{dark\} drawer/);
  assert.match(source("ui/SettingsDialog.tsx"),/drawer\?" sf-course-settings-drawer":""/);
  assert.doesNotMatch(ykt,/<SettingsDialog|settingsOpen/);
  assert.match(ykt,/if\(view==="player"\)return <LegacyPlaybackPanel/);
  assert.match(legacy,/<ZhsTaskSettingsPanel/);
  assert.match(legacy,/startUnavailableReason/);
  assert.match(ykt,/return <section className="sf-course-prototype-form sf-course-parameter-form sf-yuketang-settings-panel"/);
  assert.doesNotMatch(ykt,/legacy-option-grid|legacy-flags|legacy-playback-panel sf-yuketang-settings-panel/);
  assert.match(zhs,/className="sf-course-prototype-form sf-course-parameter-form sf-zhs-settings-panel"/);
  assert.doesNotMatch(zhs,/legacy-option-grid|legacy-flags|legacy-playback-panel/);
});
test("course activity and diagnostics open separately from running controls",()=>{
  const app=source("App.tsx");
  assert.match(app,/<SettingsDialog open=\{courseLogsOpen\}/);
  assert.match(app,/title=\{course.title\+" · 日志与诊断"\}/);
  assert.doesNotMatch(app,/id=\{scope\+"logs"\}/);
});


test("Yuketang advanced settings are grouped without changing the existing field handlers",()=>{
 const sourceText=source("components/YuketangTaskArea.tsx");
 const section=sourceText.slice(sourceText.indexOf('常用播放参数'));
 const advanced=section.indexOf('进阶与诊断参数');
 assert.ok(advanced>0);
 assert.doesNotMatch(section.slice(0,advanced),/heartbeat_interval|test_video_count|test_mode/);
 for(const field of ["heartbeat_interval","test_video_count","test_mode","debug"])assert.ok(section.slice(advanced).includes(field));
 assert.match(section,/onClick=\{\(\)=>void save\(\)\}/);
});
