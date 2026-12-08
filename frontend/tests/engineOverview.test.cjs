const test=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs");
const path=require("node:path");
const src=file=>fs.readFileSync(path.join(__dirname,"..","src",file),"utf8");

test("Engine workspace restores the prototype status overview before task, record and log tabs",()=>{
  const app=src("App.tsx");
  assert.match(app,/useState<"overview"\|"tasks"\|"records"\|"logs">\("overview"\)/);
  assert.match(app,/engineTab==="overview"&&<EngineOverview/);
  assert.match(app,/>状态概览<\/button>/);
  assert.match(app,/>运行任务<\/button>/);
  assert.match(app,/>执行记录<\/button>/);
  assert.match(app,/>操作日志<\/button>/);
});

test("Engine overview uses real runtime, platform and event data without demo fixtures",()=>{
  const views=src("ui/ActivityViews.tsx");
  assert.match(views,/export function EngineOverview/);
  assert.match(views,/tasks\.length===3/);
  assert.match(views,/runningVideoCount===null/);
  assert.match(views,/Object\.values\(platforms\)\.filter\(platform=>platform\.status==="connected"\)/);
  assert.match(views,/activity\.slice\(\)\.sort/);
  assert.match(views,/定位课程/);
  assert.equal(views.split(">查看运行任务</button>").length-1,1,
    "The empty state has one task CTA; do not repeat it in the footer");
  const shell=src("ui/AppShell.tsx");
  assert.match(shell,/查看状态概览、运行任务、执行记录和操作日志/);
  assert.doesNotMatch(views,/Math\.random|demoScene|setInterval/);
});
