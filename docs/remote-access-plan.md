# Private remote dashboard access — planning interview

Status: requirements confirmed through Q12 plus the owner decisions below;
frontend source preparation subsequently authorized and implemented. Exact ingress,
paired backend/release agreement, runtime verification and rollout remain open.
This is a backend planning handoff, not an approved implementation/deployment plan.
It does not authorize migrations, account changes, service restarts, Tailscale changes,
or modifications to the running setup. The existing local-only implementation agreement
remains in effect until the replacement design is explicitly approved.

## Subsequent owner decisions — 2026-11-02

- **Individual dashboard accounts selected.** Verified Tailscale identity is not
  the chosen application-login method. This supersedes the earlier open identity
  choice, not the remaining transport/rollout decisions.
- **Distinct private hostname accepted as the security direction.** Exact hostname,
  ingress mechanism and policy are still unverified/unapproved. No purchased domain,
  extra physical server or second WSL Tailscale daemon is required by that decision.
- Invitee workflow: install Tailscale, join the owner's permitted tailnet access,
  open the dashboard URL and sign in. One-time host/application setup is still needed.
- Owner-only Mac SSH forwarding binds Mac loopback 5173 and forwards to remote
  loopback 5173. It can coexist; do not revert SSH settings or give invitees SSH access.
- **Operational hold remains active:** backend disabled, no service or repair/research
  agent startup. Company GitLab is on hold; the owner will start services manually later.

Prepared work breakdowns, not execution approval:
[frontend implementation plan](remote-dashboard-implementation-plan.md) and
[backend implementation plan](../../gitlab-autofix/docs/remote-dashboard-implementation-plan.md).
Earlier observations below are historical; they do not describe a newly running setup.
The later frontend `start implement` request authorized source/offline work only; see
the frontend implementation record and [backend-facing contract handoff](remote-dashboard-frontend-contract.md).

## Backend handoff summary

The frontend is at `/home/hrywi/Projects/gitlab-autofix-frontend`; its neighboring
backend is at `/home/hrywi/Projects/gitlab-autofix`. Backend source paths below are
relative to the frontend project root.

The requested first version is:

- Private remote access for **two people initially: the owner and one trusted invitee**,
  using the existing Tailscale network. Additional selected people may be invited later.
- Both people are Dashboard Operators with the same existing control permissions,
  including starting/canceling jobs and Budget Resets. Do not build a read-only
  invitee role or per-project data isolation for this first version.
- Both may see all dashboard data, including confidential logs and screenshots.
- Each person needs a distinct, verified, individually revocable dashboard account.
  No shared password. Individual application accounts are selected; Tailscale remains
  the private transport rather than application authentication.
- Invitees receive dashboard access only, not SSH shell/filesystem access, Tailscale
  administration, or access to unrelated host services.
- Preserve the public webhook URL and public Funnel443-to-webhook5000 routing. Keep
  monitoring off the public listener. Retain the existing automation runtime, safeguards
  and recorded state; do not add another worker runtime or bypass control guards.
- Reuse the existing Windows/WSL host; availability is only required while it is on
  and online. No new paid hosting or purchased domain. Laptop/desktop access is enough
  initially. This does not yet settle frontend automatic startup.

The backend should use this file to **propose the required changes and identify open
choices before implementation**. In particular, propose individual identity/revocation,
private HTTPS origin/cookie handling, safe multi-operator retries, migration compatibility,
and tests preserving public/private route isolation. Coordinate any HTTP-contract changes
with the frontend. Detailed account design, exact network topology and rollout still need approval.

## Confirmed decisions

- **Q1 — Original audience:** initially operator-only. Q8 subsequently revised this
  to the operator plus selected invited people; public access remains excluded.
- **Q2 — Availability:** remote access is required only while the existing Windows/WSL
  host is powered on and connected to the internet. An always-on hosting migration is
  not required.
- **Q3 — Cost:** avoid new paid hosting and purchasing a domain; prefer existing
  infrastructure.
- **Q4 — Devices:** start with the operator's laptop/desktop; phone/tablet access may
  be deferred.
- **Q5 — Connection requirement:** Tailscale on remote client devices is acceptable.
  The operator intends to invite other people into the existing tailnet so they can
  connect using Tailscale.
- **Q6 — Capabilities:** retain the existing authenticated Operator Actions rather
  than creating a read-only remote dashboard. Q9 explicitly confirms the invitee's
  control permissions.
