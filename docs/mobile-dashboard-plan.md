# Mobile dashboard plan — iPhone-first operator access

**2026-11-07. P0 implemented and verified through the approved offline seams.**
Real iPhone/browser qualification remains pending; coordinated rc.2 is built locally;
this is not device usability, ingress, deployment or Live Readiness evidence.

## Why this exists

The second Dashboard Operator must reach the monitoring dashboard on a **phone**
rather than a laptop. Her Mac cannot run Tailscale and Pritunl simultaneously, and
she has no Pritunl admin access, so the accepted G6 decision is **option A**: she
operates the dashboard from a phone with Tailscale as its only VPN.

That makes phone usability an operational requirement, not a polish item. A
dashboard that only works at 1440 px is not usable by half the intended operator
set, and "two-person monitoring" would be nominal.

Target device: **iPhone 14 Pro — 393 × 852 CSS px, DPR 3**, Dynamic Island, iOS
Safari. Design for **320 px** minimum so it survives smaller phones and large text.

Related backend record:
`../gitlab-autofix/docs/live-readiness-g6-invitee-client-constraint.md`.

## Baseline before P0 — what was already fine

- `index.html` ships `width=device-width, initial-scale=1.0`; zoom is **not**
  disabled, which is correct and must stay that way.
- Tailwind 4 with a `md:` breakpoint already collapses `.app-shell` to one column
  below 768 px.
- Dark mode is supported via `prefers-color-scheme`.
- Every data table is wrapped in a scrollable region with `role="region"`,
  `aria-label` and `tabIndex=0`, so tables are at least operable today.
- The guarded offline lane (`scripts/test-offline.mjs`) uses jsdom with listeners
  forbidden, so any plan must avoid a real browser for fast feedback.

## Baseline defects for a 393 px phone (before P0)

These are specific, not generic "make it responsive" advice.

| # | Finding | Location | Impact |
| --- | --- | --- | --- |
| 1 | Inputs inherit 14 px root font size | `src/styles.css:16,36` | **iOS Safari zooms the viewport on focus when a field is < 16 px**, then never zooms back cleanly. Login and filters feel broken. |
| 2 | `min-h-screen` (100vh) | `src/styles.css:62` | iOS Safari's collapsing URL bar makes `100vh` taller than the visible area; the layout jumps and can hide the footer/nav. Needs `100dvh`. |
| 3 | Five nav links wrap into the sidebar as a flex row at the top | `src/styles.css:63,66` | On a phone this consumes 2–3 rows of vertical space above every screen, pushing content below the fold. |
| 4 | Job tables have 6–7 columns | `src/ui/JobsTable.tsx:18` | Horizontal scrolling per row is unusable one-handed; the important facts (outcome, attention) sit off-screen. |
| 5 | Touch targets ≈ 34–38 px | `src/styles.css:30` (`px-3 py-2`, 14 px root) | Apple's guidance is ≥ 44 × 44 pt. Mis-taps on destructive-adjacent controls (cancel, reset budget, hold) are a safety issue, not an annoyance. |
| 6 | Dialog is `min(92vw, 36rem)` with `p-6` | `src/ui/ConfirmDialog.tsx:17` | Usable, but a centered modal with 92 % width on a tall phone leaves cramped content and buttons below the thumb; no safe-area padding. |
| 7 | `pre` capped at `max-h-[32rem]` | `src/styles.css:46` | On a phone 32 rem exceeds the visible area, so log reading scrolls inside a scroll region inside a page. |
| 8 | No safe-area handling | `index.html`, `src/styles.css` | Without `viewport-fit=cover` + `env(safe-area-inset-*)`, a fixed bottom nav or sticky actions collide with the home indicator / Dynamic Island. |
| 9 | Stat grid is `grid-cols-2` at 320–390 px | `src/screens/Overview.tsx:32` | Two `text-3xl` numbers plus a caption per cell get tight; at 320 px they wrap awkwardly. |
| 10 | No landscape consideration | all | 852 × 393 landscape has very little vertical room; a bottom nav eats a quarter of it. |

## Priority

Ordered by user harm per unit of work. **P0 must land before G6.3** because G6.3 is
where the phone is first exercised against the real adapter.

### P0 — blocks phone operation

1. **16 px minimum form text on mobile.** `@media (max-width: 640px) { input, select, textarea { font-size: 16px } }`.
   Fixes iOS focus-zoom. One rule.
2. **`100dvh` instead of `100vh`** for `.app-shell` and `.login-page`, keeping a
   `100vh` fallback for old engines.
