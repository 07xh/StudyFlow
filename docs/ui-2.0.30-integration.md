# StudyFlow 2.0.30 UI integration and acceptance

## Source and scope

The supplied HTML prototype and UI Kit are the visual reference. The ZIP contains tokens, ActivityRing, DualTrackProgressBar, ChapterDetailDrawer, ConfirmDialogV2 and CommandPalette. The accompanying integration-spec Markdown is referenced by the ZIP README but was not supplied. The production React/Tauri shell remains the owner of IPC, navigation, account state and evidence. Do not copy HTML demo data, simulated engine events, fabricated percentages or demo credential displays.

## Single source of truth and branch policy

- The supplied 2.0.30 HTML prototype, its UI Kit and this integration document are the only current UI design baseline.
- The only active UI migration is PR #260 on branch `refactor/ui-2.0.30`. Do not create parallel redesign branches or competing UI PRs.
- `main` is the pre-migration code line until PR #260 is merged. Its remaining old UI implementation and historical documents are not a visual specification and must not be copied into new work.
- Retired directions include the LightC/graphite/mint visual system, the 34px three-region shell, the old global-settings modal route and the first-round UI foundation/interaction notes. Do not restore them through compatibility CSS or duplicate components.
- Feature PRs may change real platform behavior, IPC contracts or data handling, but they are not UI references. Any feature UI must use the 2.0.30 shell, tokens, workspace and settings navigation; after this migration is merged, port feature UI into those canonical components rather than adding another visual system.
- Preserve existing platform adapters, task lifecycle, IPC, persistence and evidence semantics. A visual cleanup is not permission to remove business behavior.
- PR #260 remains Draft until the documented real-Windows populated-account visual check is complete. Passing CI alone does not mean the migration is merged or released.

## Implementation map

| Surface | Owner |
| --- | --- |
| Semantic tokens, common controls | frontend/src/ui/tokens-2.0.30.css |
| Desktop frame, 52px topbar and collapsible navigation | AppShell.tsx, foundation.css |
| Overview, course rows, compact provider strip | HomeViews.tsx, overview-2.0.30.css |
| Provider workspace and read-only chapter drawer | PlatformCourseList.tsx, CourseCard.tsx, ChapterDetailDrawer.tsx, DualTrackProgressBar.tsx, workspace-2.0.30.css |
| Rings and verified progress presentation | ActivityRing.tsx, DualTrackProgressBar.tsx |
| Modal and keyboard interactions | ConfirmDialog.tsx, CommandPalette.tsx, modalInteraction.ts, interactions.css |
| System settings page and real runtime guardrails | SystemSettingsView.tsx, RuntimeGuardrailsSettings.tsx, systemSettings.css |
| Platform account, parameters and advanced management route | App.tsx, PlatformCard.tsx, platform-specific settings panels |
| Appearance, updates, about and developer subview | AppearanceSettings.tsx, ThemeModeSelector.tsx, UpdatePanel.tsx, AboutOpenSourcePanel.tsx, DeveloperSitePanel.tsx, system-surfaces-2.0.30.css |
| Local event records and diagnostics | ActivityViews.tsx, NotificationCenter.tsx, notification-center.css |
| Question bank source and token management | QuestionBankSettingsPanel.tsx, QuestionBank.css |
| Compatibility selectors for retained platform panels (semantic tokens only) | foundation.css |

## Retired third-party UI implementation

- The former graphite/green visual system and 34px three-region shell are retired.
- The active desktop frame uses the 2.0.30 semantic token system, a 52px topbar and a full-height collapsible sidebar.
- The frontend does not import third-party UI components, assets or source code and has no third-party UI runtime dependency.
- Obsolete first-round UI specifications and interaction notes have been removed. Only `docs/THIRD_PARTY_UI_LICENSE_REVIEW.md` remains as a neutral licensing/provenance record, not a current UI specification.

## Deliberate differences from the prototype

- Keep native Windows window controls and existing portal lifecycle.
- Reduce full-window blur; keep local modal material.
- Keep real provider-specific progress metrics distinct, including unknown and stale data.
- Retain the existing source settings structure and event-record categories instead of inventing the prototype's balances, simulated runner states or actions.
- Chapter detail now separates runtime status, resource type/duration, server verification, last verification time and current content scope. The Yuketang drawer reuses the existing single-video read-only recheck action; no simulated “fast finish” action is exposed.
- Question bank tokens are shown inline from the existing encrypted-vault snapshot; the add/manage dialog reuses the existing import, rotation, check, select and remove operations. Raw secrets remain write-only and are never revealed because the current backend returns token labels, not secret values.
- The notification center is backed by real local ActivityEntry records. “Clear” only hides notifications from that view and never deletes the underlying operation log; first-launch history is treated as read rather than fabricated as new alerts.
- A global pause-all control is not added: the current runtime contract exposes per-runner stop and status operations, not a verified pause-all action. The live-activity pill is always visible and read-only, distinguishing pending, idle and active states; it displays a running-video count only when the complete runtime slot snapshot is available. The single Engine workspace owns task, execution-record and operation-log tabs.
- The system settings page follows the prototype's four-category, in-workspace hierarchy. Platform settings also use a dedicated workspace route with account, parameters and advanced sections; neither route is a modal. Focused source-management editors and destructive confirmations remain modal.
- The prototype's heartbeat/guardrail toggles are demo controls, not verified production settings. The corresponding page shows only actual consent, runtime monitor and server-verification state; it does not add simulated heartbeat controls or restore the removed Zhidao official-player heartbeat.
- The question-bank token manager remains its own sidebar destination rather than being mixed into system settings.
- No feature additions or provider protocol changes in this visual acceptance phase.
- Do not replace production data with screenshot/test fixtures.

## Acceptance gates

1. React production build and all UI/IPC regression tests.
2. Python regression suite.
3. Existing desktop/minimum-window layout and settings keyboard browser tests.
4. Review light/dark screenshots at normal and minimum window sizes, with empty, populated, loading and error states. Check title bar, 248/68 sidebar, course master/detail and 420px drawer, system-settings route, input focus, long names, text contrast and reduced motion.
5. Build the existing Windows NSIS package and run its installation/upgrade checks. Real Windows interactions and legitimate read-only account data require manual acceptance.

Do not mark the refactor released just because a commit or build exists. No main-branch merge or release without validated checks. Full visual parity is a separate acceptance criterion from passing tests.
