import { execFileSync } from "node:child_process";

// Start the API in this process only after regenerating the client for the watched schema.
execFileSync(process.execPath, [require.resolve("prisma"), "generate"], { stdio: "inherit" });
void import("../src/index");
