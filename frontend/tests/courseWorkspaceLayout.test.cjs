const test=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs");
const path=require("node:path");
const read=name=>fs.readFileSync(path.join(__dirname,"../src",name),"utf8");
const app=read("App.tsx");
const css=read("ui/foundation.css");
const shellCss=read("ui/shell-2.0.30.css");
test("course workspace has one compact content heading and a back action",()=>{
 const workspace=app.slice(app.indexOf("const renderCourseWorkspace="),app.indexOf("const activeSelectedCourse="));
 assert.match(workspace,/className="sf-course-context"/);
 assert.match(workspace,/className="sf-course-title-block"/);
 assert.match(workspace,/<h2 title=\{course.title\}>\{course.title\}<\/h2>/);
 assert.match(workspace,/sf-course-context-meta/);
 assert.match(workspace,/sf-course-evidence-chip is-\"\+metric\.status/);
 assert.match(workspace,/<DualTrackProgressBar confirmedPct=\{metric\.percent\} sentPct=\{sentPct\}/);
 assert.match(workspace,/className="secondary sf-course-back"/);
 assert.doesNotMatch(workspace,/sf-course-playback-heading/);
 assert.match(css,/\.sf-course-context\{display:flex/);
 assert.match(css,/\.sf-course-context\{flex-basis:100%/);
});
test("chapter queues render directly without a redundant outer collapse shell",()=>{
 const workspace=app.slice(app.indexOf("const renderCourseWorkspace="),app.indexOf("const activeSelectedCourse="));
 assert.match(workspace,/<ZhidaoCourseDetailPanel/);
 assert.match(workspace,/<UCampusCourseDetailPanel/);
 assert.match(workspace,/<XuexitongCourseDetailPanel/);
 assert.match(workspace,/<YuketangCourseDetailPanel/);
 assert.doesNotMatch(workspace,/title="课程章节与资源"/);
 assert.doesNotMatch(workspace,/CollapsibleSection id=\{scope\+"chapters"\}/);
});

test("Zhidao AI mastery is a two-mode workspace and Rain Classroom parameters use a drawer",()=>{
 const workspace=app.slice(app.indexOf("const renderCourseWorkspace="),app.indexOf("const activeSelectedCourse="));
 assert.match(workspace,/sf-zhidao-mode-switch/);
 assert.match(workspace,/视频播放与 ZHS 并发/);
 assert.match(workspace,/AI 自动掌握度/);
 assert.match(workspace,/sf-mastery-workspace-layout/);
 assert.match(workspace,/MasteryAutoPanel/);
 assert.match(workspace,/SettingsDialog open=\{yuketangCourseSettingsOpen\} dark=\{dark\} drawer/);
 assert.match(workspace,/view="settings" detailMode/);
 assert.doesNotMatch(workspace,/masteryDialogCourseKey|sf-mastery-start-shortcut/);
});

test("provider course detail surfaces use the 2.0.30 workspace frame",()=>{
 const workspace=read("ui/workspace-2.0.30.css");
 assert.match(workspace,/sf-platform-workspace-2030 \.sf-course-workspace \.sf-course-detail-topline/);
 assert.match(workspace,/sf-platform-workspace-2030 \.sf-course-workspace \.sf-fold/);
 assert.match(workspace,/\.sf-course-runtime-area/);
 assert.match(workspace,/background:var\(--sf-surface-1\)/);
});


test("course action bar sticks flush to the workspace scroll viewport without backdrop blur",()=>{
 const workspace=read("ui/workspace-2.0.30.css");
 assert.match(workspace,/\.sf-course-detail-topline\{\s*position:sticky;top:0;z-index:15;\s*backdrop-filter:none;/);
});

test("course header belongs to a single ceramic workspace rather than an isolated card",()=>{
 const workspace=read("ui/workspace-2.0.30.css");
 assert.match(workspace,/\.sf-course-workspace\{\s*gap:14px;padding:20px;border:1px solid var\(--sf-border\)/);
 assert.match(workspace,/\.sf-course-detail-topline\{[^}]*margin:-20px -20px 0;padding:14px 20px/);
 assert.match(workspace,/\.sf-course-detail-topline\{[^}]*border:0;border-bottom:1px solid var\(--sf-border\)/);
 assert.match(workspace,/\.sf-course-playback-stage\{[^}]*background:transparent;box-shadow:none/);
});

test("old card gradients and redundant direct-child toolbar rules are retired",()=>{
 assert.doesNotMatch(css,/linear-gradient\(150deg,rgba\(57,65,73/);
 assert.doesNotMatch(css,/\.sf-course-detail-topline>\.secondary/);
 assert.match(shellCss,/\.sf-v2-shell \.sf-floating-nav\{[^}]*background:var\(--sf-sidebar\)[^}]*backdrop-filter:none/);
 assert.match(shellCss,/\.sf-v2-shell \.sf-workspace-header\{[^}]*background:var\(--sf-topbar\)[^}]*backdrop-filter:none/);
});

test("platform courses use the prototype 276px master-detail split at 1024px and stack below it",()=>{
 const app=read("App.tsx");
 const platformList=read("ui/PlatformCourseList.tsx");
 const workspace=read("ui/workspace-2.0.30.css");
 const detail=app.slice(app.indexOf("const renderPlatformDetail="),app.indexOf("async function configureFromPanel"));
 assert.match(detail,/hasCourseData/);
 assert.match(detail,/className="sf-platform-split"/);
 assert.match(detail,/\{renderCourses\(platform\)\}/);
 assert.match(detail,/className="sf-platform-detail-stage"/);
 assert.match(detail,/selected\?renderCourseWorkspace\(selected\)/);
 assert.match(app,/selectedCourseId=\{activeSelectedCourse\?\.platform===platform\?activeSelectedCourse\.course_id:undefined\}/);
 assert.match(platformList,/className=\{[^\n]*sf-master-pane/);
 assert.match(workspace,/\.sf-platform-workspace-2030 \.sf-platform-split\{display:grid;grid-template-columns:276px minmax\(0,1fr\);gap:20px/);
 assert.match(workspace,/@media\(max-width:1023px\)\{\.sf-platform-workspace-2030 \.sf-platform-split\{grid-template-columns:minmax\(0,1fr\)\}/);
 assert.doesNotMatch(workspace,/@media\(max-width:1150px\)[^}]*236px/);
 assert.match(detail,/<div className="sf-platform-empty-layout">\{renderCourses\(platform\)\}<\/div>/);
});


test("course execution controls use the 2.0.30 surface instead of the retired legacy panel",()=>{
 const playback=read("components/LegacyPlaybackPanel.tsx");
 const workspace=read("ui/workspace-2.0.30.css");
 assert.match(playback,/className="sf-execution-panel"/);
 assert.match(playback,/sf-execution-header/);
 assert.match(playback,/sf-execution-actions/);
 assert.match(playback,/onClick=\{\(\)=>void start\(\)\}/);
 assert.match(playback,/onClick=\{\(\)=>void stop\(\)\}/);
 assert.match(playback,/onClick=\{\(\)=>void updateStatus\(\)\}/);
 assert.doesNotMatch(playback,/legacy-playback-panel|legacy-run-state|legacy-actions|legacy-state-note|legacy-disclaimer|className="legacy-field/);
 assert.doesNotMatch(css,/legacy-playback-panel|legacy-run-state|legacy-actions|legacy-state-note|legacy-disclaimer/);
 assert.match(workspace,/\.sf-execution-panel\{/);
 assert.match(workspace,/\.sf-execution-header/);
 assert.match(workspace,/\.sf-execution-status/);
 assert.match(workspace,/\.sf-course-playback-stage \.sf-execution-panel \.sf-ykt-live/);
});
