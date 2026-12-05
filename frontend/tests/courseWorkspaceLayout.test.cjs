const test=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs");
const path=require("node:path");
const read=name=>fs.readFileSync(path.join(__dirname,"../src",name),"utf8");
const app=read("App.tsx");

test("course workspace uses the original prototype overview surface and a mobile back action",()=>{
 const workspace=app.slice(app.indexOf("const renderCourseWorkspace="),app.indexOf("const activeSelectedCourse="));
 assert.match(workspace,/className="sf-course-workspace sf-prototype-chrome"/);
 assert.match(workspace,/className="sf-t1 p-5" aria-label=\{course\.title\+"课程概览"\}/);
 assert.match(workspace,/<h2 className="text-\[17px\] font-bold tracking-tight sf-ink truncate" title=\{course\.title\}>\{course\.title\}<\/h2>/);
 assert.match(workspace,/className="secondary sf-course-back"/);
 assert.match(workspace,/暂无可确认的服务器进度/);
 assert.doesNotMatch(workspace,/sf-course-hero-card|sf-course-context/);
});

test("four platform catalog panels share the original resource surface and retain course-specific identity",()=>{
 const workspace=app.slice(app.indexOf("const renderCourseWorkspace="),app.indexOf("const activeSelectedCourse="));
 assert.equal((workspace.match(/aria-label="课程章节与资源"/g)||[]).length,4);
 for(const platform of ["ucampus","xuexitong","yuketang"]) {
  assert.ok(workspace.includes('key={"'+platform+'-catalog:"+course.course_id}'));
 }
 assert.ok(workspace.includes('key={"chapters:"+course.course_id}'));
 assert.match(workspace,/知到服务器记录/);
 assert.match(workspace,/U校园只读目录/);
 assert.match(workspace,/学习通真实目录/);
 assert.match(workspace,/雨课堂服务器记录/);
 assert.doesNotMatch(workspace,/id=\{scope\+"chapters"\}/);
});
