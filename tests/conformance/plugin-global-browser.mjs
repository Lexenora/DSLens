/* Origem: https://github.com/jcempro/DSLens | Autor: JeanCarloEM | MPL-2.0 https://mozilla.org/MPL/2.0/ */
function check(value, label) {
  if (!value) throw new Error('global ' + label);
}
async function load(doc, url, nonce) {
  const script = doc.createElement('script');
  if (nonce) script.nonce = nonce;
  script.src = location.origin + '/' + url;
  const ready = new Promise((yes, no) => {
    script.onload = yes;
    script.onerror = () => no(new Error(url));
  });
  doc.head.append(script);
  await ready;
  return script;
}
export async function verifyGlobals() {
  const css = await (await fetch('/plugin.css')).text();
  const expected = await import('/plugin.js');
  const prior = globalThis.DSLens;
  const all = await import('/all-in-one.js');
  check(
    all.process === expected.process &&
      all.resolveParserExpression ===
        (await import('/browser.js')).resolveParserExpression,
    'ESM shared',
  );
  check(
    all.installPluginStyles() &&
      all.installPluginStyles() &&
      globalThis.DSLens === prior,
    'ESM namespace',
  );
  const style = 'style[data-dslens-plugin-style]';
  check(
    document.querySelectorAll(style).length === 1 &&
      document.querySelector(style).textContent === css,
    'ESM style',
  );
  document.querySelector(style).remove();
  for (const ext of ['.browser.js', '.browser.min.js']) {
    for (const mode of [
      'separate',
      'retry',
      'incompatible',
      'conflict',
      'combined',
      'blocked',
      'nonce',
    ]) {
      const frame = document.createElement('iframe');
      document.body.append(frame);
      const win = frame.contentWindow,
        doc = frame.contentDocument;
      const warnings = [];
      const errors = [];
      win.console.warn = (...args) => warnings.push(args);
      win.addEventListener('error', (event) =>
        errors.push(event.message),
      );
      const original = Object.getOwnPropertyNames(win);
      const host = doc.createElement('span');
      const slot = doc.createElement('span');
      host.setAttribute('data-dslens-plugin', '');
      host.setAttribute(
        'data-dslens-expression',
        '$' + '{"' + location.origin + '/controller.json"}.item',
      );
      slot.setAttribute('data-dslens-result', '');
      slot.append('fallback');
      host.append(slot);
      doc.body.append(host);
      try {
        if (mode === 'nonce' || mode === 'blocked') {
          const policy = doc.createElement('meta');
          policy.httpEquiv = 'Content-Security-Policy';
          policy.content =
            mode === 'nonce' ?
              "style-src 'nonce-abc123'"
            : "style-src 'none'";
          doc.head.append(policy);
        }
        if (mode === 'incompatible') {
          let accessed = 0;
          const fake = {
            version: 'wrong',
            get resolveParserExpression() {
              accessed++;
              throw Error('getter');
            },
          };
          win.DSLens = fake;
          await load(doc, 'dslens-plugin' + ext);
          await load(doc, 'dslens-all' + ext);
          check(
            win.DSLens === fake &&
              !fake.browserPlugin &&
              warnings.length === 2 &&
              accessed === 0 &&
              host.textContent === 'fallback' &&
              !doc.querySelector(style),
            'incompatible',
          );
          continue;
        }
        if (mode === 'conflict') {
          await load(doc, 'dslens' + ext);
          const foreign = Object.freeze({});
          win.DSLens.browserPlugin = foreign;
          await load(doc, 'dslens-plugin' + ext);
          check(
            win.DSLens.browserPlugin === foreign &&
              warnings.length === 1 &&
              host.textContent === 'fallback' &&
              !doc.querySelector(style),
            'conflict',
          );
          continue;
        }
        let file;
        if (mode === 'retry') {
          const pending = await load(doc, 'dslens-plugin' + ext);
          check(
            !win.DSLens &&
              host.textContent === 'fallback' &&
              warnings.length === 1,
            'missing',
          );
          await load(doc, 'dslens' + ext);
          pending.dispatchEvent(new win.Event('dslens:init'));
          file = 'dslens-plugin' + ext;
        } else if (mode === 'separate') {
          await load(doc, 'dslens' + ext);
          check(
            !win.DSLens.browserPlugin &&
              host.textContent === 'fallback',
            'core only',
          );
          file = 'dslens-plugin' + ext;
          await load(doc, file);
        } else {
          file = 'dslens-all' + ext;
          await load(doc, file, 'abc123');
        }
        const plugin = win.DSLens.browserPlugin;
        check(
          typeof win.DSLens.version === 'string' &&
            Object.isFrozen(plugin) &&
            Object.keys(plugin).sort().join() ===
              Object.keys(expected).sort().join(),
          'API',
        );
        check(
          ['queued', 'loading', 'resolved'].includes(
            plugin.getState(host),
          ),
          'automatic',
        );
        const resolved = await plugin.process(host);
        check(
          resolved.state === 'resolved' &&
            host.textContent === '<b>texto</b>' &&
            !host.querySelector('b'),
          'text ' + mode,
        );
        await load(doc, file, 'abc123');
        check(
          plugin === win.DSLens.browserPlugin &&
            (await plugin.process(host)) === resolved,
          'repeat',
        );
        const sheets = doc.querySelectorAll(style);
        if (mode === 'combined' || mode === 'nonce') {
          check(
            sheets.length === 1 &&
              sheets[0].textContent === css &&
              sheets[0].sheet &&
              sheets[0].nonce === 'abc123',
            'sheet ' + mode,
          );
        } else check(!sheets.length, 'no style ' + mode);
        check(
          !errors.length &&
            warnings.length === (mode === 'retry' ? 1 : 0),
          'exceptions',
        );
        check(
          Object.getOwnPropertyNames(win)
            .filter((key) => !original.includes(key))
            .join() === 'DSLens',
          'namespace',
        );
        plugin.dispose(host);
        plugin.disconnect();
        check(host.textContent === 'fallback', 'restore');
      } finally {
        frame.remove();
      }
    }
  }
  return 'GLOBALS_OK';
}
