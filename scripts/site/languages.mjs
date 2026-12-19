/* Origem: https://github.com/Lexenora/DSLens | Autor: JeanCarloEM | MPL-2.0 https://mozilla.org/MPL/2.0/ */
import { posix } from 'node:path';
import { createHash } from 'node:crypto';
import markdown from '../../.ia.rules/core/runtime/scripts/document-markdown.js';

export const languages = { 'pt-BR': 'Português (Brasil)', 'en-US': 'English (US)', es: 'Español' };
export const defaultLanguage = 'en-US';
const root = 'docs/i18n/';
export const reviewFile = root + 'review.json';
const scope = file => ['README.md', 'RCF.md'].includes(file) ||
  (file.startsWith('docs/rcf/') && /\.md$/iu.test(file));

/** Mantém o nome lógico dos documentos em qualquer idioma. */
export function identify(file) {
  const match = /^docs\/i18n\/(en-US|es)\/(.+)$/u.exec(file);
  if (!match) return { name: file, lang: 'pt-BR' };
  return { name: match[2].replace(/^rcf\//u, 'docs/rcf/'), lang: match[1] };
}

export function edition(name, lang) {
  if (lang === 'pt-BR' || !scope(name)) return name;
  return root + lang + '/' + name.replace(/^docs\/rcf\//u, 'rcf/');
}

/** O seletor em Markdown também funciona na revisão Git e no ZIP offline. */
export function switcher(name, lang) {
  const from = posix.dirname(edition(name, lang));
  return Object.entries(languages).map(([code, label]) => code === lang
    ? '**' + label + '**'
    : '[' + label + '](' + posix.relative(from, edition(name, code)) + ')').join(' · ');
}

// Aproximação por parágrafo. A equivalência de sentido ainda exige revisão bilíngue.
const mode = {
  'pt-BR': /(?:\b(?:(?:NÃO|Não|não) |[Nn]enhuma? (?:[\p{L}/]+ ){0,3}))?\b(?:DEVEM?|PODEM?|DEVERIAM?|OPCIONAL)\b/gu,
  'en-US': /\b(?:MUST|SHOULD|MAY|OPTIONAL)\b(?: NOT)?/gu,
  es: /(?:\b(?:(?:NO|No|no|tampoco) (?:SE )?|Ning(?:uno|una|ún) (?:[\p{L}]+ ){0,3}))?\b(?:DEBEN?|PUEDEN?|DEBERÍAN?|OPCIONAL)\b/gu,
};
function requirements(body, lang) {
  return body.split(/\n\s*\n/u).map(p => (p.match(mode[lang]) ?? []).map(word => {
    const negated = /^(?:NÃO|Não|não|NO|No|no|[Nn]enhum|Ning|tampoco)| NOT$/u.test(word);
    if (/OPCIONAL|OPTIONAL/u.test(word)) return 'optional';
    if (/DEVERIA|DEBERÍA|SHOULD/u.test(word)) return negated ? 'should not' : 'should';
    if (!negated && /PODE|PUEDE|MAY/u.test(word)) return 'may';
    return negated ? 'must not' : 'must';
  }).sort().join(','));
}

// Compara a estrutura sem impor a mesma ordem de palavras às traduções.
function signature(body, file, lang) {
  const { html, links } = markdown.documentPage(body);
  const block = /<(?:h[1-6]|p|li|ul|ol|table|tr|td|th|blockquote|pre)\b/gu;
  const structure = html.match(block);
  const examples = html.match(/<pre>[\s\S]*?<\/pre>/gu);
  // A tradução pode reordenar termos no bloco, sem transferi-los para outra instrução.
  const code = html.split(block).map(part => part.match(/<code>[^<]*<\/code>/gu)?.sort());
  const targets = links.map(({ href, image }) => {
    const target = markdown.localLink(file, href);
    if (!target) return [image, href];
    const { name } = identify(target.name);
    if (edition(name, lang) !== target.name) throw Error('IDIOMA_LINK: ' + file + ' -> ' + href);
    return [image, name, target.fragment];
  });
  const obligations = identify(file).name === 'README.md' ? null : requirements(body, lang);
  const references = body.match(/\[(?:PENDENTE-CODIGO|\d{6,})\]/gu);
  return JSON.stringify([structure, examples, targets, code, obligations, references]);
}

/** Só o aceite explícito após revisão editorial atualiza os hashes UTF-8/LF. */
export function verifyLanguages(files, reviewed, accept = false) {
  const hashes = {};
  const expected = new Set();
  const names = [...files.keys()].filter(scope).sort();
  if (!names.includes('README.md') || !names.includes('RCF.md')) throw Error('IDIOMA_ENTRADA');
  for (const name of names) {
    const bodies = new Set();
    let original;
    for (const lang of Object.keys(languages)) {
      const file = edition(name, lang);
      expected.add(file);
      const text = files.get(file)?.toString('utf8').replaceAll('\r\n', '\n');
      if (!text) throw Error('IDIOMA_AUSENTE: ' + file);
      const [title, blank, menu, gap, ...lines] = text.split('\n');
      if (!title.startsWith('# ') || blank || gap || menu !== switcher(name, lang))
        throw Error('IDIOMA_MENU: ' + file);
      const body = lines.join('\n').trim();
      if (!body || bodies.has(body)) throw Error('IDIOMA_CONTEUDO: ' + file);
      bodies.add(body);
      const value = signature(body, file, lang);
      original ??= value;
      if (original !== value) throw Error('IDIOMA_ESTRUTURA: ' + file);
      hashes[file] = createHash('sha256').update(text).digest('hex');
      if (!accept && hashes[file] !== reviewed[file]) throw Error('IDIOMA_REVISAO: ' + file);
      if (accept && lang !== 'pt-BR' && reviewed[name] && reviewed[name] !== hashes[name] &&
          reviewed[file] === hashes[file]) throw Error('IDIOMA_DESATUALIZADO: ' + file);
    }
  }
  for (const file of files.keys())
    if (file.startsWith(root) && !expected.has(file)) throw Error('IDIOMA_ORFAO: ' + file);
  if (!accept && Object.keys(reviewed).some(file => !expected.has(file))) throw Error('IDIOMA_REGISTRO');
  return hashes;
}
