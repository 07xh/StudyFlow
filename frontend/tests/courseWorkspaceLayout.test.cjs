const test=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs");
const path=require("node:path");
const read=name=>fs.readFileSync(path.join(__dirname,"../src",name),"utf8");
const app=read("App.tsx");
const css=read("ui/foundation.css");
test("course workspace has one compact content heading and a back action",()=>{
 const workspace=app.slice(app.indexOf("const renderCourseWorkspace="),app.indexOf("const activeSelectedCourse="));
 assert.match(workspace,/className="sf-course-context"/);
 assert.match(workspace,/<h2 title=\{course.title\}>\{course.title\}<\/h2>/);
 assert.match(workspace,/className="secondary sf-course-back"/);
 assert.doesNotMatch(workspace,/sf-course-playback-heading/);
 assert.match(css,/\.sf-course-context\{display:flex/);
 assert.match(css,/\.sf-course-context\{flex-basis:100%/);
});
test("four catalog panels share the resource heading and course-specific identity",()=>{
 const workspace=app.slice(app.indexOf("const renderCourseWorkspace="),app.indexOf("const activeSelectedCourse="));
 assert.equal((workspace.match(/title="课程章节与资源"/g)||[]).length,4);
 for(const platform of ["ucampus","xuexitong","yuketang"]) {
  assert.ok(workspace.includes('key={"'+platform+'-catalog:"+course.course_id}'));
 }
 assert.ok(workspace.includes('key={"chapters:"+course.course_id}'));
});

test("provider course detail surfaces use the 2.0.30 workspace frame",()=>{
 const workspace=read("ui/workspace-2.0.30.css");
 assert.match(workspace,/sf-platform-workspace-2030 \.sf-course-workspace \.sf-course-detail-topline/);
 assert.match(workspace,/sf-platform-workspace-2030 \.sf-course-workspace \.sf-fold/);
 assert.match(workspace,/sf-platform-workspace-2030 \.sf-course-player-heading/);
 assert.match(workspace,/background:var\(--sf-surface-1\)/);
});


test("course action bar sticks to the workspace scroll viewport",()=>{
 const workspace=read("ui/workspace-2.0.30.css");
 assert.match(workspace,/\.sf-course-detail-topline\{\s*position:sticky;top:0;z-index:15;/);
});

test("course header belongs to a single ceramic workspace rather than an isolated card",()=>{
 const workspace=read("ui/workspace-2.0.30.css");
 assert.match(workspace,/\.sf-course-workspace\{\s*gap:14px;padding:20px;border:1px solid var\(--sf-border\)/);
 assert.match(workspace,/\.sf-course-detail-topline\{[^}]*margin:-20px -20px 0;padding:14px 20px/);
 assert.match(workspace,/\.sf-course-detail-topline\{[^}]*border:0;border-bottom:1px solid var\(--sf-border\)/);
 assert.match(workspace,/\.sf-course-playback-stage\{[^}]*background:transparent;box-shadow:none/);
});

test("old card gradients and redundant direct-child toolbar rules are retired",()=>{
 assert.doesNotMatch(css,/linear-gradient\(150deg,rgba\(57,65,73/);
 assert.doesNotMatch(css,/\.sf-course-detail-topline>\.secondary/);
 assert.match(css,/\.sf-v2-shell \.sf-floating-nav\{[^}]*background:var\(--sf-sidebar\)[^}]*backdrop-filter:none/);
 assert.match(css,/\.sf-v2-shell \.sf-workspace-header\{[^}]*background:var\(--sf-topbar\)[^}]*backdrop-filter:none/);
});
