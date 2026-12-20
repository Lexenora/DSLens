/* Origem: https://github.com/Lexenora/DSLens | Autor: JeanCarloEM | MPL-2.0 https://mozilla.org/MPL/2.0/ */
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { mkdtemp, realpath, rm } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { promisify } from 'node:util';
import { startOperator } from '../../scripts/test/operator.mjs';

async function exercise(scenario, adapter, missing) {
  const failure = adapter ? 'TIMEOUT · Processo em C e C++ · 3 s' : 'FAIL · C e C++ · 3 s';
  const find = selector => document.querySelector(selector);
  const check = (ok, name) => { if (!ok) throw Error(name); };
  const wait = async predicate => {
    for (let i = 0; i < 250; i++) {
      if (predicate()) return;
      await new Promise(done => setTimeout(done, 20));
    }
    throw Error('timeout');
  };
  const original = window.fetch;
  let count = 0;
  const base = 'https://api.github.com/repos/Lexenora/DSLens/actions/runs/123/attempts/1';
  const revision = 'a'.repeat(40);
  const run = {
    id: 123, run_attempt: 1, repository: { full_name: 'Lexenora/DSLens' }, name: 'Tests',
    path: '.github/workflows/tests.yml', head_branch: 'dev', event: 'workflow_dispatch', head_sha: revision,
    created_at: '2026-12-19T00:00:00Z', status: 'in_progress', conclusion: null,
  };
  window.fetch = async (url, options) => {
    if (url === '/start' || url === '/report' || url === '/cases') return original(url, options);
    check(options.credentials === 'omit' && !options.headers && options.method === 'GET', 'credenciais');
    count++;
    if (url === base + '?exclude_pull_requests=true')
      return Response.json(count <= 3 ? run : { ...run, head_sha: 'b'.repeat(40) });
    check(url === base + '/jobs?per_page=100', 'rota');
    const baseJob = {
      id: 1234, name: 'Rust / ubuntu-latest', run_id: 123, run_attempt: 1, head_sha: revision,
      status: 'completed', conclusion: 'failure',
      steps: [{ name: '<b>Test</b>', number: 1, status: 'completed', conclusion: 'failure' }],
    };
    const names = ['20.19.0', '22'].flatMap(version => ['3.11', '3.14'].map(py => 'Node ' + version + ' / Python ' + py));
    const jobs = names.map((name, i) => ({ ...baseJob, name, id: 1234 + i }));
    jobs.push({ ...baseJob, id: 1238 });
    return Response.json({ total_count: jobs.length, jobs });
  };
  await import('./start.js');
  const start = find('#start');
  const panelLink = find('#public');
  check(panelLink.hidden && !panelLink.hasAttribute('href'), 'sem confirmação');
  check(!location.hash && !start.disabled && count === 0, 'abertura');
  start.click();
  start.click();
  if (scenario === 'unverified') {
    await wait(() => !find('#attempt').hidden);
    check(panelLink.hidden && !panelLink.hasAttribute('href') && !count &&
      find('#message').textContent.includes('não foi confirmada'), 'recibo sem revisão');
    return 'OPERATOR_BROWSER_OK';
  }
  await wait(() => find('li'));
  check(!panelLink.hidden && panelLink.rel.includes('noreferrer') && panelLink.rel.includes('noopener') &&
    panelLink.href === 'https://dslens.jcem.pro/ci.html?run=123&attempt=1&revision=' + revision, 'painel público');
  check(start.disabled && find('#attempt').href.endsWith('/runs/123/attempts/1'), 'tentativa');
  check(find('#status').textContent.includes('in_progress') && count === 2, 'progresso');
  check(find('li pre').textContent === '<b>Test</b> · failure' && !find('li b'), 'falha em texto');
  check(find('li a').href.endsWith('/runs/123/job/1234'), 'registro');
  check(document.documentElement.scrollWidth <= document.documentElement.clientWidth, 'largura');
  check(!find('#cases').closest('section').hidden, 'etapas disponíveis');
  find('#cases').click();
  await wait(() => find('#results pre'));
  check(find('#results pre').textContent.includes('CHILD_EXIT') && find('#results details').textContent.includes('1 ms'), 'saída');
  const titles = [...document.querySelectorAll('#results summary')].map(el => el.textContent);
  check(titles[0].includes('Instalação do pacote · não executada'), 'instalação ignorada');
  check(titles[1].includes('npm test · saída 0 · Instalação do pacote · falhou'), 'falha após teste');
  check(titles[2].includes('v1.2.3 · 183 arquivos · Node, navegador e worker'), 'pacote');
  check(titles[3].includes('Instalação do pacote · sem confirmação'), 'prova incompleta');
  const stopped = find('#results details:nth-child(4)');
  const cancellation = scenario === 'node';
  check(titles[3].includes(cancellation ? 'etapa cancelada · saída registrada 0' :
    'tempo esgotado · registro parcial sem RESULT'), 'interrupção de npm test');
  check(stopped.textContent.includes('PASS · build') && !stopped.textContent.includes('undefined'), 'etapas preservadas');
  check(stopped.textContent.includes('Sem desfecho · portal · node') === !cancellation, 'etapa aberta');
  const partial = 'Comparação do pacote incompleta.';
  check(find('#report').textContent.includes(partial), 'comparação parcial');
  const native = find('#results details:last-child');
  if (!missing) check(native.querySelector('pre').textContent.includes('PASS · Test local profile · tests::case'), 'cargo');
  if (missing) {
    check(native.querySelector('summary').textContent.includes('registro Cargo indisponível · perfil cancelado'), 'perfil');
    check(native.textContent.includes('PASS · C e C++ · 5 s'), 'resultado anterior');
    check(native.textContent.includes('Sem desfecho · Processo em C e C++'), 'operação aberta');
    check(native.textContent.includes('Sem início confirmado · Distribuição instalada'), 'etapa pendente');
    check(!/SKIP|FAIL|TIMEOUT|undefined|Operações do adaptador/u.test(native.textContent), 'sem causa presumida');
  } else if (scenario === 'interrupted') {
    check(native.querySelector('summary').textContent.includes('execução interrompida'), 'interrupção');
    check(native.querySelector('summary').textContent.includes('falha ou interrupção em ' + (adapter ? 'Processo em C e C++' : 'C e C++')), 'falha');
  } else {
    const cancelled = scenario === 'node';
    check(native.querySelector('summary').textContent.includes('Test HTTP on loopback · ' +
      (cancelled ? 'etapa cancelada' : 'tempo esgotado')), 'etapa Cargo interrompida');
    check(native.querySelector('pre').textContent.includes((cancelled ? 'CANCEL' : 'TIMEOUT') +
      ' · Test HTTP on loopback'), 'estado Cargo');
  }
  if (scenario === 'interrupted' && !missing) {
    check(native.textContent.includes(failure), 'duração');
    if (adapter) check(native.textContent.includes('Sem desfecho · Execução C++17'), 'sem desfecho');
  } else check(!native.textContent.includes('Operações do adaptador'), 'sem diagnóstico inventado');
  if (!missing) check(native.querySelector('pre').textContent.includes('SKIP · Distribuição instalada'), 'etapa não executada');
  find('#refresh').click();
  await wait(() => count === 4 && !find('#refresh').disabled);
  check(find('#results details') && find('#report').textContent.includes('consulta anterior. Consultas restantes · 2'), 'atualização');
  check(find('#report').textContent.includes(partial), 'comparação preservada');
  // Alternar entre perda dos registros, igualdade e divergência antes da falha final.
  const previous = find('#results details');
  find('#cases').click();
  find('#cases').click();
  await wait(() => !find('#refresh').disabled);
  check(find('#earlier details details') === previous && !find('#earlier details').open, 'histórico separado');
  check(find('#earlier summary').textContent.includes('Consulta anterior · 1 de 3 · '), 'leitura identificada');
  check(find('#earlier summary').textContent.includes(partial), 'comparação arquivada');
  if (scenario === 'interrupted') {
    check(!find('#results pre') && find('#report').textContent.includes('0 de 4 perfis'), 'sem mistura');
    check(find('#report').textContent.includes(partial), 'sem provas');
  } else {
    const expected = scenario === 'node' ? 'Pacote idêntico nos quatro perfis Node.' : 'Pacotes divergentes entre os perfis Node.';
    check(find('#report').textContent.includes(expected) && !find('#report').textContent.includes(partial), 'comparação atual');
    const detail = find('#results details:last-child');
    check(detail.querySelector('summary').textContent.includes(scenario === 'node'
      ? 'Instalação Rust v1.2.3 · 5 arquivos' : 'Relatório de instalação indisponível'), 'distribuição Rust');
    detail.open = true;
    check(detail.textContent.includes('PASS · Compilação C11 · 820 ms'), 'duração por operação');
    if (scenario === 'node') {
      for (const field of ['x86_64-unknown-linux-gnu', '177 processos', '708 chamadas', 'C11 · 100 ciclos',
        'C++17 · 400 ciclos', 'Python · 6 POST', 'Node · 6 POST', 'Adaptador · 3 POST', 'Guia · 2 exemplos'])
        check(detail.textContent.includes(field), field);
    } else check(!detail.textContent.includes('708 chamadas'), 'sem totais inventados');
    check(document.documentElement.scrollWidth <= document.documentElement.clientWidth, 'comparação estreita');
  }
  check(find('#report').textContent.includes('Consultas restantes · 1'), 'limite parcial');
  find('#cases').click();
  await wait(() => !find('#refresh').disabled);
  check(find('#report').textContent.includes('indisponíveis') && !find('#results details'), 'falha atual');
  check(find('#cases').disabled && find('#report').textContent.includes('Consultas restantes · 0'), 'limite');
  if (scenario !== 'interrupted') {
    check(!find('#earlier details') && !find('#results details'), 'descarte por perfil divergente');
    return 'OPERATOR_BROWSER_OK';
  }
  check(find('#earlier').childElementCount === 2 && find('#earlier summary').textContent.includes('2 de 3'), 'ordem');
  find('#earlier > details:last-child > summary').click();
  check(previous.closest('#earlier > details').open && previous.textContent.includes('CHILD_EXIT') &&
    find('#earlier').textContent.includes(missing ? 'Sem desfecho · Processo em C e C++' : failure), 'falhas anteriores');
  check(!document.body.textContent.includes('private'), 'mensagem sanitizada');
  check(document.documentElement.scrollWidth <= document.documentElement.clientWidth, 'histórico estreito');
  find('#refresh').click();
  await wait(() => find('#status').textContent.includes('divergentes'));
  check(!find('li') && !find('#results pre') && !find('#earlier details') && count === 5, 'revisão');
  return 'OPERATOR_BROWSER_OK';
}

