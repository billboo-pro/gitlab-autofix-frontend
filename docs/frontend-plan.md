# Frontend implementation agreement

Scope is this frontend only. The neighboring backend, private state, credentials and
deployment remain untouched. The four supplied backend documents govern HTTP and safety
semantics; this document records frontend decisions, not replacement backend requirements.

## Screens and UX

- Overview: current health/capacity, queue, active work, attention, manual-start review.
- Jobs: URL-filtered cursor history and full-page job details, including independent
  context, reports/agent claims, verification, publication, incremental logs/artifacts.
- Budgets: configured-project/MR-IID lookup and known-MR shortcuts; there is no budget index.
- Receipts: filtered feed with expandable returned records; there is no receipt-detail route.
- Actions: filtered audit feed and full-page action/result/linked-work tracking.
- Login/session gate: local account, no signup/recovery. Retain authenticated snapshots
  on transport failure, but remove operational views when authentication is revoked.
- Tailwind-styled compact responsive tables, system light/dark theme, keyboard-visible focus and textual
  status labels. Full-page job/action routes and filters are bookmarkable. Cursors remain
  transient and are discarded on filter changes.
- Start/cancel/reset require confirmation; acknowledgment is one-step “Mark seen.”
- Text/JSON are plain text. PNG retrieval requires a confidential-content confirmation.
- Default development uses isolated fixtures and a prominent demo banner. Real HTTP is
  an explicit startup mode; no silent mode fallback or automatic control retry.

## Confirmed test seams

1. Typed client through mocked HTTP: session/CSRF/error and control request semantics;
   not live backend execution.
2. Rendered polling/history views with controlled time: freshness, retained stale data,
   non-overlapping polling, opaque cursors and filter resets; not real network timing.
3. User-facing controls/evidence views through fixture HTTP: accepted-action tracking,
   retry/conflict safety, legacy states, log generations and canceled/verified publication;
   not actual agents or GitLab publication.
4. Contract fixtures and isolated proxy checks: payload schemas and local routing/header
   forwarding; not deployment or private backend state.

## Vertical slices

1. Generated contract types, HTTP errors/fixtures, auth bootstrap/login/logout.
2. Serial polling, overview, health/capacity, queue/active work and attention.
3. Cursor-filtered jobs and detail evidence, incremental logs/artifact availability.
4. Budget lookup and filtered receipt/action audit history/detail.
5. Deliberate idempotent controls, confirmation/retry/conflict UX and linked tracking.

Write a failing behavioral test, implement that slice, then run it before moving on.
Only HTTP/time are replaced in tests, never the dashboard's own modules. See
[contract gaps](contract-gaps.md) for conservative behavior where the contract is loose.
