/* Origem: https://github.com/Lexenora/DSLens | Autor: JeanCarloEM | MPL-2.0 https://mozilla.org/MPL/2.0/ */
const project = 'Lexenora/DSLens';
const base = 'https://api.github.com/repos/' + project + '/actions/';
const profiles = [
  ...['20.19.0', '22'].flatMap(node => ['3.11', '3.14'].map(py => 'Node ' + node + ' / Python ' + py)),
  ...['ubuntu-latest', 'ubuntu-24.04-arm', 'windows-latest', 'windows-11-arm', 'macos-latest', 'macos-26-intel']
    .map(os => 'Rust / ' + os),
];
const nodeChecks = ['Test', 'Verify installed npm package'];
const rustChecks = [
  'Test local profile', 'Test HTTP on loopback', 'Verify native artifacts', 'Test Python consumer',
  'Test Node consumer', 'Compile and exercise C and C++ consumers', 'Test static process adapter',
  'Test C and C++ process consumers', 'Verify staged native distribution',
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
export async function matrix(signal: AbortSignal, runId = '', attemptId = '', revision = '') {
  let run: Data;
  if (runId || attemptId || revision) {
    verify(/^[1-9]\d{0,15}$/u.test(runId) && /^[1-9]\d{0,5}$/u.test(attemptId) &&
      (!revision || /^[a-f0-9]{40}$/u.test(revision)));
    const key = number(Number(runId));
    const index = number(Number(attemptId));
    run = await request('runs/' + key + '/attempts/' + index + '?exclude_pull_requests=true', signal);
    verify(run.id === key && run.run_attempt === index && (!revision || run.head_sha === revision));
  } else {
    const first = await request('workflows/tests.yml/runs?branch=dev&per_page=1', signal);
    verify(Array.isArray(first.workflow_runs) && first.workflow_runs.length === 1);
    run = record(first.workflow_runs[0]);
  }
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
    const required = name.startsWith('Node ') ? nodeChecks : rustChecks;
    let matched = 0;
    let previous = 0;
    const items = steps.map(item => {
      const step = record(item);
      const order = number(step.number);
      verify(order > previous && typeof step.name === 'string' && /^[\x20-\x7e]{1,160}$/u.test(step.name));
      previous = order;
      const label = state(step);
      if (outcome === 'success') {
        verify(label === 'success' || label === 'skipped');
        // Não contar duas vezes uma etapa nem aceitar um teste omitido como aprovado.
        if (required.includes(step.name)) {
          verify(step.name === required[matched] && label === 'success');
          matched++;
        }
      }
      return step.name + ' · ' + label;
    });
    if (outcome === 'success') verify(matched === required.length);
    jobs.set(name, { id: key, status: outcome, steps: items });
  }
  const rows = profiles.map(name => ({ name, job: jobs.get(name) }));
  const passed = rows.filter(row => row.job?.status === 'success').length;
  return { id, attempt, event: run.event, status, date, sha, rows, passed, count: jobs.size };
}

