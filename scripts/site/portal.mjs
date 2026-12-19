/* Origem: https://github.com/Lexenora/DSLens | Autor: JeanCarloEM | MPL-2.0 https://mozilla.org/MPL/2.0/ */
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { join, posix } from 'node:path';
import { mkdir, writeFile } from 'node:fs/promises';

const root = process.cwd();
const require = createRequire(join(root, 'package.json'));
const portal = require('./.ia.rules/scenarios/content-publication/scripts/documentation-portal.js');
const { documentPage, localLink, relativeName } = require('./.ia.rules/core/runtime/scripts/document-markdown.js');
const { resolveRepositoryBoundary, assertRepositoryTarget } = require('./.ia.rules/core/runtime/scripts/repository-boundary.js');
const repo = 'https://github.com/Lexenora/DSLens';

/** A ordem cronológica vem do inventário oficial. A release mais recente nomeia cada estado. */
export function history(records, snapshot) {
  if (!Array.isArray(records) || !records.length) throw Error('PORTAL_INVENTARIO');
  const selected = new Map();
  const labels = new Set();
  const revisions = [];
  for (const { label, ref } of [...records].reverse()) {
    if (typeof label !== 'string' || !label.trim() || labels.has(label)) throw Error('PORTAL_ROTULO');
    labels.add(label);
    const state = snapshot(ref);
    const { digest, revision, entry, files } = state;
    if (!/^[a-f0-9]{64}$/u.test(digest) || !/^[a-f0-9]{40}$/u.test(revision) ||
        !files.has(entry)) throw Error('PORTAL_ESTADO');
    revisions.push({ label, revision, digest });
    if (!selected.has(digest) && selected.size < 10)
      selected.set(digest, { label, revision, digest, entry, files });
  }
  const states = [...selected.values()];
  return { latest: states[0].digest, states, revisions };
}

/** A prévia offline identifica HEAD. O build de publicação exige o inventário remoto real. */
export function loadHistory(published) {
  const cache = new Map();
  const snapshot = ref => {
    const view = portal.revisionView(root, ref, cache);
    if (portal.configuration(view).source) throw Error('PORTAL_ORIGEM_EXTERNA');
    return portal.snapshot(root, view.revision, cache);
  };
  if (!published) return { mode: 'preview', ...history([{ label: 'Prévia local', ref: 'HEAD' }], snapshot) };
  const releases = portal.publishedHistory(root);
  if (!Array.isArray(releases)) throw Error('PORTAL_INVENTARIO');
  if (releases.length) return { mode: 'releases', ...history(releases, snapshot) };
  const query = (path, field) => execFileSync('gh', ['api', 'repos/Lexenora/DSLens' + path, '--jq', field],
    { encoding: 'utf8', timeout: 30000, windowsHide: true }).trim();
  const label = query('', '.default_branch');
  if (!['main', 'master'].includes(label)) throw Error('PORTAL_PRIMARIA');
  const data = history([{ label, ref: 'refs/remotes/origin/' + label }], snapshot);
  if (data.states[0].revision !== query('/branches/' + label, '.commit.sha')) throw Error('PORTAL_REVISAO');
  return { mode: 'primary', ...data };
}

/** Protege títulos, nomes de versões e URLs interpolados no HTML estático. */
function escape(value) {
  return value.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;').replaceAll("'", '&#39;');
}

const encode = path => path.split('/').map(encodeURIComponent).join('/');
const isPage = file => /\.md$/iu.test(file);
const location = (state, file) => 'states/' + state.digest + '/' + relativeName(file) + (isPage(file) ? '.html' : '');
const categories = ['Uso', 'Referência técnica', 'RCF', 'API nativa'];
const category = file => file === 'RCF.md' || file.startsWith('docs/rcf/') ? 2 :
  file.startsWith('src/') ? 3 : file === 'README.md' || file.startsWith('docs/components/') ? 0 : 1;

