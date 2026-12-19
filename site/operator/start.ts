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

async function progress(id: number) {
  if (refresh.disabled) return;
  refresh.disabled = true;
  status.textContent = 'Consultando a matriz…';
  try {
    const result = await matrix(AbortSignal.timeout(15000), String(id), '1', revision);
    if (result.event !== 'workflow_dispatch') throw Error('EVENT');
    list.replaceChildren();
    for (const { name, job } of result.rows) {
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
    const outcome = result.status === 'success' && result.passed !== result.rows.length
      ? 'sucesso global não confirmado' : result.status;
    status.textContent = outcome + ' · ' + result.passed + ' de ' + result.rows.length +
      ' perfis aprovados · ' + new Date().toISOString();
  } catch {
    list.replaceChildren();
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
      const response = await fetch('/start', {
        method: 'POST', headers: { 'X-DSLens-Session': key }, credentials: 'omit',
        mode: 'same-origin', cache: 'no-store', redirect: 'error', signal: AbortSignal.timeout(75000),
      });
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
      document.querySelector('section')!.hidden = false;
      refresh.addEventListener('click', () => void progress(id));
      await progress(id);
    } catch {
      message.textContent = uncertain;
    }
  }, { once: true });
}
