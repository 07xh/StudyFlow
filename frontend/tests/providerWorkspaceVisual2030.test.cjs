const test=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs");
const path=require("node:path");
const read=name=>fs.readFileSync(path.join(__dirname,"../src",name),"utf8");
const css=read("ui/workspace-2.0.30.css");
const platformCss=read("ui/platform-course-workspace.css");

test("all four provider record panels share the 2.0.30 toolbar, section boundary and chapter accordion",()=>{
  for(const file of [
    "components/ZhidaoCourseDetailPanel.tsx",
    "components/YuketangCourseDetailPanel.tsx",
    "components/XuexitongPanels.tsx",
    "components/UCampusCourseDetailPanel.tsx"
  ]){
    const source=read(file);
    assert.match(source,/CourseRecordWorkspace/,file+" should use the shared course-record workspace");
    assert.match(source,/CourseRecordRow/,file+" should use the shared record row");
    assert.match(source,/CourseChapterGroup/,file+" should use the shared chapter accordion");
    assert.match(source,/CourseRecordToolbar/,file+" should use the shared filter toolbar");
  }
  assert.match(read("ui/CourseWorkspaceSection.tsx"),/data-chapter-queue/);
  assert.doesNotMatch(read("ui/CourseWorkspaceSection.tsx"),/section-header|eyebrow/);
  assert.match(platformCss,/padding:0;border:0;border-radius:0;background:transparent;box-shadow:none/);
});

test("all four providers use a single inset chapter list with provider-specific task details",()=>{
  assert.match(css,/\.sf-unified-records :is\(\.sf-zd-detail-list,\.sf-record-chapters,\.sf-xxt-chapters\)/);
  assert.match(css,/\.sf-unified-records \.sf-record-chapter:not\(\.is-completed-group\)/);
  assert.match(css,/\.sf-unified-records \.sf-record-chapter-rows/);
  assert.match(css,/\.sf-unified-records \.sf-xxt-task-panel/);
  assert.match(css,/\.sf-unified-records \.sf-xxt-task-item:not\(\.sf-record-item\) \.sf-chapter-detail-link/);
  assert.doesNotMatch(read("components/XuexitongPanels.css"),/var\(--(?:muted|line|panel|panel-raised|text|accent|accent-text|soft-accent|warning|warning-bg|success|success-bg)\b/);
});

test("provider master-detail geometry and drawer remain aligned to the approved desktop prototype",()=>{
  assert.match(css,/grid-template-columns:296px minmax\(0,1fr\)/);
  assert.match(css,/max-width: 420px/);
});
