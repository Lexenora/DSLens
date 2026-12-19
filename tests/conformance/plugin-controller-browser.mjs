/* Origem: https://github.com/jcempro/DSLens | Autor: JeanCarloEM | MPL-2.0 https://mozilla.org/MPL/2.0/ */
import { createController } from './controller.js';

export async function verifyController(frame, resolve) {
  function check(test, label) {
    if (!test) throw new Error(label);
  }
  for (const realm of [window, frame]) {
    const doc = realm.document;
    const host = doc.createElement('span');
    host.setAttribute('data-dslens-plugin', '');
    const expression =
      '$' + '{"' + location.origin + '/controller.json"}.item';
    host.setAttribute('data-dslens-expression', expression);
    const slot = doc.createElement('span');
    slot.setAttribute('data-dslens-result', '');
    const original = doc.createElement('strong');
    original.textContent = 'fallback';
    slot.append(original);
    host.append(slot);
    doc.body.append(host);
    const clean = () =>
      !host.hasAttribute('aria-busy') &&
      !host.querySelector('[data-dslens-loader]');
    let requests = 0;
    const api = createController((source, options) => {
      requests++;
      return resolve(source, options);
    });
    try {
      check(api.getState(host) === 'idle', 'idle');
      const first = api.process(host);
      check(
        first === api.process({ element: host }) &&
          api.getState(host) === 'queued',
        'joined',
      );
      const result = await first;
      check(
        result.state === 'resolved' &&
          result.value === '<b>texto</b>' &&
          Object.isFrozen(result),
        'public api',
      );
      check(
        slot.childNodes.length === 1 &&
          slot.firstChild.nodeType === 3 &&
          slot.firstChild.data === result.value &&
          clean(),
        'text',
      );
      check(
        (await api.process(host)) === result &&
          requests === 1 &&
          api.getState(host) === 'resolved',
        'cached',
      );
      await api.process(host, { force: true });
      check(requests === 2, 'force');
      const opts = api.getConfig();
      check(
        Object.isFrozen(opts) &&
          !api.configure({ sources: [] }) &&
          api.getConfig() === opts,
        'config',
      );
      check(
        api.configure({ loading: false }) && !api.getConfig().loading,
        'configure',
      );
      await api.process(host);
      check(requests === 3, 'new config');
      check(
        !api.registerLoader('default', () => {}) &&
          !api.registerLoader('bad name', () => {}),
        'invalid loader',
      );
      let calls = 0;
      const factory = () => {
        calls++;
        return doc.createTextNode('x');
      };
      check(
        api.registerLoader('alt', factory) &&
          Object.isFrozen(api.getLoaders()),
        'register',
      );
      await api.process(host, { loader: 'alt', loading: true });
      api.registerLoader('alt', factory);
      await api.process(host, { loader: 'alt', loading: true });
      check(calls === 1 && requests === 4, 'same revision');
      api.registerLoader('alt', () => {
        throw new Error('loader');
      });
      const alt = await api.process(host, {
        loader: 'alt',
        loading: true,
      });
      check(
        alt.state === 'resolved' && requests === 5 && clean(),
        'loader revision',
      );
      let reads = 0;
      const bad = await api.process(host, {
        get force() {
          reads++;
          return true;
        },
      });
      check(
        bad.code === 'INVALID_OPTIONS' &&
          !reads &&
          requests === 5 &&
          slot.firstChild === original,
        'no getter',
      );
      check(
        (
          await api.process({
            element: host,
            options: { pipeline: '@' },
          })
        ).code === 'INVALID_PIPELINE',
        'bad descriptor',
      );
      check(
        (await api.process({ element: host, other: true })).code ===
          'INVALID_OPTIONS',
        'unexpected field',
      );
      for (const policy of ['ignore', 'fail']) {
        for (const pipeline of [
          '$.unknown(@)',
          '$.outer($.other(@),true,@)',
        ]) {
          const missing = await api.process({
            element: host,
            options: { pipeline, formulaKitPolicy: policy },
          });
          check(
            missing.code === 'FORMULAKIT_UNAVAILABLE' &&
              slot.firstChild === original &&
              clean(),
            'no semantics',
          );
        }
      }
      const malformed = await api.process(host, {
        pipeline: '$.x(@).y',
      });
      check(
        malformed.code === 'INVALID_PIPELINE' &&
          requests === 9 &&
          clean(),
        'syntax',
      );
      const invalid = await api.process({
        element: host,
        expression: 'invalid',
      });
      check(
        invalid.code === 'RESOLUTION_FAILED' &&
          slot.firstChild === original,
        'invalid DSL',
      );
      api.dispose(host);
      check(
        slot.firstChild === original &&
          api.getState(host) === 'disposed',
        'dispose',
      );
      slot.replaceChildren();
      const absent = await api.process(host, {
        pipeline: '$.x(@)',
        formulaKitFallback: '<i>missing</i>',
      });
      check(
        absent.code === 'FORMULAKIT_UNAVAILABLE' &&
          slot.textContent === '<i>missing</i>' &&
          !slot.firstElementChild,
        'absence',
      );
      api.dispose(host);
      slot.append(original);

      // Transporte controlado para reproduzir corridas, inclusive um pedido que ignora aborto.
      const waits = [];
      const queue = createController(
        (source, { signal }) =>
          new Promise((accept, reject) =>
            waits.push({ accept, reject, signal }),
          ),
      );
      const obsolete = queue.process(host);
      const previous = queue.process(host, { force: true });
      check((await obsolete).code === 'SUPERSEDED', 'queued race');
      await Promise.resolve();
      check(
        queue.getState(host) === 'loading' && !clean(),
        'loading',
      );
      const fresh = queue.process({
        element: host,
        expression: 'next',
      });
      await Promise.resolve();
      check(waits.length === 2 && waits[0].signal.aborted, 'abort');
      waits[1].accept('fresh');
      check(
        (await fresh).value === 'fresh' &&
          (await previous).code === 'SUPERSEDED',
        'superseded',
      );
      waits[0].accept('stale');
      await Promise.resolve();
      check(slot.textContent === 'fresh' && clean(), 'stale');
      const timeout = await queue.process(host, { timeoutMs: 20 });
      check(
        timeout.code === 'TIMEOUT' &&
          waits[2].signal.aborted &&
          clean() &&
          slot.firstChild === original,
        'deadline',
      );
      const removed = queue.process(host, { force: true });
      await Promise.resolve();
      host.remove();
      waits[3].accept('old');
      check(
        (await removed).code === 'DETACHED' &&
          clean() &&
          slot.firstChild === original,
        'detached',
      );
      doc.body.append(host);
      const interrupted = queue.process(host);
      await Promise.resolve();
      queue.dispose(host);
      check(
        (await interrupted).code === 'DISPOSED' &&
          waits[4].signal.aborted &&
          clean(),
        'cancelled',
      );
      const failed = queue.process(host);
      await Promise.resolve();
      waits[5].reject(new Error('remote text'));
      check(
        (await failed).code === 'RESOLUTION_FAILED' &&
          clean() &&
          slot.firstChild === original,
        'rejected',
      );
      const pending = queue.process(host, { force: true });
      await Promise.resolve();
      host.setAttribute('data-dslens-options', '{"bad":true}');
      check(
        (await queue.process(host)).code === 'INVALID_OPTIONS' &&
          (await pending).code === 'DISPOSED' &&
          clean(),
        'invalidated',
      );
      queue.dispose(host);
      host.removeAttribute('data-dslens-options');
      const reenter = createController(async () => 'winner');
      let winner;
      reenter.registerLoader('nested', () => {
        winner = reenter.process(host, { loading: false });
        return doc.createTextNode('old');
      });
      const stale = await reenter.process(host, { loader: 'nested' });
      check(
        stale.code === 'SUPERSEDED' &&
          (await winner).value === 'winner' &&
          slot.textContent === 'winner' &&
          clean(),
        'loader race',
      );
      reenter.dispose(host);
    } finally {
      api.dispose(host);
      host.remove();
    }
  }
  return 'CONTROLLER_OK';
}
