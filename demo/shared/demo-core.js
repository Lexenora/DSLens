/* Origem: https://github.com/Lexenora/DSLens | Autor: JeanCarloEM | MPL-2.0 https://mozilla.org/MPL/2.0/ */
export const DSLENS_DEMO_EXAMPLES = [
  {
    id: 'github-license-live',
    title: 'Licença do repositório',
    classification: 'live',
    format: 'json',
    sourceUrl: 'https://api.github.com/repos/Lexenora/DSLens',
    sourceLabel: 'GitHub REST API',
    command:
      '${"https://api.github.com/repos/Lexenora/DSLens"}.license.spdx_id',
    mode: 'source',
  },
  {
    id: 'offline-users-json',
    title: 'Usuários ativos em JSON',
    classification: 'offline',
    format: 'json',
    sourceUrl: './fixtures/users.json',
    sourceLabel: 'Fixture local versionada',
    command: 'all(.users[?(@.active = true)].name)',
    mode: 'source',
  },
  {
    id: 'offline-head',
    title: 'Status HTTP com HEAD',
    classification: 'offline',
    format: 'json',
    sourceUrl: './fixtures/users.json',
    sourceLabel: 'Metadados de users.json',
    method: 'HEAD',
    command: '.status',
    mode: 'source',
  },
  {
    id: 'offline-xml-dom',
    title: 'Título em XML local',
    classification: 'offline',
    format: 'xml',
    sourceUrl: './fixtures/catalog.xml',
    sourceLabel: 'Fixture XML local versionada',
    command: '.book.title.text()',
    mode: 'source',
  },
  {
    id: 'yaml-documental',
    title: 'Limites do YAML',
    classification: 'documental',
    format: 'yaml',
    sourceUrl: './fixtures/users.yaml',
    sourceLabel: 'Fixture YAML local para runtimes com parser seguro',
    command: '.users[0].name',
    mode: 'documental',
    note:
      'Este navegador não inclui um parser YAML. Use um objeto já carregado ou um ambiente com parser seguro.',
  },
];

/** Apenas o cenário documental descreve uma limitação sem executar o plugin. */
export async function runDslensDemoExample(example) {
  if (example.mode !== 'documental') throw Error('DEMO_PLUGIN_REQUIRED');
  return {
    id: example.id,
    classification: example.classification,
    format: example.format,
    sourceUrl: example.sourceUrl,
    command: example.command,
    status: 'source-incompatible',
    result: null,
    note: example.note,
  };
}
