/* Origem: https://github.com/Lexenora/DSLens | Autor: JeanCarloEM | MPL-2.0 https://mozilla.org/MPL/2.0/ */
const panel = document.querySelector<HTMLElement>('#panel')!;
const links = Array.from(document.querySelectorAll<HTMLAnchorElement>('#examples a'));
let current = 0;

/** Uma escolha posterior tem prioridade, mesmo se a fonte anterior for mais lenta. */
async function openExample(link: HTMLAnchorElement, selected: boolean) {
  const token = ++current;
  for (const item of links) {
    if (item === link) item.setAttribute('aria-current', 'true');
    else item.removeAttribute('aria-current');
  }
  panel.textContent = 'Carregando exemplo…';
  if (selected) panel.focus();
  panel.setAttribute('aria-busy', 'true');
  try {
    // Iniciar as dependências no mesmo ciclo da seleção, sem fetch antecipado na Home.
    const [{ render }] = await Promise.all([
      import('./site.js'),
      ...['./demo-core.js', './dslens.browser.min.js'].map(path => import(path)),
    ]);
    if (token !== current) return;
    const content = await render(link.hash.slice(1));
    if (token === current) panel.replaceChildren(content);
  } catch {
    if (token !== current) return;
    const retry = document.createElement('a');
    retry.href = location.href;
    retry.textContent = 'Recarregar a página';
    retry.addEventListener('click', event => {
      event.preventDefault();
      location.reload();
    });
    panel.replaceChildren('Falha ao carregar o exemplo. ', retry);
  } finally {
    if (token === current) panel.removeAttribute('aria-busy');
  }
}

function fromHash() {
  const link = links.find(item => (item.id ? '#' + item.id : item.hash) === location.hash);
  if (!link) return;
  if (link.id) return location.replace(link.href);
  document.getElementById('demo')?.scrollIntoView();
  void openExample(link, false);
}

for (const link of links) {
  if (link.id) continue;
  link.addEventListener('click', event => {
    if (event.button || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    history.replaceState(null, '', link.hash);
    void openExample(link, true);
  });
}
window.addEventListener('hashchange', fromHash);
fromHash();
