/* Origem: https://github.com/Lexenora/DSLens | Autor: JeanCarloEM | MPL-2.0 https://mozilla.org/MPL/2.0/ */
const groups = [
  ['Test local profile', 'cargo test --locked --manifest-path src/rust/Cargo.toml', 6],
  ['Test HTTP on loopback', 'cargo test --locked --features http --manifest-path src/rust/Cargo.toml', 6],
  ['Test static process adapter', 'cargo test --locked --manifest-path src/rust/bindings/process/Cargo.toml', 1],
];
const summary = /^test result: (ok|FAILED)\. (\d{1,3}) passed; (\d{1,3}) failed; 0 ignored; 0 measured; 0 filtered out; finished in \d{1,5}\.\d{2}s$/u;
const name = /^test ([a-zA-Z_]\w*(?:::[a-zA-Z_]\w*)*) \.\.\. (ok|FAILED)$/u;

function check(valid) {
  if (!valid) throw Error('CARGO_LOG');
}

/** Ler somente nomes e desfechos do libtest nos três comandos do workflow. Descartar diagnósticos livres. */
export function cargoReport(stdout, steps) {
  check(typeof stdout === 'string' && stdout.length <= 262144);
  const lines = stdout.split(/\r?\n/u).map(line =>
    /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{7}Z /u.test(line) ? line.slice(29) : '');
  const records = [];
  let previous = -1;
  let previousStep = -1;
  for (const [index, [profile, command, suites]] of groups.entries()) {
    const matches = steps.filter(step => step?.name === profile);
    check(matches.length === 1 && matches[0].status === 'completed');
    const position = steps.indexOf(matches[0]);
    check(position > previousStep);
    const outcome = matches[0].conclusion;
    // Uma integração pode falhar depois do segundo comando e impedir o adaptador.
    if (outcome === 'skipped') {
      check(index === groups.length - 1 && records.length > 0 &&
        steps.slice(previousStep + 1, position)
          .some(step => step?.status === 'completed' && ['failure', 'cancelled', 'timed_out'].includes(step.conclusion)));
      check(!lines.includes('##[group]Run ' + command));
      break;
    }
    const interrupted = outcome === 'cancelled' || outcome === 'timed_out';
    check(interrupted || outcome === 'success' || outcome === 'failure');
    const marker = '##[group]Run ' + command;
    const first = lines.indexOf(marker);
    check((first > previous || (interrupted && first < 0)) && first === lines.lastIndexOf(marker));
    previous = first;
    previousStep = position;
    const seen = new Set();
    let suite = 0;
    let expected;
    let passed = 0;
    let failed = 0;
    let confirmed = records.length;
    for (const line of first < 0 ? [] : lines.slice(first + 1)) {
      if (interrupted && line.startsWith('##[error]')) break;
      if (line.startsWith('##[group]Run ')) break;
      if (line.startsWith('running ')) {
        const count = /^running (\d{1,3}) tests?$/u.exec(line);
        check(count && expected === undefined && !failed && ++suite <= suites);
        expected = Number(count[1]);
        passed = 0;
      } else if (line.startsWith('test result:')) {
        const result = summary.exec(line);
        check(result && expected === passed + failed && Number(result[2]) === passed &&
          Number(result[3]) === failed && (result[1] === 'ok') === !failed);
        expected = undefined;
        confirmed = records.length;
      } else if (line.startsWith('test ')) {
        const test = name.exec(line);
        check(test && expected !== undefined && passed + failed < expected &&
          test[1].length <= 160 && !seen.has(test[1]) && records.length < 512);
        seen.add(test[1]);
        if (test[2] === 'ok') passed++;
        else failed++;
        records.push({ profile, name: test[1], result: test[2] === 'ok' ? 'PASS' : 'FAIL' });
      }
    }
    if (!interrupted) check(expected === undefined && seen.size > 0 && (outcome === 'failure') === Boolean(failed));
    if (interrupted || failed) {
      for (const [title, invocation] of groups.slice(index + 1)) {
        const later = steps.filter(step => step?.name === title);
        check(!later.length || (later.length === 1 && steps.indexOf(later[0]) > position &&
          later[0].status === 'completed' && later[0].conclusion === 'skipped'));
        check(!lines.includes('##[group]Run ' + invocation));
      }
      if (interrupted) {
        // Só os blocos que fecharam com totais coerentes contam como casos verificados.
        const cargoInterruption = { profile, result: labels.get(outcome) };
        return confirmed ? { cargo: records.slice(0, confirmed), cargoInterruption } : { cargoInterruption };
      }
      break;
    }
    check(suite === suites);
  }
  return { cargo: records };
}

/** O leitor que só retorna casos não pode omitir uma interrupção. */
export function cargoCases(stdout, steps) {
  const report = cargoReport(stdout, steps);
  check(!report.cargoInterruption);
  return report.cargo;
}

const integrations = [
  ['Verify native artifacts', 'CLI e biblioteca'],
  ['Test Python consumer', 'Python'],
  ['Test Node consumer', 'Node'],
  ['Compile and exercise C and C++ consumers', 'C e C++'],
  ['Test C and C++ process consumers', 'Processo em C e C++'],
  ['Verify staged native distribution', 'Distribuição instalada'],
];
const labels = new Map([
  ['success', 'PASS'], ['failure', 'FAIL'], ['cancelled', 'CANCEL'], ['timed_out', 'TIMEOUT'], ['skipped', 'SKIP'],
]);

function timestamp(value) {
  check(typeof value === 'string' && /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ$/u.test(value));
  const time = Date.parse(value);
  check(Number.isFinite(time) && new Date(time).toISOString() === value.slice(0, -1) + '.000Z');
  return time;
}

/** O GitHub informa a duração da etapa de integração, não a de cada teste do libtest. */
export function integrationCases(steps) {
  let previous = -1;
  return integrations.map(([name, title]) => {
    const matches = steps.filter(step => step?.name === name);
    check(matches.length === 1 && matches[0].status === 'completed');
    const [step] = matches;
    const position = steps.indexOf(step);
    const result = labels.get(step.conclusion);
    check(position > previous && result);
    previous = position;
    if (result === 'SKIP') return { title, result };
    const duration = timestamp(step.completed_at) - timestamp(step.started_at);
    check(duration >= 0 && duration <= 3600000);
    return { title, result, duration };
  });
}
