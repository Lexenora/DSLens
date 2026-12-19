/* Origem: https://github.com/jcempro/DSLens | Autor: JeanCarloEM | MPL-2.0 https://mozilla.org/MPL/2.0/ */
import { createController } from './controller.js';
import { createLifecycle } from './lifecycle.js';

export async function verifyLifecycle(frame, resolve) {
  function check(test, label) {
    if (!test) throw new Error('lifecycle ' + label);
  }
  const turn = () => new Promise((done) => setTimeout(done, 0));
  const expression = 'data-dslens-expression';
  const marker = 'data-dslens-plugin';
  const result = 'data-dslens-result';
  const options = 'data-dslens-options';
  function make(doc, value) {
    const host = doc.createElement('span');
    host.setAttribute(marker, '');
    host.setAttribute(expression, value);
    const slot = doc.createElement('span');
    slot.setAttribute(result, '');
    slot.append('fallback');
    host.append(slot);
    return host;
  }
  // A retirada de um ancestral ocorre fora da subárvore observada.
  for (const realm of [window, frame]) {
    const doc = realm.document;
    for (const mode of [
      'element',
      'shadow',
      'nested-shadow',
      'detached',
    ]) {
      const parent = doc.createElement('div');
      const mount = doc.createElement('div');
      const container = doc.createElement('div');
      const outer =
        mode === 'nested-shadow' ?
          mount.attachShadow({ mode: 'closed' })
        : mount;
      const root =
        mode.includes('shadow') ?
          container.attachShadow({ mode: 'closed' })
        : container;
      const item = make(doc, 'wait-boundary-' + mode);
      root.append(item);
      outer.append(container);
      parent.append(mount);
      if (mode !== 'detached') doc.body.append(parent);
      const active = [];
      const local = createLifecycle(
        createController(
          (source, { signal }) =>
            new Promise((done) => active.push({ signal, done })),
        ),
      );
      try {
        local.observe(root);
        await turn();
        if (mode === 'detached') {
          doc.body.append(parent);
          await turn();
        }
        const next = doc.createElement('aside');
        parent.append(next);
        next.append(mount);
        await turn();
        check(
          active.length === 1 && !active[0].signal.aborted,
          'move ' + mode,
        );
        next.remove();
        await turn();
        check(
          active[0].signal.aborted &&
            item.textContent === 'fallback' &&
            !item.querySelector('[data-dslens-loader]'),
          'boundary ' + mode,
        );
        active[0].done('late');
        await turn();
        check(item.textContent === 'fallback', 'late ' + mode);
      } finally {
        local.disconnect();
        parent.remove();
      }
    }
  }
  const attached = document.createElement('section');
  const activeHost = make(document, 'mounted');
  attached.append(activeHost);
  let finish;
  let started = 0;
  const mounting = createLifecycle(
    createController(
      () =>
        new Promise((done) => {
          started++;
          finish = done;
        }),
    ),
  );
  try {
    mounting.observe(document);
    mounting.observe(attached);
    await turn();
    document.body.append(attached);
    await turn();
    finish('mounted');
    await turn();
    check(
      started === 1 && activeHost.textContent === 'mounted',
      'finish after mounting',
    );
  } finally {
    mounting.disconnect();
    attached.remove();
  }
  const container = document.createElement('div');
  const shadow = container.attachShadow({ mode: 'open' });
  const hidden = make(document, 'shadow');
  shadow.append(hidden);
  const other = make(frame.document, 'frame');
  frame.document.body.append(other);
  document.body.append(container);
  const calls = [];
  const deferred = [];
  const api = createLifecycle(
    createController(async (source, opts) => {
      calls.push(source);
      if (source.startsWith('wait'))
        return new Promise((done) =>
          deferred.push({ done, signal: opts.signal }),
        );
      if (source === 'fail') throw Error('private');
      return source;
    }),
  );
  try {
    check(api.observe(document) && api.observe(document), 'start');
    await turn();
    check(
      api.getState(other) === 'idle' &&
        api.getState(hidden) === 'idle',
      'isolated roots',
    );
    check(
      api.observe(shadow) && api.observe(frame.document),
      'explicit',
    );
    await turn();
    check(
      hidden.textContent === 'shadow' &&
        other.textContent === 'frame',
      'realms',
    );
    api.disconnect(shadow);
    const post = make(document, 'post');
    shadow.append(post);
    await turn();
    check(
      api.getState(post) === 'idle' &&
        hidden.textContent === 'shadow',
      'disconnect shadow',
    );
    const root = document.createElement('section');
    const host = make(document, 'one');
    const original = host.firstChild.firstChild;
    root.append(host);
    document.body.append(root);
    try {
      api.observe(root);
      const report = await api.scan(root);
      check(
        report.total === 1 &&
          report.resolved === 1 &&
          Object.isFrozen(report) &&
          host.textContent === 'one',
        'scan',
      );
      await turn();
      check(calls.filter((x) => x === 'one').length === 1, 'dedup');
      host.setAttribute('title', 'x');
      host.setAttribute(expression, 'one');
      host.setAttribute('data-dslens-state', 'external');
      await turn();
      check(
        calls.filter((x) => x === 'one').length === 1,
        'attributes',
      );
      host.setAttribute(expression, 'intermediate');
      host.setAttribute(expression, 'last');
      await turn();
      check(
        host.textContent === 'last' &&
          !calls.includes('intermediate'),
        'coalesce',
      );
      api.dispose(host);
      await turn();
      check(
        host.firstChild.firstChild === original &&
          api.getState(host) === 'disposed',
        'own mutations',
      );
      host.setAttribute(expression, 'next');
      await turn();
      check(host.textContent === 'next', 'reactivate');
      host.removeAttribute(marker);
      await turn();
      check(host.firstChild.firstChild === original, 'unmark');
      host.setAttribute(marker, '');
      await turn();
      check(host.textContent === 'next', 'mark');
      const old = host.firstChild;
      const replacement = make(document, 'ignored').firstChild;
      host.replaceChildren(replacement);
      await turn();
      check(
        old.firstChild === original &&
          replacement.textContent === 'next',
        'slot replaced',
      );
      replacement.removeAttribute(result);
      await turn();
      check(replacement.textContent === 'fallback', 'slot removed');
      replacement.setAttribute(result, '');
      await turn();
      check(host.textContent === 'next', 'slot restored');
      host.setAttribute(expression, 'wait-old');
      await turn();
      const obsolete = deferred.at(-1);
      host.setAttribute(expression, 'fresh');
      await turn();
      obsolete.done('overwritten');
      await turn();
      check(
        obsolete.signal.aborted && host.textContent === 'fresh',
        'race',
      );
      host.setAttribute(expression, 'wait-detach');
      await turn();
      const removed = deferred.at(-1);
      root.remove();
      await turn();
      check(
        removed.signal.aborted && host.textContent === 'fallback',
        'subtree detached',
      );
      api.disconnect(root);
      root.append(host);
      document.body.append(root);
      await turn();
      check(api.getState(host) === 'loading', 'reinsert');
      const reinsert = deferred.at(-1);
      check(reinsert !== removed, 'new request');
      reinsert.done('present');
      removed.done('stale');
      await turn();
      check(host.textContent === 'present', 'reinserted value');
      const manual = make(document, 'manual');
      manual.setAttribute(options, '{"observe":false}');
      root.append(manual);
      await turn();
      check(api.getState(manual) === 'idle', 'opt out');
      check(
        (await api.scan(manual)).resolved === 1 &&
          manual.textContent === 'manual',
        'explicit scan',
      );
      const sync = make(document, 'auto-disabled');
      sync.setAttribute(options, '{"observe":false}');
      root.append(sync);
      const explicit = await api.process(sync);
      check(
        explicit.state === 'resolved' &&
          sync.textContent === 'auto-disabled',
        'sync manual opt out',
      );
      sync.remove();
      const ref = make(document, 'markup');
      root.append(ref);
      const manualResult = await api.process({
        element: ref,
        expression: 'override',
      });
      await turn();
      check(
        manualResult.state === 'resolved' &&
          ref.textContent === 'override' &&
          !calls.includes('markup'),
        'ref before observer',
      );
      ref.setAttribute(expression, 'changed');
      await turn();
      check(ref.textContent === 'changed', 'ref changed');
      ref.remove();
      const errors = make(document, 'fail');
      const bad = make(document, 'private');
      bad.setAttribute(options, '{"unknown":true}');
      const invalid = make(document, 'private');
      invalid.replaceChildren();
      root.append(errors, bad, invalid);
      const mixed = await api.scan(root);
      check(
        mixed.total === 5 &&
          mixed.error === 3 &&
          mixed.resolved === 2 &&
          Object.isFrozen(mixed.diagnostics) &&
          mixed.diagnostics.every(
            (x) =>
              Object.isFrozen(x) &&
              x.code.startsWith('DSLENS_PLUGIN_'),
          ) &&
          !JSON.stringify(mixed).includes('private'),
        'diagnostics',
      );
      const batch = document.createDocumentFragment();
      const size = 385;
      const many = [];
      for (let i = 0; i < size; i++) {
        const item = make(document, 'bulk-' + i);
        many.push(item);
        batch.append(item);
      }
      const before = calls.length;
      root.append(batch);
      for (const item of many)
        item.setAttribute(expression, item.getAttribute(expression));
      await turn();
      await turn();
      check(
        calls.length === before + size &&
          many.every((item, i) => item.textContent === 'bulk-' + i),
        'bounded batches',
      );
      const hold = make(document, 'wait-close');
      root.append(hold);
      await turn();
      const closing = deferred.at(-1);
      api.disconnect(document);
      closing.done('stale');
      await turn();
      check(
        closing.signal.aborted &&
          hold.textContent === 'fallback' &&
          host.textContent === 'present',
        'stop',
      );
      const fragment = document.createDocumentFragment();
      const pending = make(document, 'wait-fragment');
      fragment.append(pending);
      api.observe(fragment);
      await turn();
      const leaving = deferred.at(-1);
      pending.remove();
      api.disconnect(fragment);
      await turn();
      check(
        leaving.signal.aborted && pending.textContent === 'fallback',
        'disconnect before delivery',
      );
      const early = document.createElement('iframe');
      document.body.append(early);
      try {
        const doc = early.contentDocument;
        doc.open();
        const html = doc.createElement('html');
        doc.append(html);
        const first = make(doc, 'early');
        html.append(first);
        check(
          doc.readyState === 'loading' && api.observe(doc),
          'loading',
        );
        await turn();
        check(first.textContent === 'early', 'before DOM ready');
        api.dispose(first);
        const second = make(doc, 'late');
        html.append(second);
        doc.close();
        await turn();
        check(
          first.textContent === 'early' &&
            second.textContent === 'late' &&
            calls.filter((x) => x === 'early').length === 2,
          'DOMContentLoaded',
        );
        api.disconnect(doc);
      } finally {
        early.remove();
      }
      const web = make(
        document,
        '$' + '{"' + location.origin + '/controller.json"}.item',
      );
      root.append(web);
      const real = createLifecycle(createController(resolve));
      real.observe(web);
      const data = await real.scan(web);
      real.disconnect();
      check(
        data.resolved === 1 &&
          web.textContent === '<b>texto</b>' &&
          !web.querySelector('b'),
        'loopback',
      );
    } finally {
      root.remove();
    }
  } finally {
    api.disconnect();
    container.remove();
    other.remove();
  }
  return 'LIFECYCLE_OK';
}
