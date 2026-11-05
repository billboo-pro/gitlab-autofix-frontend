# Private dashboard implementation plan — frontend

**Status: frontend F0–F4 source implementation authorized and prepared offline; not authorized to run or deploy.** 2026-11-02.
Do not start frontend/backend/test servers, repair/research agents or containers.
Do not change accounts, ingress or operational state while the company GitLab
hold is active. Planning approval is not implementation/startup approval.
The owner's subsequent `start implement` request authorized frontend source work and
the approved offline seams only. It did not lift the hold or approve deployment.
The subsequent handoff execution request explicitly selected backend B5's single-Runtime
source adapter and approved contract/origin synchronization and guarded offline checks.
Technical F0/B0/B4/B5 agreement is implemented; versioned release/audit and F5 remain open.

Companion: [backend implementation plan](../../gitlab-autofix/docs/remote-dashboard-implementation-plan.md).
Requirements: [planning handoff](remote-access-plan.md).
Design rationale: [backend proposal](../../gitlab-autofix/docs/remote-access-backend-proposal.md).
Operational gates: [readiness checklist](../../gitlab-autofix/docs/go-live-readiness.md).
Frontend compatibility/build handoff: [emitted contract](remote-dashboard-frontend-contract.md).
Offline evidence: [verification](frontend-verification.md).

## Product and access contract

- Individual dashboard accounts are selected. Two operators initially, same
  controls and visibility. No viewer role, signup, password-reset UI or account-admin UI.
- Invitees install Tailscale, join the owner's permitted tailnet access, and log in
  at the private dashboard URL. They do not need SSH or filesystem access.
- A different private HTTPS hostname is the agreed security direction. Exact
  origin/ingress is a deployment decision still awaiting verification/approval.
- Owner-only Mac SSH forwarding may remain: `127.0.0.1:5173` on the Mac forwards
  to the host's loopback dashboard. Keep that approved local origin available;
  do not revert SSH or require another Tailscale daemon in WSL.
- Local fixture mode remains visibly isolated, with no backend network fallback.
  The private production deployment must use the backend adapter, never fixtures.
- Preserve cookies managed by the browser, in-memory CSRF, no token storage,
  no automatic control retries and the fixed session-read/login-cookie race.

## Implementation slices

| ID | Work | Depends on | Completion evidence |
| --- | --- | --- | --- |
| F0 | Freeze contract/build configuration | Backend B0 | Compatible DTO/errors, stable principal IDs and approved origin policy. |
| F1 | Replace exact-localhost startup gate | F0; actual private origin remains a rollout gate | Invalid origins fail before API calls; local and configured private origins work in fixtures. |
| F2 | Principal-aware auth lifecycle | F0, backend B2 contract | Same-person re-login and different-person transitions are distinguished. |
| F3 | Principal-bound control intent/response handling | F2, backend B3 | No A -> B intent inheritance or late-response restoration. |
| F4 | View/evidence cleanup and production packaging | F1–F3, backend B4–B5 agreement | No old-principal views/blob URLs; identified backend-mode production bundle. |
| F5 | Coordinated browser verification | Backend B6, separate permission for listeners/browser processes | Two real accounts, private HTTPS, cookies, revocation, polling and retries proven. |

Offline mocks/DOM tests can be prepared after implementation approval. The existing
`pnpm test` includes proxy tests that open listeners, and browser commands start Vite;
do not run them wholesale during this hold. Runtime checks are future work.

### Source implementation record

- **F0:** DTO/control fields preserved; UUID principal/session constraints and unknown-code
  handling remain intact. The approved handoff synchronized both contract copies/generated
  declarations and actual account/cookie/retry semantics. Versioned release remains open.
- **F1:** validated explicit build/startup origins, owner-local compatibility and optional
  `AUTOFIX_PUBLIC_ORIGIN`. Invalid origins/configuration make zero API requests.
- **F2:** durable last principal plus identity generation, stale/anonymous distinction,
  obsolete-read/body cancellation and preserved serialized auth/cookie-race protection.
- **F3:** principal-bound immutable intents; fresh-authority checks; same-person retries;
  account-switch explanation/clearing and late-response/submission fences. No wire actor ID.
