/* Origem: https://github.com/Lexenora/DSLens | Autor: JeanCarloEM | MPL-2.0 https://mozilla.org/MPL/2.0/ */
const project = 'Lexenora/DSLens';
const base = 'https://api.github.com/repos/' + project + '/actions/';
const profiles = [
  ...['20.19.0', '22'].flatMap(node => ['3.11', '3.14'].map(py => 'Node ' + node + ' / Python ' + py)),
  ...['ubuntu-latest', 'ubuntu-24.04-arm', 'windows-latest', 'windows-11-arm', 'macos-latest', 'macos-26-intel']
    .map(os => 'Rust / ' + os),
];
const running = ['requested', 'waiting', 'queued', 'pending', 'in_progress'];
const ended = ['success', 'failure', 'cancelled', 'timed_out', 'skipped', 'neutral', 'action_required', 'stale', 'startup_failure'];
type Data = Record<string, unknown>;

function verify(ok: unknown): asserts ok {
  if (!ok) throw Error('CI_DATA');
}

function record(value: unknown): Data {
  verify(value && typeof value === 'object' && !Array.isArray(value));
  return value as Data;
}

function number(value: unknown) {
  verify(typeof value === 'number' && Number.isSafeInteger(value) && value > 0);
  return value;
}

function state(value: Data) {
  const { status, conclusion } = value;
  if (status === 'completed') {
    verify(typeof conclusion === 'string' && ended.includes(conclusion));
    return conclusion;
  }
  verify(typeof status === 'string' && running.includes(status) && conclusion === null);
  return status;
}

async function request(path: string, signal: AbortSignal) {
  const reply = await fetch(base + path, {
    method: 'GET', credentials: 'omit', redirect: 'error', referrerPolicy: 'no-referrer', cache: 'no-store', signal,
  });
  const reader = reply.body?.getReader();
  try {
    if (reply.status !== 200) throw Error('HTTP ' + reply.status);
    verify(reader && /^application\/json(?:;|$)/iu.test(reply.headers.get('content-type') ?? ''));
    const decoder = new TextDecoder('utf-8', { fatal: true });
    let remaining = 262144;
    let body = '';
    for (;;) {
      const part = await reader.read();
      if (part.done) break;
      remaining -= part.value.byteLength;
      verify(remaining >= 0);
      body += decoder.decode(part.value, { stream: true });
    }
    return record(JSON.parse(body + decoder.decode()));
  } finally {
    await reader?.cancel().catch(() => {});
  }
}

/** Restringir a consulta à tentativa indicada pelo workflow e sinalizar reexecuções parciais. */
export async function matrix(signal: AbortSignal) {
  const first = await request('workflows/tests.yml/runs?branch=dev&per_page=1', signal);
  verify(Array.isArray(first.workflow_runs) && first.workflow_runs.length === 1);
  const run = record(first.workflow_runs[0]);
  const id = number(run.id);
  const attempt = number(run.run_attempt);
  const { head_sha: sha, created_at: date } = run;
  verify(record(run.repository).full_name === project && run.head_branch === 'dev' &&
    run.name === 'Tests' && run.path === '.github/workflows/tests.yml' &&
    (run.event === 'push' || run.event === 'workflow_dispatch') &&
    typeof sha === 'string' && /^[a-f0-9]{40}$/u.test(sha) &&
    typeof date === 'string' && /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ$/u.test(date) &&
    new Date(date).toISOString() === date.slice(0, -1) + '.000Z');
  const status = state(run);
  const data = await request('runs/' + id + '/attempts/' + attempt + '/jobs?per_page=100', signal);
  verify(Array.isArray(data.jobs) && data.jobs.length === data.total_count && data.jobs.length <= profiles.length);
  const ids = new Set<number>();
  const jobs = new Map<string, { id: number; status: string; steps: string[] }>();
  for (const entry of data.jobs) {
    const job = record(entry);
    const key = number(job.id);
    const { name, steps } = job;
    verify(job.run_id === id && job.run_attempt === attempt && job.head_sha === sha &&
      typeof name === 'string' && profiles.includes(name) && !jobs.has(name) && !ids.has(key) &&
      Array.isArray(steps) && steps.length <= 64);
    ids.add(key);
    const outcome = state(job);
    let previous = 0;
    const items = steps.map(item => {
      const step = record(item);
      const order = number(step.number);
      verify(order > previous && typeof step.name === 'string' && /^[\x20-\x7e]{1,160}$/u.test(step.name));
      previous = order;
      const label = state(step);
      if (outcome === 'success') verify(label === 'success' || label === 'skipped');
      return step.name + ' · ' + label;
    });
    if (outcome === 'success') {
      const required = name.startsWith('Node ') ? ['Test', 'Verify installed npm package']
        : ['Test local profile', 'Test HTTP on loopback', 'Verify staged native distribution'];
      verify(required.every(title => items.includes(title + ' · success')));
    }
    jobs.set(name, { id: key, status: outcome, steps: items });
  }
  const rows = profiles.map(name => ({ name, job: jobs.get(name) }));
  const passed = rows.filter(row => row.job?.status === 'success').length;
  return { id, attempt, status, date, sha, rows, passed, count: jobs.size };
}

