/* Origem: https://github.com/Lexenora/DSLens | Autor: JeanCarloEM | MPL-2.0 https://mozilla.org/MPL/2.0/ */
import { matrix } from '../src/assets/ci.js';

const key = location.hash.slice(1);
history.replaceState(null, '', '/');
const revision = document.querySelector('#revision')!.textContent!;
const start = document.querySelector<HTMLButtonElement>('#start')!;
const message = document.querySelector('#message')!;
const attempt = document.querySelector<HTMLAnchorElement>('#attempt')!;
const refresh = document.querySelector<HTMLButtonElement>('#refresh')!;
const status = document.querySelector('#status')!;
const list = document.querySelector('ol')!;
const runs = 'https://github.com/Lexenora/DSLens/actions/runs/';
const uncertain = 'Disparo não confirmado. Confira o histórico no GitHub antes de tentar novamente.';
const explanations = new Map([
  ['TESTS_BUSY', 'Já há uma execução manual ativa. Acompanhe o histórico no GitHub.'],
  ['TESTS_QUEUE', 'Não foi possível conferir a fila. Nenhum disparo enviado.'],
  ['TESTS_REF', 'Não foi possível conferir dev. Nenhum disparo enviado.'],
  ['TESTS_CHANGED', 'A revisão de dev mudou. Confira a nova revisão em outra sessão.'],
]);

type Report = {
  id: number; name: string; execution?: string; exit?: number;
  interruption?: 'CANCEL' | 'TIMEOUT'; recordedExit?: number;
  installation?: { result: 'PASS'; version: string; files: number; comparison: 'IDENTICAL' | 'DIFFERENT' | 'INCOMPLETE' } |
    { result: 'FAIL' | 'TIMEOUT' | 'CANCEL' | 'SKIP' | 'INCOMPLETE' };
  distribution?: {
    version: string; target: string; files: number; processes: number; calls: number;
    c11: number; cpp17: number; pythonPosts: number; pythonTimeouts: number;
    nodePosts: number; nodeTimeouts: number; processPosts: number; examples: number;
  };
  integrations?: {
    title: string; result: string; duration?: number;
    phases?: { title: string; result: string; duration?: number }[];
  }[];
  nativeInterruption?: 'CANCEL' | 'TIMEOUT';
  cargoInterruption?: { profile: string; result: 'CANCEL' | 'TIMEOUT' };
  cargo?: { profile: string; name: string; result: 'PASS' | 'FAIL' }[];
  stages?: { name: string; profile: string; result?: string; exit?: number; duration?: number; cause?: string }[];
};
const outcomes = {
  FAIL: 'falhou', TIMEOUT: 'tempo esgotado', CANCEL: 'cancelada', SKIP: 'não executada',
  INCOMPLETE: 'sem confirmação',
};
const cases = document.querySelector<HTMLButtonElement>('#cases')!;
const results = document.querySelector('#results')!;
const report = document.querySelector('#report')!;
const panel = document.querySelector<HTMLElement>('section section')!;
const earlier = document.querySelector('#earlier')!;
const limit = 3;
let remaining = limit;
let latest = '';

function clearReports() {
  results.replaceChildren();
  earlier.replaceChildren();
  latest = '';
}

// Manter cada leitura separada. Não preencher lacunas do registro atual com dados antigos.
function archiveReport() {
  if (!results.childElementCount) return;
  const details = document.createElement('details');
  const title = document.createElement('summary');
  title.textContent = 'Consulta anterior · ' + latest;
  details.append(title, ...Array.from(results.children));
  earlier.prepend(details);
  latest = '';
}

const native = new Map<string, number>();
const expected = new Map<string, number>();

function post(route: '/cases' | '/start') {
  return fetch(route, {
    method: 'POST', headers: { 'X-DSLens-Session': key }, credentials: 'omit',
    mode: 'same-origin', cache: 'no-store', redirect: 'error', signal: AbortSignal.timeout(75000),
  });
}

