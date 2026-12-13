const test=require("node:test");
const assert=require("node:assert/strict");
const load=require("./helpers/load.cjs");

test("the unused preset page is retired without removing the login or course-detail components",()=>{
  const panels=load("components/XuexitongPanels.tsx");
  assert.equal(typeof panels.XuexitongLoginPanel,"function");
  assert.equal(typeof panels.XuexitongCourseDetailPanel,"function");
  assert.equal(Object.hasOwn(panels,"XuexitongSettingsPanel"),false);
});
