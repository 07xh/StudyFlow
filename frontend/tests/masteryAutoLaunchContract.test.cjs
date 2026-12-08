const test=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs");
const path=require("node:path");
const repo=relative=>fs.readFileSync(path.join(__dirname,"..","..",relative),"utf8");

test("all Zhidao mastery operations use persistent sidecar, preserving background thread and exam drafts",()=>{
  const rust=repo("src-tauri/src/lib.rs");
  const i=rust.indexOf("let is_persistent =");
  const j=rust.indexOf("if is_persistent {",i);
  assert.ok(i>0&&j>i);
  const classification=rust.slice(i,j);
  assert.match(classification,/op\.starts_with\("zhidao\.mastery\."\)/,
    "one-shot sidecar exits after start and kills the daemon before it can run");
  assert.match(rust.slice(j,j+1050),/QrBridgeWorker::start/);
});

test("AI mastery tab mounts the existing panels in one two-column workspace",()=>{
  const app=repo("frontend/src/App.tsx");
  const workspace=app.slice(app.indexOf("const renderCourseWorkspace="),app.indexOf("const activeSelectedCourse="));
  assert.match(workspace,/sf-zhidao-mode-switch/);
  assert.match(workspace,/setZhidaoWorkspaceMode\("mastery"\)/);
  assert.match(workspace,/sf-mastery-workspace-layout/);
  assert.match(workspace,/<MasteryPanel/);
  assert.equal((workspace.match(/<MasteryAutoPanel\b/g)||[]).length,1);
  assert.doesNotMatch(workspace,/masteryDialogCourseKey|sf-course-mastery-action/);
});

test("shared courses display an explicit unavailable state rather than a dead start action",()=>{
  const app=repo("frontend/src/App.tsx");
  const workspace=app.slice(app.indexOf("const renderCourseWorkspace="),app.indexOf("const activeSelectedCourse="));
  assert.match(workspace,/course\.course_type==="ai"\s*\?/);
  assert.match(workspace,/当前课程没有 AI 掌握度练习/);
  assert.match(workspace,/当前课程类型为共享课/);
  assert.doesNotMatch(workspace,/配置并启动全自动/);
});
