const test=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs");
const path=require("node:path");
const read=file=>fs.readFileSync(path.join(__dirname,"..","src",file),"utf8");

test("authentication stage precedes and excludes the course workspace",()=>{
  const app=read("App.tsx"),auth=read("ui/PlatformAuthView.tsx"),css=read("ui/platform-auth-2.0.30.css");
  const landing=app.slice(app.indexOf("const renderPlatformDetail="),app.indexOf("async function configureFromPanel"));
  assert.match(landing,/if\(state\.status!=="connected"\)return <PlatformAuthView/);
  assert.ok(landing.indexOf("<PlatformAuthView")<landing.indexOf('className="sf-platform-split"'));
  assert.match(landing,/\{renderPlatformLogin\(platform\)\}/);
  assert.match(landing,/<YuketangContentPanel/);
  assert.match(auth,/sf-auth-stage/);
  assert.match(auth,/sf-auth-card/);
  assert.match(auth,/\{children\}/);
  assert.match(css,/max-width:540px/);
  assert.match(css,/padding:26px 28px/);
  assert.match(css,/align-items:center;justify-content:center/);
  assert.doesNotMatch(landing,/sf-platform-toolbar|<PlatformCard/);
});

test("connected empty courses distinguish syncing, failure, confirmed empty and pending",()=>{
  const app=read("App.tsx"),list=read("ui/PlatformCourseList.tsx");
  assert.match(app,/sf-platform-empty-layout/);
  assert.match(app,/SettingsDialog open=\{platformLoginExpanded\[platform\]\}/);
  for(const title of ["正在同步课程","课程同步失败","已登录 · 暂无课程","已登录 · 等待同步"])assert.ok(list.includes(title));
  assert.doesNotMatch(list,/登录当前平台/);
});

test("authentication state uses explicit evidence",()=>{
  const ts=require("typescript"),vm=require("node:vm");
  const compiled=ts.transpileModule(read("ui/platformAuthState.ts"),{compilerOptions:{module:ts.ModuleKind.CommonJS}}).outputText;
  const sandbox={exports:{}};
  vm.runInNewContext(compiled,sandbox);
  const classify=sandbox.exports.platformAuthPhase;
  const state=(status,message)=>({platform:"zhidao",status,message,courses:[]});
  assert.equal(classify(state("not_connected","等待检测真实登录状态"),false,false),"unverified");
  assert.equal(classify(state("not_connected","尚未登录"),false,false),"unconnected");
  assert.equal(classify(state("not_connected","尚未登录"),true,false),"checking");
  assert.equal(classify(state("connecting","正在登录"),false,false),"checking");
  assert.equal(classify(state("not_connected","会话已过期"),false,false),"expired");
  assert.equal(classify(state("not_connected","平台状态检测失败"),false,false),"failed");
  assert.equal(classify(state("not_connected","尚未登录"),false,true),"failed");
  assert.equal(classify(state("error","未知异常"),false,false),"failed");
});
