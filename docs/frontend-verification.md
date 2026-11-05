# Frontend verification

This is frontend verification, separate from the historical backend verification claims
in the supplied handoff documents. No real backend setup, credentials, private state,
deployment, GitLab mutation or automation control was exercised or changed.

## Test scope

- Authentication: anonymous bootstrap, login rotation, same-origin/browser credentials,
  generic/structured throttling, logout, simulated reload/restart persistence, revocation,
  obsolete-response races and pending-intent recovery with new CSRF material.
- Polling: controlled-time serial requests, five-second stale watchdog, failed refreshes
  retaining explicit stale snapshots, recovery and degraded HTTP-200 health.
- Pagination: opaque continuations and newest-page reset when filters change.
- Evidence: canceled outcome with passing checks and verified publication; unknown legacy
  fields/availability; inert JSON; local derived artifact endpoints; PNG consent/decoding;
  404/409/410 availability; log capping and incompatible-generation resets.
- Controls: reviewed exact start input, lost-response matching retry producing one job,
  independent busy/refused and mismatched-key requests, historical reset replay after a new
  fake charge, known-target reset guard, terminal cancellation races/replay, first-seen-time
  preservation and accepted-pending actions followed without resubmission.
- Audit: receipt-to-job links, safe returned metadata, queued action results distinct from
  later canceled jobs and interrupted actions requiring new deliberate requests.
- Independent OpenAPI/Draft 2020-12 validation of read/control DTO fixtures.
- Semantic axe checks across all primary screens/details/login; full browser axe checks
  on desktop/light and mobile/dark. Browser tests abort actual API traffic and assert none
  occurred. Screenshots contain fixture data only and are not uploaded.
- Development/preview proxy wire checks with isolated ephemeral dummy listeners, including
  unchanged path/query, Host, Origin, cookie, CSRF and idempotency headers; exact production
  configuration and occupied-port refusal.

## Historical command results — before the operational hold

| Command | Result |
| --- | --- |
| `pnpm typecheck` | Passed |
| `pnpm lint` | Passed |
| `pnpm test` | **52 passed**, 15 test files |
| `pnpm test:browser` | **2 passed**: desktop/light and mobile/dark, including full axe checks |
| `pnpm build` | Passed; production backend-adapter bundle |
| `pnpm peers check` | No peer dependency issues |

Production output: JavaScript **353.57 kB / 105.40 kB gzip**, CSS **26.38 kB / 5.71 kB gzip**.
Verification uses Node 24.22.0, pnpm 11.8.0, React 19.3.1, Vite 8.3.5,
TypeScript 5.9.3 and Tailwind CSS 4.3.3. Browser screenshots are generated under the
ignored `test-results/` directory and contain isolated fixture data only.

Live integration remains intentionally unverified and requires human backend provisioning
and enablement according to [monitoring-setup.md](monitoring-setup.md). Do not treat mock
session persistence or proxy echo tests as a claim that a real backend was restarted.

## Browser runner finding

Playwright's pre-start HTTP readiness probe stalled on an unbound loopback port in this
filtered environment. Test startup uses programmatic Vite startup/listen/close instead;
the real loopback, strict 5173 and proxy configuration is unchanged, and no existing server
is reused. The same browser command then completes normally.

## Remote-dashboard source preparation — 2026-11-02

The owner authorized frontend F0–F4 source/offline implementation. The company GitLab
hold remains: no frontend/backend/test listener, browser, container, repair/research
agent, account operation, service restart, migration or ingress change was performed.

The original unversioned source, build and prior auth fix were preserved in the private
archive `/tmp/opencode/frontend-pre-remote-tcgmswyo/source-before-implementation.tar.gz`
(SHA-256 `69709647c8488e57e1d42ddc6232957873a91b03a063a0a1243c3f3f0931ec06`),
with per-file hashes alongside it. No Git initialization, reset or backend source edit
was performed. New builds include a source/contract/toolchain identity and asset hashes.

New offline coverage includes:

- Valid stable opaque account IDs and session/login DTO constraints, including different
  IDs with the same display label and last identity retained through anonymous/revoked states.
- Existing auth-cookie/session-read cancellation and serialized login/logout protections.
- Invalid/unapproved startup origins with zero HTTP calls; configured local/private fixture
  origins remain isolated with no actual network fallback.
