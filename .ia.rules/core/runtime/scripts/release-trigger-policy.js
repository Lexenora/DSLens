// Autor: JeanCarloEM.com
// Site do Autor: https://jeancarloem.com
// Repositorio: https://github.com/jcempro/agents.md
// Licenca: Mozilla Public License 2.0
// Site da Licenca: https://www.mozilla.org/MPL/2.0/
// Resumo da Licenca: uso, copia, modificacao e distribuicao permitidos conforme os termos da MPL-2.0.
// Disclaimer: fornecido AS IS, sem garantias de qualquer tipo.
// Gerado de: src/.ia.rules/core/runtime/scripts/release-trigger-policy.ts; TypeScript 7.0.2 + esbuild 0.28.1; Node 24+.

function a(e,r,t){return e===r?"preserve":t?"replace":"conflict"}function o(e){return`documentation-v${e}.pkzip`}function f(e,r,t="ASSETS_RELEASE_INCOMPLETOS"){for(const n of[`agents-v${e}.zip`,"release-note.txt",o(e)])if(!Array.isArray(r)||!r.some(i=>i.name===n&&i.size>0&&String(i.state).toLowerCase()==="uploaded"))throw new Error(`${t}:${n}`);if(r.filter(n=>/\.zip$/iu.test(n.name)).length!==1)throw new Error(`${t}:ZIP_NORMATIVO_AMBIGUO`)}module.exports={assertReleaseAssets:f,documentationArchiveName:o,resolveExistingReleaseTrigger:a};