- **Q7 — Webhooks:** preserve the existing public GitLab webhook URL and delivery,
  with dashboard access kept separate.
- **Q8 — Revised audience:** the operator plus selected other people, not merely
  another device belonging to the operator. Reuse the existing Tailscale network;
  a separate public tunnel per invitee is not required or desired.
- **Q9 — Invitee controls:** invitees are not read-only. They may use the same existing
  Operator Actions, including starting/canceling jobs and resetting attempt budgets,
  subject to the existing safeguards. "Reset jobs" is interpreted as the existing
  Budget Reset, not a new job restart/reset or history-deletion feature.
- **Q10 — Host boundary:** dashboard access only. Do not grant invitees SSH shell,
  filesystem, or unrelated host-service access.
- **Q11 — Individual access:** each person must have individually revocable access
  without sharing the owner's dashboard password. The later owner decision selects
  individual dashboard accounts rather than verified Tailscale identity.
- **Q12 — Data and initial size:** one other trusted person initially, so two people
  including the owner. All operators may see all dashboard data, including logs and
  potentially sensitive screenshots; per-project separation is not required.

## Audience and authorization boundaries

"Client" in the audience discussion means another person connecting from a remote
device. A Tailscale client device, a tailnet user account, and an authorized
Dashboard Operator are distinct concepts. Q9 explicitly grants the selected invitee
Operator Actions; membership in the tailnet alone must not automatically authorize
every existing or future member as a Dashboard Operator.

A Tailscale Member role controls administrative privileges, not dashboard roles.
Invited users authenticate to Tailscale and connect their devices with its client;
network access is governed by access policies. A user invitation is not a
dashboard-specific access policy. Default network access can be broad; the existing
network's effective access policy has not been inspected.