- Anonymous/stale/foreign-principal control refusals without HTTP requests, unchanged JSON
  payloads, same-person key/CSRF recovery and original action actor attribution.
- A -> B unknown-intent abandonment; late applied/refused A responses cannot overwrite B's
  new review or navigate/restore A tracking. Simulated globally reserved keys reject B replay.
- Immediate operational-view clearing, disposed polling snapshots/log buffers, preview-URL
  revocation and fresh consent on account switches. Obsolete same-person evidence completions
  release their busy latch without publishing old content.
- Production/custom-mode backend bundle identity, exact public configuration and generated
  asset checksums; neither fake account password nor the fixture adapter is shipped.

`pnpm test:offline` runs only source mock/DOM/schema/compiler tests, serially, with
API/browser/HMR disabled and a preloaded guard that throws before TCP/IPC listeners open.
The full proxy/browser suites were not rerun. Offline compiler fixtures use only their
owned temporary output; actual OpenAPI copies remain unchanged pending B0 approval.

### Final offline results

| Check | Result |
| --- | --- |
| `pnpm test:offline` | **93 passed**, 21 source test files; serial, listener-blocked lane |
| `pnpm typecheck` / production `tsc -b` | Passed |
| `pnpm lint` | Passed |
| `pnpm build` with the listener-blocking preload | Passed; backend adapter, no server |
| Independent emitted-asset SHA-256 verification | Passed |
| Both fake passwords absent from emitted JavaScript | Passed |
| Frontend/backend contract copies | Identical and unchanged at the recorded hash |

Prepared production build:
`sha256-5ace277303e526a7a8c1f8722b09a5c528af6e6d064627c7f3bc1928fcaf62a6`.
Source SHA-256:
`8390503d53afb85ff473621bb3aadf9599b95546b0e679c97e5c5e00b4b48cd7`.
See `dist/build-info.json` for the exact asset checksums. Output JavaScript is
361.67 kB / 107.83 kB gzip; CSS is 26.42 kB / 5.72 kB gzip.

This build permits only the two owner-local origins. **No actual private HTTPS origin
was selected or configured**, and no hosting adapter was deployed. Compiler fixtures
verified an illustrative private origin in owned temporary output, not a live ingress.

F5 and all real-cookie/private-HTTPS/two-account/revocation/migration/route-isolation
verification remain explicitly deferred; the historical browser passes above do not
establish readiness of this new source or a verified private deployment.

## Approved B0/B4/B5 handoff execution — 2026-11-02

The owner subsequently approved executing the contract handoff, selected the optional
single-Runtime backend 5173 adapter and confirmed temporary/in-process/configuration and
guarded compiler/test seams. The operational hold remains unchanged.

- OpenAPI copies and regenerated declarations now agree at SHA-256
  `234e497f61080dbaf64722956003128e883443695cf0e0862df8ef7c45f30720`.
  Descriptions/extensions changed; wire DTO fields/routes did not.
- Private build-origin validation now rejects non-DNS/IP/localhost origins consistently
  with backend policy. The guarded offline suite passes **99 tests across 21 files**;
  typecheck, lint and exact local declaration regeneration pass.
- Fresh listener-blocked Vite output is isolated at
  `/tmp/opencode/dashboard-handoff-build-vb9lrujs`. The existing `dist` was left untouched
  and is historical, not a compatible deployable output for the new fingerprint.
- New build ID:
  `sha256-6501195a5de1f2b16c2c2b1f92a9b27ce468bd2df2970f05ba303b94262f9a09`.
  Source SHA-256:
  `2d38ff518f3ba2b765fc06155dc25c9bd65846612bf2ae43978d23658cb55325`.
- The backend source adapter and extracted wheel accept its metadata, asset checksums,
  static routes, SPA reload and anonymous bootstrap in-process. Authenticated-access
  refusals and API/HTML isolation pass without listeners. Both fixture passwords and
  fixture-adapter chunks are absent from compiled output. No real browser ran.
- Frontend originals for this handoff are preserved at
  `/tmp/opencode/frontend-handoff-original-7hduyd3l`; no Git initialization or reset occurred.

This local-only compiler output selects no actual private hostname. Native startup/
shutdown, real HTTPS cookies, tailnet policy, runtime/browser F5, migration and operational
release remain deferred. Detailed analysis/backend evidence:
[handoff execution](../../gitlab-autofix/docs/frontend-handoff-execution.md).
