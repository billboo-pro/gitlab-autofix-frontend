# Autofix Monitoring

The dashboard uses the backend's domain language. The authoritative broader vocabulary
is [GitLab Automation](docs/backend-glossary.md).

## Language

**Monitoring Dashboard**:
A human-facing view of automation activity, outcomes, supporting evidence and operational health across Automation Jobs. It is distinct from a single Execution Report.
_Avoid_: Execution Report

**Dashboard Operator**:
A person authorized to observe automation activity and request Operator Actions through the Monitoring Dashboard. This authority is distinct from the Automation Owner's GitLab identity.
_Avoid_: Automation Owner

**Automation Job**:
One accepted execution that ends after reporting and any required publication; it does not wait for future CI.
_Avoid_: GitLab CI job, long-lived workflow

**Job Lifecycle**:
A job's progression from queued to running to finished. Finishing does not establish a successful repair.
_Avoid_: Execution Outcome, success

**Execution Outcome**:
The attributed result of finished work, distinct from agent assertions and independently observed evidence.
_Avoid_: CI status, agent claim

**Observed GitLab Context**:
A dated observation of resources related to a job, not a guarantee of their current GitLab state.
_Avoid_: Current GitLab state

**Execution Target**:
The resolved MR, branch and revision authorized for inspection or repair, distinct from the original requested resource.
_Avoid_: Original trigger, guessed branch

**Verification Evidence**:
Worker-observed required-check outcomes bound to a candidate revision, not agent assertions or complete issue acceptance.
_Avoid_: Agent verification summary, Acceptance Evidence

**Publication Evidence**:
Independent observations of delivery to the intended branch and required MR, retained even when work is canceled.
_Avoid_: Agent claim, CI success, rollback

**Acceptance Evidence**:
Observations establishing that an issue's mandatory behavior and evidence requirements are met, distinct from publication and passing checks.
_Avoid_: Published, tests somewhere passed

**Operator Action**:
A deliberate operator request to change state or acknowledge attention. Matching redeliveries represent one action, not additional effects.
_Avoid_: Agent Run, webhook event

**Action Result**:
The recorded effect or refusal of an operator request, distinct from the job's execution outcome.
_Avoid_: Execution Outcome, repair completion

**Attention Acknowledgment**:
A recorded mark that human-required work has been seen; it does not resolve its blocker or change its outcome.
_Avoid_: Resolution, approval

**Budget Reset**:
Returning one MR's accumulated attempt count to zero without deleting history or starting work.
_Avoid_: Retry, history deletion

**Webhook Receipt**:
An authenticated webhook delivery with an intake decision and possibly a related job; multiple receipts can relate to one job or none.
_Avoid_: Automation Job, total traffic history

**Interrupted Action**:
A control request interrupted before its effect or refusal was committed; another effect requires a new deliberate request.
_Avoid_: Automatically retried work
