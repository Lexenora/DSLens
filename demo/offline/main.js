/* Origem: https://github.com/jcempro/DSLens | Autor: JeanCarloEM | MPL-2.0 https://mozilla.org/MPL/2.0/ */
import { DSLENS_DEMO_EXAMPLES as examples, runDslensDemoExample } from '../shared/demo-core.js';
import { process as processHost, dispose } from '../../package/dslens/dist/javascript/plugin.js';

const list = document.querySelector('#examples');
const panel = document.querySelector('#panel');
const controls = document.querySelector('#json-options');
const users = examples.find(item => item.id === 'offline-users-json');
let current;
let revision = 0;

function element(tag, text) {
  const node = document.createElement(tag);
  node.textContent = text;
  return node;
}

function reset() {
  revision++;
  if (current) dispose(current);
  current = undefined;
  panel.replaceChildren();
  panel.removeAttribute('aria-busy');
}

async function render(example, selected, options) {
  reset();
  controls.hidden = example !== users;
  if (!options) controls.reset();
  const token = revision;
  for (const button of list.children) button.setAttribute('aria-pressed', String(button.id === example.id));
  const source = element('a', example.sourceLabel);
  source.href = example.sourceUrl;
  const details = element('p', example.classification + ' · ' + example.format + ' · ');
  details.append(source);
  const status = element('p', 'Carregando…');
  const cancel = element('button', 'Cancelar consulta');
  cancel.type = 'button';
  const code = document.createElement('pre');
  const output = document.createElement('pre');
  panel.append(element('h2', example.title), details, code, status, output);
  if (selected) panel.focus();
  panel.setAttribute('aria-busy', 'true');
  const started = performance.now();
  try {
    if (example.mode === 'source') {
      const host = document.createElement('span');
      const slot = document.createElement('span');
      host.dataset.dslensPlugin = '';
      const request = example.method === 'HEAD' ? ';{"method":"HEAD"}' : '';
      host.dataset.dslensExpression = example.classification === 'live' ? example.command
        : '$' + '{' + JSON.stringify(source.href) + request + '}' + (options?.selector || example.command);
      slot.dataset.dslensResult = '';
      if (options?.pipeline) {
        host.dataset.dslensOptions = JSON.stringify({ pipeline: options.pipeline });
        slot.textContent = 'Nome indisponível';
      }
      host.append(slot);
      // Exibir o HTML do próprio host como texto, sem interpretar a resposta da fonte.
      for (const part of host.outerHTML.split(/("[^"]*")/gu))
        code.append(part.startsWith('"') ? element('strong', part) : part);
      current = host;
      status.after(cancel);
      cancel.addEventListener('click', () => {
        if (token !== revision || current !== host || !panel.contains(cancel)) return;
        revision++;
        dispose(host);
        current = undefined;
        output.remove();
        cancel.remove();
        status.textContent = 'Consulta cancelada.';
        panel.removeAttribute('aria-busy');
        document.getElementById(example.id).focus();
      }, { once: true });
      output.append(host);
      const rendered = await processHost(host);
      if (revision !== token) return;
      if (options?.pipeline && rendered.code === 'DSLENS_PLUGIN_DEPENDENCY_FORMULAKIT_UNAVAILABLE') {
        status.textContent = 'Sem FormulaKit validado. O plugin manteve o texto original. ';
        status.append(element('code', rendered.code));
        return;
      }
      if (rendered.state !== 'resolved') {
        dispose(host);
        current = undefined;
        output.textContent = rendered.code;
        status.textContent = 'Consulta indisponível.';
        return;
      }
    } else {
      code.textContent = example.command;
      const report = await runDslensDemoExample(example);
      if (revision !== token) return;
      status.textContent = report.note;
      output.remove();
      return;
    }
    status.textContent = 'Consulta concluída em ' + Math.round(performance.now() - started) + ' ms.';
  } catch {
    if (revision !== token) return;
    if (current) dispose(current);
    current = undefined;
    output.remove();
    status.textContent = 'Falha ao executar o exemplo.';
  } finally {
    if (revision === token) {
      if (document.activeElement === cancel) panel.focus();
      cancel.remove();
      panel.removeAttribute('aria-busy');
    }
  }
}

controls.addEventListener('submit', event => {
  event.preventDefault();
  if (controls.hidden) return;
  void render(users, true, {
    selector: controls.querySelector('#field').value,
    pipeline: controls.querySelector('#pipeline').value,
  });
});

for (const example of examples) {
  const button = element('button', example.title);
  button.type = 'button';
  button.id = example.id;
  button.addEventListener('click', () => void render(example, true));
  list.append(button);
}

// Um fragmento vindo de terceiros nunca autoriza a consulta externa.
const initial = examples.find(item => item.id === location.hash.slice(1));
if (initial?.classification === 'live') {
  panel.textContent = 'Selecione o botão da licença para consultar o GitHub.';
} else {
  await render(initial ?? users, false);
}
