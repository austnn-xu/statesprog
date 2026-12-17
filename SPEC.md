# Stationwise • local MVP
Goal: coordinate real volunteers around an organizer-authored, single-floor map. Empty main has no existing API or UI to preserve. Start with one published destination. Add staffing, status, issues and reporting in that order. A shared Node and SQLite process supports two sessions and atomic writes where browser-only storage would isolate users. Keep one event per venue plan, organizer-managed enrollment and disjoint UTC blocks to avoid ambiguous times. No location sensing, deployment or submission.

## Proposed tests
- AC1 (F01/02/04/09) API and browser. Publish five stations, assign and reload a private destination. Reject invalid geometry, images, references and unauthorized access. Draft edits stay private.
- AC2 (F03/10) API and shared calculation. Four required with two confirmed leaves two missing. Reject overlap, allow adjacent and overnight blocks using [start,end).
- AC3 (F05/07/08) API race and browser. Preview before moving. Only one competing move commits. Reject stale acknowledgment, preserve history and scope changes.
- AC4 (F06) API and browser. Replay a lost issue response, count one report, acknowledge and resolve.
- AC5 (F12) Browser. Filter persisted participation and issue outcomes, compare scheduled minutes and reported arrivals.
- AC6 (F11) Browser. Check mobile text workflow, keyboard controls, failed connections and recovery.

Most fragile invariant: two organizers acting on one preview must never cause two moves. Revisit event-level optimistic locking if unrelated updates repeatedly prevent saving a draft.

## Checkpoints
1. Empty main. The first API check failed on missing server.js. The proposed acceptance tests above define local scope.
2. The persisted private destination passed. A regression test caught publication clearing a blocked assignment. server/domain.js now changes only its revision and acknowledgment, preserving the arrival record.
3. Independent review led to pinned event selection, serialized reads, stable status choices and keeping form completion attached to a retry. Clean npm ci, npm test (9/9) and npm run e2e passed. The final browser run measured 103 ms from starting move confirmation to seeing new directions in the second session. This single observation depends on the poll phase. Future checks should include real devices and first-time users. Competition permission and hosting remain open.
