# StudyFlow 2.0.30 formal release UI

The default Windows/Tauri configuration now opens the integrated 2.0.30 workspace. The standard installer script `scripts/build-windows.ps1` uses `src-tauri/tauri.conf.json`, whose build command creates the single-entry `frontend/dist/production-2030.html` bundle.

## Production integration

- Existing platform status, course synchronization, first-use consent, runtime task monitor, task recovery, execution records, operation logs, question-bank configuration, update flow and appearance settings remain owned by the original App controller.
- Existing Zhidao, Yuketang, Xuexitong and UCampus account/login components remain in use.
- Existing course playback, progress verification, mastery and platform-specific course tools are preserved in the expandable 原有课程功能 section; this migration changes their presentation, not their business implementation.
- The 2.0.30 workspace uses the existing read-only course/chapter/task adapters. Numeric course progress is shown only when the existing course metric has valid server-verification evidence.
- Runtime cards use the existing runner status snapshots. A runner's status is not presented as course progress; a ring is numeric only when a matching course has verified server progress.
- Platform and course status failures link directly to the affected platform. Unknown or unavailable status is not counted as running.
- Chapter drawers, settings dialogs and confirmations share the reference-counted focus/scroll-lock lifecycle in `modalInteraction.ts`.

## Build and rollback

- Formal Windows installer: `./scripts/build-windows.ps1`
- Production frontend: `npm --prefix frontend run build:production2030`
- Legacy frontend regression/rollback build: `npm --prefix frontend run build`
- Isolated visual prototype: `npm --prefix frontend run build:prototype2030`

The legacy `src/main.tsx` and `AppShell` are retained for regression and rollback; they are not the default Tauri window entry. Visual fixtures remain confined to the standalone prototype entry and are not imported by the production entry.

## CI acceptance

CI builds the legacy regression entry, isolated preview, single-entry production bundle and the default Windows NSIS installer. Browser smoke tests cover the preview and the exact production `frontend/dist` directory. The Windows job uses the normal build script rather than the opt-in acceptance configuration.
