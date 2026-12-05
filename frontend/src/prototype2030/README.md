# Prototype-first isolated preview

The two CSS files are extracted directly from the supplied 2.0.30 HTML's two style blocks, without reformatting. New entry imports no legacy style.css/foundation.css and no IPC. Original HTML demo script is not imported. The source utilities and design stylesheet are kept separate. The preview's fixture data are explicitly labeled and kept out of production.

From frontend: npm ci; npx vite --host 127.0.0.1; open /prototype-2030.html.
Separate production-style preview build: npx vite build --config vite.prototype-2030.config.mjs.

Phase 1 only: shell, overview, provider workspace, basic settings and diagnostic empty states. Source management is a placeholder. The UI Kit's production-adapted components, additional dialogs and exact page details have not been migrated to this branch. No legacy source deletion or main entry replacement until independent visual acceptance and real read-only adapter integration.

The original PR #260 is retained as a separate branch and is not the baseline.

## Phase 2
Source-aligned JSX components for course rows, course detail groups, chapter drawer and the standalone settings categories. The original style blocks remain unchanged. The preview uses a separate fixture module; there is still no IPC, account or production task integration. Run `npm run build:prototype2030`; the isolated push workflow builds the preview and runs the existing regression tests. No production entry change.

## Phase 3
Original HTML modal wrappers and diagnostic tab/timeline geometry translated into isolated React components. Commands navigate pages and visual course samples only; confirmation hides visual samples only. Browser smoke workflow captures preview screens. No production replacement or external connections.

## Phase 4
Original notification popover (372px), update sheet (460px) and right drawer (420px) DOM wrappers. Notification and update content remains disconnected, clearly labeled preview-only. The workflow now uses the existing repository's isolated Playwright 1.62.1 setup after the earlier version failed on Ubuntu 26.04. Added geometry and modal smoke checks.

## Phase 5
The Phase 4 screenshot contact sheet exposed a timing issue: command and update overlays were captured before opacity reached one. Browser checks now require the open state and measured 400/460/560px widths. The two original HTML CSS blocks have verified byte-identical SHA-256 fingerprints, enforced by a regression test. The two UI Kit progress primitives are adapted for read-only visual samples, with nullable progress and no simulated reporting. No formal entry replacement yet.

## Phase 6
Inspection of the ten Phase 5 captures confirmed the three modal widths and exposed theme-capture timing. Preserve the original CSS and add browser paint synchronization. Implement the prototype's overview card/list switch, platform course search, narrow-screen master/detail return and isolated visual preferences. These interactions operate solely on local visual samples. Production remains unchanged.

## Phase 7
The independent entry is now a thin fixture-only wrapper over Workspace. A pure directoryAdapter converts the existing PlatformState/Course shape into presentation records: exact server evidence is required for numeric progress; stale/disconnected/invalid values remain unknown. Course metrics remain distinct. The optional snapshot prop renders the supplied directory without importing fixtures or enabling operations. This is a tested interface boundary, not live backend integration; chapter data and production entry remain unconnected.

## Phase 8
Reuse the original Course/PlatformState types and pure courseMetric helper. A pure chapter projection accepts the existing four provider response types, distinguishes empty and unavailable directories, and does not import runtime bridge functions or make requests. Rain Classroom pagination must be complete before chapter projection. The original source-management layout is represented by a disconnected static view; no credentials or answer functions are included. Current drawer identity follows the supplied snapshot rather than storing obsolete record objects. Production entry and live backend hookup remain unchanged.

## Phase 9
A separate local acceptance entry (`directory-2030.html`) renders the existing read-only directory adapters from an explicitly selected, strictly allowlisted JSON file. Schema 1 contains `platforms` with the existing course fields and an optional `chapters` array matching the chapterAdapter union; unknown or credential fields are rejected. No file contents are uploaded or retained; reload clears the snapshot. The entry identifies imported connection statuses as historical snapshot states. The preview build includes both entries; browser acceptance captures eight pages in both themes and exercises a local JSON import through the actual adapters. Production entry and network/backend hookup are still unchanged.

