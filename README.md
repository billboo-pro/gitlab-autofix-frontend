# GitLab Autofix monitoring frontend

React + TypeScript + Vite dashboard, styled with Tailwind CSS, consuming `/api/v1`.
Frontend source now supports individual operator identities and explicitly configured
browser origins. Default builds remain owner-local; private HTTPS deployment is not active.
Backend accounts, credentials, private state, ingress and deployment are outside this project.

**Operational hold remains active.** Source implementation and offline verification do
not authorize frontend/backend/test servers, browser processes, repair/research agents,
containers, accounts, migrations, ingress changes or service startup. See the
[implementation status](docs/remote-dashboard-implementation-plan.md).

## Offline preparation during the hold

With the existing dependencies installed:

```bash
pnpm typecheck
pnpm lint
pnpm test:offline
pnpm build
```

`test:offline` runs only `src` mocks/DOM/schema/compiler tests, serially, with test API,
browser mode and HMR disabled. A preloaded guard rejects TCP/IPC listeners before they
open. Unmocked browser fetch is forbidden. It excludes the listener-based proxy suite.
Do **not** run `pnpm test`, `pnpm test:browser`, dev or preview commands during the hold.

Builds do not start a service. `dist/build-info.json` records the adapter, exact public
origins, source/contract identities and compiled-asset SHA-256 checksums; the sidebar
shows its build ID. The unversioned source and earlier auth fix were preserved before
editing. Frontend release identity is separate from backend Git commits.
The approved [contract handoff](docs/remote-dashboard-frontend-contract.md) now agrees
with the backend's optional single-Runtime production adapter. Fresh compiler output
was verified in a separate temporary directory; the existing `dist` is historical
and must be rebuilt/validated for an eventual coordinated release.

## Future fixture startup — requires separate listener approval

Use Node 22.12+ (verified with Node 24) and pnpm 11.8:

```bash
pnpm install --frozen-lockfile
pnpm dev
```

Open **http://localhost:5173** or the owner-local **http://127.0.0.1:5173**. The server
binds to loopback; port 5173 is strict and will not fall back to another port.
Unconfigured browser origins fail before API calls. Do not use `--host 0.0.0.0`, public
dashboard tunnels, LAN/public ingress or unapproved hosting.

Default development uses an isolated, in-memory HTTP-shaped fixture adapter, with
**no network fallback and no real backend controls**. The demo banner is always visible.
Use fake accounts `operator` / `fixture-only-password` or
`invitee` / `fixture-invitee-password`; never enter real credentials in fixture mode.
They are two simulated identities in one browser/server pair, not two real cookie sessions.
The scenario selector demonstrates disconnection and
degraded health; the revocation button demonstrates session loss. Inspect job #4 for
missing legacy evidence and job #7 for canceled work retaining verified publication.

Fixture state resets on page reload. It represents one simulated browser/server pair,
not real cookie security or an automation runtime. Real login persistence is handled
by the browser's HttpOnly cookie and a fresh session bootstrap, not browser storage.

## Future real integration — human backend setup and runtime approval required

Monitoring is **disabled by default**. A human must provision/migrate/enable the
existing backend before integration, after the hold and rollout gates permit it.
[monitoring-setup.md](docs/monitoring-setup.md) describes the historical local setup;
the [paired backend plan](../gitlab-autofix/docs/remote-dashboard-implementation-plan.md)
adds individually provisioned accounts and the private request policy.
Account creation and recovery remain backend-host CLI operations. This frontend does
not perform migrations, edit `.env`, start automation, change credentials or alter deployment.

Once the human has prepared the backend listener and its exact permitted origin:

```bash
pnpm dev:api
```

Use an exact owner-local origin that is explicitly permitted by the backend as well
as this bundle; frontend acceptance alone does not configure backend audiences. The
unchanged object proxy in [`config/local-server.ts`](config/local-server.ts) forwards
`/api` to `http://127.0.0.1:5001` with `changeOrigin: false`:

