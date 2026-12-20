/* Origem: https://github.com/Lexenora/DSLens | Autor: JeanCarloEM | MPL-2.0 https://mozilla.org/MPL/2.0/ */
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { once } from 'node:events';
import { mkdtemp, readFile, realpath, rm } from 'node:fs/promises';
import { createServer } from 'node:http';
import { extname, join, resolve } from 'node:path';
import { promisify } from 'node:util';

const files = new Map();
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript',
  '.css': 'text/css', '.svg': 'image/svg+xml', '.json': 'application/json', '.xml': 'application/xml', '.yaml': 'application/yaml' };
for (const file of ['index.html', 'ci.html', 'assets/ci.js', 'suite.html', 'assets/suite.js', 'assets/suite.css', 'assets/home.js', 'assets/site.js', 'assets/demo-core.js',
  'demos/github.html', 'demos/json.html', 'demos/head.html', 'demos/pipeline.html', 'demos/xml.html', 'fixtures/catalog.xml', 'assets/query.js', 'assets/query.css',
  'demos/url.html', 'assets/url.js', 'assets/yaml.js', 'fixtures/users.yaml', 'uso.html',
  'assets/plugin.js', 'assets/browser.js',
  'assets/plugin/dslens.browser.min.js', 'assets/plugin/dslens-plugin.browser.min.js',
  'assets/plugin/dslens-plugin.css', 'assets/dslens.browser.min.js', 'assets/site.css', 'assets/signal.svg', 'fixtures/users.json'])
  files.set('/DSLens/' + file, await readFile('site/dist/' + file));

for (const file of ['demo/offline/index.html', 'demo/offline/main.js', 'demo/offline/style.css',
  'demo/offline/fixtures/users.json', 'demo/offline/fixtures/catalog.xml', 'demo/shared/demo-core.js', 'package/dslens/dist/css/dslens-plugin.css',
  'package/dslens/dist/javascript/plugin.js', 'package/dslens/dist/javascript/browser.js'])
  files.set('/DSLens/' + file, await readFile(file));

