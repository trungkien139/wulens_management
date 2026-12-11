import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

// Repo root, so the build can trace the API that runs inside the web functions (API_EMBEDDED=1).
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
// Runtime packages of the API (its dependencies, transitively), without build tools such as prisma or typescript.
function apiRuntimeFiles() {
  const modules = path.join(root, "api", "node_modules");
  const seen = new Set();
  const visit = name => {
    if (seen.has(name)) return;
    const manifest = path.join(modules, name, "package.json");
    if (!existsSync(manifest)) return;
    seen.add(name);
    const json = JSON.parse(readFileSync(manifest, "utf8"));
    for (const dependency of Object.keys({ ...json.dependencies, ...json.optionalDependencies })) visit(dependency);
  };
  const api = JSON.parse(readFileSync(path.join(root, "api", "package.json"), "utf8"));
  Object.keys(api.dependencies).forEach(visit);
  return [...seen].map(name => `../api/node_modules/${name}/**/*`);
}

export default {
  // Reuse visited pages for 30 s so switching tabs is instant. useMutation calls
  // router.refresh() after every write, which drops this cache.
  experimental: { staleTimes: { dynamic: 30 } },
  outputFileTracingRoot: root,
  turbopack: { root },
  outputFileTracingIncludes: {
    "/**": ["../api/dist/src/**/*.js", "../api/package.json", "../api/node_modules/.prisma/client/**/*", ...apiRuntimeFiles()],
  },
  outputFileTracingExcludes: {
    "/**": ["../api/node_modules/.prisma/client/*darwin*"],
  },
};
