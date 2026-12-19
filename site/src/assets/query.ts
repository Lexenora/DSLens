/* Origem: https://github.com/Lexenora/DSLens | Autor: JeanCarloEM | MPL-2.0 https://mozilla.org/MPL/2.0/ */
import type * as PluginApi from '../../../package/dslens/dist/typescript/plugin.js';
type Plugin = typeof PluginApi;
const api = (window as Window & { DSLens?: { browserPlugin?: Plugin } }).DSLens?.browserPlugin;
const form = document.querySelector('form')!;
const selector = document.querySelector<HTMLInputElement>('#selector')!;
const transform = document.querySelector<HTMLSelectElement>('#pipeline');
const source = document.querySelector<HTMLAnchorElement>('#source')!;
const run = document.querySelector<HTMLButtonElement>('[type="submit"]')!;
const cancel = document.querySelector<HTMLButtonElement>('[type="button"]')!;
const statusLine = document.querySelector('#status')!;
const output = document.querySelector('#output')!;
const markup = document.querySelector('#markup')!;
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
  // A origem e o método são fixos. O campo só participa do seletor após o fechamento da fonte.
  host.dataset.dslensExpression = '$' + '{' + JSON.stringify(source.href) + '}' + selector.value;
  slot.dataset.dslensResult = '';
  const pipeline = transform?.value;
  if (pipeline) {
    host.dataset.dslensOptions = JSON.stringify({ pipeline });
    slot.textContent = 'Nome indisponível';
  }
  host.append(slot);
  showMarkup(host);
  current = host;
  cancel.disabled = false;
  output.setAttribute('aria-busy', 'true');
  statusLine.textContent = 'Consultando…';
  output.replaceChildren(host);
  try {
    const result = await plugin.process(host);
    if (current !== host) return;
    if (result.state === 'resolved') {
      statusLine.textContent = 'Consulta concluída.';
    } else if (result.code === 'DSLENS_PLUGIN_DEPENDENCY_FORMULAKIT_UNAVAILABLE') {
      statusLine.textContent = 'Sem FormulaKit validado. O plugin manteve o texto original.';
    } else {
      clearHost();
      statusLine.textContent = 'Confira o seletor e a fonte.';
      output.textContent = result.code;
    }
  } catch {
    if (current !== host) return;
    clearHost();
    statusLine.textContent = 'Falha ao executar o plugin.';
  } finally {
    if (current === host) {
      output.removeAttribute('aria-busy');
      cancel.disabled = true;
    }
  }
}

form.addEventListener('submit', event => {
  event.preventDefault();
  if (api) void execute(api);
});
cancel.addEventListener('click', () => {
  clearHost();
  statusLine.textContent = 'Consulta cancelada.';
  selector.focus();
});
if (api) {
  run.disabled = false;
  statusLine.textContent = 'Aguardando consulta.';
  // Somente o cenário local conhecido pode executar na abertura, sem ler seletores da URL.
  if (!transform && source.origin === location.origin) {
    if (location.hash === '#ativos' && source.pathname.endsWith('/users.json')) {
      selector.value = 'all(.users[?(@.active = true)].name)';
      void execute(api);
    } else if (location.hash === '#titulo' && source.pathname.endsWith('/catalog.xml')) {
      selector.value = '.book.title.text()';
      void execute(api);
    }
  }
}