// O iframe usa a página real e sua CSP. O teste só interage com os controles publicados.
async function exercise() {
  const pause = () => new Promise(done => setTimeout(done, 20));
  const check = (condition, label) => { if (!condition) throw Error(label); };
  const wait = async (condition, label) => {
    for (let i = 0; i < 300; i++) {
      if (condition()) return;
      await pause();
    }
    throw Error(label);
  };
  const frame = document.querySelector('iframe');
  const page = () => frame.contentDocument;
  const find = selector => page().querySelector(selector);
  const ready = () => !!find('#panel') && page().readyState === 'complete';
  const load = async () => {
    const done = new Promise(resolve => frame.addEventListener('load', resolve, { once: true }));
    frame.src = '/DSLens/index.html';
    await done;
    check(ready(), 'entrada');
  };
  await load();
  for (const width of [320, 390, 1280]) {
    frame.width = width;
    await pause();
    const root = page().documentElement;
    check(root.scrollWidth === root.clientWidth, 'largura ' + width);
    const docs = find('.hero a[href="./docs/index.html"]');
    check(docs.getClientRects().length === 1 && docs.clientHeight >= 40, 'link ' + width);
    check(docs.getBoundingClientRect().right <= root.clientWidth, 'limite ' + width);
    const download = find('#install a.action');
    check(download.href === 'https://github.com/Lexenora/DSLens/releases/latest' &&
      download.textContent.trim() === 'Baixar DSLens', 'destino da release');
    const box = download.getBoundingClientRect();
    check(box.left >= 0 && box.right <= root.clientWidth && box.height >= 40, 'download ' + width);
    // O alvo de toque não pode depender das métricas da fonte do sistema.
    download.style.fontSize = '14px';
    const compact = download.getBoundingClientRect();
    check(compact.height >= 40 && compact.left >= 0 && compact.right <= root.clientWidth,
      'download compacto ' + width);
    download.style.removeProperty('font-size');
    download.focus({ preventScroll: true });
    check(page().activeElement === download, 'foco do download ' + width);
  }
  const initial = frame.contentWindow.performance.getEntriesByType('resource');
  check(!initial.some(r => /\/(?:site|demo-core|dslens.browser.min)\.js|api\.github/u.test(r.name)), 'carga inicial');
  const select = () => find('[href="#yaml-documental"]').click();
  select();
  await wait(() => find('#panel a')?.textContent === 'Recarregar a página', 'falha');
  check(page().activeElement === find('#panel') && !find('#panel').hasAttribute('aria-busy'), 'foco');
  const recovered = new Promise(resolve => frame.addEventListener('load', resolve, { once: true }));
  find('#panel a').click();
  await recovered;
  await wait(() => !!find('#panel pre:last-of-type code'), 'recuperação');
  const result = () => JSON.parse(find('#panel pre:last-of-type code').textContent);
  check(result().id === 'yaml-documental' && result().result === null, 'YAML recuperado');
  find('[href="#yaml-documental"]').click();
  await wait(() => find('#panel pre:last-of-type code') && result().id === 'yaml-documental', 'YAML');
  check(result().status === 'source-incompatible' && result().result === null, 'limite YAML');
  check(find('#panel a').pathname === '/DSLens/fixtures/users.yaml', 'fonte YAML');
  find('[href="#yaml-documental"]').click();
  await wait(() => !!find('#panel pre:last-of-type code'), 'nova seleção');
  check(find('#panel pre:first-of-type code').textContent === result().command, 'expressão documental');
  check(page().querySelectorAll('[aria-current]').length === 1, 'seleção');
  check(!frame.contentWindow.performance.getEntriesByType('resource')
    .some(r => r.name.includes('/assets/plugin/') || r.name.endsWith('/dslens.browser.min.js')), 'plugin antecipado');
  const opened = new Promise(done => frame.addEventListener('load', done, { once: true }));
  find('a[href="./demos/json.html"]').click();
  await opened;
  check(page().location.pathname === '/DSLens/demos/json.html', 'subpath');
  const input = find('#selector');
  const submit = () => find('button[type="submit"]').click();
  const output = () => find('#output').textContent;
  const state = value => find('#status').textContent === value;
  const trace = () => find('#trace').textContent;
  const details = () => find('details');
  const done = () => state('Consulta concluída.');
  check(state('Aguardando consulta.') && !output(), 'inicial');
  submit();
  await wait(done, 'resolução');
  check(!details().open && trace() === 'resolved', 'apenas resultado');
  find('summary').click();
  check(details().open && find('#trace').getClientRects().length && output() === 'Ana', 'diagnóstico visível');
  const host = find('#output [data-dslens-plugin]');
  const plugin = frame.contentWindow.DSLens.browserPlugin;
  check(plugin.getState(host) === 'resolved' && output() === 'Ana', 'slot');
  check((await plugin.process(host)).value === 'Ana', 'idempotência');
  const source = find('#source');
  check(source.pathname === '/DSLens/fixtures/users.json', 'origem');
  check(host.dataset.dslensExpression === '$' + '{' + JSON.stringify(source.href) + '}.users[0].name', 'expressão');
  const copy = new DOMParser().parseFromString(find('#markup').textContent, 'text/html');
  check(copy.querySelector('span').dataset.dslensExpression === host.dataset.dslensExpression &&
    find('#markup em') && find('#markup b'), 'HTML destacado');
  for (const width of [320, 390, 1280]) {
    frame.width = width;
    await pause();
    check(page().documentElement.scrollWidth === page().documentElement.clientWidth, 'demo ' + width);
  }
  input.value = '<img src=x onerror=alert(1)>';
  submit();
  await wait(() => output().startsWith('DSLENS_PLUGIN_'), 'diagnóstico');
  check(details().open && trace() === output(), 'código do erro sem fechar painel');
  check(!find('#markup img') && !find('#output img') && !find('#output [data-dslens-plugin]'), 'texto literal');
  input.value = '.users[1].name';
  submit();
  await fetch('/waiting', { signal: AbortSignal.timeout(5000) });
  check(find('#output').getAttribute('aria-busy') === 'true', 'carregamento');
  check(!trace(), 'consulta sem diagnóstico antigo');
  find('button[type="button"]').click();
  check(!trace() && details().open, 'cancelamento sem resultado antigo');
  check(state('Consulta cancelada.') && !output() && page().activeElement === input, 'cancelamento');
  input.value = '.users[2].name';
  submit();
  await wait(done, 'recuperação JSON');
  await fetch('/release');
  await pause();
  check(trace() === 'resolved' && details().open, 'diagnóstico vigente');
  find('summary').click();
  check(!details().open && output() === 'Carla', 'recolher preserva resultado');
  check(output() === 'Carla' && !find('#output').hasAttribute('aria-busy'), 'resultado vigente');
  const filters = [...input.list.options];
  check(filters.length === 2 && filters.every(option => option.label), 'filtros identificados');
  for (const [i, expected] of ['["Ana","Carla"]', '["Bruno","Carla"]'].entries()) {
    input.value = filters[i].value;
    submit();
    await wait(done, 'filtro JSON ' + i);
    const current = find('#output [data-dslens-plugin]');
    const html = new DOMParser().parseFromString(find('#markup').textContent, 'text/html');
    check(output() === expected && plugin.getState(current) === 'resolved', 'projeção JSON ' + i);
    check(current.dataset.dslensExpression === '$' + '{' + JSON.stringify(source.href) + '}' + input.value &&
      html.querySelector('span').dataset.dslensExpression === current.dataset.dslensExpression,
      'HTML do filtro ' + i);
  }
  const navigate = async path => {
    const before = page();
    frame.src = '/DSLens/' + path;
    const destination = path === 'index.html#offline-users-json' ? 'demos/json.html#ativos'
      : path === 'index.html#offline-xml-dom' ? 'demos/xml.html#titulo'
      : path === 'index.html#github-license-live' ? 'demos/github.html' : path;
    await wait(() => page() !== before && page()?.readyState === 'complete' &&
      page().location.pathname + page().location.search + page().location.hash === '/DSLens/' + destination, path);
  };
  const follow = async selector => {
    const loaded = new Promise(resolve => frame.addEventListener('load', resolve, { once: true }));
    find(selector).click();
    await loaded;
  };
  const active = async () => {
    await wait(() => find('#status') && done(), 'ativos');
    check(output() === '["Ana","Carla"]' && find('#source').pathname === '/DSLens/fixtures/users.json', 'ativos locais');
    check(find('#selector').value === 'all(.users[?(@.active = true)].name)', 'seletor de ativos');
  };
  const title = async () => {
    await wait(() => find('#status') && done(), 'título XML');
    const source = find('#source');
    const host = find('#output [data-dslens-plugin]');
    check(output() === 'Ana' && source.pathname === '/DSLens/fixtures/catalog.xml' &&
      find('#selector').value === '.book.title.text()', 'fonte XML');
    check(host?.dataset.dslensState === 'resolved' &&
      host.dataset.dslensExpression === '$' + '{' + JSON.stringify(source.href) + '}.book.title.text()' &&
      find('#markup').textContent.includes(source.href), 'plugin e HTML do XML');
  };
  await navigate('index.html');
  await follow('#offline-xml-dom');
  await title();
  find('#selector').value = '.book.@id';
  submit();
  await wait(() => done() && output() === 'b1', 'atributo XML');
  find('#selector').value = '.book.title.text()';
  submit();
  await wait(() => done() && output() === '<b>Lua</b>', 'XML variável');
  check(!find('#output b'), 'XML sem marcação');
  submit();
  await wait(() => state('Confira o seletor e a fonte.'), 'recusa de DTD');
  check(output() === 'DSLENS_PLUGIN_RESOLVE_RESOLUTION_FAILED' && trace() === output(), 'diagnóstico XML');
  submit();
  await title();
  await navigate('index.html#offline-xml-dom');
  await title();
  await navigate('index.html');
  await navigate('demos/xml.html#ativos');
  check(state('Aguardando consulta.') && !output(), 'fragmento JSON não autoriza XML');
  await navigate('index.html');
  await follow('#offline-users-json');
  await active();
  await navigate('index.html#offline-users-json');
  await active();
  await navigate('index.html');
  await follow('#offline-head');
  check(state('Aguardando consulta.') && !output() && find('#selector').value === '.status', 'HEAD sob demanda');
  submit();
  await wait(() => done() && output() === '200', 'status HEAD');
  const metadata = find('#output [data-dslens-plugin]');
  const expression = '$' + '{' + JSON.stringify(find('#source').href) + ';{"method":"HEAD"}}.status';
  check(metadata.dataset.dslensExpression === expression &&
    new DOMParser().parseFromString(find('#markup').textContent, 'text/html')
      .querySelector('span').dataset.dslensExpression === expression, 'HTML do HEAD');
  find('#selector').value = '.headers.["content-type"]';
  submit();
  await wait(() => done() && output() === 'application/json', 'cabeçalho HEAD');
  find('#selector').value = '.status';
  submit();
  await wait(() => done() && output() === '405', 'status sem repetir como GET');
  await navigate('index.html');
  await navigate('demos/head.html#ativos');
  check(state('Aguardando consulta.') && !output() && find('#selector').value === '.status', 'HEAD sem GET implícito');
  await navigate('index.html');
  await follow('#github-license-live');
  const external = () => frame.contentWindow.performance.getEntriesByType('resource')
    .filter(entry => entry.name.startsWith('https://api.github.com/'));
  check(page().location.pathname === '/DSLens/demos/github.html' &&
    find('#selector').value === '.license.spdx_id' && !external().length && !output(), 'GitHub sob demanda');
  // O perfil bloqueia a rede externa. A falta da fonte precisa produzir um diagnóstico.
  submit();
  await wait(() => output() === 'DSLENS_PLUGIN_RESOLVE_RESOLUTION_FAILED', 'GitHub indisponível');
  check(trace() === output() && !details().open, 'diagnóstico GitHub');
  check(external().length === 1 && external()[0].name === find('#source').href, 'fonte GitHub');
  await navigate('index.html#github-license-live');
  await wait(() => find('#source') && state('Aguardando consulta.'), 'link antigo GitHub');
  check(!external().length && !output(), 'link antigo sem acesso externo');
  await navigate('index.html');
  await navigate('demos/github.html#ativos');
  await wait(() => find('#selector')?.value === '.license.spdx_id', 'fragmento ignorado');
  check(!external().length && !output() && state('Aguardando consulta.'), 'fragmento sem acesso externo');
  await navigate('index.html');
  await follow('a[href="./demos/pipeline.html"]');
  const choice = find('#pipeline');
  const api = frame.contentWindow.DSLens.browserPlugin;
  check(choice && state('Aguardando consulta.') && !output(), 'pipeline sob demanda');
  for (const width of [320, 390, 1280]) {
    frame.width = width;
    await pause();
    check(page().documentElement.scrollWidth === page().documentElement.clientWidth, 'pipeline ' + width);
  }
  const attempts = ['$.externa($.interna(@))', '$.externa(@,@)'];
  for (const [index, expression] of attempts.entries()) {
    choice.selectedIndex = index;
    submit();
    await wait(() => state('Sem FormulaKit validado. O plugin manteve o texto original.'), 'indisponibilidade');
    const target = find('#output [data-dslens-plugin]');
    const example = new DOMParser().parseFromString(find('#markup').textContent, 'text/html');
    const options = JSON.parse(example.querySelector('span').dataset.dslensOptions);
    check(options.pipeline === expression && !target.dataset.dslensExpression.includes('$.') &&
      target.dataset.dslensOptions === JSON.stringify(options), 'configuração destacada');
    check(output() === 'Nome indisponível' &&
      example.querySelector('[data-dslens-result]').textContent === output(), 'conteúdo original');
    check(trace() === 'DSLENS_PLUGIN_DEPENDENCY_FORMULAKIT_UNAVAILABLE', 'motivo da degradação');
    check(api.getState(target) === 'error' && api.getFormulaKitProvenance().state === 'unavailable' &&
      (await api.process(target)).code === 'DSLENS_PLUGIN_DEPENDENCY_FORMULAKIT_UNAVAILABLE', 'diagnóstico do plugin');
    check(!find('#output [data-dslens-loader]') && !find('#output [aria-busy]') &&
      !find('#output').hasAttribute('aria-busy') && find('[type="button"]').disabled, 'fim do pipeline');
  }
  const change = field => field.dispatchEvent(new frame.contentWindow.Event('change'));
  check(find('#fallback').disabled, 'política padrão');
  choice.value = '$.externa(@)';
  change(choice);
  check(!find('#fallback').disabled, 'texto configurável');
  for (const fallback of ['', '<img src=x> "A" & B']) {
    find('#fallback').value = fallback;
    submit();
    await wait(() => state('Texto substituto aplicado.'), 'política fail');
    const example = new DOMParser().parseFromString(find('#markup').textContent, 'text/html');
    const options = JSON.parse(example.querySelector('span').dataset.dslensOptions);
    check(options.formulaKitPolicy === 'fail' && options.formulaKitFallback === (fallback || undefined) &&
      !example.querySelector('[data-dslens-result]').textContent, 'resultado inicialmente vazio');
    check(output() === (fallback || '[error]') && !find('#output img, #markup img') &&
      !find('#output [aria-busy], #output[aria-busy]'), 'texto seguro fornecido pelo plugin');
  }
  choice.value = '';
  change(choice);
  check(find('#fallback').disabled, 'consulta direta sem política');
  find('#selector').value = '.users[1].name';
  submit();
  await wait(done, 'consulta independente');
  check(output() === 'Bruno' && !find('#output [data-dslens-options]') && !external().length, 'sem transformação');
  await navigate('index.html');
  await navigate('demos/pipeline.html#ativos');
  check(!output() && state('Aguardando consulta.'), 'fragmento não autoriza execução do pipeline');
  await navigate('index.html');
  await follow('a[href="./suite.html"]');
  const log = find('#log');
  const read = () => find('#read').click();
  const message = () => find('#message').textContent;
  const header = 'RUN schema=1 id=22421b45-c464-4302-8665-106fec3263b0 startedAt=2026-12-19T10:00:00.000Z ' +
    'revision=unknown tree=unknown browser=off api=offline\n';
  log.value = header + 'START runner-progress profile=node';
  read();
  check(message().includes('incompleto') && find('li').textContent.includes('Sem desfecho'), 'registro parcial');
  log.value += '\nFAIL runner-progress durationMs=42 profile=node exitCode=17 cause=CHILD_EXIT\n' +
    'RESULT status=failed stages=0 environment=ci exitCode=17';
  read();
  check(message().includes('saída 17') && find('li').textContent.includes('CHILD_EXIT'), 'falha exibida');
  for (const width of [320, 390, 1280]) {
    frame.width = width;
    await pause();
    check(page().documentElement.scrollWidth === page().documentElement.clientWidth, 'registro ' + width);
  }
  log.value = header + '<img src=x onerror=alert(1)>';
  read();
  check(message().includes('inválido') && !find('img') && !find('li') && !find('#context').textContent,
    'rejeição sem resultado anterior');
  find('#clear').click();
  check(!log.value && page().activeElement === log, 'limpar registro');
  const sha = 'a'.repeat(40);
  await navigate('suite.html?revision=' + sha);
  const stamped = (header.replace('revision=unknown tree=unknown', 'revision=' + sha + ' tree=clean') +
    'START runner-progress profile=node\nFAIL runner-progress durationMs=42 profile=node exitCode=17 cause=CHILD_EXIT\n' +
    'RESULT status=failed stages=0 environment=ci exitCode=17').split('\n')
    .map(line => '2026-12-19T19:07:17.8820627Z ' + line).join('\n');
  find('#log').value = stamped;
  read();
  check(message().includes('saída 17') && message().includes('Mesmo SHA e árvore limpa') &&
    message().includes('não verificadas'), 'comparação sem atestado');
  find('#log').value = stamped.replace(sha, 'b'.repeat(40));
  read();
  check(message().includes('divergente') && message().includes(sha) && !external().length, 'outra revisão');
  check(page().documentElement.scrollWidth === page().documentElement.clientWidth, 'comparação responsiva');
  await navigate('index.html');
  await follow('a[href="./ci.html"]');
  check(find('#compare').hidden && !find('#compare').hasAttribute('href'), 'comparação sem dados');
  check(!external().length && !find('li'), 'matriz sob demanda');
  const sampleRun = {
    id: 12345, run_attempt: 2, repository: { full_name: 'Lexenora/DSLens' }, name: 'Tests',
    path: '.github/workflows/tests.yml', head_branch: 'dev', event: 'push', head_sha: 'a'.repeat(40),
    created_at: '2026-12-19T00:00:00Z', status: 'completed', conclusion: 'success',
  };
  const sampleJob = {
    id: 123, run_id: 12345, run_attempt: 2, name: 'Rust / ubuntu-latest', head_sha: sampleRun.head_sha,
    status: 'completed', conclusion: 'success',
    steps: [
      'Test local profile', 'Test HTTP on loopback', 'Verify native artifacts', 'Test Python consumer',
      'Test Node consumer', 'Compile and exercise C and C++ consumers', 'Test static process adapter',
      'Test C and C++ process consumers', 'Verify staged native distribution', '<img src=x>',
    ]
      .map((name, i) => ({ name, number: i + 1, status: 'completed', conclusion: 'success' })),
  };
  const mock = () => {
    const answers = [find('#run').value ? sampleRun : { workflow_runs: [sampleRun] }, { jobs: [sampleJob], total_count: 1 }];
    frame.contentWindow.fetch = async () => Response.json(answers.shift());
  };
  mock();
  read();
  await wait(() => message().includes('1 de 10'), 'perfis parciais');
  check(message().includes('sucesso global não confirmado') && page().querySelectorAll('li').length === 10 &&
    find('#context').textContent.includes(sampleRun.head_sha), 'tentativa parcial');
  check(!find('#compare').hidden && find('#compare').getAttribute('href') === './suite.html?revision=' + sha &&
    find('#compare').rel.includes('noreferrer'), 'somente o SHA para o leitor');
  check(find('#run').value === '12345' && find('#attempt').value === '2', 'fixar tentativa');
  find('li summary').click();
  check(find('li details pre').textContent.includes('<img src=x>') && !find('img') &&
    find('li details a').href === 'https://github.com/Lexenora/DSLens/actions/runs/12345/job/123', 'etapas como texto');
  for (const width of [320, 390, 1280]) {
    frame.width = width;
    await pause();
    check(page().documentElement.scrollWidth === page().documentElement.clientWidth, 'matriz ' + width);
  }
  const summary = find('li summary');
  summary.focus();
  mock();
  read();
  check(find('ol').getAttribute('aria-busy') === 'true', 'atualização sinalizada');
  await wait(() => message().includes('1 de 10'), 'atualização do perfil');
  check(find('li details').open && page().activeElement === summary &&
    !find('ol').hasAttribute('aria-busy'), 'preservar detalhes e foco');
  const missing = sampleJob.steps.find(step => step.name === 'Test static process adapter');
  missing.conclusion = 'skipped';
  mock();
  read();
  await wait(() => message().includes('resposta inválida'), 'sucesso com adaptador ignorado');
  check(!find('li') && find('#compare').hidden, 'sem aprovação indevida');
  missing.conclusion = 'success';
  frame.contentWindow.fetch = async () => new Response('private', { status: 429 });
  read();
  await wait(() => message().includes('HTTP 429'), 'limite de acesso');
  check(!find('li') && !find('#context').textContent && !message().includes('private'), 'limpar erro');
  check(find('#compare').hidden && !find('#compare').hasAttribute('href'), 'não reter comparação anterior');
  let release;
  frame.contentWindow.fetch = () => new Promise(done => { release = done; });
  read();
  read();
  check(message().includes('cancelada'), 'cancelamento da matriz');
  mock();
  read();
  release(new Response('private', { status: 500 }));
  await wait(() => message().includes('1 de 10'), 'recuperação da matriz');
  const view = frame.contentWindow;
  const originalTimer = view.setTimeout.bind(view);
  const originalClear = view.clearTimeout.bind(view);
  let scheduled;
  let count = 0;
  view.setTimeout = (callback, delay) => {
    if (delay !== 75000) return originalTimer(callback, delay);
    check(!scheduled, 'uma consulta por vez');
    scheduled = () => { scheduled = null; callback(); };
    return 987654;
  };
  view.clearTimeout = timer => {
    if (timer === 987654) scheduled = null;
    else originalClear(timer);
  };
  view.fetch = async url => {
    count++;
    if (url.endsWith('/runs/12345/attempts/2?exclude_pull_requests=true'))
      return Response.json({ ...sampleRun, event: 'workflow_dispatch', status: 'in_progress', conclusion: null });
    check(url.endsWith('/runs/12345/attempts/2/jobs?per_page=100'), 'tentativa trocada');
    return Response.json({ jobs: [], total_count: 0 });
  };
  find('#follow').click();
  read();
  await wait(() => scheduled, 'programação');
  check(find('#context').textContent.includes('workflow_dispatch'), 'evento manual');
  read();
  check(!scheduled && message().includes('cancelada'), 'cancelar atualização');
  count = 0;
  read();
  for (let i = 0; i < 20; i++) {
    await wait(() => scheduled, 'agendamento ' + i);
    scheduled();
  }
  await wait(() => message().includes('limite de consultas'), 'limite');
  check(!scheduled && count === 42, 'limite de atualizações');
  read();
  await wait(() => scheduled, 'reiniciar acompanhamento');
  mock();
  scheduled();
  await wait(() => message().includes('1 de 10'), 'conclusão');
  check(!scheduled, 'parar em estado terminal');
  view.fetch = async () => Response.json({ ...sampleRun, head_sha: 'b'.repeat(40) });
  read();
  await wait(() => message().includes('inválida'), 'revisão divergente');
  check(!find('li') && !scheduled, 'não trocar revisão');
  for (const change of ['toggle', 'cancel']) {
    mock();
    read();
    await wait(() => message().includes('1 de 10'), 'restaurar tentativa');
    if (change === 'toggle') find('#follow').click();
    else {
      view.fetch = (url, options) => new Promise((resolve, reject) => {
        options.signal.addEventListener('abort', () => reject(Error('aborted')));
      });
      read();
      read();
    }
    check(!find('ol').hasAttribute('aria-busy'), 'leitura encerrada');
    const other = 'b'.repeat(40);
    view.fetch = async url => Response.json(url.includes('/jobs?')
      ? { jobs: [{ ...sampleJob, head_sha: other }], total_count: 1 } : { ...sampleRun, head_sha: other });
    read();
    await wait(() => find('#read').textContent === 'Atualizar consulta', 'fim da consulta');
    check(message().includes('inválida') && !find('li') && !find('#context').textContent,
      'preservar revisão após ' + change);
  }
  find('#latest').click();
  check(!find('#run').value && !find('#attempt').value && page().activeElement === find('#read'), 'limpar seleção');
  find('#run').value = '../';
  read();
  check(message().includes('Preencha'), 'identificador inválido');
  check(!external().length, 'sem acesso real na simulação');
  const pin = 'ci.html?run=12345&attempt=2&revision=' + sampleRun.head_sha;
  await navigate(pin);
  check(!external().length && find('#run').value === '12345' && find('#attempt').value === '2' &&
    find('#context').textContent.includes(sampleRun.head_sha) && !find('li'), 'link sob demanda');
  mock();
  read();
  await wait(() => message().includes('1 de 10'), 'primeira leitura do link confirmado');
  const confirmedContext = find('#context').textContent;
  check(confirmedContext.startsWith('Execução 12345 · tentativa 2') &&
    confirmedContext.split(sampleRun.head_sha).length === 2, 'substituir a revisão esperada pela confirmada');
  await navigate('index.html');
  await navigate(pin);
  const calls = [];
  frame.contentWindow.fetch = async url => {
    calls.push(url);
    return Response.json({ ...sampleRun, head_sha: 'b'.repeat(40) });
  };
  read();
  await wait(() => message().includes('inválida'), 'revisão divergente na primeira leitura');
  check(calls.length === 1 && calls[0].endsWith('/runs/12345/attempts/2?exclude_pull_requests=true') &&
    !find('li') && find('#compare').hidden, 'sem etapas de outra revisão');
  mock();
  read();
  await wait(() => message().includes('1 de 10'), 'recuperação com a revisão esperada');
  find('#latest').click();
  check(!page().location.search && !find('#run').value, 'remover vínculo');
  for (const invalid of [pin + '&run=3', pin.replace('12345', '9007199254740992'), pin.slice(0, -1)]) {
    await navigate(invalid);
    check(find('#read').disabled && message().includes('inválido') && !external().length, 'link recusado');
    find('#latest').click();
    check(!find('#read').disabled && !page().location.search, 'recuperar seleção');
  }
  await navigate('demo/offline/index.html');
  await wait(() => find('#panel [data-dslens-result]')?.textContent === '["Ana","Carla"]', 'demo local');
  check(!external().length && find('#panel a').pathname === '/DSLens/demo/offline/fixtures/users.json' &&
    find('#panel pre strong') && find('#panel [data-dslens-state="resolved"]'), 'plugin local');
  await navigate('index.html');
  await navigate('demo/offline/index.html#offline-head');
  await wait(() => find('#panel [data-dslens-result]')?.textContent === '200', 'HEAD local');
  check(find('#panel a').pathname.endsWith('/demo/offline/fixtures/users.json') &&
    find('#panel [data-dslens-plugin]').dataset.dslensExpression.endsWith(';{"method":"HEAD"}}.status') &&
    !external().length, 'fonte HEAD local');
  await navigate('index.html');
  await navigate('demo/offline/index.html#github-license-live');
  check(!external().length && !find('#panel [data-dslens-plugin]'), 'fragmento local sem rede');
  find('#github-license-live').click();
  await wait(() => find('#panel pre:last-of-type')?.textContent === 'DSLENS_PLUGIN_RESOLVE_RESOLUTION_FAILED',
    'diagnóstico local');
  check(external().length === 1 && external()[0].name === find('#panel a').href, 'fonte externa local');
  find('#offline-users-json').click();
  await fetch('/local-waiting', { signal: AbortSignal.timeout(5000) });
  check(find('#panel').getAttribute('aria-busy') === 'true', 'carregamento local');
  find('#yaml-documental').click();
  await fetch('/local-release');
  await pause();
  await wait(() => !find('#panel').hasAttribute('aria-busy'), 'troca local');
  check(!find('#panel [data-dslens-plugin]') && find('#panel a').pathname.endsWith('/users.yaml') &&
    page().activeElement === find('#panel'), 'foco e limite documental');
  check(!find('#panel button'), 'sem cancelamento documental');
  find('#offline-users-json').click();
  await fetch('/cancel-waiting', { signal: AbortSignal.timeout(5000) });
  const stop = find('#panel button');
  check(stop?.textContent === 'Cancelar consulta' && stop.type === 'button', 'controle local');
  stop.focus();
  check(page().activeElement === stop, 'foco de cancelamento');
  stop.click();
  check(page().activeElement === find('#offline-users-json') && !find('#panel button') &&
    !find('#panel [data-dslens-plugin]') && !find('#panel').hasAttribute('aria-busy'), 'cancelamento local');
  const closed = await fetch('/cancel-closed', { signal: AbortSignal.timeout(5000) });
  check((await closed.text()) === 'closed', 'transporte local interrompido');
  await fetch('/cancel-release');
  await pause();
  check(find('#panel').textContent.includes('Consulta cancelada.') && !find('#panel [data-dslens-result]') &&
    find('#panel a').pathname.endsWith('/users.json') && find('#panel pre strong'), 'resposta tardia local');
  find('#offline-xml-dom').click();
  await wait(() => find('#panel [data-dslens-result]')?.textContent === 'Ana', 'XML local');
  check(!find('#panel button') && find('#panel a').pathname === '/DSLens/demo/offline/fixtures/catalog.xml' &&
    find('#panel pre strong') && find('#panel [data-dslens-state="resolved"]'), 'plugin XML local');
  find('#offline-xml-dom').click();
  await wait(() => find('#panel [data-dslens-result]')?.textContent === '<b>Lua</b>', 'XML local variável');
  check(!find('#panel b'), 'XML local como texto');
  find('#offline-users-json').click();
  await wait(() => find('#panel [data-dslens-result]')?.textContent === '["Ana","Carla"]', 'retomada local');
  find('#offline-users-json').click();
  await wait(() => find('#panel [data-dslens-result]')?.textContent === '["<b>teste</b>"]', 'resposta variável');
  check(!find('#panel b') && page().documentElement.scrollWidth === page().documentElement.clientWidth, 'texto e largura local');
  const form = find('#json-options');
  check(!form.hidden && form.querySelector('button').type === 'submit', 'controles do JSON local');
  const initialExpression = find('#panel [data-dslens-plugin]').dataset.dslensExpression;
  for (const [selector, name] of [['', '["Ana","Carla"]'], ['.users[0].name', 'Ana'], ['.users[1].name', 'Bruno']]) {
    find('#field').value = selector;
    for (const expression of attempts) {
      find('#pipeline').value = expression;
      form.requestSubmit();
      await wait(() => !find('#panel').hasAttribute('aria-busy'), 'fim da transformação local');
      const host = find('#panel [data-dslens-plugin]');
      const preview = new DOMParser().parseFromString(find('#panel pre').textContent, 'text/html');
      check(host.dataset.dslensState === 'error' &&
        (selector ? host.dataset.dslensExpression.endsWith('}' + selector) : host.dataset.dslensExpression === initialExpression) &&
        !host.dataset.dslensExpression.includes('$.') && host.dataset.dslensOptions === JSON.stringify({ pipeline: expression }) &&
        preview.querySelector('span').dataset.dslensOptions === host.dataset.dslensOptions, 'opções locais');
      check(find('#panel [data-dslens-result]').textContent === 'Nome indisponível' &&
        preview.querySelector('[data-dslens-result]').textContent === 'Nome indisponível' &&
        find('#panel code').textContent === 'DSLENS_PLUGIN_DEPENDENCY_FORMULAKIT_UNAVAILABLE', 'texto local preservado');
      check(!find('#panel [data-dslens-loader], #panel [aria-busy], #panel button') &&
        page().activeElement === find('#panel'), 'foco após degradação local');
    }
    for (const width of [320, 390, 1280]) {
      frame.width = width;
      await pause();
      check(page().documentElement.scrollWidth === page().documentElement.clientWidth, 'transformação local ' + width);
    }
    find('#pipeline').value = '';
    form.requestSubmit();
    await wait(() => find('#panel [data-dslens-result]')?.textContent === name, 'recuperação local');
    check(find('#panel [data-dslens-state="resolved"]') && !find('#panel [data-dslens-options], #panel code'),
      'consulta local sem transformação');
  }
  find('#pipeline').value = attempts[0];
  find('#yaml-documental').click();
  check(form.hidden, 'opções exclusivas do JSON');
  find('#offline-users-json').click();
  await wait(() => find('#panel [data-dslens-result]')?.textContent === '["Ana","Carla"]', 'seletor padrão local');
  check(!form.hidden && !find('#field').value && !find('#pipeline').value && external().length === 1,
    'padrões restaurados sem acesso externo adicional');
  await navigate('uso.html');
  check(!find('script') && find('main').textContent.includes('resolveDslData'), 'guia sem execução');
  await follow('a[href="./demos/url.html"]');
  const field = find('#expression');
  const runUrl = async () => {
    find('form').requestSubmit();
    await wait(() => !find('#output').hasAttribute('aria-busy'), 'consulta por URL');
  };
  const edit = value => {
    field.value = value;
    field.dispatchEvent(new Event('input'));
  };
  const yamlFetched = () => frame.contentWindow.performance.getEntriesByType('resource')
    .some(entry => entry.name.endsWith('/assets/yaml.js'));
  check(field.value.includes('/DSLens/fixtures/users.json') && !output(), 'fonte por subpath');
  await runUrl();
  check(output() === 'Ana' && !yamlFetched(), 'JSON sem custo do YAML');
  const sent = new DOMParser().parseFromString(find('#markup').textContent, 'text/html');
  check(find('#output [data-dslens-state="resolved"]') &&
    sent.querySelector('span').dataset.dslensExpression === field.value, 'plugin real e código executado');
  find('[data-file="catalog.xml"]').click();
  await runUrl();
  check(output() === 'Ana' && !yamlFetched(), 'XML real');
  find('[data-file="users.yaml"]').click();
  await runUrl();
  check(output() === 'Bruno' && yamlFetched(), 'YAML real ' + find('#status').textContent);
  const url = location.origin + '/consulta';
  edit('$' + '{"' + url + '"}.items[0].download.url');
  await runUrl();
  check(output() === '<b>arquivo</b>' && !find('#output b') && find('#source').href === url, 'expressão completa');
  for (const [suffix, selector, value] of [['.xml', '.file.text()', 'texto'], ['.yaml', '.file', 'arquivo']]) {
    edit(url + suffix);
    check(!find('#path').disabled, 'URL sem expressão');
    find('#path').value = selector;
    await runUrl();
    check(output() === value, 'fonte alternativa ' + suffix);
  }
  for (const address of ['javascript:alert(1)', 'https://user:secret@example.test/data',
    '$' + '{"' + url + '";{"method":"POST"}}.name']) {
    edit(address);
    await runUrl();
    check(!output() && find('#source').hidden && find('#status').textContent.includes('GET'), 'entrada recusada');
  }
  for (const [suffix, message] of [['/ausente', '404'], ['/duplicado.yaml', 'YAML'], ['/alias.yaml', 'YAML'],
    ['/grande', '1 MiB'], ['/pagina', 'HTML']]) {
    edit(url + suffix);
    await runUrl();
    check(!output() && find('#status').textContent.includes(message), 'diagnóstico ' + suffix);
  }
  edit(url + '/lento');
  find('form').requestSubmit();
  find('#cancel').click();
  check(state('Consulta cancelada.') && !output(), 'cancelamento por URL');
  edit(url + '.yaml');
  await runUrl();
  check(output() === 'arquivo', 'recuperação por URL');
  for (const width of [320, 390, 1280]) {
    frame.width = width;
    await pause();
    check(page().documentElement.scrollWidth === page().documentElement.clientWidth, 'URL ' + width);
  }
  return 'HOME_BROWSER_OK';
}