function mount() {
  const button = document.querySelector<HTMLButtonElement>('#read')!;
  const info = document.querySelector('#message')!;
  const context = document.querySelector('#context')!;
  const list = document.querySelector('ol')!;
  const compare = document.querySelector<HTMLAnchorElement>('#compare')!;
  const runId = document.querySelector<HTMLInputElement>('#run')!;
  const attemptId = document.querySelector<HTMLInputElement>('#attempt')!;
  const follow = document.querySelector<HTMLInputElement>('#follow')!;
  let current: AbortController | undefined;
  let next: number | undefined;
  let selection: { id: string; attempt: string; sha: string } | undefined;
  let remaining = 0;
  const discard = () => {
    const focused = list.contains(document.activeElement) || context.contains(document.activeElement) ||
      document.activeElement === compare;
    compare.hidden = true;
    compare.removeAttribute('href');
    list.removeAttribute('aria-busy');
    context.replaceChildren();
    list.replaceChildren();
    if (focused) button.focus();
  };
  const stop = () => {
    window.clearTimeout(next);
    next = undefined;
    current?.abort();
    current = undefined;
    remaining = 0;
    list.removeAttribute('aria-busy');
    button.textContent = selection ? 'Atualizar consulta' : 'Consultar GitHub';
  };
  const reset = () => {
    if (location.search) history.replaceState(null, '', location.pathname);
    button.disabled = false;
    selection = undefined;
    stop();
    discard();
    info.textContent = 'Consulta ainda não realizada.';
  };
  // O link só preenche a seleção. A primeira consulta já exige a revisão do recibo.
  if (location.search) {
    const pin = /^\?run=([1-9]\d{0,15})&attempt=([1-9]\d{0,5})&revision=([a-f0-9]{40})$/u.exec(location.search);
    const [, id, attempt, sha] = pin ?? [];
    if (id && attempt && sha && Number.isSafeInteger(Number(id))) {
      runId.value = id;
      attemptId.value = attempt;
      selection = { id, attempt, sha };
      info.textContent = 'Consulte o GitHub para confirmar a revisão.';
      context.textContent = 'Revisão esperada ' + sha;
    } else {
      button.disabled = true;
      info.textContent = 'Link inválido. Limpe a seleção para consultar outra execução.';
    }
  }
  window.addEventListener('pagehide', stop);
  for (const field of [runId, attemptId]) field.addEventListener('input', reset);
  // Alterar a frequência ou cancelar uma leitura não altera a tentativa selecionada.
  follow.addEventListener('input', () => {
    stop();
    info.textContent = follow.checked ? 'Consulte para iniciar o acompanhamento.' : 'Acompanhamento desativado.';
  });
  document.querySelector('#latest')!.addEventListener('click', () => {
    runId.value = attemptId.value = '';
    reset();
    button.focus();
  });
  button.addEventListener('click', () => {
    if (current || next !== undefined) {
      stop();
      info.textContent = 'Consulta cancelada.';
      return;
    }
    if (!runId.validity.valid || !attemptId.validity.valid || Boolean(runId.value) !== Boolean(attemptId.value)) {
      reset();
      info.textContent = 'Preencha os dois números positivos ou deixe ambos vazios.';
      return;
    }
    remaining = follow.checked ? 20 : 0;
    void refresh();
  });
  async function refresh() {
    next = undefined;
    list.setAttribute('aria-busy', 'true');
    const controller = new AbortController();
    current = controller;
    const timer = setTimeout(() => controller.abort(), 15000);
    button.textContent = 'Cancelar consulta';
    info.textContent = runId.value ? 'Consultando a tentativa em dev…' : 'Consultando a última execução em dev…';
    try {
      const result = await matrix(controller.signal, selection?.id ?? runId.value,
        selection?.attempt ?? attemptId.value, selection?.sha);
      if (current !== controller) return;
      controller.signal.throwIfAborted();
      const { id, attempt, event, sha, date, status, count, passed, rows } = result;
      runId.value = String(id);
      attemptId.value = String(attempt);
      selection = { id: runId.value, attempt: attemptId.value, sha };
      compare.href = './suite.html?revision=' + sha;
      compare.hidden = false;
      const url = 'https://github.com/' + project + '/actions/runs/' + id;
      const link = context.querySelector('a') ?? document.createElement('a');
      link.href = url + '/attempts/' + attempt;
      link.textContent = 'Execução ' + id + ' · tentativa ' + attempt;
      if (!link.isConnected) context.replaceChildren(link);
      link.nextSibling?.remove();
      context.append(' · ' + event + '\nCriação ' + date + '\nRevisão ' + sha + '\nConsulta ' + new Date().toISOString());
      info.textContent = (count < rows.length ? 'Tentativa incompleta' : 'Perfis recebidos') +
        ' · ' + count + ' de ' + rows.length + ' · com sucesso ' + passed +
        (status === 'success' && passed < rows.length ? ' · sucesso global não confirmado' : ' · workflow ' + status);
      // A matriz tem ordem fixa. Preservar os controles do mesmo job durante uma atualização.
      for (const [index, { name, job }] of rows.entries()) {
        const row = list.children.item(index) ?? document.createElement('li');
        if (!row.isConnected) list.append(row);
        const label = name + ' · ' + (job?.status ?? 'sem dados');
        const text = job?.steps.join('\n') || 'Sem etapas disponíveis.';
        if (job && row.getAttribute('data-job') === String(job.id)) {
          row.firstChild!.textContent = label;
          row.querySelector('pre')!.textContent = text;
          continue;
        }
        if (row.contains(document.activeElement)) button.focus();
        row.textContent = label;
        row.removeAttribute('data-job');
        if (job) {
          row.setAttribute('data-job', String(job.id));
          const details = document.createElement('details');
          const title = document.createElement('summary');
          title.textContent = 'Etapas de ' + name;
          const steps = document.createElement('pre');
          steps.textContent = text;
          const logs = document.createElement('a');
          logs.href = url + '/job/' + job.id;
          logs.textContent = 'Abrir registro no GitHub';
          details.append(title, steps, logs);
          row.append(details);
        }
      }
      if (follow.checked && running.includes(status)) {
        if (remaining > 0) {
          remaining--;
          info.append(' · nova consulta em 75 s');
          next = window.setTimeout(refresh, 75000);
        } else info.append(' · limite de consultas atingido');
      }
    } catch (error) {
      if (current !== controller) return;
      discard();
      const http = error instanceof Error && /^HTTP [45]\d\d$/u.test(error.message) ? ' · ' + error.message : '';
      info.textContent = controller.signal.aborted ? 'Tempo esgotado.' : 'Consulta indisponível ou resposta inválida' + http;
    } finally {
      clearTimeout(timer);
      if (current === controller) {
        current = undefined;
        list.removeAttribute('aria-busy');
        button.textContent = next === undefined ? 'Atualizar consulta' : 'Parar acompanhamento';
      }
    }
  }
}

if (typeof document !== 'undefined' && document.querySelector('#read')) mount();
