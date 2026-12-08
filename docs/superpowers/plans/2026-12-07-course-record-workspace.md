# Unified Course Detail Workspace Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Unify all four StudyFlow course-detail pages around the original 2.0.30 (7) workspace composition and shared record rows without changing provider behavior.

**Architecture:** Add shared composition and row primitives to the existing `CourseRecordViews.tsx`, then migrate all four provider panels to supply summary/status/toolbar/groups/footer/drawer slots. Provider-specific adapters keep their current fetch, filtering, evidence, and recheck logic.

**Tech Stack:** React 18, TypeScript, CSS, Node built-in test runner, react-test-renderer, Vite.

**Spec:** `docs/superpowers/specs/2026-12-07-course-record-workspace.md`

## Global Constraints

- Use original full prototype (7), not the 720p compact variant.
- Work only on `refactor/ui-2.0.30` / PR #260; keep the PR Draft.
- Do not modify `main`, create a new branch, merge, or release.
- Do not change backend/IPC/runtime behavior or fabricate evidence.
- Preserve UCampus read-only semantics and Xuexitong page-marker semantics.
- Preserve Zhidao and Rain Classroom server-verification semantics.
- Keep the 460px parameter drawer and 420px chapter detail drawer.

## Review Focus

- Switching courses while a drawer or lazy-loaded task request is open must not show stale records from the previous course.
- Unknown, stale, and failed server evidence must never become zero-percent or completed states.
- Xuexitong and UCampus expanded task lists must keep their targeted re-read and existing task filters.
- Long titles, empty groups, and narrow widths must not overflow the shared row layout.
- Keyboard activation, focus handling, and drawer close/recheck controls must remain accessible.

---

### Task 1: Shared workspace and row primitives

**Files:**
- Modify: `frontend/src/ui/CourseRecordViews.tsx`
- Create: `frontend/tests/courseRecordWorkspace.test.cjs`

**Interfaces:**
- Produces `CourseRecordWorkspace({label, className?, summary?, status?, toolbar, footer?, drawer?, children})`.
- Produces `CourseRecordRow({as?: "article" | "li", className?, leading?, title, titleLabel?, onOpen, status?, meta?, actions?})`.
- Keeps `CourseRecordToolbar`, `CourseChapterGroup`, `prioritizeIncompleteGroups`, and `shouldExpandChapterGroup` available.

- [ ] **Step 1: Write the failing component contract tests.** Test slot order, the `article | li` variants, title-button callback, and metadata/action rendering.
- [ ] **Step 2: Run the focused test and confirm RED.**

Run: `cd frontend && node --test tests/courseRecordWorkspace.test.cjs`  
Expected: FAIL because `CourseRecordWorkspace` and `CourseRecordRow` are not exported yet.

- [ ] **Step 3: Implement the two primitives in `CourseRecordViews.tsx`.** The workspace must render summary, status, toolbar, children/groups, footer, then drawer. The row must render a semantic article/list item with an accessible title button and optional leading/status/meta/actions.
- [ ] **Step 4: Run the focused test and confirm GREEN.**

Run: `cd frontend && node --test tests/courseRecordWorkspace.test.cjs`  
Expected: PASS.

- [ ] **Step 5: Commit Task 1.**

`feat(ui): add shared course record workspace primitives`

### Task 2: Migrate all four provider detail panels

**Files:**
- Modify: `frontend/src/components/ZhidaoCourseDetailPanel.tsx`
- Modify: `frontend/src/components/YuketangCourseDetailPanel.tsx`
- Modify: `frontend/src/components/XuexitongPanels.tsx`
- Modify: `frontend/src/components/UCampusCourseDetailPanel.tsx`
- Modify: `frontend/tests/providerWorkspaceVisual2030.test.cjs`
- Modify: `frontend/tests/zhidaoProgress.test.cjs` where its assertions describe retired chapter-select/expand-all controls.

**Interfaces:**
- Consumes the two primitives from Task 1.
- Each provider supplies its existing data as `summary`, `status`, `toolbar`, `children`, `footer`, and `drawer`.
- All video/knowledge-point/task rows use `CourseRecordRow`; existing `CourseChapterGroup` and `ChapterDetailDrawer` remain.

- [ ] **Step 1: Extend the failing contract test to assert all four providers use both shared primitives and no longer render their own `CourseWorkspaceSection` root.**
- [ ] **Step 2: Run the focused contract test and confirm RED.**

Run: `cd frontend && node --test tests/courseRecordWorkspace.test.cjs`  
Expected: FAIL naming provider panels that have not migrated.

- [ ] **Step 3: Migrate Zhidao and Rain Classroom.** Remove the non-prototype chapter dropdown and expand-all controls; keep status filters, record search, refresh, and all verification behavior. Use the shared row for video/knowledge-point items.
- [ ] **Step 4: Migrate Xuexitong and UCampus.** Keep parent-level filters, lazy loading, nested task filters, targeted re-read, and read-only evidence; use the shared row for task items.
- [ ] **Step 5: Put each provider's summary/status/toolbar/groups/footer/drawer into the common workspace in the same order.**
- [ ] **Step 6: Run focused provider regressions.**

Run: `cd frontend && node --test tests/courseRecordWorkspace.test.cjs tests/courseParameterAndChapterInteractions.test.cjs tests/yuketangChapterDetail.test.cjs tests/ucampusIntegration.test.cjs tests/zhidaoProgress.test.cjs`  
Expected: PASS; no IPC request shape or evidence assertions change.

- [ ] **Step 7: Commit Task 2.**

`refactor(ui): unify provider course detail workspaces`

### Task 3: Align sticky geometry and full visual contract

**Files:**
- Modify: `frontend/src/ui/workspace-2.0.30.css`
- Modify: `frontend/tests/courseWorkspaceLayout.test.cjs`
- Modify: `frontend/tests/providerWorkspaceVisual2030.test.cjs`
- Modify: `frontend/tests/coursePlaybackLayout.test.cjs` only if the shared slot changes require selector updates.

- [ ] **Step 1: Add failing assertions for the 57px desktop sticky offset, narrow-layout static positioning, shared row geometry, and identical workspace slot order.**
- [ ] **Step 2: Run the focused layout tests and confirm RED.**

Run: `cd frontend && node --test tests/courseWorkspaceLayout.test.cjs tests/providerWorkspaceVisual2030.test.cjs`  
Expected: FAIL on the existing `top:0` sticky rule and missing shared row contract.

- [ ] **Step 3: Implement shared workspace/row CSS and set the course header to `top:57px` on desktop, static below 1024px.**
- [ ] **Step 4: Run the focused layout tests and confirm GREEN.**
- [ ] **Step 5: Run full frontend verification.**

Run:
`cd frontend && npm test && npm run build && node tests/browserHierarchy.cjs && node tests/browserCourseSettings.cjs`  
Expected: all tests, TypeScript/Vite build, and browser checks pass.

- [ ] **Step 6: Commit Task 3.**

`style(ui): align course workspace with 2.0.30 prototype`

---

## Final verification

- PR #260 remains Draft on `refactor/ui-2.0.30`.
- No backend, Rust, IPC, or runtime files are changed.
- Fetch the new PR workflow run and verify the frontend, browser, and Windows NSIS jobs.
- Inspect the generated visual-acceptance artifact for all four providers at desktop and narrow widths, in light and dark themes.
- Do not merge or publish. Report the exact commit, CI run, artifact, and any deferred issues.
