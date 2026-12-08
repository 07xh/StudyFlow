const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const readCss = (file) => fs.readFileSync(path.join(__dirname, "..", "src", file), "utf8");

test("obsolete styles do not reappear in the unified platform UI", () => {
  const style = readCss("style.css");
  const foundation = readCss("ui/foundation.css");
  for (const obsolete of ["login-v2", "sf-zd-detail-filters", "sf-zd-filter-count"]) {
    assert.doesNotMatch(style, new RegExp("\\." + obsolete + "(?![\\w-])"), obsolete);
  }
  for (const obsolete of [
    "sf-platform-task-section",
    "sf-task-shortcut",
    "sf-zhs-local",
    "sf-zd-mode-selector",
    "sf-zd-mode-options",
    "sf-zd-player-settings",
    "sf-course-mode-bar",
    "sf-live-course-progress",
    "sf-live-course-heading",
    "credential-form",
  ]) {
    assert.doesNotMatch(foundation, new RegExp("\\." + obsolete + "(?![\\w-])"), obsolete);
  }
});

test("shared controls and server-evidence styles stay available", () => {
  const style = readCss("style.css");
  const foundation = readCss("ui/foundation.css");
  assert.match(style, /\.sf-ykt-single-recheck\b/);
  for (const live of [
    "sf-provider-blue",
    "sf-verified-track",
    "sf-live-state",
  ]) {
    assert.match(foundation, new RegExp("\\." + live + "(?![\\w-])"), live);
  }
  assert.doesNotMatch(foundation, /^\.sf-shell :is\(\.main,\.sf-settings-modal-body\) (?:p|small|button\.primary|input:not|\.settings-card)(?:[,{]|\s*\{)/m, "component geometry must not be overridden by legacy workspace selectors");
});

test("retired WPF palette does not override the active desktop shell", () => {
  const style = readCss("style.css");
  const foundation = readCss("ui/foundation.css");
  const shellCss = readCss("ui/shell-2.0.30.css");
  assert.doesNotMatch(style, /Zhidao v5\.2\.9 WPF interaction migration/);
  assert.doesNotMatch(style, /--side:#13243d/);
  assert.doesNotMatch(style, /\.nav\.active\{background:#426ac5/);
  assert.doesNotMatch(style, /\.nav:hover\{background:#8270f01a/);
  assert.doesNotMatch(style, /\.nav\.active\{background:#8061ed25/);
  const shell = readCss("ui/AppShell.tsx");
  assert.doesNotMatch(foundation, /\.sf-shell \.nav(?:[ .:{]|$)/,
    "retired generic navigation aliases must not override the 2.0.30 sidebar");
  assert.match(shell, /sf-nav-btn/);
  assert.match(shellCss, /\.sf-v2-shell \.sf-floating-nav \.nav/);
  assert.match(foundation, /\.app\.sf-shell,\.app\.sf-shell\.dark\s*\{[^}]*--subtle:var\(--sf-surface-2\)/);
  assert.doesNotMatch(foundation, /\.app\.sf-shell:not\(\.dark\)\s*\{[^}]*--subtle:/, "light mode inherits the semantic alias from the shared shell");
  assert.match(style, /\.sf-runtime-state\s*\{/);
  const retiredLegacySelectors = [
    "legacy-playback-panel", "legacy-run-state", "legacy-field", "legacy-options",
    "legacy-option-grid", "legacy-flags", "legacy-actions", "legacy-disclaimer", "legacy-state-note"
  ];
  for (const obsolete of retiredLegacySelectors) {
    const selector = new RegExp("\\." + obsolete + "(?![\\w-])");
    assert.doesNotMatch(style, selector, obsolete + " is retired from style.css");
    assert.doesNotMatch(foundation, selector, obsolete + " is retired from foundation.css");
  }
  assert.doesNotMatch(foundation, /--subtle-text:/);
});

test("first-run consent sheet avoids duplicate declarations", () => {
  const foundation = readCss("ui/foundation.css");
  assert.equal((foundation.match(/\.sf-consent-header>div\{flex:1;min-width:0\}/g) || []).length, 1);
  // max-width:600px already covers the old max-width:540px padding override.
  assert.equal((foundation.match(/\.sf-consent-header\{padding:14px\}/g) || []).length, 1);
});


test("2.0.30 replaces obsolete navigation and overview presentation", () => {
  const foundation = readCss("ui/foundation.css");
  const shellCss = readCss("ui/shell-2.0.30.css");
  const shell = readCss("ui/AppShell.tsx");
  const overview = readCss("ui/HomeViews.tsx");
  assert.doesNotMatch(foundation, /\.(?:sf-metric-card|sf-metric-icon|sf-metrics-grid|sf-recent-(?:row|thumb|main|title-line|track|detail|progress-label|list))(?=[^\w-]|$)/);
  assert.doesNotMatch(foundation, /\.sf-shell \.nav(?:[ .:{]|$)/,
    "legacy generic nav rules were replaced by the shared 2.0.30 sidebar");
  assert.match(shell, /sf-floating-nav/);
  assert.ok(shellCss.includes("grid-template-rows:52px minmax(0,1fr)"));
  assert.match(overview, /sf-overview-stats/);
  assert.match(overview, /sf-overview-course-row/);
});

test("retired global progress strip and redundant course toolbar styles remain absent",()=>{
  const names=["sf-platform-toolbar","sf-context-progress-strip","sf-course-player-heading"];
  for(const file of ["style.css","ui/foundation.css","ui/shell-2.0.30.css","ui/workspace-2.0.30.css"]){
    const css=readCss(file);
    for(const name of names)assert.doesNotMatch(css,new RegExp("\\."+name+"(?![\\w-])"),file+" must not restore "+name);
  }
});
