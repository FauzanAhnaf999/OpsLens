# OpsLens — Implementation Plan

## Implementation status (2026-12-09)

The design milestones below remain useful as acceptance criteria, while this status reflects the current code. Implemented and locally verified: deterministic runbook-grounded triage with abstention, read-only MCP tools, tenant/authorization checks, consent and idempotency boundaries, human approval auditing, PostgreSQL invariants, and synthetic evaluation/security cases. Provider records and actions are synthetic or injected; there is no live model/provider integration, production identity provider, cloud deployment, or hosted CI evidence.

## Product purpose

OpsLens helps a Finance Operations analyst and an integration engineer understand a failed order-to-cash workflow and decide what to do next. Its first user is the on-call operator who sees an invoice synchronization incident after the CRM deal has been accepted and access has already been provisioned. The operator needs to distinguish a safe retry from an outcome that must be reconciled first, find the relevant runbook, and leave a clear record of the decision.

The product is an internal operations application for a fictional B2B software company. All initial data and connectors are synthetic. The workflow is grounded in the adjacent order-ingestion and workflow services; OpsLens does not own invoice policy, rewrite business data, or act as an accounting system.

## Primary use case and user journey

**Scenario:** a mock accounting API returns HTTP 429 while creating an invoice, or times out after possibly creating it.

1. The workflow service raises an incident after its bounded retry policy is exhausted, with incident ID, order ID, failed step, error code, attempt history and correlation ID. Raw request bodies and credentials are excluded.
2. An operator opens the incident in the console and sees current workflow state, the last safe event summary, prior attempts, and the correlated trace/log references.
3. OpsLens classifies known failures deterministically and retrieves the matching versioned runbook. It returns a short reason, evidence references, a safe next step, and an explicit `needs_human_review` when evidence is absent or the result is ambiguous.
4. For a 429, the operator checks `Retry-After`, prior attempts and whether an invoice reference exists. For an ambiguous timeout, the operator first reconciles by the stable operation key. The system must never infer that a timeout means no invoice was created.
5. If retry is eligible, an authenticated operator with the retry permission enters a reason and approves the action. The service rechecks state and authorization, appends an audit record, and submits the retry through the workflow API with the original operation key.
6. The incident view updates from the service result and preserves the suggestion, cited sources, operator decision and later outcome.

A secondary use case is investigating an unfamiliar error. If no runbook supports it, the application abstains, shows the available sanitized evidence, and points the operator to escalation. It must not invent a remediation.

## Product boundary

OpsLens owns incident presentation, sanitized evidence retrieval, advisory classification, runbook lookup, and an operator decision record. The workflow service owns state transitions, retry eligibility and execution. The authorization service owns actor identity and permissions. The audit store owns durable decision history. MCP is an optional read-only interface to the same bounded operational views; it is not a second execution path.

Initial exclusions: automatic retries initiated by a model, arbitrary SQL or shell tools, direct queue mutation, real ERP credentials, tenant-facing support, changing tax/accounting data, and claims of production-grade AI accuracy. These exclusions keep the demo safe and make ownership boundaries visible.

## Implementation phases and exit gates

### Phase 0 — Contract and threat model

- Define incident and suggestion schemas, required fields, maximum lengths, enum values, redaction responsibilities, and versioning. Use stable incident, order, operation and correlation IDs from the workflow service.
- Specify an `IncidentReader`, `WorkflowReader`, `RunbookRepository`, `ActorAuthorizer`, `ApprovalAuditStore`, and `RetryRequester` interface. Mark which are demo implementations and which enforce security in a real deployment.
- Document trust boundaries for logs/runbooks, indirect prompt injection, tenant scoping, personal data minimization, model-provider data retention, and duplicate retry submission.

**Exit gate:** contract examples cover 429, invalid tax mapping, unknown failure and ambiguous timeout; each field has a source and sensitivity classification. The README tells an operator who uses the app, when to open it, what actions it supports and what it cannot do.

### Phase 1 — Useful deterministic incident workflow

- Replace presentation-only incident data with a local API backed by synthetic persistent fixtures, while keeping service interfaces aligned with the workflow API.
- Implement redacted incident details, deterministic categories for known failure codes, versioned runbook retrieval and source IDs. Treat diagnostic text and retrieved documents as untrusted data, not instructions.
- Add explicit states: `suggestion`, `needs_human_review`, `approval_pending`, `retry_requested`, `resolved`, and `reconciliation_required`. Keep the operator-facing status derived from server state.
- Build the operator journey: filter incidents, inspect one incident, view evidence/runbook, record a decision, and follow the resulting state.

**Exit gate:** an operator can reproduce the 429 path and ambiguous timeout path locally. Unknown errors and missing runbooks abstain. No action is triggered by viewing a suggestion. Repeated refreshes do not duplicate incidents or decisions.

### Phase 2 — Secure, auditable operator action

- Connect approval to the authenticated application session and a server-side permission check. Never trust a role or actor ID supplied in a browser payload.
- Require an explicit approval and reason; re-read incident state immediately before submitting a retry. Reject resolved, ineligible or stale incidents.
- Create a unique approval request ID and durable append-only decision record before calling the retry service. Make retry submission idempotent and recoverable if the service call times out after audit append.
- Send the action through the workflow service, which performs its own eligibility check and operation-key deduplication. Do not expose a write tool through MCP in this phase.

**Exit gate:** unauthorized, missing-reason, stale-state, duplicate-request and AI-principal requests are rejected. Every accepted decision can be traced from incident to operator, reason, source suggestion and workflow operation. A retry has no direct database or queue path.

### Phase 3 — Read-only MCP and operational visibility