/** Mantém o documento quando a versão alvo o contém e usa a entrada daquela versão caso contrário. */
export function render(state, file, destination, states) {
  const relative = path => encode(posix.relative(posix.dirname(destination), path));
  const page = (s, name) => relative(location(s, name));
  const revision = repo + '/blob/' + state.revision + '/';
  const rewrite = (href, attr) => {
    const link = localLink(file, href);
    if (!link) return attr === 'href' && /^(https?:|mailto:)/iu.test(href) ? href : null;
    const fragment = link.fragment ? '#' + encodeURIComponent(link.fragment) : '';
    if (state.files.has(link.name)) return page(state, link.name) + fragment;
    if (!link.name || attr !== 'href') return null;
    return revision + encode(relativeName(link.name)) + fragment;
  };
  const html = documentPage(state.files.get(file).toString('utf8'), rewrite).html;
  const options = states.map(s => '<a href="' + page(s, s.files.has(file) ? file : s.entry) + '"' +
    (s.digest === state.digest ? ' aria-current="true"' : '') + '>' + escape(s.label) + '</a>').join('');
  const pages = [...state.files.keys()].filter(isPage);
  const nav = categories.map((name, i) => {
    const links = pages.filter(path => category(path) === i).map(path => {
      const title = path === 'README.md' ? 'Visão geral' : path === 'RCF.md' ? 'Índice do RCF' :
        path.replace(/^(docs\/(components\/|rcf\/)?|src\/ts\/)/u, '').replace(/\.md$/iu, '');
      return '<a href="' + page(state, path) + '"' + (path === file ? ' aria-current="page"' : '') +
        '>' + escape(title) + '</a>';
    });
    return links.length ? '<h2>' + name + '</h2>' + links.join('') : '';
  }).join('');
  const source = file.startsWith('src/') ? file.slice(0, -3) : file;
  return `<!doctype html>
<html lang="pt-BR"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'self'; img-src 'self'; base-uri 'none'; form-action 'none'">
<title>${escape(file)} · ${escape(state.label)} · DSLens</title>
<link rel="stylesheet" href="${relative('../assets/portal.css')}">
</head><body>
<a class="skip" href="#conteudo">Pular para o conteúdo</a>
<header><a class="brand" href="${relative('../index.html')}">DSLens</a>
<a href="${relative('index.html')}">Documentação</a>
<a class="toc" href="#documentos">Índice</a>
<details><summary>Versão · ${escape(state.label)}</summary><nav aria-label="Versões">${options}</nav></details></header>
<div class="layout"><nav id="documentos" tabindex="-1" aria-label="Documentos">${nav}</nav>
<main id="conteudo" tabindex="-1"><p class="source">${escape(categories[category(file)])} ·
<a href="${revision + encode(source)}">Revisão ${state.revision.slice(0, 10)}</a></p>
${html}</main></div></body></html>\n`;
}

/** Enumera os bytes autorizados pelo snapshot para a escrita e a conferência do site. */
export function* portalFiles(data) {
  const { latest, mode, revisions, states } = data;
  if (!states.length || states[0].digest !== latest) throw Error('PORTAL_LATEST');
  for (const state of states) {
    for (const [file, bytes] of state.files) {
      const destination = location(state, file);
      if (!isPage(file) && !/\.(?:png|gif|jpe?g|webp|avif)$/iu.test(file)) throw Error('PORTAL_MIDIA');
      yield [destination, isPage(file) ? render(state, file, destination, states) : bytes];
    }
  }
  const choices = states.map(({ label, digest, revision }) => ({ label, digest, revision }));
  yield ['history.json', JSON.stringify({ mode, latest, states: choices, revisions }, null, 2) + '\n'];
  yield ['index.html', render(states[0], states[0].entry, 'index.html', states)];
}

/** Usa exclusivamente os arquivos do gerador oficial, sem copiar fontes internas ou o cache. */
export async function writePortal(output, data) {
  const boundary = resolveRepositoryBoundary(root);
  for (const [name, bytes] of portalFiles(data)) {
    const file = assertRepositoryTarget(boundary, join(output, relativeName(name)));
    await mkdir(join(file, '..'), { recursive: true });
    await writeFile(file, bytes, { flag: 'wx' });
  }
}
