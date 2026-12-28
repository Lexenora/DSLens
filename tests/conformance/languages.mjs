/* Origem: https://github.com/Lexenora/DSLens | Autor: JeanCarloEM | MPL-2.0 https://mozilla.org/MPL/2.0/ */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { posix } from 'node:path';
import { checkLanguages } from '../../scripts/site/check-languages.mjs';
import { edition, languages, reviewFile, switcher, verifyLanguages } from '../../scripts/site/languages.mjs';
import { loadHistory, portalFiles, render } from '../../scripts/site/portal.mjs';

const files = checkLanguages();
const reviewed = JSON.parse(readFileSync(reviewFile));
// O portal usa o snapshot de HEAD, enquanto checkLanguages cobre a árvore de trabalho.
const preview = loadHistory(false);
assert.equal(preview.states[0].entry, 'docs/i18n/en-US/README.md');
const home = new Map(portalFiles(preview)).get('index.html');
assert.ok(home.includes('<html lang="en-US">'));
assert.ok(home.includes('href="states/' + preview.latest + '/docs/i18n/en-US/RCF.md.html"'));
const state = { files, label: 'v1', revision: 'a'.repeat(40), digest: 'a'.repeat(64), entry: 'docs/i18n/en-US/README.md' };
const legacy = { ...state, label: 'v0', digest: 'b'.repeat(64), entry: 'README.md',
  files: new Map([['README.md', '# DSLens'], ['RCF.md', '# RCF']]) };

for (const name of [...files.keys()].filter(file => !file.startsWith('docs/i18n/'))) {
  for (const lang of Object.keys(languages)) {
    const file = edition(name, lang);
    const path = 'states/' + state.digest + '/' + file + '.html';
    const html = render(state, file, path, [state, legacy]);
    assert.ok(html.includes('<html lang="' + lang + '">'), file);
    assert.equal(html.match(/<a lang="[^"]+" hreflang=/gu)?.length, 3);
    assert.equal(html.match(/<link rel="alternate" hreflang=/gu)?.length, 3);
    for (const code of Object.keys(languages)) {
      const dest = posix.relative(posix.dirname(file), edition(name, code)) + '.html';
      assert.ok(html.includes('hreflang="' + code + '" href="' + dest + '"'), file + ' -> ' + dest);
    }
    assert.ok(html.includes(legacy.digest + '/' + (legacy.files.has(name) ? name : legacy.entry) + '.html'));
    const toc = html.split('id="documentos"')[1].split('</nav>')[0];
    assert.equal(toc.match(/aria-current="page"/gu)?.length, 1);
    assert.ok(toc.includes(posix.relative(posix.dirname(file), edition('RCF.md', lang)) + '.html'));
  }
}
assert.ok(!render(legacy, 'README.md', 'index.html', [legacy]).includes('hreflang'));
const changed = new Map(files);
const name = 'RCF.md';
const en = edition(name, 'en-US');
changed.delete(en);
assert.throws(() => verifyLanguages(changed, reviewed), /IDIOMA_AUSENTE/u);
changed.set(en, files.get(en).toString().replace('MUST', 'MAY'));
assert.throws(() => verifyLanguages(changed, reviewed, true), /IDIOMA_ESTRUTURA/u);
changed.set(en, files.get(en).toString().replace('MUST NOT', 'MUST'));
assert.throws(() => verifyLanguages(changed, reviewed, true), /IDIOMA_ESTRUTURA/u);
changed.set(en, files.get(en).toString().replace('Global RCF', 'RCF'));
assert.throws(() => verifyLanguages(changed, reviewed), /IDIOMA_REVISAO/u);
changed.set(en, files.get(en).toString().replace('rcf/python.md', 'rcf/rust.md'));
assert.throws(() => verifyLanguages(changed, reviewed, true), /IDIOMA_ESTRUTURA/u);
changed.set(en, files.get(en).toString().replace('`./AGENTS.md`', '`./other.md`'));
assert.throws(() => verifyLanguages(changed, reviewed, true), /IDIOMA_ESTRUTURA/u);
// Os mesmos caminhos, mas associados a requisitos diferentes.
changed.set(en, files.get(en).toString().replace('`./AGENTS.md`', '`./README.md`')
  .replace('→ `./README.md`', '→ `./AGENTS.md`'));
assert.throws(() => verifyLanguages(changed, reviewed, true), /IDIOMA_ESTRUTURA/u);
changed.set(en, files.get(en));
changed.set(name, files.get(name).toString().replace('autoridade', 'referência'));
assert.throws(() => verifyLanguages(changed, reviewed, true), /IDIOMA_DESATUALIZADO/u);
changed.set(name, files.get(name));
const readme = edition('README.md', 'es');
changed.set(readme, files.get(readme).toString().replace('npm install @jeancarloem/dslens', 'npm install otro'));
assert.throws(() => verifyLanguages(changed, reviewed, true), /IDIOMA_ESTRUTURA/u);
changed.set(readme, files.get(readme));
changed.set('docs/i18n/es/rcf/extra.md', '# Extra');
assert.throws(() => verifyLanguages(changed, reviewed), /IDIOMA_ORFAO/u);
changed.delete('docs/i18n/es/rcf/extra.md');
const extra = 'docs/rcf/extra.md';
changed.set(extra, '# Teste\n\n' + switcher(extra, 'pt-BR') + '\n\nNovo módulo.');
assert.throws(() => verifyLanguages(changed, reviewed, true), /IDIOMA_AUSENTE/u);
changed.delete(extra);
for (const lang of Object.keys(languages)) changed.delete(edition('docs/rcf/python.md', lang));
assert.throws(() => verifyLanguages(changed, reviewed), /IDIOMA_REGISTRO/u);
console.log('IDIOMAS_REGRESSAO_OK', files.size);
