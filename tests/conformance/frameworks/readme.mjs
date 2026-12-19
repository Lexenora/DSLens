/* Origem: https://github.com/Lexenora/DSLens | JeanCarloEM (https://jeancarloem.com)
 * Uso, cópia e distribuição sob MPL-2.0 https://mozilla.org/MPL/2.0/ | RCF do plugin §§3 e 8 */
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { build } from 'esbuild';

/** Compila os exemplos publicados com o cliente real. A execução fica no navegador. */
export async function buildExamples(client, combined = false) {
  const base = 'package/dslens';
  const source = await readFile('README.md', 'utf8');
  assert.equal(await readFile(base + '/README.md', 'utf8'), source);
  const usage = source
    .split(/^## Modo de uso\r?$/m)[1]
    .split(/^## /m)[0];
  const blocks = [
    ...usage.matchAll(/^```(js|html)\r?\n([\s\S]*?)\r?\n```\r?$/gm),
  ];
  assert.deepEqual(
    blocks.map((b) => b[1]),
    ['js', 'html', 'js', 'js', 'js'],
  );
  const [core, html, manual, react, preact] = blocks.map((b) => b[2]);
  assert.ok(html.includes('https://example.org/dados.json'));
  // A alternativa do README deve manter o mesmo nome usado nas chamadas manuais.
  const alternate = usage.match(
    /`(import [^`\r\n]+ from '@jeancarloem\/dslens\/all-in-one';)`/u,
  );
  assert.ok(alternate, 'import combinado ausente');
  const imports = /^import .*;\r?\nimport .*;/u;
  assert.match(manual, imports);
  const example =
    combined ? manual.replace(imports, alternate[1]) : manual;
  const variant = client + (combined ? '-all' : '');
  const isReact = client === 'react';
  const adapter =
    isReact ? react : (
      react.replace(/^import .+ from 'react';/, preact)
    );
  const mount =
    isReact ?
      `import { createRoot } from 'react-dom/client';
  const root=createRoot(container);
  const render=node=>root.render(node);
  const unmount=()=>root.unmount();`
    : `import { render as update } from 'preact';
  const render=node=>update(node,container);
  const unmount=()=>render(null);`;
  const pkg = JSON.parse(
    await readFile(base + '/package.json', 'utf8'),
  );
  const alias = {};
  for (const key of [
    'browser',
    'plugin',
    'plugin.css',
    'all-in-one',
  ]) {
    const entry = pkg.exports['./' + key];
    const path = entry.import ?? entry;
    assert.match(path, /^\.\/dist\/(javascript|css)\/[a-z.-]+$/);
    alias[pkg.name + '/' + key] = resolve(base, path);
  }
  const contents = `
  ${core}
  const container=document.body.appendChild(document.createElement('div'));
  const fragment=document.createElement('template');
  fragment.innerHTML=${JSON.stringify(html)}.replace('https://example.org',location.origin);
  const fallback='Local indisponível';
  if(fragment.content.textContent!==fallback||cidade!=='Recife')throw Error('núcleo ou fallback');
  container.append(fragment.content);
  ${example}
  if(${combined}){
    const sheets=document.querySelectorAll('style[data-dslens-plugin-style]');
    if(sheets.length!==1||!sheets[0].sheet||!sheets[0].textContent.includes('data-dslens-loader'))throw Error('CSS combinado');
  }
  if(!host||host.textContent!==cidade||plugin.getState(host)!=='resolved')throw Error('manual');
  const source=host.getAttribute('data-dslens-expression');
  plugin.dispose(host);
  if(host.textContent!==fallback)throw Error('restauração');
  host.remove();
  // A desmontagem precisa funcionar pelo efeito mesmo sem o observador.
  plugin.disconnect();
  ${adapter}
  ${mount}
  async function until(check,label) {
    const end=performance.now()+3000;
    while(!check()){
      if(performance.now()>end)throw Error('${client} '+label);
      await new Promise(done=>setTimeout(done,10));
    }
  }
  export async function verify(){
    try {
      render(h(Cidade,{expressao:source}));
      await until(()=>container.textContent===cidade,'montagem');
      const item=container.firstElementChild;
      render(h(Cidade,{expressao:source.replace('.cidade','.outra')}));
      await until(()=>container.textContent==='<b>Natal</b>','troca');
      if(container.querySelector('b')||item!==container.firstElementChild)throw Error('slot');
      unmount();
      await until(()=>!item.isConnected&&plugin.getState(item)==='disposed','desmontagem');
      if(item.textContent!==fallback||item.hasAttribute('aria-busy'))throw Error('limpeza');
      return '${variant}_OK';
    } finally {
      container.remove();
    }
  }`;
  const result = await build({
    stdin: {
      contents,
      resolveDir: resolve('tests/conformance/frameworks'),
      sourcefile: variant + '-readme.js',
    },
    alias,
    format: 'esm',
    platform: 'browser',
    bundle: true,
    write: false,
    outfile: 'example.js',
    define: { 'process.env.NODE_ENV': '"production"' },
  });
  if (combined) assert.equal(result.outputFiles.length, 1);
  else
    assert.ok(
      result.outputFiles
        .find((file) => file.path.endsWith('.css'))
        ?.text.includes('data-dslens-loader'),
    );
  return result.outputFiles.find((file) => file.path.endsWith('.js'))
    .contents;
}
