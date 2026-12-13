const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const code = fs.readFileSync(path.join(__dirname, "../src/components/UpdatePanel.tsx"), "utf8");

test("updater keeps verified downloaded installer visible on check failure", () => {
  const check = code.slice(code.indexOf("async function check("), code.indexOf("  useEffect("));
  assert.ok(!check.includes('setDownloaded("")'));
  assert.ok(check.includes('setMessage(preference.channel==="stable"'));
  assert.ok(code.includes("不会自动安装"));
  assert.ok(code.includes("GitHub 最新版"));
  assert.ok(code.includes("全部历史版本"));
});

test("new installations use beta channel while published builds are candidates", () => {
  assert.ok(code.includes('useState<UpdateSettings>({channel:"beta",mode:"download",source:"auto",fallback:true})'));
});

test("settings and new-version dialog both open official releases in the system browser",()=>{
  const nav=fs.readFileSync(path.join(__dirname,"../src/releaseNavigation.ts"),"utf8");
  const dialog=fs.readFileSync(path.join(__dirname,"../src/ui/ReleaseNotesDialog.tsx"),"utf8");
  const rust=fs.readFileSync(path.join(__dirname,"../../src-tauri/src/lib.rs"),"utf8");
  assert.match(code,/onClick=\{event=>void openLatestRelease\(event,setMessage\)\}/);
  assert.match(code,/onClick=\{event=>void openOfficialReleases\(event,setMessage\)\}/);
  assert.match(dialog,/onClick=\{event=>void openOfficialReleases\(event,setBrowserError\)\}/);
  assert.match(dialog,/browserError&&<p role="status"/);
  assert.match(nav,/if\(!isDesktop\(\)\)return/);
  assert.match(nav,/event.preventDefault\(\)/);
  assert.match(nav,/invoke\("studyflow_open_releases"\)/);
  assert.match(rust,/fn studyflow_open_releases\(tag: Option<String>\)/);
  assert.match(rust,/Command::new\("explorer.exe"\)/);
  assert.match(rust,/studyflow_exit, updates_open_folder, studyflow_open_releases,/);
});


test("mirror controls expose only packaged sources and safe failover",()=>{
  assert.ok(code.includes('operation:"updates.sources"'));
  assert.ok(code.includes('operation:"updates.download.progress"'));
  assert.ok(code.includes('id="update-source"'));
  assert.ok(code.includes('id="update-fallback"'));
  assert.ok(code.includes('国内公共 GitHub 代理'));
  assert.ok(code.includes('aria-label="安装包下载进度"'));
});

test("individual approved proxy choices are exposed without changing official metadata flow",()=>{
  assert.ok(code.includes('settings.source==="gh-proxy.org"'));
  assert.ok(code.includes('settings.source==="ghfast.top"'));
  assert.ok(code.includes('>gh-proxy.org</button>'));
  assert.ok(code.includes('>ghfast.top</button>'));
  const bridge = fs.readFileSync(path.join(__dirname,"../src/bridge.ts"),"utf8");
  assert.ok(bridge.includes('"gh-proxy.org"|"ghfast.top"'));
});


test("update install offers an explicit opt-in to stop only StudyFlow-owned tasks",()=>{
  const rust=fs.readFileSync(path.join(__dirname,"../../src-tauri/src/lib.rs"),"utf8");
  assert.match(code,/stopTasksBeforeInstall,setStopTasksBeforeInstall\]=useState\(false\)/);
  assert.match(code,/安装前结束学序运行任务/);
  assert.match(code,/不会结束其他软件/);
  assert.match(code,/window\.confirm\(/);
  assert.match(code,/invoke\("studyflow_exit"\)/);
  assert.match(rust,/fn shutdown_owned_services\(app: &tauri::AppHandle\)/);
  assert.match(rust,/state::<legacy_tasks::LegacyTasks>\(\)\.shutdown\(\)/);
  assert.match(rust,/state::<zhidao_player::ZhidaoPlayerManager>\(\)\.shutdown\(\)/);
});
