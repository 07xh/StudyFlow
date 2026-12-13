const test=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs");
const path=require("node:path");
const source=file=>fs.readFileSync(path.join(__dirname,"../src",file),"utf8");

test("developer website has its own in-app introduction and one external entry",()=>{
  const panel=source("ui/DeveloperSitePanel.tsx");
  const settings=source("ui/SystemSettingsView.tsx");
  const about=source("ui/AboutOpenSourcePanel.tsx");
  const account=source("components/ZhidaoAccountTools.tsx");
  const app=source("App.tsx");
  const rust=fs.readFileSync(path.join(__dirname,"../../src-tauri/src/lib.rs"),"utf8");

  assert.match(settings, /id:"about" as const,label:"校序与关于"/);
  assert.match(app, /systemSettingsTab==="developer"&&<DeveloperSitePanel desktop=\{desktop\} onBack=/);
  assert.match(app, /systemSettingsTab==="about"&&<AboutOpenSourcePanel desktop=\{desktop\} onOpenDeveloper=/);
  assert.match(panel, /aria-label="官方网站介绍"/);
  assert.match(panel, /访问官方网站/);
  assert.match(panel, /href=\{AUTHOR_SITE_URL\}/);
  assert.match(panel, /rel="noopener noreferrer"/);
  assert.match(panel, /invoke\("studyflow_open_author_site"\)/);
  assert.match(panel, /https:\/\/0701000\.xyz\/projects\/studyflow\//);
  assert.doesNotMatch(account, /0701000\.xyz|studyflow_open_author_site|开发者网站/);
  assert.doesNotMatch(about, /https:\/\/0701000\.xyz\//);
  assert.match(about, /onOpenDeveloper/);
  assert.match(about, /产品概览/);
  assert.match(rust, /fn studyflow_open_author_site\(\) -> Result<\(\), String>/);
  assert.match(rust, /\.arg\("https:\/\/0701000\.xyz\/projects\/studyflow\/"\)/);
  assert.match(rust, /studyflow_open_releases, studyflow_open_author_site/);
});
