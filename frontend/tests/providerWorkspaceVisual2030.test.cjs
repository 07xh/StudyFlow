const test=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs");
const path=require("node:path");
const css=fs.readFileSync(path.join(__dirname,"../src/ui/workspace-2.0.30.css"),"utf8");

test("Xuexitong and UCampus chapter catalogs use the shared 2.0.30 inset-list surface",()=>{
  assert.match(css,/\.sf-desktop-2030 \.main \.sf-course-workspace \.sf-xxt-catalog \.sf-xxt-chapters\{[^}]*gap:0[^}]*border:1px solid var\(--sf-border\)/s);
  assert.match(css,/\.sf-xxt-chapter:last-child\{border-bottom:0\}/);
  assert.match(css,/\.sf-xxt-task-panel\{[^}]*background:var\(--sf-surface-2\)/);
  assert.match(css,/\.sf-xxt-task-item \.sf-chapter-detail-link\{[^}]*color:var\(--sf-ink\)/);
});

test("provider workspace retains the prototype's 276px master pane and 420px chapter drawer",()=>{
  assert.match(css,/grid-template-columns:276px minmax\(0,1fr\)/);
  assert.match(css,/max-width: 420px/);
});
