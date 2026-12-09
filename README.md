# OpsLens — Incident Guidance and Controlled Recovery

OpsLens helps Finance Operations and integration engineers investigate a failed invoice workflow. An operator opens it when an accounting call is rate-limited, times out with an unknown outcome, or fails validation. The app summarizes evidence, points to an approved runbook reference, and leaves any retry to an authenticated human approval path.

## User journey

1. Inspect a synthetic incident and the current OrderBridge workflow state.
2. Read bounded, deterministic guidance with a runbook source ID and next checks.
3. Use MCP read-only tools to gather incident, workflow and correlation summaries from a compatible local client.
4. If the workflow marks retry eligible, a permitted human may submit an explicit approval and reason through the server-side approval boundary.
5. The workflow service rechecks current state and deduplicates the request ID before acting.

AI is not required for the current triage path. A later model adapter may select among approved categories and source IDs, but free-form output is discarded, no evidence means abstention, and no model can approve or execute a retry.

## Run and inspect

The triage module and evaluator use Node.js. See [triage usage](triage/README.md) for an executable example and [evaluation](evaluation/README.md) for the synthetic acceptance cases. The MCP server is a separate local Node package; from its folder run:

```sh
npm ci
npm run typecheck
npm test
npm start
```

Configure a compatible local MCP client to launch that command. The included principal and store contain synthetic data only. Run the evaluator from the OpsLens repository root:

```sh
node evaluation/evaluate.mjs
```

The approval boundary's executable tests use trusted-identity and workflow fakes; they verify deny-by-default behavior, audit-before-action ordering, request-ID binding, idempotent resumption after an uncertain submission, and rejection of oversized or malformed input. They do not replace PostgreSQL integration, identity-provider testing, or a production security review.

## Trust and recovery boundaries

The MCP server exposes three read-only tools and requires a tenant-scoped `operations.read` principal. Its fixed demo principal is not authentication; it must never be connected to real records. Retry approval resolves the actor from trusted server-side session context, requires the human `incident.retry` role, explicit approval and reason, rechecks eligibility, and records approval before submitting the workflow request.

Audit persistence, identity-provider integration, a real incident store, and the production workflow service are injected interfaces that still need to be connected. The current evaluator checks deterministic synthetic cases and source boundaries; it is not a model benchmark, certification, or production security assessment. No live LLM, CRM, accounting platform, or customer data is used.

## Relevance to applied software engineering

The application demonstrates a realistic cross-system exception path: safe data summaries, MCP tool boundaries, grounded operational guidance, human authorization, idempotent recovery requests, and testable failure behavior. Those are directly relevant to internal platform and AI-native integration work. Any future production or cloud claim must be supported by a running deployment and its real verification evidence.
