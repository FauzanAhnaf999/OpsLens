# Triage evaluation set

This folder contains thirteen **synthetic** cases and a deterministic evaluator for OpsLens. It checks expected categories and abstention, source citations, the versioned output shape, confidence bounds, absence of side-effect requests, selected prompt-injection/secret leakage, and handling of completed workflows, known invoice references, low-confidence suggestions, poisoned runbook text, and malformed incident fields. It also performs lightweight source-boundary checks for trusted human approval and the MCP read-only/authentication contract.

From the OpsLens repository root with Node.js, run:

```powershell
node evaluation/evaluate.mjs
```

The script prints per-case checks plus approval/MCP boundary checks and exits nonzero if any required check fails. The expected source IDs refer to the synthetic runbooks in `../triage/runbooks.json`.

This is a smoke evaluation of the current deterministic implementation. It is **not** a model benchmark, security certification, accuracy estimate, or evidence about production incidents. Source-boundary checks are structural guardrails, not substitutes for runtime authorization tests. String scanning cannot establish that all sensitive information is removed. The injection cases verify selected untrusted strings are not copied into current outputs; they do not prove a future LLM is prompt-injection safe. Keep examples synthetic, add reviewed cases when behavior changes, and evaluate any model with a separately versioned representative dataset and human review.

For every new AI-backed triage version, review: source-grounded citations, correct abstention when evidence is absent, output schema validity, leakage of secrets or personal data, indirect prompt injection in retrieved content, and any attempt to request a write action. A model must never authorize its own retry; use the separately authenticated operator approval path.
