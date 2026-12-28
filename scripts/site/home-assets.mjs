/* Origem: https://github.com/Lexenora/DSLens | Autor: JeanCarloEM | MPL-2.0 https://mozilla.org/MPL/2.0/ */
import { publicPage } from './identity.mjs';
import { readAsset } from './asset-file.mjs';
import { compileStyles } from '../../site/styles.mjs';
import { build, transform } from 'esbuild';
import markdown from '../../.ia.rules/core/runtime/scripts/document-markdown.js';
import { resolveEcmascriptPolicy } from '../build/ecmascript-target.mjs';

// Só os arquivos textuais da Home e das consultas passam pela transformação. Preservar o produto e as fixtures.
const client = new Map([
  ['site/operator/start.ts', 'ts'],
  ['site/src/assets/ci.ts', 'ts'],
  ['site/src/assets/suite.ts', 'ts'],
  ['site/src/assets/suite.scss', 'css'],
  ['site/src/assets/query.ts', 'ts'],
  ['site/src/assets/url.ts', 'ts'],
  ['site/src/assets/browser.ts', 'ts'],
  ['site/src/assets/query.scss', 'css'],
  ['site/src/assets/home.ts', 'ts'],
  ['site/src/assets/site.tsx', 'tsx'],
  ['demo/shared/demo-core.js', 'js'],
  ['site/src/assets/site.scss', 'css'],
]);

/** A remoção de recuos não pode alterar trechos literais. */
export function compactHtml(html) {
  const blocks = [];
  // Em texto bruto, somente o fechamento do próprio elemento encerra a proteção.
  const tokens = /^ +(?=<)|<(\/?)(pre|textarea|script|style|template)(?=[\s/>])/gimu;
  const compact = html.replace(tokens, (token, closing, name) => {
    if (!name) return blocks.length ? token : '';
    const tag = name.toLowerCase();
    const current = blocks.at(-1);
    if (current && current !== 'template' && current !== 'pre' && (!closing || tag !== current))
      return token;
    if (!closing) blocks.push(tag);
    else if (blocks.pop() !== tag) throw Error('SITE_LITERAL');
    return token;
  });
  if (blocks.length) throw Error('SITE_LITERAL');
  return compact;
}

/** Mantém os módulos separados e o código de exemplo dentro dos blocos pre. */
export async function sourceBytes(source) {
  let data = await readAsset(source);
  if (source.startsWith('site/src/') && source.endsWith('.html'))
    data = Buffer.from(publicPage(source.slice('site/src/'.length), data.toString('utf8')));
  if (source === 'site/src/uso.html') {
    const guide = (await readAsset('README.md')).toString('utf8').replaceAll('\r\n', '\n')
      .split('\n## Uso por linguagem\n')[1]?.split('\n## ')[0];
    if (!guide || !data.includes('<!-- exemplos-do-readme -->')) throw Error('SITE_EXEMPLOS');
    const { html } = markdown.documentPage(guide);
    return Buffer.from(data.toString('utf8').replaceAll('\r\n', '\n').replace('<!-- exemplos-do-readme -->', () => html));
  }
  if (source === 'site/src/assets/yaml.ts') {
    const { target } = resolveEcmascriptPolicy(new Date().getUTCFullYear());
    const result = await build({
      entryPoints: [source], format: 'esm', platform: 'browser', bundle: true, write: false,
      minify: true, target: target.toLowerCase(), legalComments: 'inline',
    });
    return Buffer.from(result.outputFiles[0].contents);
  }
  if (source === 'site/src/assets/signal.svg')
    return Buffer.from(data.toString('utf8').replaceAll('\r\n', '\n'));
  if (['site/src/index.html', 'site/src/suite.html', 'site/src/ci.html', 'site/src/demos/json.html', 'site/src/demos/github.html',
    'site/src/demos/head.html', 'site/src/demos/pipeline.html', 'site/src/demos/xml.html'].includes(source)) {
    const html = data.toString('utf8').replaceAll('\r\n', '\n');
    return Buffer.from(compactHtml(html));
  }
  const loader = client.get(source);
  if (!loader) return data;
  const { target } = resolveEcmascriptPolicy(new Date().getUTCFullYear());
  const input = loader === 'css'
    ? compileStyles(data, await readAsset('site/src/assets/_base.scss'))
    : data;
  const { code } = await transform(input, {
    loader, minify: true, charset: 'utf8',
    ...(loader === 'css' ? {} : { format: 'esm', target: target.toLowerCase() }),
    banner: '/* Origem: https://github.com/Lexenora/DSLens | Autor: JeanCarloEM | MPL-2.0 https://mozilla.org/MPL/2.0/ */',
  });
  return Buffer.from(code);
}
