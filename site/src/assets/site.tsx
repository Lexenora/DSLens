/* Origem: https://github.com/Lexenora/DSLens | Autor: JeanCarloEM | MPL-2.0 https://mozilla.org/MPL/2.0/ */
/** @jsx element */
import { DSLENS_DEMO_EXAMPLES, runDslensDemoExample } from './demo-core.js';

declare namespace element {
  namespace JSX {
    type Element = HTMLElement;
    type IntrinsicElements = Record<'h3' | 'h4' | 'p' | 'pre' | 'code', object> & { a: { href: string } };
  }
}

/** Os filhos textuais nunca passam por um interpretador de HTML. */
function element(tag: keyof element.JSX.IntrinsicElements, props: { href: string } | null,
  ...children: (Node | string)[]) {
  const node = document.createElement(tag);
  if (props) node.setAttribute('href', props.href);
  node.append(...children);
  return node;
}

/** A Home só insere o fragmento se a seleção ainda estiver ativa. */
export async function render(id: string): Promise<DocumentFragment> {
  const example = DSLENS_DEMO_EXAMPLES.find(item => item.id === id);
  if (!example || example.mode !== 'documental') throw Error('DEMO_AUSENTE');
  const result = await runDslensDemoExample(example);
  const content = document.createDocumentFragment();
  content.append(
    <h3>{example.title}</h3>,
    <p><a href={example.sourceUrl}>{example.sourceLabel}</a> · {example.classification} · {example.format} · {result.status}</p>,
    <h4>Expressão</h4>,
    <pre><code>{example.command}</code></pre>,
    <h4>Limitação do ambiente</h4>,
    <pre><code>{JSON.stringify(result, null, 2)}</code></pre>,
  );
  return content;
}
