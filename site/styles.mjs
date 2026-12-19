/* Origem: https://github.com/Lexenora/DSLens | Autor: JeanCarloEM | MPL-2.0 https://mozilla.org/MPL/2.0/ */
import { compileString } from 'sass';

/** A folha é autônoma. Não procurar parciais no disco nem incluir mapas ou URLs de origem. */
export function compileStyles(source) {
  return compileString(source.toString('utf8'), { syntax: 'scss', charset: false }).css;
}