- **F4:** account-keyed operational views, polling/log/evidence disposal and callback fences;
  identifiable backend-mode production output with asset checksums, no demo passwords or
  fixture adapter chunk. B4/B5 source hosting/format-1 validation now agree; live serving
  and release identity remain unverified/gated.
- **F5:** not run. Offline simulation does not verify HTTPS cookies, real two-account
  sessions, migration, effective tailnet policy, private/public ingress or rollout.

The approved seams are mocked HTTP/session/control behavior, rendered fixture views,
polling/log lifecycle and offline compiler output. `pnpm test:offline` excludes proxy/
browser lanes, disables API/HMR/browser mode, uses serial workers and preloads a guard
that refuses TCP/IPC listeners. No real backend or GitLab is involved.

### F0 — HTTP/build agreement

Files: `docs/v2-monitoring-openapi.json`, `src/api/schema.d.ts`,
`src/api/types.ts`, `src/api/errors.ts`, `src/vite-env.d.ts`.

- Keep relative `/api/v1` paths, resource/control payloads and session DTO shape.
  Require a valid stable opaque `operator.id`, not username as identity.
- Agree wrong-principal request-key conflict and disabled-session errors with the
  backend; handle unknown codes safely without automatic control submission.
- Do not send an actor ID in control JSON or treat local principal ownership as
  backend authorization. The backend independently derives and verifies the actor.
- Synchronize the contract copy/generated types only when the shared contract is
  approved. No API bearer token or account configuration goes into a bundle.

### F1 — explicit allowed origins

Files: `src/main.tsx`, `vite.config.ts`, `config/local-server.ts`;
one small public configuration module if needed.

- Replace `window.location.origin === 'http://localhost:5173'` with a validated,
  explicitly configured browser-origin allowlist. This is not wildcard remote support.
- Keep the local origin for dev/owner SSH access. A private production build gets
  the approved HTTPS origin, not a hostname guessed from query parameters or headers.
- Startup on a disallowed origin renders the recovery message and sends **zero**
  API requests. Do not derive an API host from pasted URLs, query strings or storage.
- All requests remain relative, same-origin, credentialed and no-store. No CORS
  workaround or browser Origin rewriting. Cookie Secure/Domain/Path is backend-owned.
- Retain dev server loopback binding, strict port and object-form proxy preserving
  Host, Origin, Cookie/Set-Cookie, CSRF, key, path and query. Never proxy to webhook 5000.
- Update documentation to distinguish browser identity (account) from tailnet
  connectivity. The invitee needs no port-forwarding or host-side configuration.

### F2 — principal-aware authentication

Files: `src/api/client.ts`, `src/api/client.test.ts`, `src/auth/AuthProvider.tsx`,
`src/auth/context.ts`, `src/App.tsx`, `src/App.test.tsx`.

- Track the last authenticated principal ID and an internal identity generation.
  Temporary anonymous/revoked/transport states are not permission to adopt another identity.
- A transport failure retains authenticated snapshots visibly stale; a confirmed
  revocation removes operational views. Neither scenario grants fresh control authority.
- Same ID after re-login gets fresh session/CSRF and may recover its own uncertain
  intent. A different ID triggers a principal switch, independent of username/display labels.
- Cancel/invalidate obsolete reads during logout/revocation/switch. A late A response
  must not overwrite B's session, CSRF or operational snapshot, even if both can read all data.
- Preserve serialized login/logout and cancelled session reads, including JSON-decode
  cancellation. Do not restore the old Set-Cookie race while adding identity generations.
- No idle timeout, remember-me, local/session-storage token, shared password, new
  account recovery screen or reliance on asserted Tailscale identity headers.

### F3 — ownership of pending control intents

Files: `src/api/intents.ts`, `src/api/client.ts`, `src/controls/controller.ts`,
`src/controls/ControlsProvider.tsx`, `src/controls/ControlOverlay.tsx`,
`src/controls/Controls.test.tsx`, `src/api/controls.test.ts`.

- Bind the immutable intent to its authenticated principal at creation, internally
  alongside exact input and one key. Do not change the server payload's allowed fields.
- Check ownership before confirm/retry/send. An anonymous/stale principal cannot
  submit; a different principal receives a local refusal without a request.
