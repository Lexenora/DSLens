var import_node_child_process = require("node:child_process");
var import_node_path = require("node:path");
var import_repository_boundary = require("../core/runtime/scripts/repository-boundary.js");
/*! Origem: https://github.com/Lexenora/DSLens | JeanCarloEM (https://jeancarloem.com)
 * Uso, cópia e distribuição sob MPL-2.0 https://mozilla.org/MPL/2.0/ | RCF de distribuição
 * Fonte: .ia.rules/hooks/publish.ts | Adaptador local do contrato CT-6 */
function execute({ operation, rootDir, args }) {
  const started = Date.now();
  const dryRun = args.length === 1 && args[0] === "--dry-run";
  if (operation !== "publish" || !dryRun && args.length) throw new Error("PAGES_ARGUMENTO_INVALIDO");
  if ((0, import_node_path.resolve)(__dirname, "../..") !== rootDir) throw new Error("PAGES_RAIZ_INVALIDA");
  const boundary = (0, import_repository_boundary.resolveRepositoryBoundary)(rootDir);
  const flow = (0, import_repository_boundary.assertRepositoryTarget)(boundary, "scripts/publish/flow.mjs");
  for (const path of ["site/dist", "package/dslens", "package/dslens/dist", ".runtime"]) {
    (0, import_repository_boundary.assertRepositoryTarget)(boundary, path);
  }
  const result = (0, import_node_child_process.spawnSync)(process.execPath, [flow, "pages", ...args], {
    cwd: rootDir,
    stdio: "inherit",
    windowsHide: true,
    timeout: 3e5
  });
  if (result.error) throw result.error;
  if (result.status !== 0) throw new Error("PAGES_FALHOU:" + (result.status ?? result.signal));
  const finished = Date.now();
  return {
    contract: "CT-6",
    hook: "publish",
    phase: "main",
    status: "succeeded",
    code: 0,
    changed: !dryRun,
    artifacts: ["site/dist"],
    diagnostics: [],
    metrics: {},
    state: { target: "pages", dispatched: !dryRun },
    startedAt: new Date(started).toISOString(),
    finishedAt: new Date(finished).toISOString(),
    durationMs: finished - started
  };
}
module.exports = execute;
