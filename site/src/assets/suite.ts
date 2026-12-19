/* Origem: https://github.com/Lexenora/DSLens | Autor: JeanCarloEM | MPL-2.0 https://mozilla.org/MPL/2.0/ */
type Stage = {
  name: string;
  profile: string;
  result?: string;
  duration?: number;
  exit?: number;
  cause?: string;
};

const header = /^RUN schema=1 id=([\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}) startedAt=(\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z) revision=(unknown|[\da-f]{40}(?:[\da-f]{24})?) tree=(unknown|clean|dirty) browser=(off|frameworks|chromium) api=(offline|public|public-rust)$/u;
const start = /^START ([-a-z0-9:]{1,100}) profile=(node|typescript|chromium|powershell|python)$/u;
const end = /^(PASS|FAIL) ([-a-z0-9:]{1,100}) durationMs=(0|[1-9]\d{0,10}) profile=([a-z]+) exitCode=(0|[1-9]\d{0,2}) cause=([A-Za-z0-9_/]{1,100})$/u;
const causes = new Set([
  'SYNTAX', 'TYPE', 'CHECK_FAILED', 'MISSING_COMMAND', 'OUTPUT_LIMIT', 'TIMEOUT', 'SPAWN',
  'SIGNAL', 'CHILD_EXIT', 'CHILD_FAILED', 'ENOENT', 'EACCES', 'EPERM', 'ERR_MODULE_NOT_FOUND',
  'ERR_ASSERTION', 'MODULE_NOT_FOUND', 'SyntaxError', 'TypeError', 'ReferenceError',
]);
const terminal = /^RESULT status=(passed|failed) stages=(0|[1-9]\d{0,2}) environment=(ci|local) exitCode=(0|[1-9]\d{0,2})$/u;

function invalid(): never {
  throw Error('SUITE_LOG');
}

/** O log bruto do Actions acrescenta uma data UTC por linha. Não remover prefixos arbitrários. */
function withoutTime(line: string) {
  const prefix = /^(\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3})\d{4}Z /u.exec(line) ?? invalid();
  const utc = prefix[1] + 'Z';
  if (!Number.isFinite(Date.parse(utc)) || new Date(utc).toISOString() !== utc) invalid();
  return line.slice(prefix[0].length);
}

/** Interpretar apenas um bloco do executor. O arquivo fornecido não atesta a origem da execução. */
export function readRun(text: string) {
  if (text.length > 65536) invalid();
  const raw = text.replace(/\r?\n$/u, '').split(/\r?\n/u);
  const lines = raw[0]?.startsWith('RUN ') ? raw : raw.map(withoutTime);
  const match = header.exec(lines.shift() ?? '') ?? invalid();
  const [, id, date, revision, tree, browser, api] = match;
  if (!date || !Number.isFinite(Date.parse(date)) || new Date(date).toISOString() !== date ||
    (revision === 'unknown') !== (tree === 'unknown')) invalid();
  const stages = new Map<string, Stage>();
  const stack: Stage[] = [];
  let passed = 0;
  let failure = 0;
  let result: { exit: number; environment: string } | undefined;
  for (const line of lines) {
    if (result) invalid();
    const opening = start.exec(line);
    if (opening) {
      const name = opening[1]!;
      const profile = opening[2]!;
      if (failure || stages.has(name) || stages.size >= 256 ||
        (profile === 'chromium' && browser === 'off') ||
        (name === 'e2e-real-api-opt-in' && api === 'offline')) invalid();
      const expected = name.startsWith('powershell-') ? 'powershell' : name.startsWith('python-') ? 'python'
        : name.startsWith('browser-http-') ? 'chromium' : name === 'typecheck' ? 'typescript' : 'node';
      if (profile !== expected) invalid();
      const stage = { name, profile };
      stages.set(name, stage);
      stack.push(stage);
      continue;
    }
    const close = end.exec(line);
    if (close) {
      const stage = stack.pop() ?? invalid();
      const exit = Number(close[5]);
      const cause = close[6]!;
      if (stage.name !== close[2] || stage.profile !== close[4] || exit > 255 ||
        (exit === 0) !== (close[1] === 'PASS') || (exit === 0) !== (cause === 'none') ||
        (failure !== 0 && (exit !== failure || cause !== 'CHILD_FAILED'))) invalid();
      if (exit && !causes.has(cause) &&
        !(stage.name === 'client-size-budget' && /^BUDGET_\d+_OF_\d+$/u.test(cause)) &&
        !(stage.name === 'e2e-real-api-opt-in' &&
          /^(?:(?:javascript|library|cli)\/(?:GET|HEAD)\/(?:source\/(?:[1-5]\d\d|transport)|protocol|timeout|environment|transport|result|resolution)|rust\/environment\/(?:artifact|target))$/u.test(cause))) invalid();
      if (!failure && cause === 'CHILD_FAILED') invalid();
      if (exit) failure = exit;
      else passed++;
      stage.result = close[1]!;
      stage.duration = Number(close[3]);
      stage.exit = exit;
      stage.cause = cause;
      continue;
    }
    const finish = terminal.exec(line) ?? invalid();
    const exit = Number(finish[4]);
    if (stack.length || passed !== Number(finish[2]) || exit > 255 ||
      (exit === 0) !== (finish[1] === 'passed') || (!exit && !passed) ||
      (failure ? exit !== failure : exit > 1)) invalid();
    result = { exit, environment: finish[3]! };
  }
  return { id, date, revision, tree, browser, api, stages, passed, result };
}

