/* Origem: https://github.com/jcempro/DSLens | Autor: JeanCarloEM | MPL-2.0 https://mozilla.org/MPL/2.0/ */

export async function verifyPlugin(frame) {
  function check(test, label) {
    if (!test) throw new Error('ESM ' + label);
  }
  const turn = () => new Promise((done) => setTimeout(done, 0));
  const source =
    '$' + '{"' + location.origin + '/controller.json"}.item';
  function make(doc) {
    const host = doc.createElement('span');
    host.setAttribute('data-dslens-plugin', '');
    host.setAttribute('data-dslens-expression', source);
    const slot = doc.createElement('span');
    slot.setAttribute('data-dslens-result', '');
    slot.append('fallback');
    host.append(slot);
    return host;
  }
  const first = make(document);
  const other = make(frame.document);
  const prior = Object.getOwnPropertyDescriptor(globalThis, 'DSLens');
  const styles = document.querySelectorAll('style').length;
  document.body.append(first);
  frame.document.body.append(other);
  const plugin = await import('/plugin.js');
  try {
    check(plugin === (await import('/plugin.js')), 'singleton');
    check(
      ['queued', 'loading', 'resolved'].includes(
        plugin.getState(first),
      ),
      'auto',
    );
    check(plugin.getState(other) === 'idle', 'iframe');
    const one = plugin.process(first);
    check(one === plugin.process({ element: first }), 'promise');
    const value = await one;
    check(
      value.state === 'resolved' &&
        value.value === '<b>texto</b>' &&
        first.textContent === value.value &&
        !first.querySelector('b'),
      'safe',
    );
    check(
      Object.isFrozen(value) &&
        Object.isFrozen(plugin.getConfig()) &&
        Object.isFrozen(plugin.getLoaders()),
      'frozen',
    );
    check(plugin.observe(frame.document), 'observe iframe');
    check(
      (await plugin.scan(frame.document)).resolved >= 1 &&
        other.textContent === value.value,
      'scan iframe',
    );
    const added = make(document);
    first.after(added);
    await turn();
    check(
      ['loading', 'resolved'].includes(plugin.getState(added)),
      'dynamic',
    );
    check(
      (await plugin.process(added)).state === 'resolved',
      'dynamic result',
    );
    added.setAttribute(
      'data-dslens-options',
      '{"unknown":"private"}',
    );
    const bad = await plugin.process(added);
    check(
      bad.code === 'DSLENS_PLUGIN_CONFIG_INVALID_OPTIONS' &&
        Object.isFrozen(bad) &&
        !JSON.stringify(bad).includes('private') &&
        added.textContent === 'fallback',
      'sanitized',
    );
    added.setAttribute(
      'data-dslens-options',
      '{"pipeline":"$.unverified(@)"}',
    );
    const unavailable = await plugin.process(added);
    check(
      unavailable.code ===
        'DSLENS_PLUGIN_DEPENDENCY_FORMULAKIT_UNAVAILABLE' &&
        plugin.getFormulaKitProvenance().state === 'unavailable' &&
        added.textContent === 'fallback' &&
        !added.hasAttribute('aria-busy'),
      'no provider',
    );
    plugin.disconnect();
    added.remove();
    const manual = make(document);
    first.after(manual);
    await turn();
    check(
      plugin.getState(manual) === 'idle' &&
        first.textContent === value.value,
      'disconnect',
    );
    const ref = await plugin.process(
      { element: manual, expression: source },
      { force: true },
    );
    check(
      ref.state === 'resolved' && manual.textContent === value.value,
      'manual',
    );
    plugin.dispose(manual);
    check(manual.textContent === 'fallback', 'dispose');
    const xml = make(document);
    xml.dataset.dslensExpression = '${"' + location.origin + '/catalog.xml"}.book.title.text()';
    manual.after(xml);
    try {
      const result = await plugin.process(xml);
      check(
        result.state === 'resolved' && result.value === 'Luz & <b>cor</b>' &&
          xml.textContent === result.value && !xml.querySelector('b'),
        'XML como texto',
      );
    } finally {
      plugin.dispose(xml);
      xml.remove();
    }
    manual.remove();
    const current = Object.getOwnPropertyDescriptor(
      globalThis,
      'DSLens',
    );
    check(
      (!prior && !current) ||
        (prior && current && prior.value === current.value),
      'no global',
    );
    check(
      document.querySelectorAll('style').length === styles,
      'no css injection',
    );
  } finally {
    plugin.disconnect();
    first.remove();
    other.remove();
  }
  return 'ESM_OK';
}