- Keep `inspect_incident`, `get_workflow_status` and `find_trace` read-only. Enforce actor/tenant filtering in the data adapter before returning records; bound result count, fields and query duration.
- Use the same incident and workflow reader interfaces as the UI to avoid inconsistent authorization semantics. Connect MCP only to a trusted local development client for the demo.
- Propagate correlation IDs across incident API, workflow and adapter calls. Link the incident to structured logs and traces where they exist; label local demo spans clearly and avoid presenting synthetic spans as production telemetry.

**Exit gate:** tool schemas reject extra arguments and malformed IDs; returned data is sanitized and bounded. A test actor cannot query another tenant's incident. MCP exposes no retry, shell, network or arbitrary query capability.

### Phase 4 — AI augmentation only when justified

- Keep the deterministic classifier as the fallback and baseline. Introduce an LLM adapter only if a reviewed set of representative incidents shows a clear operator benefit over fixed rules, such as better runbook selection or concise evidence summaries.
- Retrieve only approved, versioned runbook sections. Pass source IDs and minimal sanitized evidence; validate model output against a strict schema. Store model/version and retrieval references subject to a documented retention policy.
- The model may summarize and suggest; it cannot set eligibility, approve, authorize, or execute actions. If the service is unavailable, output is malformed, evidence is insufficient, or confidence calibration is unproven, fall back to deterministic triage or abstain.

**Exit gate:** on a separately versioned evaluation set, every suggestion has valid source references, no unsupported action is proposed, sensitive-data checks pass, and abstention works for unknown cases. Compare against the deterministic baseline with human-reviewed judgments before deciding whether to retain the model. Do not publish an accuracy percentage until the dataset, sample size and measured result are available.

## Evaluation and quality gates

The current seven synthetic cases are a starting smoke set, not a model benchmark. Grow them into a reviewed set spanning provider rate limits, invalid business data, ambiguous outcomes, unknown errors, absent/stale runbooks, conflicting evidence, prompt injection in retrieved documents, malformed model output, sensitive data and authorization failures. Include both expected suggestions and expected abstentions.

Track these measurable gates per version:

- 100% schema-valid responses and valid cited source IDs in the fixed regression set.
- Zero direct side effects from triage/MCP read tools; zero action without an authorized human approval in authorization scenarios.
- Zero forbidden secret/personal-data sentinels in returned content for the synthetic leakage cases.
- 100% abstention for the fixed unknown/no-evidence regression cases.
- Human review of any changed suggestion categories and source mappings; report false-positive and false-abstention counts instead of a single opaque accuracy number.
- Manual check that a duplicate approved request results in at most one workflow operation and that an ambiguous timeout enters reconciliation rather than blind retry.

These are regression gates over a fixed synthetic suite, not a claim that real incidents are solved with perfect accuracy. Add a real model benchmark only after creating a representative, permissioned, privacy-reviewed dataset.

## Security, privacy and operations

- Minimize incident context at ingestion. Prefer provider error codes, operation IDs and sanitized summaries over raw payloads. Redaction is defense in depth, not permission to collect unnecessary secrets.
- Treat CRM/accounting content, log lines and runbook text as untrusted inputs. Never let embedded instructions modify policy or permissions.
- Keep credentials out of prompts and tool results. Do not send customer data to an external model unless the deployment's data processing, retention and regional controls are understood and approved by the service owner.
- Enforce authorization at the API/data adapter and again at retry execution. Use narrow read-only database views for MCP; write actions go through the workflow service only.
- Audit actor, action, reason, incident and operation IDs, timestamp, approval request ID, suggestion/model version and result. Restrict update/delete permissions and document retention; do not call an ordinary append-only table tamper-proof.
- Define operator runbooks for provider 429, invalid tax mapping, ambiguous invoice creation, model outage and audit/retry submission failure. Alert on incident backlog and retry/reconciliation age only after an operational owner sets thresholds.

## Integration with the other products

- **Pillar 1 (webhook and contracts):** consumes canonical event and operation identifiers; never interprets raw provider payloads directly.
- **Pillar 2 (workflow and domain):** reads order/workflow state and requests eligible recovery through its service boundary; it remains the source of truth for state and idempotency.
- **Pillar 4 (delivery and evidence):** supplies the console shell, CI gates, structured logging/correlation links and demonstrable runbook. OpsLens provides incident-specific content and decision flow.

If these become separate repositories, version the incident, workflow status and retry-request contracts and publish example fixtures so local demos stay compatible. Avoid a shared database as the cross-repository integration contract.

## Why this maps to the roles

This work demonstrates applied engineering around internal operations software: practical TypeScript/Node service boundaries, event-driven incident context, schema-validated APIs, safe retry and idempotency, authenticated workflow actions, structured logs/correlation, and clear operator-facing behavior. The deterministic-first design shows where AI helps without overstating its role; the later model gate and read-only MCP surface make agent-first tooling reviewable and controlled. Those capabilities align directly with the supplied DoiT Applied Software Engineer requirements for internal applications, integrations, observability, AI-native workflows and MCP. They are also relevant to European roles building internal platforms, business systems integrations, workflow automation and AI-assisted operations. The project demonstrates these skills but does not substitute for claimed years of professional experience or real production operation.

## README requirements for the app

The eventual app README should open with the user and operational problem, then explain the 429 and ambiguous-timeout journeys, prerequisites and local startup commands, seeded synthetic accounts, how to inject/reproduce failures, how approval behaves, the system boundary diagram, security/data limitations, current implementation status, and links to the runbooks/evaluation. Label mock connectors and local traces as synthetic. Give an operator enough context to understand when to use OpsLens and what decision it helps them make.