function mount() {
  const button = document.querySelector<HTMLButtonElement>('#read')!;
  const info = document.querySelector('#message')!;
  const context = document.querySelector('#context')!;
  const list = document.querySelector('ol')!;
  let current: AbortController | undefined;
  const clear = () => {
    current?.abort();
    current = undefined;
    button.textContent = 'Consultar GitHub';
    context.replaceChildren();
    list.replaceChildren();
    info.textContent = 'Consulta ainda não realizada.';
  };
  window.addEventListener('pagehide', clear);
  button.addEventListener('click', async () => {
    if (current) {
      clear();
      info.textContent = 'Consulta cancelada.';
      return;
    }
    clear();
    const controller = new AbortController();
    current = controller;
    const timer = setTimeout(() => controller.abort(), 15000);
    button.textContent = 'Cancelar consulta';
    info.textContent = 'Consultando a última execução em dev…';
    try {
      const result = await matrix(controller.signal);
      if (current !== controller) return;
      controller.signal.throwIfAborted();
      const { id, attempt, sha, date, status, count, passed, rows } = result;
      const url = 'https://github.com/' + project + '/actions/runs/' + id;
      const link = document.createElement('a');
      link.href = url + '/attempts/' + attempt;
      link.textContent = 'Execução ' + id + ' · tentativa ' + attempt;
      context.append(link, '\nCriação ' + date + '\nRevisão ' + sha + '\nConsulta ' + new Date().toISOString());
      info.textContent = (count < rows.length ? 'Tentativa incompleta' : 'Perfis recebidos') +
        ' · ' + count + ' de ' + rows.length + ' · com sucesso ' + passed +
        (status === 'success' && passed < rows.length ? ' · sucesso global não confirmado' : ' · workflow ' + status);
      for (const { name, job } of rows) {
        const row = document.createElement('li');
        row.textContent = name + ' · ' + (job?.status ?? 'sem dados');
        if (job) {
          const details = document.createElement('details');
          const title = document.createElement('summary');
          title.textContent = 'Etapas de ' + name;
          const steps = document.createElement('pre');
          steps.textContent = job.steps.join('\n') || 'Sem etapas disponíveis.';
          const logs = document.createElement('a');
          logs.href = url + '/job/' + job.id;
          logs.textContent = 'Abrir registro no GitHub';
          details.append(title, steps, logs);
          row.append(details);
        }
        list.append(row);
      }
    } catch (error) {
      if (current !== controller) return;
      const http = error instanceof Error && /^HTTP [45]\d\d$/u.test(error.message) ? ' · ' + error.message : '';
      info.textContent = controller.signal.aborted ? 'Tempo esgotado.' : 'Consulta indisponível ou resposta inválida' + http;
    } finally {
      clearTimeout(timer);
      if (current === controller) {
        current = undefined;
        button.textContent = 'Atualizar consulta';
      }
    }
  });
}

if (typeof document !== 'undefined') mount();