let report;
let pending;
let requests = 0;
let reads = 0;
let localReads = 0;
const heads = [];
let xmlReads = 0;
let offlineXmlReads = 0;
let cancelDelayed;
let cancelClosed;
const cancelled = new Promise(done => { cancelClosed = done; });
let cancelArrived;
const cancelWaiting = new Promise(done => { cancelArrived = done; });
let localDelayed;
let localArrived;
const localWaiting = new Promise(done => { localArrived = done; });
let delayed;
let arrived;
const waiting = new Promise(done => { arrived = done; });
const server = createServer(async (req, res) => {
  if (req.url === '/') {
    res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }).end(
      '<img src="/pending"><iframe height="800"></iframe><script type="module">' +
      'const result=await (' + exercise.toString() + ')().catch(e=>e.message);' +
      'await fetch("/report",{method:"POST",body:result})</script>');
  } else if (req.url.startsWith('/consulta') && req.method === 'GET') {
    if (req.url === '/consulta/lento') return;
    const fixture = new Map([
      ['/consulta', ['application/json', JSON.stringify({ items: [{ download: { url: '<b>arquivo</b>' } }] })]],
      ['/consulta.xml', ['text/plain', '<root><file>texto</file></root>']],
      ['/consulta.yaml', ['text/plain', 'file: arquivo']],
      ['/consulta/duplicado.yaml', ['application/yaml', 'file: a\nfile: b']],
      ['/consulta/alias.yaml', ['application/yaml', 'x: &id item\nfile: *id']],
      ['/consulta/grande', ['application/json', 'x'.repeat(1048577)]],
      ['/consulta/pagina', ['text/html', '<html></html>']],
    ]).get(req.url);
    if (!fixture) res.writeHead(404).end();
    else res.writeHead(200, { 'content-type': fixture[0] }).end(fixture[1]);
  } else if (req.url === '/pending' && !report) pending = res;
  else if (req.url === '/report' && req.method === 'POST') {
    req.setEncoding('utf8');
    report = '';
    for await (const chunk of req) report += chunk;
    res.end();
    pending?.end();
  } else if (req.url === '/DSLens/assets/site.js' && ++requests === 1) res.writeHead(503).end();
  else if (req.url === '/waiting') {
    await waiting;
    res.end();
  } else if (req.url === '/release') {
    delayed?.end(files.get('/DSLens/fixtures/users.json'));
    res.end();
  } else if (req.method === 'HEAD' && ['/DSLens/fixtures/users.json', '/DSLens/demo/offline/fixtures/users.json'].includes(req.url)) {
    heads.push(req.url);
    res.writeHead(heads.length === 3 ? 405 : 200, { 'content-type': 'application/json', 'cache-control': 'no-store' }).end();
  } else if (req.url === '/DSLens/fixtures/users.json' && req.method === 'GET' && ++reads === 2) {
    delayed = res;
    arrived();
  } else if (req.url === '/cancel-waiting') {
    await cancelWaiting;
    res.end();
  } else if (req.url === '/cancel-closed') {
    await cancelled;
    res.end('closed');
  } else if (req.url === '/cancel-release') {
    cancelDelayed?.end(files.get('/DSLens/demo/offline/fixtures/users.json'));
    res.end();
  } else if (req.url === '/local-waiting') {
    await localWaiting;
    res.end();
  } else if (req.url === '/local-release') {
    localDelayed?.end(files.get('/DSLens/demo/offline/fixtures/users.json'));
    res.end();
  } else if (req.url === '/DSLens/demo/offline/fixtures/users.json' && req.method === 'GET') {
    localReads++;
    if (localReads === 2) {
      localDelayed = res;
      localArrived();
    } else if (localReads === 3) {
      cancelDelayed = res;
      res.once('close', () => { if (!res.writableEnded) cancelClosed(); });
      cancelArrived();
    } else {
      // Só o simulador de teste varia a última resposta, sem editar a fixture.
      const body = localReads === 5 ? JSON.stringify({ users: [{ name: '<b>teste</b>', active: true }] })
        : files.get(req.url);
      res.writeHead(200, { 'content-type': 'application/json', 'cache-control': 'no-store' }).end(body);
    }
  } else if (req.method === 'GET' && ['/DSLens/fixtures/catalog.xml',
    '/DSLens/demo/offline/fixtures/catalog.xml'].includes(req.url)) {
    const online = req.url === '/DSLens/fixtures/catalog.xml';
    const count = online ? ++xmlReads : ++offlineXmlReads;
    const variable = '<catalog><book><title><![CDATA[<b>Lua</b>]]></title></book></catalog>';
    const data = count === (online ? 3 : 2) ? variable
      : online && count === 4 ? '<!DOCTYPE catalog><catalog/>' : files.get(req.url);
    res.writeHead(200, { 'content-type': 'application/xml; charset=utf-8', 'cache-control': 'no-store' }).end(data);
  } else if (req.method === 'GET' && req.url.startsWith('/DSLens/ci.html?')) {
    res.writeHead(200, { 'content-type': types['.html'], 'cache-control': 'no-store' }).end(files.get('/DSLens/ci.html'));
  } else if (req.method === 'GET' && /^\/DSLens\/suite\.html\?revision=[a-f0-9]{40}$/u.test(req.url)) {
    res.writeHead(200, { 'content-type': types['.html'], 'cache-control': 'no-store' }).end(files.get('/DSLens/suite.html'));
  } else if (files.has(req.url)) res.writeHead(200, {
    'content-type': types[extname(req.url)], 'cache-control': 'no-store',
  }).end(files.get(req.url));
  else res.writeHead(404).end();
});
const root = resolve('.runtime');
assert.equal(await realpath(root), root);
const profile = await mkdtemp(join(root, 'chrome-home-'));
try {
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  await promisify(execFile)(process.env.DSLENS_BROWSER_EXECUTABLE, [
    '--headless', '--dump-dom', '--no-first-run', '--disable-extensions', '--disable-sync',
    '--disable-background-networking', '--no-proxy-server', '--user-data-dir=' + profile,
    '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1',
    'http://127.0.0.1:' + server.address().port,
  ], { timeout: 30000, windowsHide: true });
  assert.equal(report, 'HOME_BROWSER_OK');
  assert.equal(requests, 2);
  assert.equal(reads, 13); // Inclui a fonte padrão da consulta por URL.
  assert.deepEqual(heads, [...Array(3).fill('/DSLens/fixtures/users.json'), '/DSLens/demo/offline/fixtures/users.json']);
  assert.equal(localReads, 15);
  assert.equal(xmlReads, 7);
  assert.equal(offlineXmlReads, 2);
  console.log(report);
} finally {
  server.closeAllConnections();
  server.close();
  await rm(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
}
