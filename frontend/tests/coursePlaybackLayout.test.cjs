const test=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs");
const path=require("node:path");
const read=file=>fs.readFileSync(path.join(__dirname,"..","src",file),"utf8");

test("course detail opens on playback controls and provider chapter queues without a fold gate",()=>{
  const app=read("App.tsx");
  const part=app.slice(app.indexOf("const renderCourseWorkspace="),app.indexOf("const activeSelectedCourse="));
  assert.match(part,/aria-label=\{course\.title\+" · 课程工作台"\}/);
  assert.match(part,/<section className="sf-course-playback-stage" aria-label=\{catalogOnly\?"任务模块状态":"播放控制"\}>/);
  assert.match(part,/<UCampusProgressVerifyPanel course=\{course\} desktop=\{desktop\}\/>/);
  assert.doesNotMatch(part,/<UCampusFabricatedPanel/,"U校园 course workspace stays read-only");
  assert.doesNotMatch(part,/id=\{scope\+"runtime"\}/,"running player must not be hidden behind a fold");
  assert.match(part,/view="player"[^>]*detailMode/,"Rain Classroom platform options should not repeat in the course player");
  for(const component of ["ZhidaoCourseDetailPanel","YuketangCourseDetailPanel","XuexitongCourseDetailPanel","UCampusCourseDetailPanel"])
    assert.match(part,new RegExp("<"+component+"\\b"),component+" should render directly in the course workspace");
  assert.doesNotMatch(part,/title="课程章节与资源"|id=\{scope\+"chapters"\}/);
  assert.match(part,/<SettingsDialog open=\{yuketangCourseSettingsOpen\} dark=\{dark\} drawer/);
  assert.match(part,/<SettingsDialog open=\{courseLogsOpen\}/);
});

test("platform-wide Rain Classroom executor is not presented as a selected-course player",()=>{
  const app=read("App.tsx");
  const part=app.slice(app.indexOf("const renderCourseWorkspace="),app.indexOf("const activeSelectedCourse="));
  assert.match(part,/当前课堂范围可能包含其他课程/);
  assert.match(part,/当前范围与「\{course\.title\}」不一定相同/);
  assert.doesNotMatch(part,/openPlatformSettings|sf-course-platform-settings-action|>平台设置</);
  assert.match(part,/sf-course-settings-action/);
});

test("platform management toolbar is hidden only while viewing a selected course",()=>{
  const app=read("App.tsx");
  const workspace=read("ui/workspace-2.0.30.css");
  assert.match(app,/!selected&&<div className="sf-platform-toolbar actions"/);
  assert.match(workspace,/\.sf-course-playback-stage\{/);
  assert.match(workspace,/\.sf-execution-panel\{/);
  assert.doesNotMatch(workspace,/\.legacy-playback-panel/);
  const style=read("style.css");
  const progress=read("components/ZhidaoProgressPanel.tsx");
  const runtime=read("components/RuntimeTaskList.tsx");
  assert.match(progress,/className="sf-zhidao-progress-panel"/);
  assert.doesNotMatch(progress,/legacy-playback-panel|legacy-run-state/);
  assert.doesNotMatch(runtime,/legacy-run-state/);
  assert.match(style,/\.sf-zhidao-progress-panel\s*\{/);
  assert.match(style,/\.sf-runtime-state\s*\{/);
  assert.doesNotMatch(style,/\.legacy-playback-panel|\.legacy-run-state/);
});
