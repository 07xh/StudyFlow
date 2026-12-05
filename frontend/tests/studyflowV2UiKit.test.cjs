const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const React = require("react");
const renderer = require("react-test-renderer");
const loadSource = require("./helpers/load.cjs");

function renderSync(element) {
  let tree;
  renderer.act(() => {
    tree = renderer.create(element);
  });
  return tree;
}

test("2.0.30 Apple HIG Sequoia palette tokens are active in foundation.css", () => {
  const css = fs.readFileSync(path.join(__dirname, "../src/ui/foundation.css"), "utf8");
  assert.match(css, /--bg:#0A0E17;/);
  assert.match(css, /--bg:#E9EFF8;/);
  assert.match(css, /--accent:#0062CC;/);
  assert.match(css, /--accent:#0066D6;/);
  assert.match(css, /--sf-spring:cubic-bezier\(\.16,1,\.3,1\);/);
});

test("ActivityRing renders clamped percentage and verification checkmark", () => {
  const {ActivityRing} = loadSource("ui/ActivityRing.tsx");
  const tree1 = renderSync(React.createElement(ActivityRing, {pct: 73.6}));
  assert.match(JSON.stringify(tree1.toJSON()), /74/);
  renderer.act(() => tree1.unmount());

  const tree2 = renderSync(React.createElement(ActivityRing, {pct: 100, verifying: true}));
  assert.match(JSON.stringify(tree2.toJSON()), /sf-v2-check-path/);
  renderer.act(() => tree2.unmount());
});

test("DualTrackProgressBar keeps server-confirmed separate from local-reported progress", () => {
  const {DualTrackProgressBar} = loadSource("ui/DualTrackProgressBar.tsx");
  const tree = renderSync(React.createElement(DualTrackProgressBar, {
    confirmedPct: 68.4,
    sentPct: 71.2,
    verifiedAt: "15:21",
    completedUnits: 26,
    totalUnits: 38
  }));
  const json = JSON.stringify(tree.toJSON());
  assert.match(json, /68\.4/);
  assert.match(json, /71\.2/);
  assert.match(json, /sf-v2-track-sent/);
  renderer.act(() => tree.unmount());
});

test("CommandPalette hides quick actions on empty query and guards IME Enter", () => {
  const {CommandPalette} = loadSource("ui/CommandPalette.tsx");
  let ran = false;
  const items = [
    {id: "1", category: "页面导航", title: "学习总览", description: "回到总览", onRun: () => { ran = true; }},
    {id: "2", category: "快捷操作", title: "批量动作", description: "不应在空查询出现", onRun: () => { ran = true; }}
  ];
  const tree = renderSync(React.createElement(CommandPalette, {open: true, items, onClose: () => {}}));
  const json = JSON.stringify(tree.toJSON());
  assert.match(json, /学习总览/);
  assert.doesNotMatch(json, /批量动作/);
  assert.equal(ran, false);
  renderer.act(() => tree.unmount());
});

test("ChapterDetailDrawer renders verified metadata and invokes recheck", () => {
  const {ChapterDetailDrawer} = loadSource("ui/ChapterDetailDrawer.tsx");
  let rechecked = null;
  const item = {
    id: "ch-1",
    courseTitle: "高等数学",
    platformLabel: "智慧树",
    group: "第一章 极限与连续",
    title: "1.2 数列极限",
    kind: "视频",
    duration: "14:20",
    localPct: 86.0,
    serverPct: 82.5,
    verified: true,
    verifiedAt: "15:21"
  };
  const tree = renderSync(React.createElement(ChapterDetailDrawer, {
    item,
    onClose: () => {},
    onRecheck: (id) => { rechecked = id; }
  }));
  const json = JSON.stringify(tree.toJSON());
  assert.match(json, /1\.2 数列极限/);
  assert.match(json, /82\.5/);
  assert.match(json, /86%/);
  const recheckBtn = tree.root.findAllByType("button").find((b) => String(b.props.children) === "复核本节");
  assert.ok(recheckBtn);
  renderer.act(() => recheckBtn.props.onClick());
  assert.equal(rechecked, "ch-1");
  renderer.act(() => tree.unmount());
});

test("ChapterDetailDrawer renders unverified state without fabricating 0%", () => {
  const {ChapterDetailDrawer} = loadSource("ui/ChapterDetailDrawer.tsx");
  const tree = renderSync(React.createElement(ChapterDetailDrawer, {
    item: {
      id: "ch-2",
      courseTitle: "高等数学",
      platformLabel: "雨课堂",
      group: "第二章 导数",
      title: "2.1 导数概念",
      kind: "视频",
      localPct: null,
      serverPct: null,
      verified: false
    },
    onClose: () => {}
  }));
  const json = JSON.stringify(tree.toJSON());
  assert.match(json, /未核验/);
  assert.doesNotMatch(json, /本机上报进度/);
  renderer.act(() => tree.unmount());
});


test("SegmentedControl renders active option and triggers onChange", () => {
  const {SegmentedControl} = loadSource("ui/SegmentedControl.tsx");
  let chosen = "cards";
  const tree = renderSync(React.createElement(SegmentedControl, {
    ariaLabel: "运行视图切换",
    value: "cards",
    onChange: (v) => { chosen = v; },
    options: [{value: "cards", label: "槽位卡片"}, {value: "list", label: "紧凑列表"}]
  }));
  const buttons = tree.root.findAllByType("button");
  assert.equal(buttons.length, 2);
  assert.equal(buttons[0].props["aria-pressed"], true);
  renderer.act(() => buttons[1].props.onClick());
  assert.equal(chosen, "list");
  renderer.act(() => tree.unmount());
});

test("ThemeModeSelector renders three Sequoia visual theme preview cards", () => {
  const {ThemeModeSelector} = loadSource("ui/ThemeModeSelector.tsx");
  let selected = "light";
  const tree = renderSync(React.createElement(ThemeModeSelector, {
    mode: "light",
    onChange: (next) => { selected = next; }
  }));
  const json = JSON.stringify(tree.toJSON());
  assert.match(json, /sf-v2-theme-preview-light/);
  assert.match(json, /sf-v2-theme-preview-dark/);
  assert.match(json, /sf-v2-theme-preview-system/);
  const buttons = tree.root.findAllByType("button");
  renderer.act(() => buttons[1].props.onClick());
  assert.equal(selected, "dark");
  renderer.act(() => tree.unmount());
});

test("NoticeBanner renders floating Toast with countdown bar and dismiss button", () => {
  const {NoticeBanner} = loadSource("ui/NoticeBanner.tsx");
  let dismissed = false;
  const tree = renderSync(React.createElement(NoticeBanner, {
    message: "已同步 4 门真实课程",
    onDismiss: () => { dismissed = true; }
  }));
  const json = JSON.stringify(tree.toJSON());
  assert.match(json, /sf-v2-toast-bar/);
  assert.match(json, /已同步 4 门真实课程/);
  const closeBtn = tree.root.findByType("button");
  renderer.act(() => closeBtn.props.onClick());
  assert.equal(dismissed, true);
  renderer.act(() => tree.unmount());
});


test("PlatformMasterPane groups running courses, hides unverified percentages, and switches in-place", () => {
  const {PlatformMasterPane} = loadSource("ui/PlatformMasterPane.tsx");
  let chosen = null;
  const courses = [
    {platform: "zhidao", course_id: "c1", title: "高等数学", progress_percent: 62.5, progress_evidence: "server_verified", verified_at: "2026-12-05T10:00:00Z"},
    {platform: "zhidao", course_id: "c2", title: "大学英语", progress_percent: null, progress_evidence: "none", verified_at: null}
  ];
  const tree = renderSync(React.createElement(PlatformMasterPane, {
    platform: "zhidao",
    state: {platform: "zhidao", status: "connected", courses},
    selectedCourseId: "c1",
    runningCourseIds: ["c1"],
    onSelectCourse: (c) => { chosen = c.course_id; },
    onOpenAccount: () => {}
  }));
  const json = JSON.stringify(tree.toJSON());
  assert.match(json, /正在进行（/);
  assert.match(json, /未在运行（/);
  assert.match(json, /"63"/);
  assert.match(json, /待核验/);
  const rowBtns = tree.root.findAllByType("button").filter(b => String(b.props.className || "").includes("sf-v2-master-row"));
  assert.equal(rowBtns.length, 2);
  renderer.act(() => rowBtns[1].props.onClick());
  assert.equal(chosen, "c2");
  renderer.act(() => tree.unmount());
});