3. **Compact mobile navigation.** Replace the wrapping inline link row with a
   **bottom tab bar** (Overview, Jobs, Budgets, Receipts, Actions) at `<md`, keeping
   the existing sidebar at `≥md`. Bottom placement is thumb-reachable and matches
   iOS expectations. Apply `env(safe-area-inset-bottom)` padding.
4. **Card layout for job summaries at `<md`.** The seven-column table becomes a
   compact card: job number + title, outcome badge, attention state, one meta line,
   then the acknowledge action. Implemented by **mounting only one structure**
   (media-query hook), not by hiding a duplicate — see "Design decisions".
5. **44 × 44 px minimum targets** for every interactive control under
   `@media (pointer: coarse)`, including icon-only buttons and table row actions.
   `min-height: 44px; min-width: 44px` on buttons, links acting as buttons, and
   form controls. Do not shrink to fit; wrap instead.
6. **`viewport-fit=cover` + safe-area insets** on the shell, bottom nav and any
   sticky element. Add the meta tag and inset padding together — `cover` without
   insets is worse than neither.

### P1 — makes it genuinely usable

7. **Dialog → bottom sheet on mobile.** Full-width, anchored to the bottom,
   `max-height: 100dvh`, scrollable body, **actions pinned above the safe area**.
   Desktop keeps the centered modal. Same component, responsive presentation.
8. **Log reader sizing.** Replace the fixed `32rem` cap with
   `max-height: min(60dvh, 32rem)` on mobile so the terminal-like block fits above
   the fold, and keep `overflow:auto` with `-webkit-overflow-scrolling: touch`.
9. **Stat grid** → `grid-cols-1` at `<360 px`, `grid-cols-2` from 360 px. Reduce
   `text-3xl` to `text-2xl` on narrow screens so five-digit memory values do not
   overflow.
10. **Overview section order.** On mobile, "Needs your attention" should appear
    before "Health & capacity" — the reason she opens the dashboard is attention
    and active work, not capacity telemetry.
11. **Landscape handling.** At `(max-height: 480px) and (orientation: landscape)`,
    collapse the bottom nav to icons only and reduce page padding.
12. **Zoom resilience.** `-webkit-text-size-adjust: 100%` so iOS landscape does not
    inflate text unpredictably, and verify at 200 % browser zoom.

### P2 — polish, not blocking

13. Sticky "Request hold" affordance on Overview so the safety control is reachable
    without scrolling past five cards.
14. Larger tap area on pagination controls; group into a single row that does not
    wrap on 320 px.
15. Artifact PNG preview: constrain to `max-h-[50dvh]` on mobile and allow
    pinch-zoom (do not disable user scaling).
16. Optional `manifest`/`theme-color` additions for a better add-to-home-screen
    experience. Only if the owner wants home-screen use; not required.

## Design decisions

### One structure per breakpoint, mounted — not duplicated

Two tempting approaches are rejected:

- **`display:none` duplicate markup** — works visually, doubles the DOM, and makes
  jsdom tests unable to prove which representation a screen reader sees. It also
  invites drift between the two copies.
- **`display:block` on `<table>` with `::before` labels** — a known iOS Safari
  accessibility regression: table semantics are dropped from the accessibility
  tree when the display model changes.

Chosen approach: a small **`useMediaQuery` seam**
(`src/ui/viewport.ts`) that subscribes to `window.matchMedia('(min-width: 768px)')`
and mounts either the table or the card list. Benefits:

- exactly one accessible structure exists at any time;
- jsdom tests can stub `matchMedia` and assert both representations;
- no CSS-only table surgery, so semantics survive.

The hook must:

- SSR/first-paint safe (return a sane default, then correct on effect);
- clean up its listener;
- tolerate environments without `matchMedia` (jsdom default) by falling back to the
  wide layout, so existing tests keep passing unchanged.

### Keep the API and contract untouched

This is presentation only. No new endpoints, no contract change, no
`docs/v2-monitoring-openapi.json` edit, no generated `schema.d.ts` change. That
keeps G5's contract fingerprint `88feb770…` stable and avoids a paired-backend
rebuild purely for layout.

### Reuse the tokens, do not fork a second theme

Use the existing `--bg/--surface/--line/--accent` custom properties. Mobile adds
spacing, sizing and layout rules — not a parallel design system.

### Do not weaken safety affordances to save space

Mobile layouts often hide "secondary" actions. Here, **cancel, reset budget,
acknowledge and hold must remain reachable at every breakpoint**, because they are
safety controls the plan treats as first-class. If space is tight, move them into a
labelled overflow disclosure that names the current state — never below the fold
without an indicator, and never icon-only without an accessible name.

## Test seams

