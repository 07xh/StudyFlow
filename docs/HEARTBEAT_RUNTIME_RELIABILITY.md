# StudyFlow heartbeat runtime reliability

## Scope

This document records the reliability contract for the four platform integrations. It does not authorize changes to upstream platform protocols or add a second sender.

## Evidence model

Keep these facts separate in code and UI:

- **Executor state**: whether the local worker is queued, running, paused, stopped, interrupted, or exited.
- **Local observation**: progress parsed from a local worker or sampled from its own state.
- **Write response confirmation**: a positive response returned by the platform's existing write operation.
- **Readback confirmation**: a positive result from an independent read-only progress query.

A local worker exiting is not proof of course completion. A request being sent is not proof of acceptance. The Xuexitong confirmation_source field distinguishes write_response from readback.

## Platform boundaries

### Xuexitong

- The existing sender remains the only sender.
- Completion packets are emitted only after the calibrated/persisted checkpoint reaches the target duration; the synthetic first-packet completion switch is removed.
- A new sidecar reconciles orphaned pending, running, and paused snapshots. Unconfirmed work becomes interrupted; positively confirmed work remains succeeded.
- Corrupt state files are quarantined before a new store is written.
- Terminal history is bounded to 180 days and 10,000 records; nonterminal records are not pruned.
- Runtime durations use the monotonic-clock work already merged from PR #265; persisted event timestamps remain wall-clock values.

### Rain Classroom

- The original legacy/yuketang/main.py is not modified.
- The Tauri parent owns a stdin pipe for the worker. If Job Object assignment is unavailable and the parent exits unexpectedly, EOF triggers the existing child watchdog.
- Per-run logs are isolated and historical run folders are pruned after 30 days or when their combined size exceeds 100 MiB. The active run is preserved.

### Zhidao ZHS

- Existing run identity, parent-pipe lease, atomic snapshots, and stale-progress handling remain in place.
- Upstream issue #60 remains an upstream compatibility/provenance constraint. Do not patch or replace the upstream sender without an approved source/version and release-provenance review.

### UCampus

- The formal production path is read-only: course/unit lookup and progress verification only.
- The former fabricated-runner operations are rejected by both the Python bridge and Tauri IPC.
- The experimental implementation remains isolated from production dispatch and UI.
- The progress panel polls status without overlapping requests and rejects stale responses after course/unit changes.

## Required release verification

CI can verify code and deterministic tests, but it cannot prove behavior on a user's Windows machine or a live school account. Before release, manually verify:

1. Windows sleep/wake and system-clock changes.
2. Job Object unavailable + parent process forced exit for both original workers.
3. Network timeout, 403, and recovery without stale state resurrection.
4. Account/course switching while read-only requests are in flight.
5. Real server readback for authorized test accounts.
6. Original Rain Classroom and ZHS upstream source integrity.

No live account was used and no platform write request was sent as part of this source change.
