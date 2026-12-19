/* Origem: https://github.com/Lexenora/DSLens | Autor: JeanCarloEM | MPL-2.0 https://mozilla.org/MPL/2.0/ */
import { readAsset } from './asset-file.mjs';
import { compileStyles } from '../../site/styles.mjs';
import { transform } from 'esbuild';
import { resolveEcmascriptPolicy } from '../build/ecmascript-target.mjs';

// Só os arquivos textuais da Home e das consultas passam pela transformação. Preservar o produto e as fixtures.
const client = new Map([
  ['site/operator/start.ts', 'ts'],
  ['site/src/assets/ci.ts', 'ts'],
  ['site/src/assets/suite.ts', 'ts'],
  ['site/src/assets/suite.scss', 'css'],
  ['site/src/assets/query.ts', 'ts'],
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
  const data = await readAsset(source);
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
