const test=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs");
const path=require("node:path");
const read=file=>fs.readFileSync(path.join(__dirname,"..","src",file),"utf8");

test("course detail opens on playback controls without a fold gate",()=>{
  const app=read("App.tsx");
  const part=app.slice(app.indexOf("const renderCourseWorkspace="),app.indexOf("const activeSelectedCourse="));
  assert.match(part,/aria-label=\{course\.title\+" · 课程工作台"\}/);
  assert.match(part,/<section className="sf-course-playback-stage sf-preview-detail-card" aria-label=\{catalogOnly\?"任务模块状态":"播放控制"\}>/);
  assert.doesNotMatch(part,/id=\{scope\+"runtime"\}/,"running player must not be hidden behind a fold");
  assert.match(part,/view="player"[^>]*detailMode/,"Rain Classroom platform options should not repeat in the course player");
  assert.match(part,/title="课程章节与资源" defaultExpanded=\{true\}/);
  assert.match(part,/<SettingsDialog open=\{courseLogsOpen\}/);
});

test("platform-wide Rain Classroom executor is not presented as a selected-course player",()=>{
  const app=read("App.tsx");
  const part=app.slice(app.indexOf("const renderCourseWorkspace="),app.indexOf("const activeSelectedCourse="));
  assert.match(part,/当前课堂范围可能包含其他课程/);
  assert.match(part,/当前范围与「\{course.title\}」不一定相同/);
  assert.match(part,/openPlatformSettings\(course\.platform,"parameters"\)/);
});

test("platform management toolbar remains visible alongside the course workspace",()=>{
  const app=read("App.tsx");
  const css=read("ui/foundation.css");
  assert.match(app,/<div className="sf-platform-toolbar actions sf-preview-platform-toolbar"/);
  assert.match(css,/\.sf-shell \.sf-course-playback-stage\{/);
  assert.match(css,/\.sf-shell \.sf-course-playback-stage \.legacy-playback-panel\{/);
});
