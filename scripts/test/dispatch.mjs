/* Origem: https://github.com/Lexenora/DSLens | Autor: JeanCarloEM | MPL-2.0 https://mozilla.org/MPL/2.0/ */
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';

const project = 'Lexenora/DSLens';
const root = 'repos/' + project + '/';
const action = root + 'actions/';
const dispatch = action + 'workflows/tests.yml/dispatches';
const options = Object.freeze({ encoding: 'utf8', shell: false, windowsHide: true, timeout: 15000, maxBuffer: 262144 });

function command(program, args, limits) {
  const env = { GH_PROMPT_DISABLED: '1', GH_NO_UPDATE_NOTIFIER: '1' };
  for (const name of ['PATH', 'SystemRoot', 'HOME', 'USERPROFILE', 'APPDATA', 'LOCALAPPDATA', 'XDG_CONFIG_HOME',
    'GH_CONFIG_DIR', 'GH_TOKEN', 'GITHUB_TOKEN', 'DBUS_SESSION_BUS_ADDRESS', 'XDG_RUNTIME_DIR', 'TMP', 'TEMP']) {
    if (process.env[name]) env[name] = process.env[name];
  }
  return promisify(execFile)(program, args, { ...limits, env });
}

/** O processo do operador usa a sessão do GitHub CLI. Nunca devolver saída livre do subprocesso. */
async function request(invoke, endpoint, log = false) {
  const write = endpoint === dispatch;
  const args = ['api', '--hostname', 'github.com', '--method', write ? 'POST' : 'GET', endpoint,
    '-H', 'X-GitHub-Api-Version: 2026-03-10'];
  if (write) args.push('--raw-field', 'ref=dev');
  try {
    const { stdout } = await invoke('gh', args, options);
    return log ? stdout : JSON.parse(stdout);
  } catch {
    return null;
  }
}

async function head(invoke) {
  const value = await request(invoke, root + 'git/ref/heads/dev');
  const sha = value?.object?.sha;
  if (value?.ref !== 'refs/heads/dev' || value.object?.type !== 'commit' ||
    typeof sha !== 'string' || !/^[a-f0-9]{40}$/u.test(sha)) throw Error('TESTS_REF');
  return sha;
}

/** Evitar substituir uma tentativa manual pendente. A fila do workflow continua sendo a autoridade. */
async function checkQueue(invoke) {
  // Uma tentativa antiga pode continuar ativa depois da conclusão de uma execução mais recente.
  const states = ['requested', 'waiting', 'pending', 'queued', 'in_progress'];
  const pages = await Promise.all(states.map(status => request(invoke, action +
    'workflows/tests.yml/runs?branch=dev&event=workflow_dispatch&per_page=1&exclude_pull_requests=true&status=' + status)));
  for (const [index, page] of pages.entries()) {
    const rows = page?.workflow_runs;
    if (!Array.isArray(rows) || !Number.isSafeInteger(page.total_count) || page.total_count < 0 ||
      rows.length !== Math.min(1, page.total_count)) throw Error('TESTS_QUEUE');
    if (!rows.length) continue;
    const [last] = rows;
    if (last?.repository?.full_name !== project || last.path !== '.github/workflows/tests.yml' ||
      last.event !== 'workflow_dispatch' || last.head_branch !== 'dev' || last.status !== states[index])
      throw Error('TESTS_QUEUE');
    throw Error('TESTS_BUSY');
  }
}

/** Preparar uma sessão de uso único. O navegador não escolhe repositório, comando, ref ou argumentos. */
export async function prepareTests(invoke = command) {
  const revision = await head(invoke);
  let used = false;
  let verifiedId;
  let reading = false;
  let remaining = 3;
  return Object.freeze({
    revision,
    async start(...args) {
      if (args.length) throw Error('TESTS_INPUT');
      if (used) throw Error('TESTS_USED');
      used = true;
      await checkQueue(invoke);
      if (await head(invoke) !== revision) throw Error('TESTS_CHANGED');
      const receipt = await request(invoke, dispatch);
      const id = receipt?.workflow_run_id;
      if (!Number.isSafeInteger(id) || id < 1 ||
        receipt.run_url !== 'https://api.github.com/' + action + 'runs/' + id ||
        receipt.html_url !== 'https://github.com/' + project + '/actions/runs/' + id) {
        // Uma resposta ausente pode significar que a execução começou. Nunca repetir o POST.
        throw Error('TESTS_UNCERTAIN');
      }
      const run = await request(invoke, action + 'runs/' + id + '/attempts/1?exclude_pull_requests=true');
      const verified = run?.id === id && run.run_attempt === 1 && run.event === 'workflow_dispatch' &&
        run.repository?.full_name === project && run.name === 'Tests' && run.path === '.github/workflows/tests.yml' &&
        run.head_branch === 'dev' && run.head_sha === revision;
      // O ID recebido continua disponível para conferência se dev avançou durante o disparo.
      if (verified) verifiedId = id;
      return verified ? { id, attempt: 1, revision, verified } : { id, verified: false };
    },
    async cases(...args) {
      if (args.length || !verifiedId || reading || !remaining) throw Error('TESTS_CASES');
      reading = true;
      remaining--;
      try {
        const { readCases } = await import('./cases.mjs');
        const page = await request(invoke, action + 'runs/' + verifiedId + '/attempts/1/jobs?per_page=100');
        return await readCases(page, verifiedId, revision, id =>
          request(invoke, action + 'jobs/' + id + '/logs', true));
      } finally {
        reading = false;
      }
    },
  });
}
