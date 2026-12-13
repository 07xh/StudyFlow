const test=require("node:test");
const assert=require("node:assert/strict");
const load=require("./helpers/load.cjs");

test("the unused preset page is retired without removing the login or course-detail components",()=>{
  const panels=load("components/XuexitongPanels.tsx");
  assert.equal(typeof panels.XuexitongLoginPanel,"function");
  assert.equal(typeof panels.XuexitongCourseDetailPanel,"function");
  assert.equal(Object.hasOwn(panels,"XuexitongSettingsPanel"),false);
});

test("retired fold and platform-wide progress code are absent from the shipping frontend",()=>{
  const fs=require("node:fs");
  const path=require("node:path");
  const src=path.join(__dirname,"../src");
  assert.equal(fs.existsSync(path.join(src,"ui/CollapsibleSection.tsx")),false);
  const presentation=load("presentation.ts");
  assert.equal(typeof presentation.courseMetric,"function");
  assert.equal(Object.hasOwn(presentation,"platformProgressOverview"),false);
  for(const file of ["style.css","ui/foundation.css","ui/settingsDialog.css","ui/workspace-2.0.30.css"]){
    assert.doesNotMatch(fs.readFileSync(path.join(src,file),"utf8"),/\.sf-fold(?:[-\w]+)?\b/);
  }
});
