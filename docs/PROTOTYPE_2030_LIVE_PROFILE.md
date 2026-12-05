# StudyFlow 2.0.30 integrated Windows acceptance profile

This opt-in Windows profile runs the new 2.0.30 workspace shell against the existing StudyFlow application controller. The normal Tauri configuration, main entry, npm build and standard installer remain unchanged.

## What is integrated

- Existing platform status, course synchronization, consent gate, runtime task monitor, task recovery, execution records, operation logs, question-bank configuration, update flow and appearance settings.
- Existing Zhidao, Yuketang, Xuexitong and UCampus account/login components.
- Existing course playback, progress verification, mastery and platform-specific course tools are preserved in a collapsed 原有课程功能 section while their UI is migrated into the new design.
- The 2.0.30 directory uses the existing read-only course/chapter/task adapters. It does not derive progress from local playback counters.
- Account/connection panels and course operations are enabled only in the Windows desktop runtime and remain behind the existing first-use consent gate.

## Build and run

- Development: npm run dev:prototype2030
- Build the integrated Windows NSIS installer: npm run build:prototype2030:windows
- The Windows CI artifact is StudyFlow-Prototype-2030-Windows-NSIS.
- Windows CI also launches the packaged executable and verifies that it remains alive through the startup smoke window.

The isolated live-2030.html entry remains available for read-only acceptance. The integrated installer opens production-2030.html.

## Safety of migration

This is an opt-in integration profile, not the default release. The standard entry and default Tauri config are not replaced. No legacy business implementation is deleted. Course playback and other operational modules are retained from the original application; only their placement in the new workspace is transitional. Promote the new entry only after Windows real-account acceptance and page-by-page UI review.
