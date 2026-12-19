/* Origem: https://github.com/jcempro/DSLens | Autor: JeanCarloEM | MPL-2.0 https://mozilla.org/MPL/2.0/ */
import { SlotView } from './view.js';
import { defaults } from './host.js';

export function verifyRendering(frame) {
  const check = (value, label) => {
    if (!value) throw new Error(label);
  };
  const markup =
    '<img src=x onerror="throw 1"><script>throw 1</script>';
  for (const realm of [window, frame]) {
    const doc = realm.document;
    function sample(empty = false) {
      const host = doc.createElement('span');
      host.setAttribute('data-dslens-plugin', '');
      const slot = doc.createElement('span');
      slot.setAttribute('data-dslens-result', '');
      const original = doc.createElement('strong');
      original.textContent = 'original';
      const suffix = doc.createTextNode('!');
      if (!empty) slot.append(original, suffix);
      host.append('left', slot, 'right');
      doc.body.appendChild(host);
      return {
        host,
        slot,
        original,
        suffix,
        view: new SlotView(host, slot),
      };
    }

    for (const placeholder of [true, false])
      for (const loading of [true, false])
        for (const loadingPosition of ['before', 'after'])
          for (const accessibility of [true, false]) {
            const { host, slot, original, suffix, view } = sample();
            try {
              const before = host.outerHTML;
              const opts = {
                ...defaults,
                placeholder,
                loading,
                loadingPosition,
                accessibility,
              };
              let clicks = 0;
              original.addEventListener('click', () => {
                clicks++;
              });
              const restored = () =>
                slot.childNodes.length === 2 &&
                slot.firstChild === original &&
                slot.lastChild === suffix;
              const clean = () =>
                !host.hasAttribute('aria-busy') &&
                host.childNodes.length === 3 &&
                host.firstChild.data === 'left' &&
                host.lastChild.data === 'right';
              view.begin(opts);
              view.begin(opts);
              check(
                host.dataset.dslensState === 'loading' &&
                  host.getAttribute('aria-busy') === 'true',
                'loading',
              );
              check(
                host.getAttribute('aria-live') ===
                  (accessibility ? 'polite' : null),
                'opt-in',
              );
              check(
                host.childNodes.length === (loading ? 4 : 3),
                'one loader',
              );
              check(
                placeholder ? restored() : !slot.hasChildNodes(),
                'placeholder',
              );
              if (loading) {
                const loader =
                  loadingPosition === 'before' ?
                    slot.previousSibling
                  : slot.nextSibling;
                check(
                  loader.dataset.dslensLoader === 'default' &&
                    loader.getAttribute('aria-hidden') === 'true' &&
                    loader.textContent === '…',
                  'loader',
                );
              }
              view.success(markup);
              check(
                clean() && host.dataset.dslensState === 'resolved',
                'resolved',
              );
              check(
                slot.childNodes.length === 1 &&
                  slot.firstChild.nodeType === 3 &&
                  slot.firstChild.data === markup,
                'result text',
              );
              view.begin(opts);
              view.fail();
              check(
                clean() &&
                  restored() &&
                  host.dataset.dslensState === 'error',
                'restore',
              );
              original.click();
              check(clicks === 1, 'listener');
              view.begin(opts);
              view.fail('empty');
              check(clean() && !slot.hasChildNodes(), 'empty');
              view.begin(opts);
              view.fail('message', markup);
              check(
                clean() &&
                  slot.childNodes.length === 1 &&
                  slot.firstChild.nodeType === 3 &&
                  slot.textContent === markup,
                'message',
              );
              view.begin(opts);
              view.unavailable(markup);
              check(restored() && clean(), 'original fallback');
              view.begin(opts);
              view.dispose();
              view.dispose();
              view.success('late');
              view.begin(opts);
              view.fail('empty');
              check(
                before === host.outerHTML && restored(),
                'dispose',
              );
            } finally {
              host.remove();
            }
          }

    const { host, slot, view } = sample(true);
    try {
      host.setAttribute('aria-busy', 'false');
      host.setAttribute('aria-live', 'assertive');
      host.setAttribute('data-dslens-state', 'initial');
      const opts = { ...defaults, accessibility: true };
      view.begin(opts, (document) => {
        const group = document.createDocumentFragment();
        group.append('a', document.createElement('i'));
        return group;
      });
      check(
        slot.nextSibling.dataset.dslensLoader === 'custom' &&
          slot.nextSibling.childNodes.length === 2,
        'fragment',
      );
      view.unavailable(defaults.formulaKitFallback);
      check(
        slot.textContent === '[error]' &&
          host.getAttribute('aria-busy') === 'false',
        'default message',
      );
      view.begin(opts, (document) =>
        document.createTextNode('custom'),
      );
      check(slot.nextSibling.textContent === 'custom', 'custom text');
      view.unavailable(markup);
      check(
        slot.firstChild.nodeType === 3 &&
          slot.textContent === markup &&
          !slot.firstElementChild,
        'fallback text',
      );
      for (const factory of [
        () => {
          throw new Error('factory');
        },
        () => markup,
        () => null,
        () => slot,
        (document) => document.createElement('script'),
        (document) => {
          const group = document.createDocumentFragment();
          group.append(document.createElement('iframe'));
          return group;
        },
        (document) => {
          const el = document.createElement('span');
          el.setAttribute('onclick', '');
          return el;
        },
      ]) {
        view.begin(opts, factory);
        check(
          slot.nextSibling.dataset.dslensLoader === 'default' &&
            host.childNodes.length === 4,
          'invalid loader',
        );
        view.success('ok');
        check(
          slot.textContent === 'ok' && host.childNodes.length === 3,
          'continued',
        );
      }
      view.begin(opts);
      host.setAttribute('aria-live', 'off');
      host.remove();
      view.dispose();
      check(
        !slot.hasChildNodes() &&
          host.childNodes.length === 3 &&
          host.getAttribute('aria-busy') === 'false' &&
          host.getAttribute('aria-live') === 'off' &&
          host.dataset.dslensState === 'initial',
        'ownership',
      );
    } finally {
      host.remove();
    }
  }

  for (const realm of [window, frame]) {
    const doc = realm.document;
    const host = doc.createElement('span');
    const slot = doc.createElement('span');
    host.append(slot);
    doc.body.append(host);
    const view = new SlotView(host, slot);
    view.begin({ ...defaults, accessibility: true });
    host.setAttribute('aria-live', 'assertive');
    host.setAttribute('aria-busy', 'false');
    host.setAttribute('data-dslens-state', 'app');
    const sibling = doc.createElement('em');
    host.append(sibling);
    view.success('OK');
    view.dispose();
    check(
      host.getAttribute('aria-live') === 'assertive' &&
        host.getAttribute('aria-busy') === 'false' &&
        host.getAttribute('data-dslens-state') === 'app' &&
        sibling.parentNode === host,
      'app attrs',
    );
    for (const action of [
      'begin',
      'success',
      'fail',
      'dispose',
      'silent',
    ]) {
      const next = new SlotView(host, slot);
      let calls = 0;
      const count = () =>
        host.querySelectorAll('[data-dslens-loader]').length;
      const factory = () => {
        calls++;
        if (action === 'begin') next.begin(defaults, factory);
        if (action === 'silent')
          next.begin({ ...defaults, loading: false });
        if (action === 'success') next.success('ok');
        if (action === 'fail') next.fail();
        if (action === 'dispose') next.dispose();
        return doc.createTextNode('stale');
      };
      next.begin(defaults, factory);
      check(
        calls === 1 &&
          count() === (action === 'begin' ? 1 : 0) &&
          !host.textContent.includes('stale'),
        'reentrant loader',
      );
      if (action === 'success')
        check(slot.textContent === 'ok', 'result during loader');
      if (action === 'begin' || action === 'silent')
        next.success('done');
      check(
        count() === 0 && host.getAttribute('aria-busy') === 'false',
        'no orphan',
      );
      next.dispose();
      check(
        count() === 0 &&
          sibling.parentNode === host &&
          !slot.hasChildNodes(),
        'dispose after loader',
      );
    }
    host.remove();
  }
  return 'RENDERING_OK';
}
