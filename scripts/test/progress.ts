/* Origem: https://github.com/Lexenora/DSLens | JeanCarloEM (https://jeancarloem.com)
 * Uso, cópia e distribuição sob MPL-2.0 https://mozilla.org/MPL/2.0/ | RCF §14.1 */
type Child = {
  status: number | null;
  signal?: string | null;
  stderr?: string | null;
  error?: { code?: string };
};
type Options = {
  ci?: string;
  color: boolean;
  write: (line: string, failure: boolean) => void;
  execute: (command: string, args: string[]) => Child;
};

type Run = {
  id: string;
  startedAt: Date;
  git: string | null;
  browser: boolean;
  frameworks: boolean;
  real: boolean;
  rust: boolean;
};

/** Correlacionar a execução sem registrar branch, nomes de arquivos, ambiente ou saídas brutas. */
export function describeRun(run: Run) {
  if (!/^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/u.test(run.id))
    throw Error('Invalid run');
  const rows = (run.git ?? '').split(/\r?\n/u);
  const head = /^# branch\.oid ([\da-f]{40}(?:[\da-f]{24})?)$/u.exec(rows[0]);
  const valid = head && /^# branch\.head .+/u.test(rows[1] ?? '') &&
    !rows.slice(2).some(line => /^# branch\.(?:oid|head) /u.test(line));
  const changes = rows.some(line => line && !line.startsWith('# '));
  const tree = valid ? (changes ? 'dirty' : 'clean') : 'unknown';
  const browser = !run.browser ? 'off' : run.frameworks ? 'frameworks' : 'chromium';
  const api = !run.real ? 'offline' : run.rust ? 'public-rust' : 'public';
  return [
    'RUN schema=1',
    'id=' + run.id,
    'startedAt=' + run.startedAt.toISOString(),
    'revision=' + (valid ? head[1] : 'unknown'),
    'tree=' + tree,
    'browser=' + browser,
    'api=' + api,
  ].join(' ');
}

/** Identifica o ambiente exercitado, inclusive nos testes dirigidos por Node. */
function profile(name: string) {
  if (name.startsWith('powershell-')) return 'powershell';
  if (name.startsWith('python-')) return 'python';
  if (name.startsWith('browser-http-')) return 'chromium';
  if (name === 'typecheck') return 'typescript';
  return 'node';
}

/** Nunca repassar o corpo da resposta, stderr, caminhos ou valores de asserções ao log. */
function failure(name: string, error: unknown) {
  if (error instanceof Error) {
    const message = Object.getOwnPropertyDescriptor(
      error,
      'message',
    )?.value;
    const code = Object.getOwnPropertyDescriptor(
      error,
      'code',
    )?.value;
    if (typeof message !== 'string') return 'CHECK_FAILED';
    if (
      name === 'e2e-real-api-opt-in' &&
      /^(?:(?:javascript|library|cli)\/(?:GET|HEAD)\/(?:source\/(?:[1-5]\d\d|transport)|protocol|timeout|environment|transport|result|resolution)|rust\/environment\/(?:artifact|target))$/.test(
        message,
      )
    )
      return message;
    const budget =
      /^browser\.min\.js excedeu orçamento: (\d+) > (\d+)$/.exec(
        message,
      );
    if (name === 'client-size-budget' && budget)
      return 'BUDGET_' + budget[1] + '_OF_' + budget[2];
    if (error instanceof SyntaxError) return 'SYNTAX';
    if (error instanceof TypeError) return 'TYPE';
    if (
      typeof code === 'string' &&
      [
        'ENOENT',
        'EACCES',
        'EPERM',
        'ERR_MODULE_NOT_FOUND',
        'ERR_ASSERTION',
      ].includes(code)
    )
      return code;
  }
  return 'CHECK_FAILED';
}

/** A saída acompanha a execução. Uma falha interna preserva o código do primeiro erro. */
export function progress({ ci, color, write, execute }: Options) {
  const remote = !/^(?:false|0|no|off)?$/i.test(ci?.trim() ?? '');
  let passed = 0;
  let code = 0;
  let finished = false;
  const style = (text: string, tone: number) =>
    color && !remote ? '\x1b[' + tone + 'm' + text + '\x1b[0m' : text;
  function begin(name: string) {
    if (finished || code || !/^[-a-z0-9:]+$/.test(name))
      throw Error('Invalid stage');
    const start = performance.now();
    const fields = ' profile=' + profile(name);
    write('START ' + name + fields, false);
    return (status: number, cause: string) => {
      const duration = Math.round(performance.now() - start);
      if (status) code ||= status;
      else passed++;
      const label = status ? style('FAIL', 31) : style('PASS', 32);
      write(
        label +
          ' ' +
          name +
          ' durationMs=' +
          duration +
          fields +
          ' exitCode=' +
          status +
          ' cause=' +
          cause,
        Boolean(status),
      );
    };
  }

  /** Executa o comando fixado na suíte e preserva seu código de falha. */
  function run(name: string, command: string, args: string[]) {
    const end = begin(name);
    let result: Child;
    try {
      result = execute(command, args);
    } catch (error) {
      end(1, 'SPAWN');
      throw error;
    }
    if (result.error || result.signal || result.status !== 0) {
      const errno = result.error?.code;
      const detail = result.stderr?.match(
        /\b(ERR_ASSERTION|ERR_MODULE_NOT_FOUND|MODULE_NOT_FOUND|ENOENT|EACCES|SyntaxError|TypeError|ReferenceError)\b/,
      )?.[1];
      const cause =
        errno === 'ENOENT' ? 'MISSING_COMMAND'
        : errno === 'ENOBUFS' ? 'OUTPUT_LIMIT'
        : errno === 'ETIMEDOUT' ? 'TIMEOUT'
        : result.error ? 'SPAWN'
        : result.signal ? 'SIGNAL'
        : (detail ?? 'CHILD_EXIT');
      const status = result.status;
      end(
        (
          status &&
            Number.isInteger(status) &&
            status > 0 &&
            status <= 255
        ) ?
          status
        : result.signal === 'SIGINT' ? 130
        : 1,
        cause,
      );
      throw Error('Subprocess failed');
    }
    end(0, 'none');
  }

  /** Delimita também verificações assíncronas que contêm subprocessos. */
  async function stage(name: string, task: () => Promise<void>) {
    const end = begin(name);
    try {
      await task();
      if (code) throw Error('Nested failure');
    } catch (error) {
      end(code || 1, code ? 'CHILD_FAILED' : failure(name, error));
      throw error;
    }
    end(0, 'none');
  }

  /** Emite um único resultado terminal e falha se o fluxo não tiver executado testes. */
  function finish(failed = false) {
    if (!finished) {
      finished = true;
      if (failed || !passed) code ||= 1;
      write(
        'RESULT status=' +
          (code ? 'failed' : 'passed') +
          ' stages=' +
          passed +
          ' environment=' +
          (remote ? 'ci' : 'local') +
          ' exitCode=' +
          code,
        Boolean(code),
      );
    }
    return code;
  }
  return { run, stage, finish };
}