Fast feedback stays in the existing guarded jsdom lane. Layout truth requires a
browser lane, which remains deferred.

| Seam | Proves | Cannot prove |
| --- | --- | --- |
| `src/ui/viewport.test.ts` — `useMediaQuery` with stubbed `matchMedia` | Default, change, unsubscribe, absent-`matchMedia` fallback | Real layout |
| `src/screens/Jobs.test.tsx` (extend the existing suite, no duplicate mobile suite) | Card representation content, acknowledge button gating, accessible names, no duplicated table | Visual overflow |
| `src/App.mobile.test.tsx` | Bottom nav present at narrow width, sidebar at wide, active state, no duplicated nav for screen readers | Safe-area rendering |
| `src/controls/AutomationHold.test.tsx`, `Controls.test.tsx` | Hold/control affordances stay enabled/disabled identically on mobile | Thumb reach |
| `src/ui/ConfirmDialog.test.tsx` (new) | Actions remain reachable, Escape/back behavior, busy state blocks dismissal | Bottom-sheet geometry |
| `src/auth/LoginScreen` existing tests | 16 px input rule is CSS, so assert field attributes/autocomplete; visual zoom is a browser fact | iOS zoom behavior |

Run through `node scripts/test-offline.mjs <files>`, never a dev server. No new
dependency is required for P0/P1; adding a testing library or CSS framework would
need its own approval.

### Browser lane — required in G6.3, not now

The `browser/dashboard.spec.ts` suite never runs in the offline lane. When G6.3 is
authorized, add a **WebKit** project at 393 × 852; the current `mobile-dark` project
uses **Desktop Chrome**, which does not exercise iOS Safari's viewport, focus-zoom
or safe-area behavior. Keep the existing desktop project as-is.

Honest limit: even WebKit on Linux is not iOS Safari on device. Final sign-off for
the invitee's device is her own successful sign-in and navigation during G6.3 — a
browser-emulation pass is supporting evidence, not a substitute.

## Acceptance criteria

At 393 × 852 and 320 × 568, portrait and landscape:

1. No horizontal page scroll on any route (`document.documentElement.scrollWidth <=
   innerWidth`), except inside an explicitly labelled scrollable table/log region.
2. Every interactive control is ≥ 44 × 44 px with a visible focus ring and an
   accessible name.
3. Focusing any text field does not zoom the viewport.
4. Login, Overview, Jobs, Job detail, Budgets, Receipts, Actions and Action detail
   are navigable with one thumb; the five destinations are always reachable in one
   tap.
5. Hold, cancel, reset-budget and acknowledge remain reachable and their
   enabled/disabled logic is unchanged from desktop.
6. Log and artifact content is readable without nested scrolling traps.
7. No change to the OpenAPI contract, CSP, cookie attributes, origins or build
   fingerprint.
8. Existing guarded frontend selection still passes, plus the new mobile cases.

## Risks and open questions

- **Vertical space is the real constraint**, not width. Every added banner
  (demo, hold state, stale session, attention notice) competes with content. P0
  should decide whether these collapse into a single status strip on mobile.
- **Bottom nav vs. iOS Safari chrome.** A fixed bottom bar plus the browser toolbar
  can crowd the viewport; safe-area padding helps but does not eliminate it.
- **Session longevity on a phone.** Sessions have no timeout by design, so she stays
  signed in — good for usability, and it means revocation must be tested on mobile
  in G6.3, not assumed from desktop.
- **Data cost and battery.** The dashboard polls every 2 s. On cellular that is
  non-trivial for a phone left open. Worth measuring during G6.3; if it matters, a
  mobile-specific poll interval is a **product decision**, not a silent change.
  The owner now reports that 2-second polling does not work on the phone. Keep the
  current refresh behavior unchanged in P0; decide webhook-driven updates versus
  explicit manual refresh during G6.3, with separately approved process/network
  checks. Neither alternative is implemented or claimed to work yet.
- **Whether the dashboard is the right long-term tool for her** if phone-only access
  is permanent. Option A was chosen to unblock qualification, not necessarily as
  the final operating model; the Pritunl coexistence question (option C) remains
  open.
- **Release impact.** This work lands after the `v1.0.0-rc.1` tag, so it becomes part
  of **rc.2** alongside the real-origin rebind. The rc.1 artifacts remain valid
  historical evidence and must not be retro-modified.

## Out of scope

- Any backend, API, contract, CSP, cookie, Origin or ingress change.
- A native app, PWA install flow, offline caching or push notifications.
- Reworking the information architecture, adding routes or changing terminology.
- Accessibility certification (VPAT/WCAG audit). The plan preserves existing
  semantics and improves targets; it does not claim conformance.

