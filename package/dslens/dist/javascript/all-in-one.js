/* DSLens | https://github.com/jcempro/DSLens | JeanCarloEM | MPL-2.0 https://mozilla.org/MPL/2.0/ */

// src/ts/plugin/dslens-plugin.css
var dslens_plugin_default = '/* DSLens | https://github.com/jcempro/DSLens | JeanCarloEM | MPL-2.0 https://mozilla.org/MPL/2.0/ */\r\n\r\n:where(span[data-dslens-plugin], span[data-dslens-plugin] > span[data-dslens-result]) {\r\n  display: inline;\r\n}\r\n\r\n:where(span[data-dslens-plugin]) > span[data-dslens-loader="default"] {\r\n  --_dslens-gap: clamp(0em, var(--dslens-loader-gap, 0.07em), 0.4ch);\r\n  --_dslens-size: min(var(--dslens-loader-size, 0.58em), 1ch - var(--_dslens-gap), 0.7lh);\r\n  display: inline-block;\r\n  position: relative;\r\n  vertical-align: var(--dslens-loader-align, baseline);\r\n  inline-size: calc(var(--_dslens-size) + var(--_dslens-gap));\r\n  block-size: var(--_dslens-size);\r\n  overflow: hidden;\r\n  white-space: nowrap;\r\n  text-indent: 200%;\r\n  color: var(--dslens-loader-color, currentColor);\r\n  opacity: var(--dslens-loader-opacity, 0.75);\r\n}\r\n\r\n:where(span[data-dslens-plugin]) > span[data-dslens-loader="default"]::before {\r\n  content: "";\r\n  position: absolute;\r\n  inset-block-start: 0;\r\n  inset-inline-end: 0;\r\n  box-sizing: border-box;\r\n  inline-size: var(--_dslens-size);\r\n  block-size: var(--_dslens-size);\r\n  border: var(--dslens-loader-thickness, 0.1em) solid currentColor;\r\n  border-inline-end-color: transparent;\r\n  border-radius: 50%;\r\n  animation: var(--dslens-loader-animation, dslens-plugin-turn)\r\n    var(--dslens-loader-speed, 0.85s) var(--dslens-loader-easing, linear) infinite;\r\n}\r\n\r\n:where(span[data-dslens-plugin]) > span[data-dslens-loader="default"]:first-child::before {\r\n  inset-inline-start: 0;\r\n}\r\n\r\n@keyframes dslens-plugin-turn {\r\n  to { transform: rotate(1turn); }\r\n}\r\n\r\n@media (prefers-reduced-motion: reduce) {\r\n  :where(span[data-dslens-plugin]) > span[data-dslens-loader="default"]::before {\r\n    animation: none;\r\n  }\r\n}\r\n';

// src/ts/plugin/styles.ts
function installStyles(doc, css, nonce) {
  try {
    const key = "data-dslens-plugin-style";
    for (const style2 of Array.from(
      doc.querySelectorAll("style[" + key + "]")
    )) {
      if (style2.sheet && style2.textContent === css) return true;
    }
    if (!doc.head) return false;
    const style = doc.createElement("style");
    style.setAttribute(key, "");
    if (nonce) style.nonce = nonce;
    style.textContent = css;
    doc.head.append(style);
    if (style.sheet) return true;
    style.remove();
  } catch {
  }
  return false;
}

// src/ts/all-in-one.ts
export * from "./browser.js";
export * from "./plugin.js";
function installPluginStyles(nonce) {
  return typeof Window === "function" && globalThis instanceof Window && installStyles(document, dslens_plugin_default, nonce);
}
installPluginStyles();
export {
  installPluginStyles
};
//# sourceMappingURL=all-in-one.js.map
