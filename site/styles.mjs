/* Origem: https://github.com/Lexenora/DSLens | Autor: JeanCarloEM | MPL-2.0 https://mozilla.org/MPL/2.0/ */
import { compileString } from 'sass';

/** Compartilhar somente o módulo fornecido pelo build, sem resolver caminhos no disco. */
export function compileStyles(source, base) {
  return compileString(source.toString('utf8'), {
    syntax: 'scss', charset: false,
    importers: [{
      canonicalize: url => base && url === 'dslens:base' ? new URL(url) : null,
      load: () => ({ contents: base.toString('utf8'), syntax: 'scss' }),
    }],
  }).css;
}
