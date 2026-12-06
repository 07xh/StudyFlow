const test=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs");
const path=require("node:path");
const read=file=>fs.readFileSync(path.join(__dirname,"..","src",file),"utf8");

test("platform pages do not stack a global progress strip or persistent notice banner",()=>{
  const shell=read("ui/AppShell.tsx");
  assert.doesNotMatch(shell,/sf-context-progress-strip|isPlatformCoursePage|currentCourseTitle|courseProgress|platformOverview/);
  assert.match(shell,/!isPlatformPage&&<NoticeBanner message=\{notice\}/);
});

test("zero-course platform pages retain an accessible empty state and master-pane account actions",()=>{
  const app=read("App.tsx");
  const list=read("ui/PlatformCourseList.tsx");
  const css=read("ui/workspace-2.0.30.css");
  assert.match(app,/const hasCourseData=platforms\[platform\]\.courses\.length>0/);
  assert.match(app,/sf-platform-workspace-empty/);
  assert.match(app,/<div className="sf-platform-empty-layout">\{renderCourses\(platform\)\}<\/div>/);
  assert.match(app,/<SettingsDialog open=\{platformLoginExpanded\[platform\]\} dark=\{dark\}/);
  assert.match(list,/sf-master-pane-empty/);
  assert.match(list,/sf-platform-sync-action/);
  assert.match(list,/<PlatformSessionFooter status=\{state.status\} onReauthenticate=\{onOpenAccount\} onLogout=\{onLogout\}/);
  assert.match(app,/if\(state.status!=="connected"\)return <PlatformAuthView/);
  assert.match(list,/已登录 · 暂无课程/);
  assert.match(list,/已登录 · 等待同步/);
  assert.match(list,/课程同步失败/);
  assert.match(css,/\.sf-platform-workspace-empty \.sf-platform-empty-layout/);
  assert.match(css,/\.sf-platform-workspace-empty \.sf-master-pane-empty \.sf-empty/);
  assert.match(css,/\.sf-session-footer\{[^}]*display:flex/);
});
