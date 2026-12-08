const test=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs");
const path=require("node:path");

const read=file=>fs.readFileSync(path.join(__dirname,"..","src",file),"utf8");
const app=read("App.tsx");
const start=app.indexOf("const renderCourseWorkspace=");
const end=app.indexOf("const activeSelectedCourse=",start);
const workspace=app.slice(start,end);

test("Zhidao course workspace switches between video learning and AI mastery tabs",()=>{
  assert.match(workspace,/sf-zhidao-mode-switch/);
  assert.match(workspace,/role="tablist"/);
  assert.match(workspace,/setZhidaoWorkspaceMode\("video"\)/);
  assert.match(workspace,/setZhidaoWorkspaceMode\("mastery"\)/);
  assert.doesNotMatch(workspace,/sf-course-mastery-action|masteryDialogCourseKey/);
});

test("AI mastery mode mounts one two-column workspace and gives shared courses an explicit empty state",()=>{
  assert.match(workspace,/course\.course_type==="ai"\s*\?/);
  assert.match(workspace,/sf-mastery-workspace-layout/);
  assert.match(workspace,/<MasteryPanel\b/);
  assert.equal((workspace.match(/<MasteryAutoPanel\b/g)||[]).length,1,
    "Do not mount duplicate auto workers for the same course");
  assert.match(workspace,/当前课程没有 AI 掌握度练习/);
  assert.match(workspace,/当前课程类型为共享课/);
  assert.match(workspace,/返回视频学习/);
});

test("background worker retains its existing status and control operations",()=>{
  const panel=read("components/MasteryAutoPanel.tsx");
  assert.match(panel,/masteryAutoStatus\(courseKey\)/);
  assert.match(panel,/masteryAutoStart\(courseKey,options\)/);
  assert.match(panel,/masteryAutoControl\(courseKey,action\)/);
  assert.match(panel,/开始执行/);
  assert.match(panel,/只做一章/);
  assert.match(panel,/前 N 章/);
  assert.match(panel,/完成当前项后暂停/);
});
