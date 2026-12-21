var import_node_child_process = require("node:child_process");
var import_node_fs = require("node:fs");
var import_node_path = require("node:path");
var import_repository_boundary = require("../core/runtime/scripts/repository-boundary.js");
/*! Origem: https://github.com/Lexenora/DSLens | JeanCarloEM (https://jeancarloem.com)
 * Uso, cópia e distribuição sob MPL-2.0 https://mozilla.org/MPL/2.0/
 * Fonte: .ia.rules/hooks/release.ts | RCF de validação e portal */
function run({ event, payload }, phase) {
  const root = (0, import_node_path.resolve)(__dirname, "../..");
  if (process.cwd() !== root || event !== phase) throw new Error("DSLENS_RELEASE_CONTEXTO");
  const boundary = (0, import_repository_boundary.resolveRepositoryBoundary)(root);
  const file = (name) => (0, import_repository_boundary.assertRepositoryTarget)(boundary, name);
  const { version } = JSON.parse((0, import_node_fs.readFileSync)(file("package.json"), "utf8"));
  if (!version || version !== payload.version) throw new Error("DSLENS_RELEASE_VERSAO");
  const head = (0, import_node_child_process.spawnSync)("git", ["rev-parse", "HEAD"], {
    cwd: root,
    windowsHide: true,
    timeout: 15e3,
    encoding: "utf8",
    stdio: ["ignore", "pipe", "ignore"]
  });
  if (head.error || head.signal || head.status !== 0 || !/^[a-f0-9]{40}(?:[a-f0-9]{24})?$/u.test(head.stdout.trim()) || head.stdout.trim() !== payload.commit) throw new Error("DSLENS_RELEASE_REVISAO");
  const task = phase === "prepare" ? "prepare" : "pack";
  const result = (0, import_node_child_process.spawnSync)(process.execPath, [file("scripts/release/flow.mjs"), task], {
    cwd: root,
    windowsHide: true,
    timeout: 3e5,
    stdio: "ignore"
  });
  if (result.error || result.signal || result.status !== 0)
    throw new Error("DSLENS_RELEASE_FALHOU_" + task);
  return { task, version, commit: payload.commit, changed: task === "pack" };
}
function prepare(context) {
  return run(context, "prepare");
}
function verify(context) {
  if (!context.payload.directory) return run(context, "verify");
  return invoke(context, "github", "verify");
}
function invoke({ event, payload }, script, phase) {
  const root = (0, import_node_path.resolve)(__dirname, "../..");
  if (process.cwd() !== root || event !== phase) throw new Error("DSLENS_RELEASE_CONTEXTO");
  const entry = (0, import_repository_boundary.assertRepositoryTarget)((0, import_repository_boundary.resolveRepositoryBoundary)(root), "scripts/release/" + script + ".mjs");
  const project = phase === "projectVersion";
  const result = (0, import_node_child_process.spawnSync)(process.execPath, [entry, phase], {
    input: JSON.stringify(payload),
    cwd: root,
    encoding: "utf8",
    windowsHide: true,
    timeout: phase === "assemble" ? 84e4 : 3e5,
    stdio: ["pipe", project ? "pipe" : "ignore", "ignore"]
  });
  if (result.error || result.signal || result.status !== 0)
    throw new Error("DSLENS_RELEASE_FALHOU_" + phase);
  return project ? JSON.parse(result.stdout) : { task: phase, version: payload.version };
}
exports.prepare = prepare;
exports.verify = verify;
exports.projectVersion = (context) => invoke(context, "consumer", "projectVersion");
exports.prepareVersion = (context) => invoke(context, "consumer", "prepareVersion");
exports.assemble = (context) => invoke(context, "flow", "assemble");
