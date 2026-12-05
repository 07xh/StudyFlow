const test=require("node:test"),assert=require("node:assert/strict");
const fs=require("node:fs"),path=require("node:path");
const source=file=>fs.readFileSync(path.join(__dirname,"..","src",file),"utf8");

test("platform settings use a dedicated workspace route, not a modal",()=>{
  const app=source("App.tsx"),shell=source("ui/AppShell.tsx");
  assert.match(app,/page==="platform-settings"&&platformSettingsOpen&&renderPlatformSettingsPage/);
  assert.match(app,/className="sf-system-settings-page sf-platform-settings-page"/);
  assert.doesNotMatch(app,/<SettingsDialog open=\{platformSettingsOpen===platform\}/);
  assert.match(app,/function closePlatformSettings\(\)[\s\S]*setPage\("platform-"\+platform as Page\)/);
  for(const name of ["account","parameters","advanced"])assert.match(app,new RegExp('platformSettingsSection==="'+name+'"'));
  assert.match(shell,/"platform-settings"/);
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
  assert.match(ykt,/return <section className="legacy-playback-panel sf-yuketang-settings-panel sf-course-parameter-form"/);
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
