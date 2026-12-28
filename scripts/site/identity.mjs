/* Origem: https://github.com/Lexenora/DSLens | Autor: JeanCarloEM | MPL-2.0 https://mozilla.org/MPL/2.0/ */
export const origin = 'https://dslens.jcem.pro/';
const descriptions = {
  'index.html': 'Consulte JSON, XML e YAML com seletores DSLens. Experimente as demos e veja como instalar a biblioteca em JavaScript, TypeScript, Python, PowerShell e Rust.',
  'uso.html': 'Compare exemplos de consultas DSLens em PowerShell, Python, JavaScript, TypeScript e Rust.',
  'ci.html': 'Acompanhe a execução dos testes do DSLens na branch dev e confira a revisão avaliada.',
  'suite.html': 'Examine resultados e diagnósticos da suíte de testes do DSLens.',
  'demos/url.html': 'Teste um seletor DSLens em dados JSON, XML ou YAML de uma URL pública com CORS.',
  'demos/github.html': 'Consulte a API do GitHub com DSLens e extraia a licença de um repositório.',
  'demos/head.html': 'Use HEAD e DSLens para consultar cabeçalhos HTTP sem baixar o corpo da resposta.',
  'demos/json.html': 'Filtre usuários em uma lista JSON e consulte os campos selecionados com DSLens.',
  'demos/xml.html': 'Navegue pelos elementos de um catálogo XML com seletores DSLens.',
  'demos/pipeline.html': 'Experimente um pipeline de seletores DSLens sem depender do FormulaKit.',
};
const iconSizes = [16, 32, 48, 96, 180, 192, 512, 1024];
export const identitySources = [
  ['brand/icons/favicon.ico', 'favicon.ico'],
  ...['icons/favicon.svg', 'icons/maskable-512.png', 'social.png',
    ...iconSizes.map(n => 'icons/icon-' + n + '.png'),
    ...['cor', 'negativa'].flatMap(color => ['.svg', '-140.png', '-280.png', '-420.png']
      .map(ext => 'horizontal/' + color + ext)),
  ].map(name => ['brand/' + name, 'brand/' + name]),
  ...['site.webmanifest', 'robots.txt', 'sitemap.xml'].map(name => ['site/src/' + name, name]),
];

/** O portal documental tem fundo escuro fixo. A Home e as demos seguem o sistema. */
export function signature(root, portal = false) {
  const base = root + 'brand/horizontal/';
  const set = color => [1, 2, 3].map(n => base + color + '-' + 140 * n + '.png ' + n + 'x').join(', ');
  const light = portal ? '' : '<source media="(prefers-color-scheme:light)" type="image/svg+xml" srcset="' +
    base + 'cor.svg"><source media="(prefers-color-scheme:light)" srcset="' + set('cor') + '">';
  return '<picture>' + light + '<source type="image/svg+xml" srcset="' + base +
    'negativa.svg"><img alt="DSLens" width="140" height="40" src="' + base +
    'negativa-140.png" srcset="' + set('negativa') + '"></picture>';
}

/** Título e descrição já escapados para atributos HTML. */
export function metadata(root, path, title, description, lang = 'pt-BR') {
  const icons = root + 'brand/icons/';
  const url = origin + path;
  return [
    '<link rel="canonical" href="' + url + '">',
    '<meta name="description" content="' + description + '">',
    '<meta name="theme-color" content="#101820">',
    '<link rel="manifest" href="' + root + 'site.webmanifest">',
    '<link rel="icon" type="image/x-icon" sizes="16x16 32x32 48x48 64x64 128x128 256x256" href="' + root + 'favicon.ico">',
    ...iconSizes.filter(n => n !== 180).map(n =>
      '<link rel="icon" type="image/png" sizes="' + n + 'x' + n + '" href="' + icons + 'icon-' + n + '.png">'),
    '<link rel="apple-touch-icon" sizes="180x180" href="' + icons + 'icon-180.png">',
    '<link rel="icon" type="image/svg+xml" sizes="any" href="' + icons + 'favicon.svg">',
    ...Object.entries({
      type: 'website', site_name: 'DSLens', locale: lang === 'es' ? 'es_ES' : lang.replace('-', '_'),
      title, description, url, image: origin + 'brand/social.png',
      'image:width': 1200, 'image:height': 630, 'image:alt': 'DSLens',
    }).map(([key, value]) => '<meta property="og:' + key + '" content="' + value + '">'),
    '<meta name="twitter:card" content="summary_large_image">',
  ].join('\n');
}

export function publicPage(path, html) {
  const root = path.startsWith('demos/') ? '../' : './';
  const title = html.match(/<title>([^<]+)<\/title>/u)?.[1];
  if (!title || !Object.hasOwn(descriptions, path)) throw Error('SITE_METADADOS');
  return html.replace('</head>', () => metadata(root, path === 'index.html' ? '' : path, title, descriptions[path]) + '\n</head>')
    .replace('<strong>DSLens</strong>', () => '<a href="' + root + 'index.html">' + signature(root) + '</a>');
}
