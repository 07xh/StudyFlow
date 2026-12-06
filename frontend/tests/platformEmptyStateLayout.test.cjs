const test=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs");
const path=require("node:path");
const read=file=>fs.readFileSync(path.join(__dirname,"..","src",file),"utf8");

test("platform progress overview is hidden until a real course can be selected",()=>{
  const shell=read("ui/AppShell.tsx");
  assert.match(shell,/isPlatformCoursePage&&!hideCourseContext&&\(Boolean\(currentCourseTitle\)\|\|courseOptions\.length>0\)/);
});

test("zero-course platform pages use one centered empty state instead of an empty master/detail split",()=>{
  const app=read("App.tsx");
  const list=read("ui/PlatformCourseList.tsx");
  const css=read("ui/workspace-2.0.30.css");
  assert.match(app,/const hasCourseData=platforms\[platform\]\.courses\.length>0/);
  assert.match(app,/sf-platform-workspace-empty/);
  assert.match(app,/<div className="sf-platform-empty-layout">\{renderCourses\(platform\)\}<\/div>/);
  assert.match(app,/className=\{\(platformLoginExpanded\[platform\]\|\|platforms\[platform\]\.status!=="connected"\)\?"primary":"secondary"\}/);
  assert.match(app,/aria-expanded=\{platformLoginExpanded\[platform\]\}/);
  assert.match(app,/\{platforms\[platform\]\.status==="connected"&&<button/);
  assert.match(list,/sf-master-pane-empty/);
  assert.doesNotMatch(list,/前往账号登录|onLogin/,
    "the account action must not be duplicated inside the empty state");
  assert.match(list,/请使用上方「账号与连接」登录当前平台/);
  assert.match(css,/\.sf-platform-workspace-empty \.sf-platform-toolbar/);
  assert.match(css,/\.sf-platform-workspace-empty \.sf-platform-empty-layout/);
  assert.match(css,/\.sf-platform-workspace-empty \.sf-master-pane-empty \.sf-empty/);
});
