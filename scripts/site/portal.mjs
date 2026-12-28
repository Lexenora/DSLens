/* Origem: https://github.com/Lexenora/DSLens | Autor: JeanCarloEM | MPL-2.0 https://mozilla.org/MPL/2.0/ */
import { metadata, signature, origin } from './identity.mjs';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { join, posix } from 'node:path';
import { mkdir, writeFile } from 'node:fs/promises';
import { defaultLanguage, edition, identify, languages, reviewFile, switcher, verifyLanguages } from './languages.mjs';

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
    const state = portal.snapshot(root, view.revision, cache);
    // As revisões anteriores à adoção conservam as fontes originais.
    if (view.exists(reviewFile) || view.exists('docs/i18n')) {
      verifyLanguages(state.files, JSON.parse(view.read(reviewFile)));
      state.entry = edition(state.entry, defaultLanguage);
    }
    return state;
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
const labels = {
  'pt-BR': {
    groups: ['Uso', 'Referência técnica', 'RCF', 'API nativa'], overview: 'Visão geral',
    index: 'Índice do RCF', skip: 'Pular para o conteúdo', docs: 'Documentação', toc: 'Índice',
    version: 'Versão', versions: 'Versões', pages: 'Documentos', revision: 'Revisão', language: 'Idioma',
  },
  'en-US': {
    groups: ['Usage', 'Technical reference', 'RCF', 'Native API'], overview: 'Overview',
    index: 'RCF index', skip: 'Skip to content', docs: 'Documentation', toc: 'Contents',
    version: 'Version', versions: 'Versions', pages: 'Documents', revision: 'Revision', language: 'Language',
  },
  es: {
    groups: ['Uso', 'Referencia técnica', 'RCF', 'API nativa'], overview: 'Descripción general',
    index: 'Índice del RCF', skip: 'Ir al contenido', docs: 'Documentación', toc: 'Índice',
    version: 'Versión', versions: 'Versiones', pages: 'Documentos', revision: 'Revisión', language: 'Idioma',
  },
};
const category = file => file === 'RCF.md' || file.startsWith('docs/rcf/') ? 2 :
  file.startsWith('src/') ? 3 : file === 'README.md' || file.startsWith('docs/components/') ? 0 : 1;

/** Mantém o documento quando a versão alvo o contém e usa a entrada daquela versão caso contrário. */
export function render(state, file, destination, states) {
  const relative = path => encode(posix.relative(posix.dirname(destination), path));
  const page = (s, name) => relative(location(s, name));
  const { name, lang } = identify(file);
  const ui = labels[lang];
  const translated = state.files.has(edition(name, defaultLanguage)) && edition(name, defaultLanguage) !== name;
  const preferred = translated ? lang : defaultLanguage;
  const target = (s, path) => {
    const choice = edition(path, preferred);
    return s.files.has(choice) ? choice : s.files.has(path) ? path : s.entry;
  };
  const revision = repo + '/blob/' + state.revision + '/';
  const rewrite = (href, attr) => {
    const link = localLink(file, href);
    if (!link) return attr === 'href' && /^(https?:|mailto:)/iu.test(href) ? href : null;
    const fragment = link.fragment ? '#' + encodeURIComponent(link.fragment) : '';
    if (state.files.has(link.name)) return page(state, translated || fragment ? link.name : target(state, link.name)) + fragment;
    if (!link.name || attr !== 'href') return null;
    return revision + encode(relativeName(link.name)) + fragment;
  };
  const body = state.files.get(file).toString('utf8').replaceAll('\r\n', '\n');
  const html = documentPage(translated ? body.replace(switcher(name, lang) + '\n\n', '') : body, rewrite).html;
  const menu = translated ? '<nav class="languages" aria-label="' + ui.language + '">' +
    Object.entries(languages).map(([code, label]) => '<a lang="' + code + '" hreflang="' + code +
      '" href="' + page(state, edition(name, code)) + '"' + (lang === code ? ' aria-current="page"' : '') +
      '>' + label + '</a>').join('') + '</nav>' : '';
  const options = states.map(s => '<a href="' + page(s, target(s, name)) + '"' +
    (s.digest === state.digest ? ' aria-current="true"' : '') + '>' + escape(s.label) + '</a>').join('');
  const pages = [...state.files.keys()].filter(path => isPage(path) && identify(path).name === path);
  const nav = ui.groups.map((group, i) => {
    const links = pages.filter(path => category(path) === i).map(path => {
      const destination = target(state, path);
      const heading = path.startsWith('docs/rcf/') && translated
        ? state.files.get(destination).toString('utf8').match(/^# (?:Sub-RCF — )?([^\r\n]+)/u)?.[1] : null;
      const title = path === 'README.md' ? ui.overview : path === 'RCF.md' ? ui.index :
        heading ?? path.replace(/^(docs\/(components\/|rcf\/)?|src\/ts\/)/u, '').replace(/\.md$/iu, '');
      return '<a href="' + page(state, destination) + '"' + (path === name ? ' aria-current="page"' : '') +
        '>' + escape(title) + '</a>';
    });
    return links.length ? '<h2>' + group + '</h2>' + links.join('') : '';
  }).join('');
  const source = file.startsWith('src/') ? file.slice(0, -3) : file;
  const rootPath = relative('..') + '/';
  const canonical = path => path === location(states[0], states[0].entry) || path === 'index.html'
    ? 'docs/' : 'docs/' + encode(path);
  const heading = name === 'README.md' ? ui.docs : body.match(/^# +(.+)$/mu)?.[1] || name;
  const title = escape(heading) + ' · DSLens · ' + escape(state.label);
  const overview = {
    'pt-BR': 'Instalação, seletores e exemplos para consultar JSON, XML e YAML com DSLens.',
    'en-US': 'Install DSLens and explore selectors and examples for querying JSON, XML and YAML.',
    es: 'Instala DSLens y consulta ejemplos de selectores para JSON, XML y YAML.',
  };
  const description = name === 'README.md' ? overview[lang] : ui.docs + ' · ' + title;
  const alternates = translated ? Object.keys(languages).filter(code => state.files.has(edition(name, code)))
    .map(code => '<link rel="alternate" hreflang="' + code + '" href="' + origin +
      canonical(location(state, edition(name, code))) + '">').join('\n') : '';
  return `<!doctype html>
<html lang="${lang}"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'self'; img-src 'self'; manifest-src 'self'; base-uri 'none'; form-action 'none'">
<title>${title}</title>
${metadata(rootPath, canonical(destination), title, description, lang)}
${alternates}
<link rel="stylesheet" href="${relative('../assets/portal.css')}">
</head><body>
<a class="skip" href="#conteudo">${ui.skip}</a>
<header><a class="brand" href="${relative('../index.html')}">${signature(rootPath, true)}</a>
<a href="${translated ? page(state, target(state, 'README.md')) : relative('index.html')}">${ui.docs}</a>
<a class="toc" href="#documentos">${ui.toc}</a>
<details><summary>${ui.version} · ${escape(state.label)}</summary><nav aria-label="${ui.versions}">${options}</nav></details></header>
<div class="layout"><nav id="documentos" tabindex="-1" aria-label="${ui.pages}">${nav}</nav>
<main id="conteudo" tabindex="-1">${menu}<p class="source">${escape(ui.groups[category(name)])} ·
<a href="${revision + encode(source)}">${ui.revision} ${state.revision.slice(0, 10)}</a></p>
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
