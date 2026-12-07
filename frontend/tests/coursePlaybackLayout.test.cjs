const test=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs");
const path=require("node:path");
const read=file=>fs.readFileSync(path.join(__dirname,"..","src",file),"utf8");

test("course detail renders compact provider execution controls and preserves chapter workspaces",()=>{
  const app=read("App.tsx");
  const part=app.slice(app.indexOf("const renderCourseWorkspace="),app.indexOf("const activeSelectedCourse="));
  const workspace=read("ui/PlatformCourseWorkspace.tsx");
  assert.match(part,/<PlatformCourseWorkspace course=\{course\}>/);
  assert.match(workspace,/aria-label=\{course\.title\+" · 课程工作台"\}/);
  assert.match(part,/<details className="sf-course-runtime-disclosure">/);
  assert.match(part,/<details className="sf-course-runtime-disclosure">/);
  assert.match(part,/<section className="sf-course-playback-stage" aria-label=\{catalogOnly\?"任务模块状态":"播放控制"\}>/);
  assert.equal((part.match(/<section className="sf-course-playback-stage"/g)||[]).length,1,"one shared runtime stage per course");
  assert.match(part,/只读状态与课程核验/);
  assert.match(part,/播放控制与运行状态/);
  assert.doesNotMatch(part,/sf-course-sync-action/);
  assert.doesNotMatch(part,/sf-course-favorite-action/);
  assert.equal((part.match(/<section className="sf-course-playback-stage"/g)||[]).length,1,"one shared runtime stage per course");
  assert.match(part,/sf-course-runtime-area/);
  assert.match(part,/course\.platform==="zhidao"&&<CollapsibleSection id=\{scope\+"server"\}/);
  assert.match(part,/只读状态与课程核验/);
  assert.match(part,/播放控制与运行状态/);
  assert.doesNotMatch(part,/sf-course-sync-action/);
  assert.doesNotMatch(part,/sf-course-favorite-action/);
  assert.equal((part.match(/<LegacyPlaybackPanel/g)||[]).length,1);
  assert.equal((part.match(/<XuexitongHeartbeatPanel/g)||[]).length,1);
  assert.match(part,/<UCampusProgressVerifyPanel course=\{course\} desktop=\{desktop\}\/>/);
  assert.match(part,/view="player"[^>]*detailMode/);
  for(const component of ["ZhidaoCourseDetailPanel","YuketangCourseDetailPanel","XuexitongCourseDetailPanel","UCampusCourseDetailPanel"])
    assert.match(part,new RegExp("<"+component+"\\b"),component+" should render in the course workspace");
  assert.match(part,/<SettingsDialog open=\{yuketangCourseSettingsOpen\} dark=\{dark\} drawer/);
  assert.match(part,/<SettingsDialog open=\{courseLogsOpen\}/);
  assert.doesNotMatch(part,/sf-course-player-heading/);
});

test("platform account and sync controls live in the master pane, not an extra toolbar",()=>{
  const app=read("App.tsx");
  const list=read("ui/PlatformCourseList.tsx");
  const css=read("ui/workspace-2.0.30.css");
  assert.doesNotMatch(app,/sf-platform-toolbar/);
  assert.match(app,/onSync=\{\(\)=>void sync\(platform,true\)\}/);
  assert.match(app,/onOpenAccount=\{\(\)=>\{setPlatformAccountIntent\("reauth"\);setPlatformLoginExpanded/);
  assert.match(app,/onLogout=\{\(\)=>\{setPlatformAccountIntent\("logout"\);setPlatformLoginExpanded/);
  assert.match(list,/sf-platform-sync-action/);
  assert.match(list,/<PlatformSessionFooter status=\{state.status\} onReauthenticate=\{onOpenAccount\} onLogout=\{onLogout\}/);
  assert.match(css,/\.sf-course-playback-stage\{/);
  assert.match(css,/\.sf-course-runtime-control\{/);
});
