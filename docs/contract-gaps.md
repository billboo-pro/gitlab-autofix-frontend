# Contract limits and conservative frontend behavior

The supplied OpenAPI document is unchanged. These are reported limits, not permission
to invent endpoints or weaken backend guards.

- No budget index, single-receipt detail, free-text search or resource catalogue exists.
  Use configured projects plus manual MR/resource IIDs and returned receipt records.
- `publication.method` is optional and missing from the example. Display “unknown” when
  absent, never infer it from mode, configuration, claims or the presence of publication.
- Positive int64 IDs have no JavaScript-safe maximum/string representation. The frontend
  rejects unsafe numeric IDs rather than rounding them into another target. A backend
  contract change is needed if IDs outside the safe integer range become necessary.
- Native artifact JSON has no canonical structure. Display it as untrusted JSON text,
  not a fabricated check-result model. No artifact range/preview size protocol exists.
- URL schemas allow more than HTTP(S), and `content_url` permits absolute references.
  External links accept HTTP(S) only. Artifact requests derive the documented local
  endpoint from job/artifact IDs, never follow arbitrary content URLs.
- Total log capture cap and all unavailable-state/status combinations are unspecified.
  Respect explicit availability/capping/generation responses and bounded reads; never
  invent missing logs or join different generations.
- Report narratives are bounded and may already be truncated without detailed truncation
  metadata. Label them projected narratives, not complete original conversations.
- Progress supplies only the current/last observed phase and output timestamps, not a
  complete phase history. Show those milestones without inventing a timeline or percentages.
- Reason codes are extensible. Display unknown structured codes safely with their message.
- `attempt_limit=0` has no special meaning documented. Display literal count/limit/remaining
  values; do not invent “unlimited” or infer eligibility/existence from a budget snapshot.

No blocking endpoint gap was found for the agreed frontend scope. These limits should be
clarified in a future backend contract revision if richer behavior is required.
