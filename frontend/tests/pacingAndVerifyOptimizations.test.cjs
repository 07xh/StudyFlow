const test = require("node:test");
const assert = require("node:assert/strict");
const React = require("react");
const { act, create } = require("react-test-renderer");
const load = require("./helpers/load.cjs");

function video(id, name, progress_percent) {
  return {
    id,
    name,
    chapter: "第一章",
    progress_percent,
    last_point_seconds: progress_percent === null ? null : Math.round(progress_percent),
    duration_seconds: 100,
    server_completed: progress_percent === null ? null : progress_percent >= 100,
    verified_at: progress_percent === null ? null : "2026-12-13T09:00:00Z",
  };
}

test("Yuketang verifyYuketangPlayedVideo resolves duplicate titles via leaf_id and allows partial-scan cache", async () => {
  const requests = [];
  const mod = load("components/YuketangCourseDetailPanel.tsx", {
    "bridge.ts": {
      request: async (req) => {
        requests.push(req);
        if (req.offset === 0 && req.limit === 8) {
          return {
            course_id: "c-dup",
            total: 10,
            offset: 0,
            limit: 8,
            next_offset: 8,
            items: [
              video("leaf-1", "导论", 40),
              video("leaf-2", "导论", 20),
              video("leaf-3", "第三节", 100),
              video("leaf-4", "第四节", 100),
              video("leaf-5", "第五节", 100),
              video("leaf-6", "第六节", 100),
              video("leaf-7", "第七节", 100),
              video("leaf-8", "第八节", 100),
            ],
          };
        }
        if (req.offset === 8 && req.limit === 8) {
          // Simulate partial scan failure on page 2 so cache has nextOffset !== null
          throw new Error("network");
        }
        if (req.offset === 1 && req.limit === 1) {
          return {
            course_id: "c-dup",
            total: 10,
            offset: 1,
            limit: 1,
            next_offset: 2,
            items: [video("leaf-2", "导论", 88)],
          };
        }
        throw new Error("unexpected request " + JSON.stringify(req));
      },
      friendlyBridgeError: () => "读取失败",
    },
  });

  const access = { desktop: true, connected: true, scopeDirty: false };
  await mod.verifyYuketangCourse("c-dup", access);
  // Even though page 2 failed (incomplete scan), leaf-2 is already in cache.
  const okWithoutLeaf = await mod.verifyYuketangPlayedVideo("c-dup", "导论", access, true);
  assert.equal(okWithoutLeaf, false, "ambiguous duplicate title without leaf_id must not guess");

  const okWithLeaf = await mod.verifyYuketangPlayedVideo("c-dup", "导论", access, true, "leaf-2");
  assert.equal(okWithLeaf, true, "exact leaf_id must verify the matching duplicate-named video even during partial scan");
  assert.ok(requests.some((r) => r.offset === 1 && r.limit === 1));
});

test("UCampusProgressVerifyPanel caches snapshots in session memory and clears on reset", async () => {
  let verifyCalls = 0;
  const mod = load("components/UCampusProgressVerifyPanel.tsx", {
    "bridge.ts": {
      request: async (req) => {
        if (req.operation === "ucampus.monitor.status") {
          return { enabled: false, course_id: "", unit_id: "", state: "disabled", checked_at: "", total: 0, passed: 0, unknown: 0 };
        }
        if (req.operation === "ucampus.units.list") {
          return [{ id: "u-1", title: "Unit 1" }];
        }
        if (req.operation === "ucampus.progress.verify") {
          verifyCalls += 1;
          return {
            course_id: req.course_id,
            unit_id: req.unit_id,
            verified_at: "2026-12-13T09:00:00Z",
            total: 2,
            passed: 1,
            required_total: 2,
            required_passed: 1,
            unknown: 0,
            tasks: [
              { id: "t-1", type: "video", title: "Task 1", completed: true, required: true },
              { id: "t-2", type: "video", title: "Task 2", completed: false, required: true },
            ],
          };
        }
        throw new Error("unexpected " + req.operation);
      },
      friendlyBridgeError: () => "读取失败",
    },
  });

  const courseA = { platform: "ucampus", course_id: "uc-A", title: "Course A", progress_percent: null, verified_at: null, progress_evidence: "unverified", stale: false };
  const courseB = { platform: "ucampus", course_id: "uc-B", title: "Course B", progress_percent: null, verified_at: null, progress_evidence: "unverified", stale: false };

  let view;
  await act(async () => {
    view = create(React.createElement(mod.UCampusProgressVerifyPanel, { course: courseA, desktop: true }));
  });
  const verifyBtn = view.root.findAllByType("button").find((b) => String(b.props.children).includes("核验服务器进度"));
  assert.ok(verifyBtn);
  await act(async () => {
    verifyBtn.props.onClick();
  });
  assert.equal(verifyCalls, 1);
  assert.match(JSON.stringify(view.toJSON()), /已通过 1\/2/);

  // Switch to course B and back to course A: cached snapshot should hydrate without another verify call.
  await act(async () => {
    view.update(React.createElement(mod.UCampusProgressVerifyPanel, { course: courseB, desktop: true }));
  });
  await act(async () => {
    view.update(React.createElement(mod.UCampusProgressVerifyPanel, { course: courseA, desktop: true }));
  });
  assert.equal(verifyCalls, 1);
  assert.match(JSON.stringify(view.toJSON()), /已通过 1\/2/);

  // Resetting cache (logout / account switch) clears the snapshot.
  mod.resetUCampusVerificationCache();
  await act(async () => {
    view.update(React.createElement(mod.UCampusProgressVerifyPanel, { course: courseB, desktop: true }));
  });
  await act(async () => {
    view.update(React.createElement(mod.UCampusProgressVerifyPanel, { course: courseA, desktop: true }));
  });
  assert.doesNotMatch(JSON.stringify(view.toJSON()), /已通过 1\/2/);
  act(() => view.unmount());
});