- Retain A's uncertain intent only for same-person reauthentication. On B login,
  clear/abandon A's local retry material with an explicit explanation: this does
  not cancel or undo a possibly committed backend effect; inspect Actions before
  creating a new intent. Do not automatically retry or manufacture a fresh key.
- Tag in-flight submissions by principal/generation. Even after local abandonment,
  an A response may arrive: do not publish its receipt/refusal/tracking into B's
  control state or navigate B to A's action as if B requested it.
- Preserve original actor attribution in action history. Shared history visibility
  does not grant permission to replay another person's key.
- Existing busy guards, terminal cancel rules, acknowledgment semantics and budget
  sharing stay backend-owned and unchanged.

### F4 — view cleanup and production bundle

Files: `src/data/usePolling.ts`, `src/data/polling.ts`, `src/data/ProjectsProvider.tsx`,
`src/evidence/Artifacts.tsx`, `src/evidence/Logs.tsx`, `src/App.tsx`,
`vite.config.ts`, `README.md`, `docs/frontend-verification.md`.

- Invalidate old-principal query generations and cancel reads on principal changes.
  Clear retained views/log buffers and revoke evidence blob URLs; late responses
  cannot repopulate an unmounted or new-principal view. Same-person disconnect still
  retains visibly stale data and never synthesizes logout.
- Keep approximately two-second serial polling, five-second freshness watchdog,
  controls paused while stale, newest-page/filter reset and opaque log cursors.
- Keep confidential PNG consent and inert text/JSON, including unknown/expired
  evidence states. Do not fetch arbitrary manifest `content_url` locations.
- Produce a versioned, identifiable backend-mode bundle with the approved public
  origin configuration. No fixture credentials, auth tokens or operational settings
  are shipped; retain an explicitly separate fixture-only development mode.
- Align with approved backend hosting. Recommended production serving is a small
  loopback dashboard adapter in the existing backend process, not a new worker
  Runtime or persistent Vite dev/preview service. Frontend manages no systemd,
  Tailscale or account provisioning automatically.
- The frontend currently has no Git metadata. Version/preserve the source and
  earlier auth fix as part of release preparation; do not overwrite the unversioned
  tree or silently assume those changes are included in backend commits.

### F5 — verification when runtime tests are explicitly allowed

- Run the shared cases A1–A3, R1–R3, O1–O2, S1, U1–U2 and M1 in the backend plan.
- Use a private, owned test state and two distinct real accounts; no real GitLab
  mutations, external delivery, repair agent or queue-draining automation.
- Verify private HTTPS plus owner-local compatibility, not only fixture DTOs.
  Check actual Secure/HttpOnly/Strict/host-only cookies, audience, CSRF rotation,
  reload/restart persistence and fixed late-cookie response handling.
- Prove A logout does not log out B; A password reset/disable leaves B usable.
  Test stale/recovery separately from revocation and identity switching.
- Lose a committed A response, revoke/re-login A, and deliberately retry the same
  key with fresh CSRF: one effect. Switch to B instead: no inherited retry and
  no late A receipt restoration. Backend rejects cross-principal key reuse too.
- Verify all authenticated screens/logs/artifacts, mobile/desktop and accessibility;
  same-origin HTTP/header forwarding and public/private route isolation need
  independent evidence. Do not mark a simulated proxy as a verified tailnet rollout.
- Start/close only explicitly permitted test listeners, use monotonic timing and
  serial workers, redact outputs and preserve build identity/evidence privately.

## Release and hold gates

- [x] Owner authorized frontend F0–F4 source/offline preparation.
- [x] Paired backend technical contract, origin/build metadata and single-Runtime B5 source hosting agreed and prepared offline.
- [ ] Versioned coordinated release, audit policy and actual ingress agreement finalized.
- [x] Identity/retry/late-response/origin and cleanup/compiler tests pass offline:
      99 tests, 21 files after approved handoff synchronization; typecheck, lint,
      fresh guarded build and backend/extracted-wheel bundle validation passed.
- [ ] Actual private origin/ingress and hosting configuration approved and reviewed.
- [ ] Owner separately authorizes isolated HTTPS/browser verification; F5 passes.
- [ ] Backend/frontend release identities, contract and migration compatibility agree.
- [ ] Owner lifts the operational hold and approves manual rollout/startup.

No automatic service startup, repair pilot, publication or general automation follows
from completing this frontend plan.
