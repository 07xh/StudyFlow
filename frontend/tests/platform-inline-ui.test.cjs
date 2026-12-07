const test=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs");
const path=require("node:path");
const read=file=>fs.readFileSync(path.join(__dirname,"..","src",file),"utf8");

test("platform sidebar has separate pages and platform-owned login components",()=>{
  const app=read("App.tsx"),shell=read("ui/AppShell.tsx");
  const card=read("ui/PlatformCard.tsx");
  assert.match(shell,/platformNavigation/);
  assert.match(shell,/id:"platform-zhidao"/);
  assert.match(shell,/id:"platform-yuketang"/);
  assert.match(app,/if\(platform==="zhidao"\)return <>\{mode!=="logout"&&<ZhidaoLoginPanel/);
  assert.match(app,/if\(platform==="yuketang"\)return <YuketangLoginPanel/);
  assert.match(app,/page==="platform-zhidao"&&renderPlatformDetail\("zhidao"\)/);
  assert.match(app,/page==="platform-yuketang"&&renderPlatformDetail\("yuketang"\)/);
  assert.match(app,/onLogin=\{platform=>goPlatform\(platform,true\)\}/);
  assert.match(read("ui/HomeViews.tsx"),/onToggleLogin=\{\(\)=>onLogin\(definition\.id\)\}/);
  assert.match(card,/expanded&&<div className="sf-platform-expanded">[\s\S]*\{children\}/);
});

test("playback configuration belongs to the individual platform page",()=>{
  const app=read("App.tsx"),legacy=read("components/LegacyPlaybackPanel.tsx"),yuketang=read("components/YuketangTaskArea.tsx");
  assert.match(app,/const renderPlatformDetail=\(platform:Platform\)=>/);
  assert.doesNotMatch(app,/<ZhidaoOfficialPlayerPanel/);
  assert.match(app,/<LegacyPlaybackPanel platform="zhidao"/);
  assert.match(app,/<YuketangTaskArea courses=\{platforms\.yuketang\.courses\}/);
  assert.match(yuketang,/<LegacyPlaybackPanel platform="yuketang"/);
  assert.match(app,/RuntimeTaskList/);
  assert.match(yuketang,/validateOriginalOptions/);
  assert.match(yuketang,/max_concurrent_videos/);
  assert.match(yuketang,/yuketang\.settings\.get/);
  assert.match(yuketang,/yuketang\.settings\.save/);
  assert.doesNotMatch(app,/page==="tasks"&&[\s\S]*<LegacyPlaybackPanel platform="zhidao"/);
});

test("course status is always based on real evidence",()=>{
  const app=read("App.tsx"),home=read("ui/HomeViews.tsx");
  assert.match(app,/course\.progress_evidence==="server_verified"/);
  assert.match(home,/courses\.length/);
  assert.match(app,/const metric=courseMetric\(course,courseSummary\)/);
  assert.match(app,/<DualTrackProgressBar confirmedPct=\{metric\.percent\} sentPct=\{sentPct\}/);
  assert.doesNotMatch(app,/62%|8 门|5 门|3 门|\*\*\*\*1234/);
});

test("Yuketang credentials remain in its own panel only",()=>{
  const app=read("App.tsx"),ykt=read("components/YuketangLoginPanel.tsx");
  assert.match(ykt,/Session ID/);
  assert.match(ykt,/保存并连接/);
  assert.match(app,/if\(platform==="yuketang"\)return <YuketangLoginPanel/);
  assert.doesNotMatch(app,/雨课堂登录会话[\s\S]*credential-form/);
});

test("authentication migration uses the centered 448px prototype and native login callbacks",()=>{
  const css=read("ui/platform-auth-2.0.30.css"),zhidao=read("components/ZhidaoMigration.tsx"),xxt=read("components/XuexitongPanels.tsx");
  assert.match(css,/max-width:448px/);
  assert.match(css,/border-radius:20px/);
  assert.match(css,/min-height:256px/);
  assert.match(zhidao,/className="sf-auth-method-bar"/);
  assert.match(zhidao,/<ZhidaoQrDialog inline/);
  assert.doesNotMatch(zhidao,/sf-login-panel-heading/);
  assert.match(xxt,/mode!=="logout"/);
});

test("platform auth copy and hierarchy follow the approved 2.0.30 prototype",()=>{
  const auth=read("ui/PlatformAuthView.tsx");
  const app=read("App.tsx");
  const zhidao=read("components/ZhidaoMigration.tsx");
  const xuexitong=read("components/XuexitongPanels.tsx");
  const yuketang=read("components/YuketangLoginPanel.tsx");
  const ucampus=read("components/UCampusLoginPanel.tsx");
  for(const copy of [
    "同步智慧课程、共享课程与学习记录","同步课程目录与章节任务点进度",
    "同步课堂目录与视频核验状态","只读同步课程与单元完成状态",
    "Cookie 保存在本机用户目录（.zhs）","会话由本机 Windows DPAPI 加密存储"
  ])assert.ok(auth.includes(copy),copy);
  assert.doesNotMatch(auth,/尚未验证|等待检测真实登录状态|浏览器预览无法进行真实认证/);
  assert.doesNotMatch(app,/连接诊断与本机会话/);
  assert.match(zhidao,/保存前内存核验/);
  assert.match(zhidao,/导入前会通过知到 CAS 接口验证会话有效性；失败不会覆盖本机原有登录/);
  assert.match(zhidao,/使用知到 App 扫一扫，扫码后临时图片自动清除/);
  assert.match(zhidao,/sf-auth-qr-image-area/);
  assert.match(xuexitong,/需包含 _uid 或 UID/);
  assert.match(xuexitong,/变更凭据前会自动停止旧心跳任务/);
  assert.doesNotMatch(xuexitong,/Windows 凭据管理器保存，不写入浏览器本地存储/);
  assert.match(yuketang,/仅特定课堂需要/);
  assert.match(yuketang,/保存并连接/);
  assert.doesNotMatch(yuketang,/凭据保存到 Windows 凭据管理器/);
  assert.match(ucampus,/在内置官方窗口完成账号或扫码登录后，由本机底层直接提取 U校园 AI 版 JWT，前端不接触明文凭据/);
  assert.match(ucampus,/不落盘明文密码/);
  assert.match(ucampus,/官方扫码页/);
  assert.match(ucampus,/学校编号/);
  assert.match(ucampus,/school_id:schoolId.trim\(\)/);
  assert.doesNotMatch(ucampus,/接口来源：Zzj-klwgxdz|服务器进度只读核验已接入|系统浏览器登录不能直接同步到学序/);
});