- No path/query rewrite: `/api/v1` remains intact.
- Preserve the browser's Host **including port**, Origin, Cookie/Set-Cookie,
  `X-CSRF-Token` and `Idempotency-Key`.
- Browser requests are relative, same-origin, credentialed and `no-store`.
- No CORS workaround, forwarded-header trust or cookie-domain rewrite.
- A disabled/disconnected backend produces an explicit error/stale state, never fake data.

Development and preview cannot run simultaneously: both intentionally use port 5173.

## Build configuration and future local preview

The normal production build uses the real backend adapter; building does **not** enable
the backend. Build preparation is offline; **preview below remains prohibited during
the hold** and is not a production hosting design. It preserves loopback/strict-port/proxy behavior.

```bash
pnpm build
pnpm preview
```

For an explicitly fixture-only preview instead:

```bash
pnpm build:demo
pnpm preview
```

The adapter mode is selected at **build time**. Preview flags cannot turn a previously
built fixture bundle into a backend bundle, or vice versa. No automatic mode fallback.
All builds except explicit `--mode fixtures` use the backend adapter, including custom
production modes. Default `pnpm dev` remains fixtures; `dev:api` explicitly uses the backend.

### Explicit private browser origin — still a deployment gate

`AUTOFIX_PUBLIC_ORIGIN` is the single optional, owner-approved private HTTPS origin
supplied at build time. It must be canonical and exact: no path/trailing slash, query,
fragment, credentials, wildcard, IP address, localhost HTTPS or malformed DNS.
Do not guess a hostname.
Both owner-local origins remain available; actual backend audiences must agree.
Only these validated public values are injected; arbitrary environment variables are
not exported through `import.meta.env`.

Production backend bundles contain neither fixture adapter code nor demo passwords.
The backend hosting adapter must reject fixture/mismatched/unidentified bundles and
verify the metadata/origin/asset agreement described in the
[frontend contract handoff](docs/remote-dashboard-frontend-contract.md).
Private production hosting belongs to the approved backend adapter, not a persistent
Vite dev/preview process. This frontend configures no Tailscale daemon, SSH or systemd service.
That adapter is implemented offline, not activated. Backend `MONITORING_FRONTEND_DIR`
opts into validated static serving; empty keeps API-only behavior. Actual configuration,
listener/browser/TLS verification and deployment remain separately gated.

An invitee needs permitted Tailscale connectivity **and their own dashboard credentials**.
Tailnet membership is not application login or permission to reach host shells/unrelated
services. Keep the existing public webhook Funnel separate; the actual distinct private
hostname, HTTPS cookies, ingress and hosting still need coordinated verification.

## Screens and safety semantics

- Overview: current health/capacity, queue, active jobs, attention and reviewed manual starts.
- Jobs: URL-filtered, cursor-paginated history; full-page observed context, execution target,
  phases, projected reports/agent claims, independent checks/publication, logs and artifacts.
- Budgets: one configured-project/MR-IID lookup, known-work guards and confirmed reset.
- Receipts: authenticated webhook history with expandable safe metadata and immutable job links.
- Actions: logical operator audit history, refusals/interruption details and linked-job tracking.

Polling is approximately every two seconds, scheduled after settlement to avoid overlap.
Failures retain snapshots **visibly stale/disconnected**; a five-second freshness watchdog
also marks slow retained snapshots stale. Request deadlines are not login expiry. Cursors
are opaque/transient; changing filters resets to newest. Dates are UTC, start-inclusive and
end-exclusive, and jobs use queued/created time. No totals or invented phase percentages.

Authentication bootstraps through `GET /api/v1/auth/session`. CSRF stays in memory and
updates after login rotation; the browser alone manages the HttpOnly session cookie.
There are no local-storage tokens, remember-me settings, time-based session expiry or
browser account-recovery endpoints. Revocation removes operational views; transport
failure does not synthesize logout. Explicit logout does not cancel admitted work.

