const test=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs");
const path=require("node:path");
const read=file=>fs.readFileSync(path.join(__dirname,"..","src",file),"utf8");

test("platform pages do not stack a global progress strip or persistent notice banner",()=>{
  const shell=read("ui/AppShell.tsx");
  assert.doesNotMatch(shell,/sf-context-progress-strip|isPlatformCoursePage|currentCourseTitle|courseProgress|platformOverview/);
  assert.match(shell,/!isPlatformPage&&<NoticeBanner message=\{notice\}/);
});

test("zero-course platform pages retain an accessible empty state and master-pane account actions",()=>{
  const app=read("App.tsx");
  const list=read("ui/PlatformCourseList.tsx");
  const css=read("ui/workspace-2.0.30.css");
  assert.match(app,/const hasCourseData=platforms\[platform\]\.courses\.length>0/);
  assert.match(app,/sf-platform-workspace-empty/);
  assert.match(app,/<div className="sf-platform-empty-layout">\{renderCourses\(platform\)\}<\/div>/);
  assert.match(app,/<SettingsDialog open=\{platformLoginExpanded\[platform\]\} dark=\{dark\}/);
  assert.match(list,/sf-master-pane-empty/);
  assert.match(list,/sf-platform-sync-action/);
  assert.match(list,/<PlatformSessionFooter status=\{state.status\} onReauthenticate=\{onOpenAccount\} onLogout=\{onLogout\}/);
  assert.match(app,/if\(state.status!=="connected"\)return <PlatformAuthView/);
  assert.match(list,/已登录 · 暂无课程/);
  assert.match(list,/已登录 · 等待同步/);
  assert.match(list,/课程同步失败/);
  assert.match(css,/\.sf-platform-workspace-empty \.sf-platform-empty-layout/);
  assert.match(css,/\.sf-platform-workspace-empty \.sf-master-pane-empty \.sf-empty/);
  assert.match(css,/\.sf-session-footer\{[^}]*display:flex/);
});


test("four providers distinguish unverified, checking, expired and failed authentication",()=>{
  const ts=require("typescript"),vm=require("node:vm");
  const code=ts.transpileModule(read("ui/platformAuthState.ts"),{compilerOptions:{module:ts.ModuleKind.CommonJS}}).outputText;
  const sandbox={exports:{}};vm.runInNewContext(code,sandbox);
  const classify=sandbox.exports.platformAuthPhase;
  for(const platform of ["zhidao","yuketang","xuexitong","ucampus"]){
    const state=(status,message)=>({platform,status,message,courses:[]});
    assert.equal(classify(state("not_connected","等待检测真实登录状态"),false,false),"unverified");
    assert.equal(classify(state("not_connected","尚未登录"),false,false),"unconnected");
    assert.equal(classify(state("connecting","正在登录"),false,false),"checking");
    assert.equal(classify(state("not_connected","尚未登录"),true,false),"checking");
    assert.equal(classify(state("not_connected","会话已过期"),false,false),"expired");
    assert.equal(classify(state("not_connected","尚未登录"),false,true),"failed");
    assert.equal(classify(state("error","连接异常"),false,false),"failed");
  }
});
test("master pane uses only the current heading rules and no retired session selectors",()=>{
  const css=read("ui/workspace-2.0.30.css");
  assert.equal((css.match(/\.sf-master-pane \.section-head\{/g)||[]).length,1);
  assert.match(css,/\.sf-master-pane \.section-head\{[^}]*flex-direction:row/);
  for(const name of ["style.css","ui/foundation.css","ui/workspace-2.0.30.css","ui/shell-2.0.30.css"]){
    assert.doesNotMatch(read(name),/\.sf-master-(?:footer|account-action)\b/);
  }
});

test("ambiguous provider messages are not treated as confirmed logout or expiry",()=>{
  const ts=require("typescript"),vm=require("node:vm");
  const code=ts.transpileModule(read("ui/platformAuthState.ts"),{compilerOptions:{module:ts.ModuleKind.CommonJS}}).outputText;
  const sandbox={exports:{}};vm.runInNewContext(code,sandbox);
  const classify=sandbox.exports.platformAuthPhase;
  for(const message of ["未安装原版运行时、未登录或网络不可用","会话失效或课程接口不可用","会话失效、网络错误或课堂数据不完整","课程接口返回空列表，账号与课程绑定状态尚不能确认"]){
    assert.equal(classify({status:"not_connected",message},false,false),"unverified");
  }
  assert.equal(classify({status:"not_connected",message:"U校园会话已失效，请重新登录"},false,false),"expired");
  assert.equal(classify({status:"not_connected",message:"未导入学习通登录会话"},false,false),"unconnected");
  assert.equal(classify({status:"not_connected",message:"本机登录凭据存储异常，请检查用户权限"},false,false),"failed");
});