/** Uma revisão na URL é referência de comparação, sem autenticar o texto colado. */
export function compareRevision(search: string, run: ReturnType<typeof readRun>) {
  if (!search) return '';
  const expected = /^\?revision=([a-f0-9]{40})$/u.exec(search)?.[1];
  if (!expected) return 'Referência inválida. Comparação indisponível.';
  if (run.revision === 'unknown') return 'Revisão do registro desconhecida.';
  if (run.revision !== expected) return 'Revisão divergente. Esperada ' + expected;
  if (run.tree !== 'clean') return 'Mesmo SHA, mas o registro indica alterações locais.';
  return 'Mesmo SHA e árvore limpa segundo o registro. Origem e tentativa não verificadas.';
}

function mount() {
  const field = document.querySelector<HTMLTextAreaElement>('#log')!;
  const message = document.querySelector('#message')!;
  const list = document.querySelector('ol')!;
  const context = document.querySelector('#context')!;
  const clear = () => {
    list.replaceChildren();
    context.replaceChildren();
    message.textContent = 'Aguardando registro.';
  };
  field.addEventListener('input', clear);
  window.addEventListener('pagehide', () => { field.value = ''; clear(); });
  document.querySelector('#clear')!.addEventListener('click', () => {
    field.value = '';
    clear();
    field.focus();
  });
  document.querySelector('#read')!.addEventListener('click', () => {
    clear();
    let run;
    try {
      run = readRun(field.value);
    } catch {
      message.textContent = 'Registro inválido. Confira a ordem das linhas, a versão e o tamanho.';
      return;
    }
    const { result, passed } = run;
    message.textContent = (result ? (result.exit ? 'Falha registrada' : 'Saída zero registrada') +
      ' · ' + result.environment + ' · saída ' + result.exit : 'Registro incompleto, sem RESULT') +
      ' · etapas aprovadas ' + passed + ' de ' + run.stages.size;
    const comparison = compareRevision(window.location.search, run);
    if (comparison) message.append(' · ' + comparison);
    context.textContent = [
      'Execução ' + run.id, 'Início ' + run.date, 'Revisão ' + run.revision,
      'Árvore ' + run.tree, 'Navegador ' + run.browser, 'API ' + run.api,
    ].join('\n');
    for (const stage of run.stages.values()) {
      const row = document.createElement('li');
      const label = document.createElement('strong');
      label.textContent = stage.result ?? 'Sem desfecho';
      row.append(label, ' · ' + stage.name + ' · ' + stage.profile);
      if (stage.result) row.append(' · ' + stage.duration + ' ms · saída ' + stage.exit);
      if (stage.exit) row.append(' · ' + stage.cause);
      list.append(row);
    }
  });
}

if (typeof document !== 'undefined') mount();