Each new control intent gets one immutable target/input, its verified principal ID
(local metadata only), and one Idempotency-Key. Matching manual retries keep it,
including across navigation and **same-person** relogin. No control is automatically
retried. Unknown outcomes block new intents until retried, inspected or deliberately
abandoned. Local retry material is not persisted across reload: check Actions before
issuing another request. Start/cancel acceptance follows action/job records, not a repair
completion claim. Interrupted actions require a new deliberate intent, never automatic replay.

A different principal ID clears old views, log buffers, evidence URLs and local intent/
tracking with an explanation. Clearing does not undo backend work: inspect Actions first.
Late reads/control responses cannot restore old-principal state. Usernames/display labels
are not identity. These local fences do not replace backend authentication, revocation or
principal-owned replay checks; no actor ID is sent in control JSON.

Cancellation is not rollback. Acknowledgment means **seen, not resolved**. Budget resets
preserve history/claims and start nothing. Lifecycle, execution outcome, unverified agent
assertions, worker verification, publication and complete originating-issue acceptance are
distinct; passing checks or verified delivery never establish complete issue acceptance.

Text/JSON are inert, untrusted text. Missing/pending/expired/withheld evidence is explicit;
file expiry does not change recorded passes. Artifact reads derive job/opaque-ID endpoints,
never arbitrary `content_url` values. Only text/JSON/validated-PNG responses are accepted.
PNGs require explicit confidential-content consent and may contain unredacted credentials.
Object URLs are revoked on hide/unmount/logout; nothing is uploaded remotely.

Incremental logs read at most 64 KiB UTF-8 per chunk, respect opaque continuations and clear
changed generations. Capture capping and the separate 256 KiB display-buffer cap are visible.
Finished/capped streams without continuation stop advancing until explicitly restarted.

## Verification lanes

```bash
pnpm typecheck
pnpm lint
pnpm test:offline
pnpm build
```

The full `pnpm test` includes proxy listeners and remains held. Browser checks below
also require separate process/listener approval (Chromium is a development prerequisite):

```bash
pnpm exec playwright install chromium
pnpm test:browser
```

The browser runner starts an owned fixture-mode Vite server with the real strict 5173
configuration and closes it afterward; it never reuses an unknown server. Keep 5173 free.
It also blocks every actual `/api/` network request before loading the page, so accidental
real automation is impossible in the browser suite. Desktop/light and mobile/dark checks
exercise navigation, PNG consent/decoding, controls, stale recovery, logout and full axe rules.

Vitest uses isolated fixture/mock HTTP and controlled time. Unmocked global fetch is
forbidden. Schema checks independently validate DTO fixtures against the supplied OpenAPI
using Draft 2020-12. Proxy wire tests use owned ephemeral loopback listeners and a harmless
dummy upstream, **never the real 5001 backend**; actual dev/preview configuration is checked
separately for exact host, port, upstream and strictness. JSDOM semantic axe checks disable
only canvas/layout-dependent rules, which the real-browser checks cover.

TypeScript 5.9 is intentionally pinned for the OpenAPI generator's supported compiler API;
the original TypeScript 7 scaffold was incompatible. Regenerate contract types with:

```bash
pnpm generate:api
```

See [verification results](docs/frontend-verification.md), [agreed plan/test seams](docs/frontend-plan.md),
[contract gaps](docs/contract-gaps.md), and [domain language](GLOSSARY.md).

Preparation only: [private-dashboard frontend plan](docs/remote-dashboard-implementation-plan.md)
and [paired backend plan](../gitlab-autofix/docs/remote-dashboard-implementation-plan.md).
These preserve individual accounts, the owner-only localhost tunnel and the current
operational hold. Frontend F1–F4 source preparation is implemented and verified offline;
backend agreement, F5 and rollout remain gated. No service startup, ingress or repair
agent follows from source completion.