See [inviting users versus sharing a device](https://tailscale.com/docs/reference/inviting-vs-sharing),
[accepting a team invitation](https://tailscale.com/docs/features/sharing/how-to/invite-team-members),
and [Tailscale user roles](https://tailscale.com/docs/reference/user-roles).

## Observed starting point

Read-only inspection on 2026-11-02 found:

- The frontend and automation backend use a WSL2 environment. The initial inspection
  found local TCP listeners on 5173 and 5001. A later prerequisite inspection found
  the backend listeners still active but no frontend listener on 5173; running the
  frontend is a separate availability prerequisite.
- Tailscale is installed and online on Windows, rather than inside this WSL environment.
- The Windows Tailscale configuration has public Funnel enabled on HTTPS port 443,
  forwarding `/` to `http://127.0.0.1:5000`. This is the existing webhook upstream,
  not a private dashboard endpoint.
- `src/main.tsx` rejects browser origins other than `http://localhost:5173` before
  constructing the API client.
- `config/local-server.ts` binds to localhost on strict port 5173 and proxies `/api`
  to `http://127.0.0.1:5001`, preserving the browser Host and Origin.
- The backend currently accepts only explicitly configured loopback HTTP origins.
  It requires authentication for operational data and CSRF protection for changes.
- Remote dashboard ingress was deliberately deferred in the existing frontend and
  backend plans; it is not an already supported deployment mode.
- The backend enforces exactly one dashboard account, not merely a single-account
  default: `../gitlab-autofix/src/autofix/monitoring_storage.py` uses a singleton
  constraint, and `browser_auth.py` refuses a second account. There are no viewer
  roles, individual account disabling, or per-account project restrictions.
- Every authenticated dashboard session can issue the existing controls. Sharing
  the one password would give every invitee those controls and attribute actions
  to the same account. Password reset revokes all sessions; logout revokes only
  the current session.
- Current backend source serves only the authenticated webhook and minimal public
  health routes on port 5000, with monitoring routes on the separate 5001
  application. Public-route isolation has source-level tests. The old deferred
  research calling the receiver "unrestricted" should not be read as proof that
  current source exposes monitoring routes publicly. The running source version
  has not been independently verified.
- Browser requests already use relative same-origin API paths. Private HTTPS does
  not require a separate cross-origin API URL or widening CORS.
- Current cookies are HttpOnly, Strict, host-only and scoped to `/api/v1`, but are
  explicitly non-Secure for local HTTP. Browser sessions have no server-side idle
  or absolute timeout. Private HTTPS requires explicit cookie/origin handling;
  blindly trusting forwarded headers or rewriting browser Origin is not a solution.

See [local monitoring setup](monitoring-setup.md) and the
[previous monitoring plan](v2-monitoring-api-plan.md), including its deferred
remote-access research. No credentials, account changes, live control requests or
service restarts were used for this inspection.

## Additional tunnel prerequisites — observed, not yet verified end to end

- Windows OpenSSH `sshd` is running with Automatic startup. Port 22 listens on
  `0.0.0.0` and `::`, not only on Tailscale interfaces. Actual reachability through
  the Windows firewall and Tailscale access policy is unknown; listening on all
  interfaces does not by itself prove internet exposure.
- `C:\ProgramData\ssh\sshd_config` has an active `AuthorizedKeysFile` setting.
  No active forwarding restrictions, authentication overrides, `Match` blocks or
  `Include` directives were found. Effective defaults, usable authentication and
  per-key forwarding permissions have not been verified; no keys were read.
- Harmless Windows GETs to the frontend's loopback URLs failed while the frontend
  was not listening. Windows-to-WSL loopback forwarding must be tested with the
  frontend running before treating a tunnel as working.
- The backend systemd service is enabled and active, and its ports 5000 and 5001
  remain loopback-only. No frontend startup unit appeared in the targeted service
  searches; documented frontend startup is currently manual.
- The existing `GitLabAutofix-StartWSL` Windows boot task is enabled but was Ready,
  not Running, with last result `0xFFFFFFFF`. Successful reboot persistence has not
  been established. No task or service settings were changed.

## Candidate directions — not selected

- A private encrypted tunnel could retain the browser's existing localhost origin,
  minimizing application changes. Supported devices and host tunnel prerequisites
  still need to be agreed and checked. A conventional SSH approach must not be
  treated as permission to grant invitees operating-system access.
- A direct private HTTPS dashboard URL could support a broader set of personal
  devices, but needs explicit frontend/backend origin, cookie and ingress design.
  Simply forwarding the existing app will not satisfy its current safety checks.
- Shared access could use individual dashboard accounts with explicit permissions,
  or verified tailnet identity from a narrowly trusted ingress. Either requires
  application authorization changes. Whether the selected ingress can provide
  trustworthy individual identity has not yet been checked.
- A private port on the existing Windows Tailscale node would avoid changing public
  Funnel on 443, but ports do not isolate cookies on the same hostname. A separate
  private hostname gives stronger cookie isolation. No topology or acceptance of
  same-hostname cookie exposure has been approved.

## Conditional multi-user implementation constraints

- All approved users are operators for this version; a viewer role is not required.
  The backend must enforce authenticated, explicitly approved operator access.
- Individual accounts require a real migration of the singleton schema, not just a
  changed `CREATE TABLE IF NOT EXISTS` statement. Existing owner identity and state
  must be preserved if that authentication option is chosen.
- Existing Operator Action records can retain individual verified actor identities.
  Authentication events and read access are not currently comprehensive audit events.
- Pending browser control intents survive reauthentication today. A different
  principal must not inherit another person's pending intent.
- Multiple action-capable principals are required. Reconsider the current globally
  keyed idempotency replay behavior: actor identity is not currently part of its
  binding. Authorization must precede replay as well as new effects; one operator
  must not silently replay an action as another. Preserve safe retry behavior for
  existing committed requests when introducing any new binding or migration.
- Individual revocation must not require rotating everybody's shared credential.
  Revoking dashboard access is distinct from canceling already admitted automation
  work or changing shared budgets/history.
- Logs and artifacts remain confidential. Valid screenshots are not guaranteed to
  have secrets redacted; the two-person trusted audience explicitly accepts access
  to this existing evidence, not publication of it.

## Open decisions

- Detailed individual-account provisioning, revocation and migration design; the
  choice of application accounts over verified Tailscale identity is settled.
- Private HTTPS topology, exact browser hostname/origin, production frontend serving,
  and cookie isolation from the existing public Funnel hostname. A new public tunnel
  per person is not needed; the shared private endpoint has not yet been designed.
- Administrative provisioning/recovery and per-person revocation workflow, including
  how application authorization relates to tailnet membership removal.
- Exact network access policy for the selected people/devices, without granting host
  shell or unrelated services. Existing effective tailnet policy is still unknown.
- Frontend startup, Windows-to-WSL reachability and reboot behavior.
- Existing Tailscale plan/member eligibility, verification, migration/maintenance
  window, rollback, and final implementation approval.

Implementation remains gated on completion of the interview and explicit approval.
