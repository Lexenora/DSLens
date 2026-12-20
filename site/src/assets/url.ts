/* Origem: https://github.com/Lexenora/DSLens | Autor: JeanCarloEM | MPL-2.0 https://mozilla.org/MPL/2.0/ */
import * as plugin from './plugin.js';
import { selectRequest, type RequestInfo } from './browser.js';

const get = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const expression = get<HTMLInputElement>('expression');
const path = get<HTMLInputElement>('path');
const format = get<HTMLSelectElement>('format');
const cancel = get<HTMLButtonElement>('cancel');
const output = get('output');
const source = get<HTMLAnchorElement>('source');
const statusLine = get('status');
const trace = get('trace');
let active: HTMLSpanElement | undefined;
plugin.disconnect(document);

function reset() {
  if (active) plugin.dispose(active);
  selectRequest();
  get('markup').replaceChildren();
  output.replaceChildren();
  active = undefined;
  cancel.disabled = true;
  output.removeAttribute('aria-busy');
  output.textContent = trace.textContent = '';
  source.hidden = true;
  source.removeAttribute('href');
  statusLine.textContent = 'Aguardando consulta.';
}
function update() {
  reset();
  path.disabled = get('pathRow').hidden = !/^https?:\/\//iu.test(expression.value.trim());
}
function example(button: HTMLButtonElement) {
  const url = new URL('../fixtures/' + button.dataset.file, location.href);
  expression.value = '$' + '{' + JSON.stringify(url.href) + '}' + button.dataset.path;
  format.value = '';
  update();
}

async function execute() {
  reset();
  const input = expression.value.trim();
  const query = path.disabled ? input : '$' + '{' + JSON.stringify(input) + '}' + path.value.trim();
  const request: RequestInfo = { query, preference: format.value, log: [] };
  const host = document.createElement('span');
  const slot = document.createElement('span');
  host.dataset.dslensPlugin = '';
  host.dataset.dslensExpression = query;
  slot.dataset.dslensResult = '';
  host.append(slot);
  const markup = get('markup');
  for (const token of host.outerHTML.split(/("[^"]*"|<\/?span|>)/gu)) {
    const part = document.createElement(token.startsWith('"') ? 'em' : token.startsWith('<') || token === '>' ? 'b' : 'span');
    part.textContent = token;
    markup.append(part);
  }
  active = host;
  selectRequest(request);
  cancel.disabled = false;
  output.setAttribute('aria-busy', 'true');
  statusLine.textContent = 'Consultando…';
  output.replaceChildren(host);
  try {
    const result = await plugin.process(host);
    if (active !== host) return;
    request.log.push(result.state === 'resolved' ? result.state : result.code);
    if (result.state === 'resolved') {
      statusLine.textContent = result.value === '' ? 'Consulta concluída. Texto vazio.' : 'Consulta concluída.';
    } else {
      output.replaceChildren();
      statusLine.textContent = result.code.includes('TIMEOUT') ? 'Tempo de consulta esgotado.'
        : request.failure || 'Sem resultado. Confira o formato e o seletor.';
    }
  } catch {
    if (active === host) {
      output.replaceChildren();
      statusLine.textContent = 'Falha ao executar a consulta.';
    }
  } finally {
    if (active === host) {
      selectRequest();
      cancel.disabled = true;
      output.removeAttribute('aria-busy');
      trace.textContent = request.log.join('\n');
      if (request.url) {
        source.href = request.url.href;
        source.hidden = false;
      }
    }
  }
}

document.querySelector('form')!.onsubmit = event => {
  event.preventDefault();
  void execute();
};
cancel.onclick = () => {
  reset();
  statusLine.textContent = 'Consulta cancelada.';
  expression.focus();
};
if ('DSLens' in window) {
  expression.oninput = update;
  path.oninput = format.onchange = reset;
  const examples = document.querySelectorAll<HTMLButtonElement>('[data-file]');
  examples.forEach(button => { button.onclick = () => { example(button); expression.focus(); }; });
  example(examples[0]!);
  document.querySelector<HTMLButtonElement>('[type=submit]')!.disabled = false;
} else statusLine.textContent = 'Falha ao carregar o DSLens.';
