/* Origem: https://github.com/Lexenora/DSLens | Autor: JeanCarloEM | MPL-2.0 https://mozilla.org/MPL/2.0/ */
import { readFile } from 'node:fs/promises';
import { transform } from 'esbuild';
import { resolveEcmascriptPolicy } from '../build/ecmascript-target.mjs';

// Só os arquivos textuais da Home passam pela transformação. Preservar o produto e as fixtures.
const client = new Map([
  ['site/src/assets/home.ts', 'ts'],
  ['site/src/assets/site.js', 'js'],
  ['demo/shared/demo-core.js', 'js'],
  ['site/src/assets/site.css', 'css'],
]);

/** Mantém os módulos separados e o código de exemplo dentro dos blocos pre. */
export async function sourceBytes(source) {
  const data = await readFile(source);
  if (source === 'site/src/assets/signal.svg')
    return Buffer.from(data.toString('utf8').replaceAll('\r\n', '\n'));
  if (source === 'site/src/index.html') {
    const html = data.toString('utf8').replaceAll('\r\n', '\n');
    const compact = html.replace(/^ +(?=<)/gmu, '');
    const literal = text => text.match(/<(?:pre|textarea|script|style)\b[^>]*>[\s\S]*?<\/(?:pre|textarea|script|style)>/giu);
    if (JSON.stringify(literal(html)) !== JSON.stringify(literal(compact))) throw Error('SITE_LITERAL');
    return Buffer.from(compact);
  }
  const loader = client.get(source);
  if (!loader) return data;
  const { target } = resolveEcmascriptPolicy(new Date().getUTCFullYear());
  const { code } = await transform(data, {
    loader, minify: true, charset: 'utf8',
    ...(loader === 'css' ? {} : { format: 'esm', target: target.toLowerCase() }),
    banner: '/* Origem: https://github.com/Lexenora/DSLens | Autor: JeanCarloEM | MPL-2.0 https://mozilla.org/MPL/2.0/ */',
  });
  return Buffer.from(code);
}