## Execution log — 2026-11-07

The owner explicitly requested P0 implementation through this plan's test seams.
No browser, native listener, service startup or dependency addition was authorized
or performed. The iPhone 14 Pro remains the actual G6.3 sign-off device.

Implemented:

- Mobile form text is 16 px; form tracks/labels can shrink without clipping fields.
- Shell/login use `100dvh` behind `@supports`, retaining the shipped `100vh`
  fallback. A compiled-asset test caught the minifier discarding an adjacent
  fallback declaration, so the override is explicitly feature-gated.
- One five-destination bottom navigation below 768 px, or one desktop sidebar;
  active/detail routes, filter state across resize and logout are preserved.
  Build identity remains visible on the phone after removing the sidebar.
- One job-card list or one semantic table, never hidden duplicates. Cards retain
  lifecycle, outcome, attention, historical/unknown metadata, phase and timestamps.
  Acknowledgment shares the desktop action and refusal guards.
- Coarse-pointer buttons, links, disclosures and form controls have 44 px minimum
  dimensions. Zoom is not disabled; focus styles are retained.
- `viewport-fit=cover`, shell/login/tab-bar/skip-link insets, and reserved page
  space for the bottom bar and home indicator.

Fresh checks: **98 passed across 13 selected guarded test files**, TypeScript,
ESLint and diff checks passed. Selection covers the viewport, App/mobile, existing
Jobs/Overview, hold/controls, confirmation dialog, API control/auth/origin,
compiled assets and semantic accessibility seams. Card semantics were corrected
after the accessibility check caught a skipped heading level; no rule was waived.

Protected raw red/green and final evidence:
`/tmp/opencode/live-readiness-g6-mobile-p0-vw1zcgns/`.
`evidence/p0-selected-final.log` is the final 98-test result; typecheck/lint results
and `evidence/safeguards.json` are retained alongside it.

The paired OpenAPI fingerprint remains
`88feb7703fcd9569f4d2c08944bee6ae3a5ea926f31a7f0085b1a0dc3ea89fbf`.
No API/generated schema, CSP, cookie, origin handling or polling code changed.
Mobile source/assets necessarily get new build identities in rc.2; the unchanged
fingerprint requirement refers to the contract, not reuse of rc.1 build identity.
Both rc.1 tags and all 150 files in its protected artifact/evidence directory
were compared to the pre-work baseline and remain unchanged.

The owner subsequently authorized the read-only G6.2 capture and the local rc.2
commit/tag/offline paired-build operation **only after all three ingress evidence
gaps close**. The owner-Mac HTTP-status check and all three scoped invitee TCP
policy assertions are now closed by owner reports. The owner accepts the reported/
expected phone 502 plus evaluated admin-console port restrictions as sufficient
G6.2 origin-binding evidence, without extra Inspector/TCP capture. rc.2 is locally
committed/tagged, built and validated; independent native/browser qualification remains G6.3.
The protected ephemeral `g6-2-owner-checks.sh` helper supports owner-run capture,
not automatic gate acceptance, policy edits, app installation or service startup.
It is optional: the Mac check was performed directly in Terminal, without OpenCode
on the Mac. The protected report is
`evidence/g6-2-owner-mac-http-502-report.json` in the evidence directory above.
The scoped policy result is retained in
`evidence/g6-2-invitee-policy-tests-pass-report.json`; it is not an on-device probe.

Still unproved: actual geometry/overflow, iOS focus zoom, safe-area behavior, touch
sizes, portrait/landscape/large-text usability, real account revocation/recovery
and refresh behavior. P1/P2 are not implemented. G6.3 permissions and on-device
evidence are still required; offline tests do not close those cases.

### rc.2 release checkpoint

Local annotated `v1.0.0-rc.2` binds frontend commit
`8395a0924f67b4860236cae3c34f88c8d57f33fd` and the real origin
`https://autofix-dashboard.taila1cbb8.ts.net`. Primary and held-fallback backend-
adapter bundles were built offline and inspected against matching backend wheels/
sdists. Both carry package version `1.0.0-rc.2`; the contract fingerprint above
is unchanged. The guarded 98-case selection, TypeScript and ESLint passed again.

Protected coordinated artifacts/manifest:
`/tmp/opencode/live-readiness-g6-2-rc2-67ex6gsu/`.
The backend ledger is
`../gitlab-autofix/docs/live-readiness-g6-2-evidence.md` relative to this repository
root. These final release notes follow the immutable tag and are not part of its
built source identity. No remote, push, deployment or service start was performed.