cases.addEventListener('click', async () => {
  if (!remaining || refresh.disabled || cases.disabled || expected.size !== 4) return;
  archiveReport();
  remaining--;
  refresh.disabled = cases.disabled = true;
  report.textContent = 'Conferindo os registros da primeira tentativa…';
  try {
    const reply = await post('/cases');
    if (!reply.ok) throw Error('CASES');
    const records: Report[] = await reply.json();
    if (!Array.isArray(records) || records.length < 4 || records.length > 10) throw Error('CASES');
    const fragment = document.createDocumentFragment();
    const pending = new Map([...expected, ...native]);
    let available = 0;
    for (const item of records) {
      if (!pending.has(item.name) || pending.get(item.name) !== item.id) {
        // Uma troca de identidade invalida também as leituras já arquivadas.
        clearReports();
        throw Error('CASES');
      }
      pending.delete(item.name);
      const details = document.createElement('details');
      const title = document.createElement('summary');
      if (native.has(item.name)) {
        if (item.stages || item.installation) throw Error('CARGO');
        const { cargo, cargoInterruption, integrations } = item;
        const lines: string[] = [];
        let label = 'registro Cargo indisponível';
        if (cargo) {
          if (!cargo.length) throw Error('CARGO');
          const failures = cargo.filter(test => test.result === 'FAIL').length;
          const partial = !cargoInterruption && (new Set(cargo.map(test => test.profile)).size < 3 || failures > 0);
          label = cargo.length + ' casos Cargo · falhas ' + failures + (partial ? ' · execução interrompida' : '');
          lines.push(...cargo.map(test => test.result + ' · ' + test.profile + ' · ' + test.name));
        }
        if (cargoInterruption) {
          const { profile, result } = cargoInterruption;
          const state = result === 'CANCEL' ? 'etapa cancelada' : 'tempo esgotado';
          if (!cargo) label = 'Nenhum caso Cargo confirmado';
          label += ' · ' + profile + ' · ' + state;
          lines.push(result + ' · ' + profile);
        }
        if (integrations) {
          if (integrations.length !== 6) throw Error('INTEGRATIONS');
          const failed = integrations.filter(step => ['FAIL', 'TIMEOUT', 'CANCEL'].includes(step.result));
          if (failed.length) label += ' · falha ou interrupção em ' + failed.map(step => step.title).join(', ');
          if (item.nativeInterruption)
            label += item.nativeInterruption === 'CANCEL' ? ' · perfil cancelado' : ' · tempo do perfil esgotado';
          lines.push('Integrações', ...integrations.map(step =>
            (step.result === 'INCOMPLETE' ? 'Sem desfecho' : step.result === 'PENDING' ? 'Sem início confirmado' : step.result) +
            ' · ' + step.title +
            (step.duration === undefined ? '' : ' · ' + step.duration / 1000 + ' s')));
          const phases = integrations[4]?.phases;
          if (phases) {
            lines.push('Operações do adaptador', ...phases.map(phase =>
              (phase.result === 'INCOMPLETE' ? 'Sem desfecho' : phase.result) + ' · ' + phase.title +
              (phase.duration === undefined ? '' : ' · ' + phase.duration + ' ms')));
          }
        } else {
          lines.push('Integrações indisponíveis.');
        }
        if (item.distribution) {
          const d = item.distribution;
          if (!integrations?.every(step => step.result === 'PASS') || cargoInterruption) throw Error('DISTRIBUTION');
          label += ' · Instalação Rust v' + d.version + ' · ' + d.files + ' arquivos';
          lines.push('Distribuição instalada · ' + d.target + ' · ABI 1',
            'CLI · ' + d.processes + ' processos · Biblioteca · ' + d.calls + ' chamadas',
            'C11 · ' + d.c11 + ' ciclos · C++17 · ' + d.cpp17 + ' ciclos',
            'Python · ' + d.pythonPosts + ' POST · ' + d.pythonTimeouts + ' testes de timeout',
            'Node · ' + d.nodePosts + ' POST · ' + d.nodeTimeouts + ' testes de timeout',
            'Adaptador · ' + d.processPosts + ' POST · Guia · ' + d.examples + ' exemplos');
        } else if (integrations?.[5]?.result === 'PASS') {
          label += ' · Relatório de instalação indisponível';
        }
        if (cargo || integrations) available++;
        title.textContent = item.name + ' · ' + label;
        const body = document.createElement('pre');
        body.textContent = lines.join('\n');
        details.append(title, body);
        fragment.append(details);
        continue;
      }
      if (item.nativeInterruption || item.distribution || item.cargo || item.cargoInterruption || item.integrations) throw Error('CASES');
      const installed = item.installation;
      let tests = item.stages ? 'npm test · saída ' + item.exit : 'registro indisponível';
      if (item.interruption) {
        const state = item.interruption === 'CANCEL' ? 'etapa cancelada' : 'tempo esgotado';
        const log = item.recordedExit === undefined ? 'registro parcial sem RESULT' : 'saída registrada ' + item.recordedExit;
        tests = 'npm test · ' + state + ' · ' + (item.stages ? log : 'registro indisponível');
      }
      const label = installed?.result === 'PASS'
        ? 'aprovada · v' + installed.version + ' · ' + installed.files + ' arquivos · Node, navegador e worker'
        : installed ? outcomes[installed.result] : 'indisponível';
      title.textContent = item.name + ' · ' + tests + ' · Instalação do pacote · ' + label;
      details.append(title);
      if (item.stages) {
        available++;
        const body = document.createElement('pre');
        body.textContent = 'Execução ' + item.execution + '\n' + item.stages.map(stage =>
          !stage.result ? 'Sem desfecho · ' + stage.name + ' · ' + stage.profile :
          stage.result + ' · ' + stage.name + ' · ' + stage.profile + ' · ' + stage.duration +
          ' ms · saída ' + stage.exit + (stage.exit ? ' · ' + stage.cause : '')).join('\n');
        details.append(body);
      }
      fragment.append(details);
    }
    if ([...expected.keys()].some(name => pending.has(name))) throw Error('CASES');
    const verified = records.flatMap(({ installation }) =>
      installation?.result === 'PASS' ? [installation.comparison] : []);
    const comparison = verified.length >= 2 && verified.every(value => value === 'DIFFERENT')
      ? 'Pacotes divergentes entre os perfis Node.'
      : verified.length === expected.size && verified.every(value => value === 'IDENTICAL')
        ? 'Pacote idêntico nos quatro perfis Node.'
        : 'Comparação do pacote incompleta.';
    results.replaceChildren(fragment);
    latest = (limit - remaining) + ' de ' + limit + ' · ' + new Date().toISOString() + ' · ' + comparison;
    report.textContent = 'Consulta ' + latest + ' Registros disponíveis em ' + available + ' de ' +
      records.length + ' perfis consultados.';
  } catch {
    results.replaceChildren();
    report.textContent = 'Registros indisponíveis ou divergentes. Consulte os perfis no GitHub.';
  } finally {
    refresh.disabled = false;
    cases.disabled = !remaining;
    report.append(' Consultas restantes · ' + remaining);
  }
});

