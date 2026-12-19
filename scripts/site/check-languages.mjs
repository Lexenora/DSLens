/* Origem: https://github.com/Lexenora/DSLens | Autor: JeanCarloEM | MPL-2.0 https://mozilla.org/MPL/2.0/ */
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import boundary from '../../.ia.rules/core/runtime/scripts/repository-boundary.js';
import markdown from '../../.ia.rules/core/runtime/scripts/document-markdown.js';
import { edition, languages, reviewFile, verifyLanguages } from './languages.mjs';

const root = boundary.resolveRepositoryBoundary(fileURLToPath(new URL('../../', import.meta.url)));
const target = path => boundary.assertRepositoryTarget(root, path, { allowHardlink: true });
const view = {
  read: name => readFileSync(target(name)),
  exists: name => existsSync(target(name)),
  list(name) {
    if (!view.exists(name)) return [];
    return readdirSync(target(name), { withFileTypes: true }).flatMap(item => {
      const path = name + '/' + item.name;
      return item.isDirectory() ? view.list(path) : [path];
    });
  },
};

/** Verifica também mudanças ainda sem commit. O portal publicado lê os blobs da própria revisão. */
export function checkLanguages(accept = false) {
  const { rcf } = JSON.parse(view.read('config/documentation.json'));
  const paths = ['README.md', ...markdown.inspectRcf(view, rcf).files, ...view.list('docs/i18n').filter(file => file !== reviewFile)];
  const files = new Map(paths.map(path => [path, view.read(path)]));
  const reviewed = view.exists(reviewFile) ? JSON.parse(view.read(reviewFile)) : {};
  const hashes = verifyLanguages(files, reviewed, accept);
  for (const [file, bytes] of files) {
    for (const { href } of markdown.documentPage(bytes.toString()).links) {
      const link = markdown.localLink(file, href);
      if (link && !view.exists(link.name)) throw Error('IDIOMA_DESTINO: ' + file + ' -> ' + href);
      if (link?.fragment && files.has(link.name) &&
          !markdown.documentPage(files.get(link.name).toString()).anchors.has(link.fragment))
        throw Error('IDIOMA_ANCORA: ' + file + ' -> ' + href);
    }
  }
  if (!accept) {
    for (const lang of Object.keys(languages)) {
      const name = edition('README.md', lang);
      const normalize = bytes => bytes.toString('utf8').replaceAll('\r\n', '\n');
      if (normalize(view.read('package/dslens/' + name)) !== normalize(files.get(name)))
        throw Error('IDIOMA_PACOTE: ' + name + ' — npm run build:dslens');
    }
  }
  if (accept) boundary.replaceRepositoryFile(root, reviewFile, JSON.stringify(hashes, null, 2) + '\n');
  return files;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  if (args.length && (args.length !== 1 || args[0] !== '--reviewed')) throw Error('IDIOMA_ARGUMENTOS');
  try {
    console.log('IDIOMAS_OK', checkLanguages(args[0] === '--reviewed').size);
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
