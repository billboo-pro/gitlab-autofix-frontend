# Frontend handoff for backend B0/B4/B5

Status: frontend behavior and backend B0/B4/B5 handoff are source-implemented and
verified offline under the operational hold. The owner selected the single-Runtime
production adapter, not actual ingress or permission to start it.
Execution evidence: [backend handoff record](../../gitlab-autofix/docs/frontend-handoff-execution.md).

## HTTP compatibility

- `/api/v1`, relative same-origin credentialed/no-store requests, control JSON, and
  session/login/logout DTO shapes remain unchanged. No actor or account ID is sent in
  control JSON. Cookies and their audiences/attributes remain backend-owned.
- `operator.id` must be stable across password resets, sessions and relogin. The existing
  `OpaqueId` contract requires a UUID; usernames are display/login labels, not identity.
- Anonymous sessions require `operator: null`; login success must be authenticated.
  CSRF stays only in memory and obeys the existing 32–256-character DTO bounds.
- HTTP 401 invalidates current authority; old-generation 401s cannot revoke a new login.
  Disabled accounts should use the agreed authentication-required semantics.
- Unknown safe structured error codes remain supported. HTTP 409 conflicts are refused,
  not automatically retried with a new key. The synchronized contract documents
  `idempotency_actor_conflict` for a different principal and `idempotency_owner_unavailable`
  for an unattributable legacy key (both 409). Revoked/disabled sessions retain 401
  `authentication_required`; these do not introduce an exhaustive code enum.
- Local-only frontend refusals include `principal_unavailable`,
  `intent_principal_mismatch` and `request_superseded`; these are not server protocol codes.

After the owner's execution approval, both contract copies were synchronized at SHA-256
`234e497f61080dbaf64722956003128e883443695cf0e0862df8ef7c45f30720`, and generated
declarations exactly match local regeneration. Account/cookie/retry descriptions and
the loopback-listener extension were corrected; DTO fields/routes remain unchanged.

## Origin/build policy

- Default browser origins: `http://localhost:5173` and `http://127.0.0.1:5173` for
  owner-local/SSH compatibility. Backend policy must independently permit the origins
  actually used; frontend acceptance is not backend audience configuration.
- Optional `AUTOFIX_PUBLIC_ORIGIN` supplies one canonical exact private HTTPS origin
  at build time. No production hostname is guessed or committed. All origins are
  validated at build and startup; invalid/unapproved startup sends zero API calls.
  Private origins must be canonical DNS HTTPS, not IP/localhost/wildcard/malformed DNS.
- The actual private hostname must remain distinct from the public webhook hostname,
  and its ingress/private reachability still requires owner approval and verification.
- Dev/preview remain loopback-only, strict 5173, with the original object-form `/api`
  proxy to loopback 5001. Host/Origin/cookie/CSRF/key/path/query remain unchanged.
  There is no proxy to webhook 5000, CORS workaround or blanket forwarded-header trust.
- Normal and custom-mode builds use the backend adapter. Explicit fixture builds are
  separately identified, isolated and unsuitable for production serving. Backend bundles
  do not include either fake account password or the fixture adapter chunk.

## Emitted `build-info.json` — format version 1

The following is the agreed format validated by the backend production adapter:

| Field | Meaning |
| --- | --- |
| `format_version` | `1` |
| `app` | `gitlab-autofix-monitoring` |
| `adapter` | `backend` or `fixtures`; production must reject `fixtures` |
| `package_version` | Frontend package version, currently development `0.0.0` |
| `build_mode` | Explicit Vite build mode |
| `build_id` | `sha256-` plus SHA-256 of identified public build inputs |
| `source_sha256` | Source/config/public/script/lockfile inventory fingerprint |
| `contract_sha256` | Exact frontend OpenAPI file fingerprint |
| `node_version` | Build toolchain's Node version |
| `allowed_browser_origins` | Validated exact browser-origin list |
| `files` | Generated HTML/JS/CSS asset paths mapped to SHA-256 content hashes |

The sidebar displays the build ID, also embedded in the compiled frontend. The manifest
is not authentication or proof of private network reachability. It contains no account
configuration, password, bearer token or operational state. It excludes its own hash
to avoid a circular digest. Unlisted public-directory files are not a serving allowlist.

The backend adapter now validates format/app/backend mode, origin policy, the exact
packaged contract, build-ID recipe and every declared asset checksum before binding.
The build ID is SHA-256 of compact UTF-8 `JSON.stringify(identity)` in this key order:
`format_version`, `app`, `adapter`, `package_version`, `build_mode`, `source_sha256`,
`contract_sha256`, `node_version`, `allowed_browser_origins`. `files` is excluded from
that recipe but its hashes are independently verified; metadata excludes its own hash.

Bundle origins must be a subset of explicitly configured backend origins, retain
owner-local localhost and include configured private HTTPS. The shipped build emits
both owner-local origins, so both need backend approval. Additional backend-only
debugging origins need not be declared by the UI.

Optional `MONITORING_FRONTEND_DIR` adds the backend-owned loopback 5173 adapter;
`MONITORING_DASHBOARD_PORT` is distinct from webhook 5000 and API-only 5001. It shares
one Runtime and dispatches `/api/v1` unchanged to the existing monitoring application.
Only validated HTML/JS/CSS, public build metadata and known GET/HEAD SPA routes are
served. Files/paths, symlinks, hardlinks, maps and fixture bundles are restricted;
validated bytes are frozen, with separate page/API CSPs and strict authority policy.
No static daemon or serving process was added to the frontend repository.

## Principal isolation

- Intents are immutable, principal-owned local retry material, not backend authority.
  Same-person reauthentication preserves input/key with fresh CSRF; another account
  clears them with an explicit backend-work-not-undone explanation.
- In-flight control receipts/refusals/tracking use principal/generation/submission
  fences. Old responses cannot navigate a new account to an action as its own intent.
- Operational subtrees are keyed by stable account ID. Polling disposal clears retained
  snapshots; log disposal clears buffers; evidence cleanup revokes URLs and consent.
  Late consumer callbacks are fenced as well as HTTP/body decoding.
- Same-person transport failures retain visibly stale data; controls are paused. Logout/
  confirmed revocation removes operational views. Session reads cannot straddle serialized
  login/logout, including cancellation during JSON decoding.
- Both operators have the same controls/data. No viewer, signup, recovery/admin UI,
  per-project isolation, account timeouts or Tailscale-header authentication was added.

## Still blocked

Real account provisioning/migration, private ingress, native serving lifecycle, HTTPS
cookies/grants/reachability, real-cookie browser races and coordinated release remain
F5/rollout work. In-process route isolation/account revocation and compiled-bundle
validation pass but are not live evidence. No listener, browser, container, repair/research
agent or operational account was started or changed. The old `dist` is historical;
the fresh verified build remains in owned temporary output, not deployed.
