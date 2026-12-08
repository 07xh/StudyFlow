# Third-party UI source review and license boundary (historical)

> This document is retained solely as a source-provenance and licensing record. It is not a current UI specification or implementation guide. The active StudyFlow design baseline is `docs/ui-2.0.30-integration.md`.

## Reviewed artifact

- User-provided archive: `LightC-UI-源码-2.18.3.zip`
- 316 ZIP entries; approximately 6.9 MB uncompressed.
- The archive contained React/TypeScript UI source and a Tauri/Rust desktop application.

## License review

- The archive's root license is **LightC Source Available License v1.0**, not an OSI-approved open-source license.
- Its terms permit personal non-commercial research and modification, but restrict distribution of modified versions, compiled packages, and repackaging as an independent product without written permission from the rights holder.
- StudyFlow is a public repository and produces Windows installers. Accordingly, the archive's source code, components, assets, and derivative implementations must not be copied into this repository or its distributable packages without the required written permission.

## StudyFlow disposition

- The reviewed package was used only as historical visual/interaction research.
- No LightC source code, components, assets, package, or runtime dependency is included in the active frontend.
- The current desktop shell, controls, navigation, theme, course workspace, and settings surfaces are independently implemented in StudyFlow.
- The active design baseline is the supplied StudyFlow 2.0.30 prototype and the implementation map in `docs/ui-2.0.30-integration.md`.
- Keep this file only for licensing and provenance traceability; do not use it to guide current UI development.

## Historical review notes

The earlier archive inspection covered `package.json`, `src/App.tsx`, and `src-tauri/Cargo.toml`. The previous migration recommendation to adopt a separate React/Tauri structure has been superseded by the current StudyFlow architecture and is intentionally not retained as an implementation plan.
