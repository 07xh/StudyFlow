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
test("course and platform parameter controls open a shared dialog without unmounting the runner",()=>{
  const zhs=source("components/ZhsTaskSettingsPanel.tsx");
  const ykt=source("components/YuketangTaskArea.tsx");
  const legacy=source("components/LegacyPlaybackPanel.tsx");
  assert.match(zhs,/<SettingsDialog open=\{opened\}/);
  assert.doesNotMatch(ykt,/<SettingsDialog|settingsOpen/);
  assert.match(ykt,/if\(view==="player"\)return <LegacyPlaybackPanel/);
  assert.match(legacy,/<ZhsTaskSettingsPanel/);
  assert.match(legacy,/startUnavailableReason/);
  assert.match(ykt,/return <section className="legacy-playback-panel sf-yuketang-settings-panel"/);
});
test("course activity and diagnostics open separately from running controls",()=>{
  const app=source("App.tsx");
  assert.match(app,/<SettingsDialog open=\{courseLogsOpen\}/);
  assert.match(app,/title=\{course.title\+" · 日志与诊断"\}/);
  assert.doesNotMatch(app,/id=\{scope\+"logs"\}/);
});
