# Unified Course Detail Workspace — Design Specification

**Date:** 2026-12-07  
**Target:** StudyFlow PR #260, `refactor/ui-2.0.30`  
**Visual source of truth:** `学序 StudyFlow 2.0.30 · Apple HIG × Linear 桌面端原型 (7).html` (uploaded 2026-12-06; 308,838 bytes; 4,939 lines). The 720p compact variant is explicitly excluded.

## Goal

Make the four platform course-detail pages use one coherent 2.0.30 workspace composition and one record-row visual grammar, while retaining each provider's real data model, evidence semantics, lazy loading, and actions.

## Current-state findings at PR HEAD `a661a341`

- `App.tsx` already owns a shared course context/header, progress evidence, runtime disclosure, and provider selection.
- `CourseRecordViews.tsx` currently shares only the status toolbar and chapter accordion; `CourseWorkspaceSection.tsx` is only a thin semantic wrapper.
- Zhidao and Rain Classroom render lesson rows as separate provider markup.
- Xuexitong and UCampus render nested task rows with separate provider markup and task filters.
- The course header is sticky at `top:0`, while prototype (7) specifies `top:57px` below the global top bar.
- Zhidao/Rain Classroom expose chapter-select and expand-all toolbar controls that are absent from prototype (7).

## Design

### 1. Shared workspace composition

Add `CourseRecordWorkspace` in `frontend/src/ui/CourseRecordViews.tsx`. It owns the stable slot order:

1. Summary / evidence metadata
2. Loading, error, and contextual status messages
3. Shared course-record toolbar
4. Grouped record content
5. Technical / data-policy note
6. Chapter detail drawer

The wrapper uses the existing `CourseWorkspaceSection` semantic boundary and retains provider class names for scoped styling. Provider panels supply content to slots; they do not re-create the page frame.

### 2. Shared record row

Add `CourseRecordRow` in `CourseRecordViews.tsx` with an explicit `article | li` element option and slots for leading evidence, title action, status, metadata, and trailing actions.

- Zhidao and Rain Classroom use the row for video / knowledge-point records and keep their evidence ring and server-progress semantics.
- Xuexitong and UCampus use the same row for lazily loaded task records and keep their task-type label, page/server status, required flag, and targeted re-read action.
- The component only presents supplied data. It must not infer completion, invent percentages, or issue IPC requests.

### 3. Shared toolbar

Keep the existing text-tab + search + provider action pattern. Remove the extra chapter dropdown and expand-all controls from Zhidao/Rain Classroom so all four providers follow the prototype's compact status-tabs/search arrangement. Search continues to match chapter and record names. Keep provider-specific status labels and refresh actions.

### 4. Sticky course header

Align the desktop course detail header with prototype (7): `position: sticky; top:57px`. On narrow/mobile layouts it returns to normal document flow to avoid covering content.

### 5. Drawers and platform differences

- Keep the existing 460px course-parameter drawer.
- Keep the existing 420px chapter-detail drawer.
- Keep Xuexitong chapter and UCampus unit lazy-loading; keep their task-level filters because they operate on a separately fetched, currently expanded parent.
- Keep Zhidao AI mastery as its separate two-mode workspace.
- Keep all current evidence labels, unknown states, error handling, and manual recheck behavior.

## Non-goals

- No backend, Rust, IPC, sidecar, or platform protocol changes.
- No changes to login/session flows, course synchronization, execution scheduling, or runtime behavior.
- No demo records, fabricated progress, or new server-completion inference.
- No redesign of the 2.0.30 visual system and no use of the 720p compact variant.
- No new UI branch, no edits to `main`, no merge, and no release packaging in this change.

## Acceptance criteria

- All four provider panels use `CourseRecordWorkspace` and `CourseRecordRow`.
- Summary/status/toolbar/groups/footer/drawer appear in the same order for all providers.
- Shared rows preserve keyboard-accessible detail buttons and provider-supplied evidence/status.
- Zhidao/Rain Classroom no longer show chapter-select or expand-all controls.
- Xuexitong/UCampus keep lazy task loading and their task-specific search/filter controls.
- Course header uses the 57px desktop sticky offset and is non-sticky on narrow layouts.
- Existing unit tests, TypeScript production build, browser hierarchy/settings checks, and PR CI pass.
