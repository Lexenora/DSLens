/* Origem: https://github.com/jcempro/DSLens | Autor: JeanCarloEM | MPL-2.0 https://mozilla.org/MPL/2.0/ */
import { createController } from './plugin/controller.js';

// Mesma linha e mesmo texto. A testemunha tem altura zero e assenta na baseline.
const tolerance = 0.25;
function check(ok, label) {
  if (!ok) throw new Error('layout ' + label);
}
function measure(line, slot, probe) {
  const box = line.getBoundingClientRect();
  const range = document.createRange();
  range.selectNodeContents(slot);
  const geometry = [
    box.height,
    probe.getBoundingClientRect().top - box.top,
    line.scrollWidth,
    line.scrollHeight,
  ];
  for (const rect of range.getClientRects())
    geometry.push(
      rect.x - box.x,
      rect.y - box.y,
      rect.width,
      rect.height,
    );
  return geometry;
}
function compare(left, right, label) {
  check(
    left.length === right.length &&
      left.every((n, i) => Math.abs(n - right[i]) <= tolerance),
    label + ' ' + JSON.stringify([left, right]),
  );
}

export async function verifyLayout() {
  const line = document.createElement('div');
  const host = document.createElement('span');
  const slot = document.createElement('span');
  const probe = document.createElement('i');
  host.setAttribute('data-dslens-plugin', '');
  host.setAttribute('data-dslens-expression', 'sample');
  slot.setAttribute('data-dslens-result', '');
  probe.style.cssText =
    'display:inline-block;width:0;height:0;vertical-align:baseline';
  host.append(slot);
  slot.append('texto');
  line.append(host, probe);
  document.body.append(line);
  const link = document.createElement('link');
  link.rel = 'stylesheet';
  link.href = '/plugin.css';
  const loaded = new Promise((yes, no) => {
    link.onload = yes;
    link.onerror = no;
  });
  let finish;
  const api = createController(
    () =>
      new Promise((done) => {
        finish = done;
      }),
  );
  const metrics = () => measure(line, slot, probe);
  const loader = () => host.querySelector('[data-dslens-loader]');
  try {
    const plain = metrics();
    const fallback = api.process(host);
    await Promise.resolve();
    check(
      loader()?.textContent === '…' &&
        loader().getAttribute('aria-hidden') === 'true',
      'glyph',
    );
    api.dispose(host);
    await fallback;
    document.head.append(link);
    await loaded;
    compare(plain, metrics(), 'sheet');
    const reduced = matchMedia(
      '(prefers-reduced-motion: reduce)',
    ).matches;
    let count = 0;
    const lead = document.createTextNode('');
    const tail = document.createTextNode('');
    line.prepend(lead);
    line.insertBefore(tail, probe);
    const ch = document.createElement('span');
    ch.style.cssText =
      'display:inline-block;inline-size:1ch;block-size:0;overflow:hidden';
    for (const family of ['serif', 'monospace'])
      for (const size of [12, 24])
        for (const weight of [400, 700])
          for (const height of [1, 1.6])
            for (const direction of ['ltr', 'rtl'])
              for (const position of ['start', 'middle', 'end'])
                for (const multi of [false, true]) {
                  line.style.cssText =
                    'font:' +
                    weight +
                    ' ' +
                    size +
                    'px/' +
                    height +
                    ' ' +
                    family +
                    ';direction:' +
                    direction +
                    ';text-align:' +
                    (multi ? 'center' : 'start') +
                    ';width:16em;letter-spacing:0.02em';
                  lead.data = position === 'start' ? '' : 'Antes ';
                  tail.data = position === 'end' ? '' : ' depois';
                  const text =
                    multi ?
                      'um texto comprido que ocupa mais de uma linha neste exemplo'
                    : 'texto';
                  slot.textContent = text;
                  host.removeAttribute('data-dslens-plugin');
                  const baseline = metrics();
                  host.setAttribute('data-dslens-plugin', '');
                  compare(baseline, metrics(), 'inline');
                  const expected = getComputedStyle(line);
                  for (const element of [host, slot]) {
                    const own = getComputedStyle(element);
                    for (const field of [
                      'fontFamily',
                      'fontSize',
                      'fontWeight',
                      'lineHeight',
                      'direction',
                      'letterSpacing',
                      'color',
                      'writingMode',
                    ])
                      check(expected[field] === own[field], field);
                  }
                  for (const placeholder of [false, true])
                    for (const loading of [false, true])
                      for (const loadingPosition of [
                        'before',
                        'after',
                      ]) {
                        const task = api.process(host, {
                          placeholder,
                          loading,
                          loadingPosition,
                        });
                        await Promise.resolve();
                        const icon = loader();
                        check(
                          !!icon === loading &&
                            slot.textContent ===
                              (placeholder ? text : ''),
                          'options',
                        );
                        const busy = metrics();
                        if (icon) {
                          const visual = getComputedStyle(
                            icon,
                            '::before',
                          );
                          check(
                            visual.animationName ===
                              (reduced ? 'none' : (
                                'dslens-plugin-turn'
                              )),
                            'motion',
                          );
                          check(
                            icon.getBoundingClientRect().height > 0 &&
                              visual.borderTopStyle === 'solid',
                            'visible',
                          );
                          const advance =
                            icon.getBoundingClientRect().width;
                          icon.replaceWith(ch);
                          check(
                            advance > 0 &&
                              advance <=
                                ch.getBoundingClientRect().width +
                                  tolerance,
                            'advance',
                          );
                          ch.style.inlineSize = advance + 'px';
                          compare(
                            busy,
                            metrics(),
                            'baseline ' + count,
                          );
                          ch.style.inlineSize = '1ch';
                          ch.replaceWith(icon);
                        }
                        check(
                          line.scrollWidth <= line.clientWidth,
                          'overflow',
                        );
                        finish(text);
                        check(
                          (await task).state === 'resolved' &&
                            !loader(),
                          'settled',
                        );
                        compare(baseline, metrics(), 'text ' + count);
                        api.dispose(host);
                        compare(
                          baseline,
                          metrics(),
                          'restore ' + count,
                        );
                        count++;
                      }
                }
    check(count === 1536, 'matrix ' + count);
    host.style.cssText =
      '--dslens-loader-color:rgb(10, 20, 30);--dslens-loader-size:0.3em;--dslens-loader-thickness:0.08em;--dslens-loader-gap:0.1em;--dslens-loader-align:middle;--dslens-loader-opacity:0.6;--dslens-loader-speed:1.7s;--dslens-loader-easing:ease-in';
    const customized = api.process(host);
    await Promise.resolve();
    const icon = getComputedStyle(loader());
    const circle = getComputedStyle(loader(), '::before');
    check(
      icon.opacity === '0.6' &&
        icon.color === 'rgb(10, 20, 30)' &&
        icon.verticalAlign === 'middle',
      'custom',
    );
    check(
      reduced ?
        circle.animationName === 'none'
      : circle.animationDuration === '1.7s' &&
          circle.animationTimingFunction === 'ease-in',
      'timing',
    );
    api.dispose(host);
    await customized;
    return 'LAYOUT_OK';
  } finally {
    api.dispose(host);
    line.remove();
    link.remove();
  }
}