const root = resolve('.runtime');
assert.equal(await realpath(root), root);
for (const variant of ['interrupted', 'node', 'rust', 'adapter', 'missing', 'unverified']) {
  const missing = variant === 'missing';
  const adapter = variant === 'adapter';
  const scenario = adapter || missing ? 'interrupted' : variant;
  const profile = await mkdtemp(join(root, 'chrome-operator-'));
  let starts = 0;
  let reads = 0;
  const revision = 'a'.repeat(40);
  const { server, url } = await startOperator({ revision, start() {
    starts++;
    return { id: 123, attempt: 1, revision: variant === 'unverified' ? 'b'.repeat(40) : revision, verified: true };
  }, cases() {
    reads++;
    if (reads === 3 && scenario === 'interrupted') throw Error('private');
    const names = ['20.19.0', '22'].flatMap(version => ['3.11', '3.14'].map(py => 'Node ' + version + ' / Python ' + py));
    if (reads === 2 && scenario !== 'interrupted') {
      return names.map((name, i) => ({ name, id: 1234 + i, execution: 'example', exit: 0,
          stages: [{ name: 'build', result: 'PASS', exit: 0, duration: 1, cause: 'none', profile: 'node' }],
          installation: { result: 'PASS', version: '1.2.3', files: 183,
            comparison: scenario === 'node' ? 'IDENTICAL' : 'DIFFERENT' } })).concat([{
        name: 'Rust / ubuntu-latest', id: 1238,
        integrations: ['CLI e biblioteca', 'Python', 'Node', 'C e C++', 'Processo', 'Distribuição instalada']
          .map((title, i) => ({ title, result: 'PASS', duration: 1000,
            ...(i === 4 && { phases: [{ title: 'Compilação C11', result: 'PASS', duration: 820 }] }) })),
        ...(scenario === 'node' && { distribution: {
          version: '1.2.3', files: 5, target: 'x86_64-unknown-linux-gnu', processes: 177, calls: 708,
          c11: 100, cpp17: 400, pythonPosts: 6, pythonTimeouts: 2, nodePosts: 6, nodeTimeouts: 2,
          processPosts: 3, examples: 2,
        } }),
      }]);
    }
    return names.map((name, i) => reads === 2 ? { name, id: 1234 + i } : i === 3 ? {
      name, id: 1234 + i, execution: 'example', installation: { result: 'INCOMPLETE' },
      ...(scenario === 'node' ? { interruption: 'CANCEL', recordedExit: 0 } : { interruption: 'TIMEOUT' }),
      stages: [{ name: 'build', result: 'PASS', exit: 0, duration: 1, cause: 'none', profile: 'node' },
        ...(scenario === 'node' ? [] : [{ name: 'portal', profile: 'node' }])],
    } : ({
        name, id: reads === 3 && scenario === 'node' && i === 2 ? 9000 : 1234 + i,
        execution: 'example', exit: i ? 0 : 1,
        installation: [{ result: 'SKIP' }, { result: 'FAIL' }, { result: 'PASS', version: '1.2.3', files: 183, comparison: 'INCOMPLETE' }][i], stages: [{
        name: 'build', result: i ? 'PASS' : 'FAIL', exit: i ? 0 : 1, duration: 1, cause: i ? 'none' : 'CHILD_EXIT', profile: 'node',
      }] })).concat(reads === 2 ? [] : missing ? [{
        name: 'Rust / ubuntu-latest', id: 1238, nativeInterruption: 'CANCEL',
        integrations: ['CLI e biblioteca', 'Python', 'Node', 'C e C++', 'Processo em C e C++', 'Distribuição instalada']
          .map((title, i) => i < 4 ? { title, result: 'PASS', duration: 5000 } :
            { title, result: i === 4 ? 'INCOMPLETE' : 'PENDING' }),
      }] : [{ name: 'Rust / ubuntu-latest', id: reads === 3 && scenario === 'rust' ? 9000 : 1238, cargo: [
        { result: 'PASS', profile: 'Test local profile', name: 'tests::case' },
        { result: 'PASS', profile: 'Test HTTP on loopback', name: 'tests::case' },
      ], ...(scenario === 'interrupted' ? {} : {
        cargoInterruption: { profile: 'Test HTTP on loopback', result: scenario === 'node' ? 'CANCEL' : 'TIMEOUT' },
      }), integrations: ['CLI e biblioteca', 'Python', 'Node', 'C e C++', 'Processo', 'Distribuição instalada']
        .map((title, i) => {
          if (adapter && i === 4) return { title: 'Processo em C e C++', result: 'TIMEOUT', duration: 3000,
            phases: [{ title: 'Execução C++17', result: 'INCOMPLETE' }] };
          if (scenario === 'interrupted' && i < 4)
            return { title, result: i === 3 && !adapter ? 'FAIL' : 'PASS', duration: 3000 };
          return { title, result: 'SKIP' };
        }) }]);
  } });
  try {
    // Apenas no teste, carregar o simulador antes do módulo real sob a mesma política do operador.
    const [handle] = server.listeners('request');
    server.removeListener('request', handle);
    let report;
    let pending;
    server.on('request', async (req, res) => {
      if (req.url === '/check.js') {
        res.writeHead(200, { 'Content-Type': 'text/javascript' }).end(
          "const hold=document.createElement('script');hold.src='/hold.js';document.head.append(hold);" +
          'const report=await (' + exercise.toString() + ')(' + JSON.stringify(scenario) + ',' + adapter + ',' + missing + ').catch(e=>e.message);' +
          'await fetch("/report",{method:"POST",body:report})');
        return;
      }
      if (req.url === '/hold.js' && !report) { pending = res; return; }
      if (req.url === '/report') {
        report = '';
        for await (const data of req) report += data;
        res.end();
        pending?.writeHead(200, { 'Content-Type': 'text/javascript' }).end();
        return;
      }
      if (req.url === '/') {
        const end = res.end.bind(res);
        res.end = html => end(html.toString().replace('./start.js', './check.js'));
      }
      await handle(req, res);
    });
    await promisify(execFile)(process.env.DSLENS_BROWSER_EXECUTABLE, [
      '--headless', '--dump-dom', '--no-first-run', '--disable-extensions', '--disable-sync',
      '--disable-background-networking', '--no-proxy-server', '--user-data-dir=' + profile,
      '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1', '--window-size=320,850', url,
    ], { timeout: 30000, windowsHide: true }).catch(() => { throw Error('OPERATOR_CHROME'); });
    assert.equal(report, 'OPERATOR_BROWSER_OK');
    assert.equal(starts, 1);
    assert.equal(reads, variant === 'unverified' ? 0 : 3);
    console.log(report, variant);
  } finally {
    server.closeAllConnections();
    server.close();
    await rm(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  }
}
