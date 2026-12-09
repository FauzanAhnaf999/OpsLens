import { serveStdio } from "@modelcontextprotocol/server/stdio";
import { createOpsLensServer, DEMO_PRINCIPAL, DemoOperationsStore } from "./server.js";

// Keep the protocol entrypoint separate from the reusable server factory so
// tests and host applications can import it without taking over stdin/stdout.
await serveStdio(() => createOpsLensServer(new DemoOperationsStore(), () => DEMO_PRINCIPAL));