async function progress(id: number) {
  if (refresh.disabled) return;
  refresh.disabled = true;
  const previous = new Map([...expected, ...native]);
  native.clear();
  expected.clear();
  panel.hidden = true;
  status.textContent = 'Consultando a matriz…';
  try {
    const result = await matrix(AbortSignal.timeout(15000), String(id), '1', revision);
    if (result.event !== 'workflow_dispatch') throw Error('EVENT');
    list.replaceChildren();
    for (const { name, job } of result.rows) {
      if (name.startsWith('Rust / ') && job) native.set(name, job.id);
      if (name.startsWith('Node ') && job && ['success', 'failure', 'cancelled', 'timed_out', 'skipped'].includes(job.status))
        expected.set(name, job.id);
      const row = document.createElement('li');
      row.textContent = name + ' · ' + (job?.status ?? 'sem dados');
      if (job) {
        const details = document.createElement('details');
        const title = document.createElement('summary');
        title.textContent = 'Etapas e registro';
        const steps = document.createElement('pre');
        steps.textContent = job.steps.join('\n') || 'Etapas ainda indisponíveis.';
        const logs = document.createElement('a');
        logs.href = runs + id + '/job/' + job.id;
        logs.target = '_blank';
        logs.rel = 'noopener noreferrer';
        logs.textContent = 'Ver saída no GitHub (nova aba)';
        details.append(title, steps, logs);
        row.append(details);
      }
      list.append(row);
    }
    panel.hidden = expected.size !== 4;
    if (results.childElementCount || earlier.childElementCount) {
      const current = new Map([...expected, ...native]);
      if (panel.hidden || [...previous].some(([name, key]) => current.get(name) !== key)) {
        clearReports();
        report.textContent = 'Consultas restantes · ' + remaining;
      } else {
        report.textContent = (latest ? latest + ' · ' : '') + 'Registros da consulta anterior. Consultas restantes · ' + remaining;
      }
    }
    const outcome = result.status === 'success' && result.passed !== result.rows.length
      ? 'sucesso global não confirmado' : result.status;
    status.textContent = outcome + ' · ' + result.passed + ' de ' + result.rows.length +
      ' perfis aprovados · ' + new Date().toISOString();
  } catch {
    list.replaceChildren();
    report.replaceChildren();
    clearReports();
    status.textContent = 'Consulta indisponível ou dados divergentes. Confira a tentativa no GitHub.';
  } finally {
    refresh.disabled = false;
  }
}

if (/^[a-f0-9]{64}$/u.test(key) && /^[a-f0-9]{40}$/u.test(revision)) {
  message.textContent = 'Aguardando sua confirmação.';
  start.disabled = false;
  start.addEventListener('click', async () => {
    start.disabled = true;
    message.textContent = 'Conferindo fila e revisão antes do disparo…';
    try {
      const response = await post('/start');
      if (response.status === 410) {
        message.textContent = 'Sessão usada ou expirada. Confira o histórico no GitHub.';
        return;
      }
      const { id, verified, code } = await response.json();
      if (!response.ok || !Number.isSafeInteger(id) || id < 1) {
        message.textContent = explanations.get(code) ?? uncertain;
        return;
      }
      attempt.href = runs + id + '/attempts/1';
      attempt.textContent = 'Execução ' + id + ' · tentativa 1 no GitHub (nova aba)';
      attempt.hidden = false;
      if (verified !== true) {
        message.textContent = 'Recibo recebido. A revisão da tentativa não foi confirmada. Confira o registro antes de repetir.';
        return;
      }
      message.textContent = 'Disparo confirmado para a revisão acima.';
      const panelLink = document.querySelector<HTMLAnchorElement>('#public')!;
      panelLink.href = 'https://dslens.jcem.pro/ci.html?run=' + id + '&attempt=1&revision=' + revision;
      panelLink.hidden = false;
      document.querySelector('section')!.hidden = false;
      refresh.addEventListener('click', () => void progress(id));
      await progress(id);
    } catch {
      message.textContent = uncertain;
    }
  }, { once: true });
}