## Phase 10
Phase 9 failed the ES2020 type check because Object.hasOwn is an ES2022 API. Use Object.prototype.hasOwnProperty.call instead, preserve tsconfig, and test the validator without Object.hasOwn. Browser acceptance now serves the built multi-entry distribution via vite preview, not the development server. Phase 10 must pass CI before the new directory import or expanded screenshot matrix can be considered verified. Imported JSON is a local historical snapshot, not independently authenticated platform evidence. No production entry replacement in this phase.

## Phase 11
Added a separate Tauri-only live read-only entry using the existing `fetchStatuses`, `fetchCoursesFromDesktop`, and `request` bridge functions. It reads all connected course lists once on entry or explicit refresh; chapter details are loaded only when a course is selected. Read operations are limited to `zhidao.course.detail`, paginated `yuketang.course.detail`, `xuexitong.chapters.list`, and `ucampus.units.list`. No login, credential, playback, heartbeat, mastery submission, token, or write operation is invoked. Xuexitong chapter completion is displayed only as a platform flag; UCampus units remain unknown; Rain Classroom pages must be complete before calculating video completion. Browser-only builds show a Windows desktop requirement and never fabricate courses. The original production entry remains unchanged pending Windows desktop acceptance.

## Phase 12
Selected Xuexitong chapters and UCampus units now lazy-load their server task rows in the detail drawer using only `xuexitong.chapter.tasks` and `ucampus.unit.tasks`. Task completion is shown as a platform flag or unknown; no task-level percentage is inferred. Results are cached only in component memory for the current session and cleared on explicit directory refresh. No new polling or write operations.

## Phase 13
Course cards now retain the original `courseMetric` explanatory detail, including the distinction between video-completion ratio and official course progress. The selected course detail has a manual refresh action; refreshing invalidates only that course's in-memory chapter/task cache and reloads its read-only directory. Rain Classroom completion ratios are covered by a full-directory evidence test.

## Phase 14
The live Tauri entry now reuses the original StudyFlow first-use consent gate. Platform status, course lists, chapters and tasks are not requested until the existing terms/privacy check reports accepted and the user has accepted if required. Only the consent-specific CSS block is carried into the isolated prototype; the legacy shell stylesheet is not imported. Browser-only mode remains disconnected and does not invoke Tauri.

## Phase 15
The live Tauri course workspace now exposes an opt-in per-platform account/connection panel. It composes the existing Zhidao QR/Cookie/account tools, Yuketang session and scope components, Xuexitong session/settings components, and UCampus login panel. The connection UI is mounted only after the first-use consent gate is accepted. It does not add a new authentication protocol or write-to-study operation; browser preview controls remain disabled. Yuketang credential/scope/clear operations retain the existing Bridge operation names and local credential-storage behavior.


## Phase 16 — integrated application acceptance entry
The new production-2030.html entry now renders the 2.0.30 Workspace with the existing App controller under an explicit uiMode=prototype2030 flag. The standard App entry remains the default. The Workspace consumes the existing platform/course state, and its read-only chapter/task adapter loads details lazily with per-platform cache invalidation. Existing runtime tasks, task recovery, execution records, operation logs, question-bank configuration, appearance/update settings, account components and platform course operations are exposed through render slots. Course-specific legacy operations remain collapsed until their individual UI surfaces are migrated; no business code is deleted. The Windows acceptance profile now opens this integrated entry. The standalone live-2030.html read-only entry remains available for isolated data-path tests.


## Phase 17 — formal release promotion

The default Tauri configuration now builds only `production-2030.html` into `frontend/dist` and opens that entry in the normal Windows installer. `npm run build` and `src/main.tsx` remain the legacy regression/rollback path; the official `scripts/build-windows.ps1` uses the new production bundle. The production entry imports no fixture module. The standalone preview continues to own all visual fixtures and browser-only layout samples. Production and preview builds are both checked in CI, including a browser smoke test against the exact `frontend/dist` folder consumed by Tauri.

The overview uses only existing runtime runner snapshots and course records whose progress is server-verified. Unknown values remain unknown. Platform exceptions link directly to the affected platform; runtime status failures link to diagnostics. Course directory groups are explicitly not represented as a task queue. Chapter drawers and preview dialogs use the shared reference-counted `modalInteraction.ts` focus and scroll-lock lifecycle. Existing settings, login, course operations, recovery, execution records and logs remain connected through the original App controller.
