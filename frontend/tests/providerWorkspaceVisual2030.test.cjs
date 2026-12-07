const test=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs");
const path=require("node:path");
const read=name=>fs.readFileSync(path.join(__dirname,"../src",name),"utf8");
const css=read("ui/workspace-2.0.30.css");

test("all four provider record panels use the shared 2.0.30 section and chapter components",()=>{
  for(const file of [
    "components/ZhidaoCourseDetailPanel.tsx",
    "components/YuketangCourseDetailPanel.tsx",
    "components/XuexitongPanels.tsx",
    "components/UCampusCourseDetailPanel.tsx"
  ]){
    const source=read(file);
    assert.match(source,/CourseWorkspaceSection/,file+" should use the shared section frame");
    assert.match(source,/CourseChapterGroup/,file+" should use the shared chapter accordion");
  }
  assert.match(read("ui/CourseWorkspaceSection.tsx"),/sf-course-workspace-section-header/);
  assert.match(read("ui/platform-course-workspace.css"),/\.sf-course-workspace-section-header/);
});

test("Xuexitong and UCampus use the 2.0.30 inset list with nested provider task rows",()=>{
  assert.match(css,/\.sf-xxt-catalog\.sf-unified-records \.sf-xxt-chapters\{\s*display:grid;gap:0/s);
  assert.match(css,/\.sf-xxt-catalog\.sf-unified-records \.sf-record-chapter:last-child/);
  assert.match(css,/\.sf-xxt-catalog\.sf-unified-records \.sf-record-chapter-rows/);
  assert.match(css,/\.sf-xxt-catalog\.sf-unified-records \.sf-xxt-task-panel/);
  assert.match(css,/\.sf-xxt-catalog\.sf-unified-records \.sf-xxt-task-item \.sf-chapter-detail-link/);
  assert.doesNotMatch(read("components/XuexitongPanels.css"),/var\(--(?:muted|line|panel|panel-raised|text|accent|accent-text|soft-accent|warning|warning-bg|success|success-bg)\b/);
});

test("provider workspace retains the prototype's 276px master pane and 420px chapter drawer",()=>{
  assert.match(css,/grid-template-columns:276px minmax\(0,1fr\)/);
  assert.match(css,/max-width: 420px/);
});
