const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const React = require("react");
const { act, create } = require("react-test-renderer");
const load = require("./helpers/load.cjs");

const readSrc = (rel) => fs.readFileSync(path.join(__dirname, "..", "src", rel), "utf8");

test("shared percent utilities always truncate downward and never round incomplete values to 100%", () => {
  const { formatPercent, ratioPercent, normalizePercent } = load("percent.ts");
  assert.equal(normalizePercent(99.96), 99.96);
  assert.equal(normalizePercent(101), null);
  assert.equal(formatPercent(99.96), "99.9%");
  assert.equal(formatPercent(99.999), "99.9%");
  assert.equal(formatPercent(100), "100%");
  assert.equal(formatPercent(0), "0.0%");
  assert.equal(formatPercent(0.05), "<0.1%");
  assert.equal(formatPercent(null, "待核验"), "待核验");
  assert.equal(ratioPercent(599.8, 600), 99.9);
  assert.equal(ratioPercent(600, 600), 100);
  assert.equal(ratioPercent(240, 600), 40);
  assert.equal(ratioPercent(10, 0), null);
});

test("ActivityRing distinguishes completed<100%, completed-without-pct, incomplete, and unknown states", () => {
  const { ActivityRing } = load("ui/ActivityRing.tsx");
  let view;
  try {
    // Yuketang: server_completed=true with 92% watch rate renders green check
    act(() => { view = create(React.createElement(ActivityRing, { pct: 92, completed: true, size: 32 })); });
    assert.equal(view.root.findAllByProps({ className: "sf-check-path" }).length, 1);
    assert.equal(view.root.findAllByProps({ stroke: "var(--sf-ok)" }).length, 2);

    // UCampus: unit.completed=true with pct=null renders green check
    act(() => { view.update(React.createElement(ActivityRing, { pct: null, completed: true, size: 32 })); });
    assert.equal(view.root.findAllByProps({ className: "sf-check-path" }).length, 1);
    assert.equal(view.root.findByProps({ role: "img" }).props["aria-label"], "已完成");

    // Xuexitong/UCampus: confirmed incomplete without percent uses solid track, distinct from unknown dashed track
    act(() => { view.update(React.createElement(ActivityRing, { pct: null, state: "incomplete", size: 32 })); });
    assert.equal(view.root.findByProps({ role: "img" }).props["aria-label"], "未完成，暂无百分比");
    assert.equal(view.root.findAllByType("circle")[0].props.strokeDasharray, undefined);

    act(() => { view.update(React.createElement(ActivityRing, { pct: null, state: "unknown", size: 32 })); });
    assert.equal(view.root.findByProps({ role: "img" }).props["aria-label"], "暂无进度");
    assert.equal(view.root.findAllByType("circle")[0].props.strokeDasharray, "3.5 3.5");
  } finally {
    if (view) act(() => view.unmount());
  }
});

test("ChapterDetailDrawer only marks confirmed progress bar as is-done when percent is 100", () => {
  const drawerSrc = readSrc("ui/ChapterDetailDrawer.tsx");
  assert.match(drawerSrc, /confirmed&&percent===100\?" is-done":""/);
});

test("Xuexitong concurrent tasks in the same chapter preserve live rings and pass live pct to drawer", async () => {
  const course = { platform: "xuexitong", course_id: "10:20:30", title: "并发测试", progress_percent: null };
  const liveChapters = [
    { chapterId: "42", jobId: "1", title: "视频A", percent: 35.5, state: "running" },
    { chapterId: "42", jobId: "2", title: "视频B", percent: 72.1, state: "running" }
  ];
  function Drawer() { return null; }
  const { XuexitongCourseDetailPanel } = load("components/XuexitongPanels.tsx", {
    "../ui/ChapterDetailDrawer": { ChapterDetailDrawer: Drawer },
    "../bridge": {
      friendlyBridgeError: String,
      request: async ({ operation }) => {
        if (operation === "xuexitong.chapters.list") {
          return [{ id: "42", title: "第一章", completed: false, locked: false }];
        }
        if (operation === "xuexitong.chapter.tasks") {
          return [
            { id: "video:1", type: "video", chapter_id: "42", title: "视频A", completed: false },
            { id: "video:2", type: "video", chapter_id: "42", title: "视频B", completed: false }
          ];
        }
        throw Error(operation);
      }
    }
  });
  let view;
  try {
    await act(async () => {
      view = create(React.createElement(XuexitongCourseDetailPanel, { course, desktop: true, liveChapters }));
    });
    // Collapsed chapter shows multi-task live state instead of losing the ring
    assert.match(JSON.stringify(view.toJSON()), /2 项任务运行中/);
    const toggle = view.root.findAllByType("button").find((b) => String(b.props["aria-label"] || "").includes("查看任务点"));
    await act(async () => { toggle.props.onClick(); });
    // Both concurrent videos get their own live rings
    assert.equal(view.root.findByProps({ "aria-label": "视频A · 本机任务进度" }).props["aria-valuenow"], 35.5);
    assert.equal(view.root.findByProps({ "aria-label": "视频B · 本机任务进度" }).props["aria-valuenow"], 72.1);
    // Opening drawer on的视频A passes live pct=35.5 and running status
    const linkA = view.root.findAllByProps({ className: "sf-chapter-detail-link" }).find((b) => b.children.includes("视频A"));
    await act(async () => { linkA.props.onClick(); });
    const drawerItem = view.root.findByType(Drawer).props.item;
    assert.equal(drawerItem.pct, 35.5);
    assert.equal(drawerItem.status, "running");
  } finally {
    if (view) await act(async () => view.unmount());
  }
});

test("App wires done tone for 100% courses without promoting a local Xuexitong task to course-wide progress", () => {
  const app = readSrc("App.tsx");
  assert.match(app, /metric\.status==="verified"&&metric\.percent===100\s*\?\s*"done"/);
  assert.doesNotMatch(app, /onRuntimePercent=\{captureXuexitongRuntimePct\}/);
  assert.match(app, /formatPercent\(course\.progress_percent,"待核验"\)/);
});

test("CSS consistency contracts: unverified tracks, visible progress note, no ring !important, no dead styles", () => {
  const tokens = readSrc("ui/tokens-2.0.30.css");
  const workspace = readSrc("ui/workspace-2.0.30.css");
  const foundation = readSrc("ui/foundation.css");
  const heartbeatCss = readSrc("components/XuexitongHeartbeatPanel.css");

  assert.match(tokens, /\.sf-track\.is-unverified/);
  assert.match(workspace, /\.sf-master-course-progress\.is-unverified/);
  assert.doesNotMatch(foundation, /\.sf-verified-track\b/);
  assert.doesNotMatch(workspace, /\.sf-course-progress-note\s*\{[^}]*clip:\s*rect\(0,\s*0,\s*0,\s*0\)/);
  assert.doesNotMatch(workspace, /\.sf-activity-ring[^}]*!important/);
  assert.doesNotMatch(workspace, /\.has-zhidao-verify/);
  assert.doesNotMatch(workspace, /height:\s*calc\(100vh\s*-\s*110px\)/);
  assert.doesNotMatch(heartbeatCss, /\.sf-xxt-progress\b/);
});
