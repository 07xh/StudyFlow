const test=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs");
const path=require("node:path");
const read=file=>fs.readFileSync(path.join(__dirname,"..","src",file),"utf8");

test("course detail uses the prototype overview surface and keeps live controls mounted",()=>{
  const app=read("App.tsx");
  const part=app.slice(app.indexOf("const renderCourseWorkspace="),app.indexOf("const activeSelectedCourse="));
  assert.match(part,/aria-label=\{course\.title\+" · 课程工作台"\}/);
  assert.match(part,/<section className="sf-course-playback-stage mt-4 pt-3 border-t sf-divider" aria-label=\{catalogOnly\?"任务模块状态":"播放控制"\}>/);
  assert.match(part,/className="sf-t1 p-5" aria-label=\{course\.title\+"课程概览"\}/);
  assert.doesNotMatch(part,/id=\{scope\+"runtime"\}/,"running controls must not be hidden behind a fold");
  assert.match(part,/view="player"[^>]*detailMode/,"Rain Classroom platform options should not repeat in the course player");
  assert.match(part,/<section className="sf-t1 p-5" aria-label="课程章节与资源">/);
  assert.doesNotMatch(part,/id=\{scope\+"chapters"\}/,"real chapter records are inline in the prototype detail surface");
  assert.match(part,/<SettingsDialog open=\{courseLogsOpen\}/);
});

test("platform-wide Rain Classroom executor is not presented as a selected-course player",()=>{
  const app=read("App.tsx");
  const part=app.slice(app.indexOf("const renderCourseWorkspace="),app.indexOf("const activeSelectedCourse="));
  assert.match(part,/当前课堂范围可能包含其他课程/);
  assert.match(part,/当前范围与「\{course.title\}」不一定相同/);
  assert.match(part,/openPlatformSettings\(course\.platform,"parameters"\)/);
});

test("platform course navigation persists beside the selected course workspace",()=>{
  const app=read("App.tsx");
  const css=read("ui/theme-2.0.30.css");
  const prototype=read("ui/prototype-shell.css");
  assert.match(app,/sf-platform-master-detail/);
  assert.match(app,/renderCourses\(platform,selected\?\.course_id\?\?""\)/);
  assert.match(app,/sf-course-detail-stage/);
  assert.match(app,/selected\?renderCourseWorkspace\(selected\):<div className="sf-course-empty-stage">/);
  assert.match(app,/className="sf-course-master-actions" role="group" aria-label="平台操作"/);
  assert.match(css,/\.sf-platform-master-detail/);
  assert.match(css,/\.sf-course-master-actions/);
  assert.match(css,/\.sf-course-detail-stage/);
  assert.match(prototype,/grid-template-columns:276px minmax\(0,1fr\)/);
});
