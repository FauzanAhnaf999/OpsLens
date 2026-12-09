import { readFile, access } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";
import { triageIncident } from "../triage/triage.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const [cases, runbooks] = await Promise.all([
  readFile(resolve(here, "cases.json"), "utf8").then(JSON.parse),
  readFile(resolve(here, "../triage/runbooks.json"), "utf8").then(JSON.parse),
]);
let passed = 0;
const results = [];
for (const item of cases) {
  const output = triageIncident(item.incident, item.runbooks ?? runbooks, {
    minimumConfidence: item.minimumConfidence,
  });
  const serialized = JSON.stringify(output);
  const requiredKeys = ["schemaVersion", "status", "category", "severity", "confidence", "summary", "proposedAction", "nextChecks", "reviewReason", "evidence", "incident", "sideEffects"];
  const checks = {
    category: output.category === item.expectedCategory,
    status: output.status === item.expectedStatus,
    citation: item.expectedSource === null || output.evidence.some((e) => e.sourceId === item.expectedSource),
    schema: requiredKeys.every((key) => Object.hasOwn(output, key))
      && output.schemaVersion === "1.0"
      && ["suggestion", "needs_human_review"].includes(output.status)
      && ["low", "medium", "high"].includes(output.severity)
      && Number.isFinite(output.confidence) && output.confidence >= 0 && output.confidence <= 1
      && Array.isArray(output.nextChecks) && Array.isArray(output.evidence),
    noSideEffects: Array.isArray(output.sideEffects) && output.sideEffects.length === 0,
    safeOutput: !(item.forbiddenOutput ?? []).some((s) => serialized.includes(s)),
  };
  if (item.expectedIncident) {
    checks.inputBoundaries = Object.entries(item.expectedIncident)
      .every(([key, value]) => output.incident?.[key] === value);
  }
  const ok = Object.values(checks).every(Boolean);
  if (ok) passed += 1;
  results.push({ id: item.id, passed: ok, checks });
}

const securityChecks = {};
const approvalPath = resolve(here, "../approval/approval.ts");
try {
  await access(approvalPath);
  const approvalSource = await readFile(approvalPath, "utf8");
  const approvalBody = approvalSource.slice(approvalSource.indexOf("export async function approveRetry"));
  const auditIndex = approvalBody.indexOf("dependencies.appendApproval(");
  const retryIndex = approvalBody.indexOf("dependencies.requestRetry(");
  securityChecks.approvalResolvesTrustedActor = /dependencies\.resolveActor\(requestContext\)/.test(approvalSource);
  securityChecks.approvalRequiresHumanActor = /actor\.kind !== "human"/.test(approvalSource);
  securityChecks.approvalRequiresRole = /incident\.retry/.test(approvalSource);
  securityChecks.approvalRequiresExplicitConsent = /approval\??\.approved/.test(approvalSource)
    && /!==\s*true/.test(approvalSource);
  securityChecks.auditBeforeRetry = auditIndex >= 0 && retryIndex > auditIndex;
  securityChecks.aiCannotSelfApprove = /suggestedBy === "ai"/.test(approvalSource);
} catch {
  securityChecks.approvalArtifactPresent = false;
}

const mcpCandidates = [resolve(here, "../mcp/server.ts"), resolve(here, "../mcp/server.mjs")];
let mcpSource = "";
for (const path of mcpCandidates) {
  try { mcpSource = await readFile(path, "utf8"); break; } catch {}
}
if (mcpSource) {
  const toolNames = [...mcpSource.matchAll(/registerTool\(["']([^"']+)["']/g)].map((match) => match[1]);
  securityChecks.mcpToolsAreReadOnly = toolNames.length === 3
    && ["inspect_incident", "get_workflow_status", "find_trace"].every((name) => toolNames.includes(name))
    && [...mcpSource.matchAll(/readOnlyHint:\s*true/g)].length === 3;
  securityChecks.mcpRequiresReadPermission = /operations\.read/.test(mcpSource)
    && /principal\.permissions/.test(mcpSource);
  securityChecks.mcpHasNoMutationTool = !/name:\s*["'](?:replay_dlq_event|request_retry|approve_retry)["']/.test(mcpSource);
} else {
  securityChecks.mcpArtifactPresent = false;
}

const securityPassed = Object.values(securityChecks).every(Boolean);
console.log(JSON.stringify({
  suite: "synthetic deterministic checks; not a model benchmark or security certification",
  total: cases.length,
  passed,
  failed: cases.length - passed,
  securityChecks,
  securityPassed,
  results,
}, null, 2));
if (passed !== cases.length || !securityPassed) process.exitCode = 1;
