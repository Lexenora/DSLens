/* Origem: https://github.com/jcempro/DSLens | Autor: JeanCarloEM | MPL-2.0 https://mozilla.org/MPL/2.0/ */
import { inspectHost } from './host.js';

export function verifyHosts(frame) {
  const check = (condition) => {
    if (!condition) throw new Error('plugin-host');
  };
  for (const realm of [window,frame]) {
    const doc = realm.document;
    const expression = '$' + '{"https://example.invalid/data"}.field';
    function sample() {
      const host = doc.createElement('span');
      const slot = doc.createElement('span');
      const fallback = doc.createElement('strong');
      fallback.textContent = 'fallback';
      slot.append(fallback);
      slot.setAttribute('data-dslens-result','');
      host.setAttribute('data-dslens-plugin','');
      host.setAttribute('data-dslens-expression',expression);
      host.append(doc.createTextNode('prefix'),slot);
      return {host,slot,fallback};
    }
    const {host,slot,fallback} = sample();
    host.setAttribute('data-dslens-options','{"loading":false,"timeoutMs":2,"pipeline":"$.outer($.inner(@))"}');
    const original = host.outerHTML;
    const log = new MutationObserver(()=>{});
    log.observe(host,{attributes:true,childList:true,characterData:true,subtree:true});
    const options = realm.JSON.parse('{"timeoutMs":1,"placeholder":false}');
    for (const target of [doc.body,doc.createDocumentFragment(),doc.createElement('div').attachShadow({mode:'open'})]) {
      target.append(host);
      const found = inspectHost(host,options,{timeoutMs:3},'manual');
      check(found.ok && Object.isFrozen(found) && found.slot===slot && found.expression==='manual');
      check(found.options.timeoutMs===3 && !found.options.loading && !found.options.placeholder);
      check(found.pipeline.args[0].name==='inner' && found.pipeline.args[0].args[0].kind==='input');
      check(inspectHost(host).expression===expression && host.outerHTML===original);
      check(slot.firstChild===fallback && !log.takeRecords().length);
      host.remove();
    }
    log.disconnect();
    for (const [code,change] of [
      ['INVALID_HOST', h=>h.removeAttribute('data-dslens-plugin')],
      ['INVALID_HOST', h=>h.setAttribute('data-dslens-result','')],
      ['INVALID_SLOT',(h,s)=>s.remove()],
      ['INVALID_SLOT',(h,s)=>h.append(s.cloneNode(true))],
      ['INVALID_SLOT',(h,s)=>s.append(s.cloneNode(true))],
      ['INVALID_SLOT',(h,s)=>{const e=doc.createElement('i');e.setAttribute('data-dslens-result','');s.replaceWith(e);}],
      ['INVALID_SLOT',(h,s)=>{const e=doc.createElement('span');h.append(e);e.append(s);}],
      ['INVALID_EXPRESSION',h=>h.removeAttribute('data-dslens-expression')],
      ['INVALID_EXPRESSION',h=>h.setAttribute('data-dslens-expression','  ')],
      ['INVALID_OPTIONS',h=>h.setAttribute('data-dslens-options','{"trustAnchor":{}}')],
      ['INVALID_OPTIONS',h=>h.setAttribute('data-dslens-options','{"loading":true,"loading":false}')],
      ['INVALID_PIPELINE',h=>h.setAttribute('data-dslens-options','{"pipeline":"$.x(@).y"}')],
    ]) {
      const item=sample();
      change(item.host,item.slot);
      const before=item.host.outerHTML;
      const failure=inspectHost(item.host);
      check(!failure.ok && failure.code===code && item.host.outerHTML===before && item.slot.firstChild===item.fallback);
    }
    const inner=sample();
    slot.append(inner.host);
    check(inspectHost(host).code==='INVALID_SLOT' && inspectHost(inner.host).code==='INVALID_HOST');
    host.append(inner.host);
    check(inspectHost(host).ok && inspectHost(inner.host).ok);
    for (const tag of ['i','div','script']) {
      const other=doc.createElement(tag);
      other.setAttribute('data-dslens-plugin','');
      check(inspectHost(other).code==='INVALID_HOST');
    }
  }
  return 'HOSTS_OK';
}
