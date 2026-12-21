/* Origem: https://github.com/jcempro/DSLens | Autor: JeanCarloEM | MPL-2.0 https://mozilla.org/MPL/2.0/ */
import { build } from 'esbuild';
import { relative, resolve, sep } from 'node:path';

export const banner =
  '/* DSLens | https://github.com/jcempro/DSLens | JeanCarloEM | MPL-2.0 https://mozilla.org/MPL/2.0/ */';

function browserOptions(target, banner) {
  return {
    target,
    platform: 'browser',
    bundle: true,
    sourcemap: true,
    banner: { js: banner },
    metafile: true,
    loader: { '.css': 'text' },
  };
}

// Os entry points estão restritos aos três scripts autorizados no RCF.
export async function buildBrowserGlobals({ version, target, banner }) {
  const base = browserOptions(target, banner);
  const esm = await build({
    ...base,
    entryPoints: ['src/ts/all-in-one.ts'],
    external: ['./browser.js', './plugin.js'],
    format: 'esm',
    outfile: 'package/dslens/dist/javascript/all-in-one.js',
  });
  const imports =
    esm.metafile.outputs[
      'package/dslens/dist/javascript/all-in-one.js'
    ].imports;
  if (
    imports.length !== 2 ||
    !['./browser.js', './plugin.js'].every((name) =>
      imports.some((i) => i.external && i.path === name),
    )
  )
    throw Error('Dependências ESM divergentes');

  // O JS emitido por tsc também precisa da folha como texto, sem import CSS cru.
  await build({
    ...base,
    entryPoints: ['src/ts/all-in-one.ts'],
    external: ['./browser.js', './plugin.js'],
    format: 'esm',
    outfile: 'package/dslens/dist/typescript/all-in-one.js',
  });
  await versionedGlobals({ version, target, banner });
}

/** O ensaio e o build usam as mesmas entradas, banner e opções do esbuild. */
export async function versionedGlobals({ version, target, banner, write = true }) {
  const outputs = new Map();
  const ver = JSON.stringify(version);
  const core = "import * as browser from './browser.ts';\n";
  const plugin = "import {createPlugin} from './plugin/public.ts';\n";
  const style =
    "import {installStyles} from './plugin/styles.ts';\nimport css from './plugin/dslens-plugin.css';\n";
  const init =
    "import {publishCore,registerGlobal} from './plugin/global.ts';\n";
  const publish = 'publishCore(' + ver + ',browser)';
  const register = 'registerGlobal(' + ver + ',createPlugin)';
  const entries = [
    [
      'dslens',
      core,
      'if(!' +
        publish +
        ')console.warn("DSLENS_PLUGIN_DEPENDENCY_CORE_UNAVAILABLE");',
    ],
    ['dslens-plugin', plugin, register + ';'],
    [
      'dslens-all',
      core + plugin + style,
      'if(!' +
        publish +
        ')console.warn("DSLENS_PLUGIN_DEPENDENCY_CORE_UNAVAILABLE");else if(' +
        register +
        ')installStyles(document,css,document.currentScript?.nonce);',
    ],
  ];
  for (const [name, deps, body] of entries)
    for (const minify of [false, true]) {
      const outfile =
        'package/dslens/dist/javascript/' +
        name +
        '.browser' +
        (minify ? '.min' : '') +
        '.js';
      const result = await build({
        ...browserOptions(target, banner),
        write,
        stdin: {
          contents:
            init +
            deps +
            "if(typeof Window==='function' && globalThis instanceof Window){" +
            body +
            '}',
          sourcefile: name + '.entry.js',
          resolveDir: resolve('src/ts'),
        },
        format: 'iife',
        minify,
        outfile,
      });
      const inputs = Object.keys(result.metafile.inputs);
      if (
        result.metafile.outputs[outfile].imports.length ||
        inputs.includes('src/ts/core.ts') !==
          (name !== 'dslens-plugin') ||
        inputs.includes('src/ts/plugin/controller.ts') !==
          (name !== 'dslens') ||
        inputs.includes('src/ts/plugin/dslens-plugin.css') !==
          (name === 'dslens-all') ||
        inputs.some(
          (path) =>
            path.includes('/provenance/') ||
            path.includes('node_modules/'),
        )
      )
        throw Error('Composição inválida de ' + name);
      for (const file of result.outputFiles ?? [])
        outputs.set(relative(process.cwd(), file.path).split(sep).join('/'), file.contents);
    }
  return outputs;
}
