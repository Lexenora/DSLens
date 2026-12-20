/* Origem: https://github.com/Lexenora/DSLens | Autor: JeanCarloEM | MPL-2.0 https://mozilla.org/MPL/2.0/ */
import type * as PluginApi from '../../../package/dslens/dist/typescript/plugin.js';
type Plugin = typeof PluginApi;
const api = (window as Window & { DSLens?: { browserPlugin?: Plugin } }).DSLens?.browserPlugin;
const find = <T extends Element = Element>(selector: string) => document.querySelector<T>(selector);
const form = find<HTMLFormElement>('form')!;
const selector = find<HTMLInputElement>('#selector')!;
const transform = find<HTMLSelectElement>('#pipeline');
const fallback = find<HTMLInputElement>('#fallback');
if (transform && fallback) {
  const update = () => { fallback.disabled = !transform.querySelector('[data-fail]:checked'); };
  transform.onchange = update;
  update();
}
const source = find<HTMLAnchorElement>('#source')!;
const request = source.hasAttribute('data-head') ? ';{"method":"HEAD"}' : '';
const run = find<HTMLButtonElement>('[type="submit"]')!;
const cancel = find<HTMLButtonElement>('[type="button"]')!;
const statusLine = find('#status')!;
const output = find('#output')!;
const markup = find('#markup')!;
const trace = find('#trace')!;
function report(message: string, diagnostic = '') {
  statusLine.textContent = message;
  trace.textContent = diagnostic;
}

let current: HTMLSpanElement | undefined;

// Serializar antes da execução. O realce apenas colore tags e atributos do HTML como texto.
function showMarkup(host: HTMLSpanElement) {
  markup.replaceChildren();
  for (const token of host.outerHTML.split(/("[^"]*"|<\/?span|>)/gu)) {
    if (!token.startsWith('"') && !token.startsWith('<') && token !== '>') markup.append(token);
    else {
      const part = document.createElement(token.startsWith('"') ? 'em' : 'b');
      part.textContent = token;
      markup.append(part);
    }
  }
}

function clearHost() {
  if (current) api?.dispose(current);
  current = undefined;
  output.replaceChildren();
  output.removeAttribute('aria-busy');
  cancel.disabled = true;
}

async function execute(plugin: Plugin) {
  clearHost();
  const host = document.createElement('span');
  const slot = document.createElement('span');
  host.dataset.dslensPlugin = '';
  // Só a página de metadados usa HEAD. O campo fica fora da declaração da fonte.
  host.dataset.dslensExpression = '$' + '{' + JSON.stringify(source.href) + request + '}' + selector.value;
  slot.dataset.dslensResult = '';
  const pipeline = transform?.value;
  const substitute = fallback && !fallback.disabled;
  if (pipeline) {
    const options = substitute ? { pipeline, formulaKitPolicy: 'fail',
      formulaKitFallback: fallback.value || undefined } : { pipeline };
    host.dataset.dslensOptions = JSON.stringify(options);
    if (!substitute) slot.textContent = 'Nome indisponível';
  }
  host.append(slot);
  showMarkup(host);
  current = host;
  cancel.disabled = false;
  output.setAttribute('aria-busy', 'true');
  report('Consultando…');
  output.replaceChildren(host);
  try {
    const result = await plugin.process(host);
    if (current !== host) return;
    if (result.state === 'resolved') {
      report('Consulta concluída.', result.state);
    } else if (result.code === 'DSLENS_PLUGIN_DEPENDENCY_FORMULAKIT_UNAVAILABLE') {
      report(substitute ? 'Texto substituto aplicado.' :
        'Sem FormulaKit validado. O plugin manteve o texto original.', result.code);
    } else {
      clearHost();
      report('Confira o seletor e a fonte.', result.code);
      output.textContent = result.code;
    }
  } catch {
    if (current !== host) return;
    clearHost();
    report('Falha ao executar o plugin.');
  } finally {
    if (current === host) {
      output.removeAttribute('aria-busy');
      cancel.disabled = true;
    }
  }
}

form.onsubmit = event => {
  event.preventDefault();
  if (api) void execute(api);
};
cancel.onclick = () => {
  clearHost();
  report('Consulta cancelada.');
  selector.focus();
};
if (api) {
  run.disabled = false;
  report('Aguardando consulta.');
  // Somente o cenário local conhecido pode executar na abertura, sem ler seletores da URL.
  if (!transform && !request && source.origin === location.origin) {
    if (location.hash === '#ativos' && source.pathname.endsWith('/users.json')) {
      selector.value = 'all(.users[?(@.active = true)].name)';
      void execute(api);
    } else if (location.hash === '#titulo' && source.pathname.endsWith('/catalog.xml')) {
      selector.value = '.book.title.text()';
      void execute(api);
    }
  }
}
