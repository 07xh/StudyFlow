# StudyFlow 2.0.30 live read-only Tauri profile

This is an opt-in desktop profile. It does not replace the default StudyFlow UI or alter the default Tauri configuration.

## Run on Windows

- Development: `npm run dev:prototype2030`
- Build NSIS installer: `npm run build:prototype2030:windows`

The profile opens `live-2030.html` from `frontend/dist-prototype-2030`. It reuses the existing first-use consent gate and, after consent, calls only the existing read-only status, course, chapter, and task operations. It does not enable playback, task execution, mastery submission, or credential editing.

The default `npm run dev`, `npm run build`, and normal installer configuration remain unchanged. The profile is for Windows acceptance before any production entry replacement.
