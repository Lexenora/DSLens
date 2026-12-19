/* Origem: https://github.com/Lexenora/DSLens | Autor: JeanCarloEM | MPL-2.0 https://mozilla.org/MPL/2.0/ */
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFile, readdir } from 'node:fs/promises';
import { join } from 'node:path';
import { history, render } from '../../scripts/site/portal.mjs';

// O catálogo artificial é exclusivo deste teste, inclusive em clones rasos da CI.
const records = Array.from({ length: 12 }, (_, ref) => ({ label: 'teste-' + ref, ref }));
const snapshot = ref => ({
  digest: String(ref).padStart(64, '0'),
  revision: String(ref).padStart(40, '0'),
  entry: 'README.md',
  files: new Map([['README.md', Buffer.from('# Entrada\n\n<script>privado()</script>')]]),
});
const repeated = [...records, { label: 'repetida<&"', ref: 2 }];
const result = history(repeated, snapshot);
assert.equal(result.revisions.length, 13);
assert.equal(result.states.length, 10);
assert.deepEqual(result.states.map(s => Number(s.digest)), [2, 11, 10, 9, 8, 7, 6, 5, 4, 3]);
assert.equal(result.latest, snapshot(2).digest);
assert.equal(history(records.slice(0, 3), snapshot).states.length, 3);
assert.throws(() => history([], snapshot), /PORTAL_INVENTARIO/u);
assert.throws(() => history([...records, records[0]], snapshot), /PORTAL_ROTULO/u);
assert.throws(() => history(records, () => ({ ...snapshot(1), revision: 'invalida' })), /PORTAL_ESTADO/u);
const simulated = render(result.states[0], 'README.md', 'index.html', result.states);
assert.ok(simulated.includes('repetida&lt;&amp;&quot;'));
assert.ok(!simulated.includes('<script>') && !simulated.includes('>main<'));
assert.equal((simulated.match(/aria-current="true"/gu) ?? []).length, 1);
const current = result.states[0];
current.files.set('docs/guia.md', Buffer.from('# Guia'));
const detail = render(current, 'docs/guia.md', 'index.html', result.states);
assert.ok(detail.includes('/docs/guia.md.html" aria-current="true"'));
assert.ok(detail.includes(result.states[1].digest + '/README.md.html'));

// Confere a saída da suíte sob um subdiretório, incluindo destinos internos e âncoras.
const site = 'site/dist';
const folder = join(site, 'docs');
const manifest = JSON.parse(await readFile(join(folder, 'history.json'), 'utf8'));
const head = execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim();
assert.equal(manifest.mode, 'preview');
assert.equal(manifest.states.length, 1);
assert.equal(manifest.states[0].revision, head);
assert.equal(manifest.latest, manifest.states[0].digest);
const prefix = new URL('https://site.invalid/DSLens/');
const paths = new Set((await readdir(site, { recursive: true })).map(file => file.replaceAll('\\', '/')));
const pages = new Map();
assert.ok(paths.has('docs/index.html'));
assert.ok((await readFile(join(site, 'index.html'), 'utf8')).includes('href="./docs/index.html"'));
for (const name of paths) {
  if (!name.startsWith('docs/') || !name.endsWith('.html')) continue;
  const html = await readFile(join(site, name), 'utf8');
  const lang = name === 'docs/index.html' ? 'en-US' : name.match(/\/i18n\/(en-US|es)\//u)?.[1] ?? 'pt-BR';
  const [revision, versions] = {
    'pt-BR': ['Revisão', 'Versões'], 'en-US': ['Revision', 'Versions'], es: ['Revisión', 'Versiones'],
  }[lang];
  assert.ok(html.includes('<html lang="' + lang + '">'), name);
  assert.ok(html.includes('/blob/' + head + '/') && html.includes(revision + ' ' + head.slice(0, 10)));
  assert.ok(html.includes('<summary>') && html.includes('aria-label="' + versions + '"'));
  assert.ok(!/<script\b|\sonclick=/iu.test(html));
  pages.set(name, html);
}
assert.ok(pages.size > 2);
for (const [name, html] of pages) {
  for (const [, href] of html.matchAll(/(?:href|src)="([^"]+)"/gu)) {
    const url = new URL(href, new URL(name, prefix));
    if (url.origin !== prefix.origin) continue;
    assert.ok(url.pathname.startsWith(prefix.pathname), name);
    const destination = decodeURIComponent(url.pathname.slice(prefix.pathname.length));
    assert.ok(paths.has(destination), name + ' -> ' + destination);
    if (url.hash && pages.has(destination))
      assert.ok(pages.get(destination).includes('id="' + decodeURIComponent(url.hash.slice(1)) + '"'), href);
  }
}
console.log('PORTAL_OK', pages.size, manifest.latest);
