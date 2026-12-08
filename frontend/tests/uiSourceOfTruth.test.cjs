const test=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs");
const path=require("node:path");

const root=path.resolve(__dirname,"../..");
const read=file=>fs.readFileSync(path.join(root,file),"utf8");

test("2.0.30 is the only current UI source of truth",()=>{
  const spec=read("docs/ui-2.0.30-integration.md");
  assert.match(spec,/only current UI design baseline/i);
  assert.match(spec,/PR #260/);
  assert.match(spec,/main.*pre-migration/i);
  assert.match(spec,/Do not create parallel redesign branches/i);
});

test("retired first-round UI specifications are absent",()=>{
  for(const file of [
    "docs/LIGHTC_DASHBOARD_REBUILD.md",
    "docs/LIGHTC_UI_REVIEW.md",
    "docs/UI_FOUNDATION.md",
    "docs/UI_LIGHTC_INTERACTIONS.md"
  ]){
    assert.equal(fs.existsSync(path.join(root,file)),false,
      file+" is retired and must not be restored as current guidance");
  }
});

test("the retired global settings modal implementation is absent",()=>{
  assert.equal(fs.existsSync(path.join(root,"frontend/src/ui/GlobalSettingsModal.tsx")),false);
  assert.equal(fs.existsSync(path.join(root,"frontend/src/ui/globalSettings.css")),false);
});
