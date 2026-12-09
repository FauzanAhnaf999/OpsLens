import assert from "node:assert/strict";
import test from "node:test";
import { DEMO_PRINCIPAL, DemoOperationsStore } from "./server.js";

test("demo operations reads require the read permission", async () => {
  const store = new DemoOperationsStore();
  await assert.rejects(
    store.getIncident({ ...DEMO_PRINCIPAL, permissions: [] }, "inc_demo_001"),
    /Not authorized/,
  );
});

test("demo store scopes reads to the synthetic demo tenant", async () => {
  const store = new DemoOperationsStore();
  assert.equal((await store.getIncident(DEMO_PRINCIPAL, "inc_demo_001"))?.id, "inc_demo_001");
  assert.equal(await store.getIncident({ ...DEMO_PRINCIPAL, tenantId: "other-tenant" }, "inc_demo_001"), null);
  assert.equal(await store.getWorkflow(DEMO_PRINCIPAL, "unknown-order"), null);
  assert.equal(await store.getTrace(DEMO_PRINCIPAL, "unknown-correlation"), null);
});
