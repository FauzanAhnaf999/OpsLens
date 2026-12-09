# OpsLens read-only MCP server

Finance Operations and integration engineers use this local MCP server to inspect a failed synthetic order, see its workflow state, and locate a bounded trace by correlation ID. It is useful during the accounting `429` and ambiguous-timeout scenarios: an operator can gather evidence before choosing an action. The server exposes read-only context only; the workflow service remains responsible for retry eligibility and execution.

## Start locally

Requirements: Node.js 22 or later.

```sh
npm ci
npm run typecheck
npm test
npm start
```

The process uses MCP stdio and waits for a compatible MCP client. Configure that client to launch `npm start` with this directory as its working directory. Do not pipe debug output to stdout; stdout is reserved for protocol frames. The default data store contains synthetic records only:

`server.ts` exports the reusable, transport-independent server factory; `main.ts` is the stdio entry point. Importing the factory does not start a protocol session. `npm test` covers demo-store authorization/tenant behavior and the approval boundary using fakes: malformed input, request-ID conflicts, duplicate submissions, and uncertain retry outcomes. These are unit tests, not a PostgreSQL security certification.

| Tool | Example input | Result |
| --- | --- | --- |
| `inspect_incident` | `{"incident_id":"inc_demo_001"}` | Sanitized invoice rate-limit incident summary |
| `get_workflow_status` | `{"order_id":"ord_demo_001"}` | Current synthetic order workflow status |
| `find_trace` | `{"correlation_id":"corr_demo_001"}` | Up to 50 bounded span summaries |

Unknown IDs return no matching record. No tool retries work, writes to a queue, or edits a database.

## Data and authorization boundary

The server uses the official TypeScript MCP server SDK over stdio. The demo binds a fixed `local-demo-operator` principal to a store that contains no real data. This demonstrates a permission check, not authentication. Never point that fixed principal at real records.

`ReadOnlyOperationsStore` requires a trusted principal on every read. A real host must resolve that principal from authenticated session or operating-system identity and pass it to the adapter. The adapter must enforce tenant scope and `operations.read` before querying, use parameterized queries and SELECT-only views, apply query deadlines, and return only the declared summary fields. MCP tool arguments cannot supply or override caller identity. If the host cannot provide trusted identity, keep the tool connected only to synthetic fixtures.

The response layer validates and bounds identifiers, labels, timestamps, counters and span counts before returning data. Free-form diagnostic text, raw payloads, credentials, and customer details are excluded. Tool output is untrusted evidence: it cannot grant access or authorize a retry. To request recovery, an operator must use OpsLens's authenticated approval path, which records approval and calls the workflow service; this MCP server deliberately has no write tool.

## Integration contract

The adapter reads three summary types: `IncidentSummary`, `WorkflowSummary`, and `TraceSummary`. Keep these mapped to the canonical IDs and status fields from OrderBridge. Correlation IDs are lookup keys, not authorization tokens. If these apps become separate repositories, version the summary contract and share synthetic fixtures rather than sharing a database.

The `server.ts` entry uses `@modelcontextprotocol/server` and its stdio transport. Protocol framing, lifecycle and tool registration are handled by the SDK rather than a hand-rolled JSON-RPC loop. Keep stdout clean; send operational diagnostics to stderr.

## Limits

- Only the synthetic demo store is wired today; there is no authenticated production data adapter.
- Trace spans are demonstration records, not distributed tracing from a running multi-service deployment.
- No live model is called by MCP. Triage suggestions are a separate advisory capability.
- This process should remain local. A network-hosted MCP endpoint would need a supported authenticated transport and explicit authorization before it could serve real operational data.
