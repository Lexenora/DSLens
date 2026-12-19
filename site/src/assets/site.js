/* Origem: https://github.com/jcempro/DSLens | Autor: JeanCarloEM | MPL-2.0 https://mozilla.org/MPL/2.0/ */
import {
  resolveDslData,
  resolveParserExpression,
} from './dslens.browser.min.js';
import {
  DSLENS_DEMO_EXAMPLES,
  runDslensDemoExample,
} from './demo-core.js';

const api = { resolveDslData, resolveParserExpression };
/** Monta o resultado fora do documento. A Home controla qual seleção permanece visível. */
export async function render(id) {
  const example = DSLENS_DEMO_EXAMPLES.find(item => item.id === id);
  if (!example) throw Error('DEMO_AUSENTE');
  const result = await runDslensDemoExample(example, api);
  const content = document.createDocumentFragment();
  const append = (tag, text) => {
    const element = document.createElement(tag);
    element.textContent = text;
    content.append(element);
    return element;
  };
  append('h3', example.title);
  const source = document.createElement('a');
  source.href = example.sourceUrl;
  source.textContent = example.sourceLabel;
  append('p', '').append(source, ' · ', example.classification, ' · ', example.format,
    ' · ', result.status, ' · ', String(result.durationMs), ' ms');
  for (const [label, value] of [['Expressão', example.command],
    ['Resultado e diagnóstico', JSON.stringify(result, null, 2)]]) {
    append('h4', label);
    const code = document.createElement('code');
    code.textContent = value;
    append('pre', '').append(code);
  }
  return content;
}
