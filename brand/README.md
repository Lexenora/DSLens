# DSLens · Manual de identidade visual

Edição 1 · 28 de dezembro de 2026 · Proposta 01 aprovada

![Assinatura em fundo azul profundo](social.png)

## Como reconhecer a marca

O caminho horizontal entra pela esquerda e termina no valor selecionado. A silhueta forma o D de DSLens. O círculo vazio ao redor do ponto é a lente. A abertura e o espaço entre as peças precisam continuar visíveis em uma só cor.

| Aplicação | Usar | Exemplo |
| --- | --- | --- |
| Aba, avatar ou botão de aplicativo | Símbolo isolado em área quadrada | [Símbolo](simbolo/cor.svg) |
| Cabeçalho, documentação ou rodapé | Assinatura horizontal | [Horizontal](horizontal/cor.svg) |
| Capa com espaço central ou formato estreito | Assinatura vertical | [Vertical](vertical/cor.svg) |
| Compartilhamento em redes sociais | Cartão com margem para recorte | [1200 × 630](social.png) |

## Construção e respiro

![Diagrama das proporções do símbolo](grade.svg)

A malha mede 100 × 100. A borda direita é um semicírculo de raio 50. Os dois cantos esquerdos têm raio 10. A lente de diâmetro 54 e o núcleo de diâmetro 23 compartilham o centro (50, 50). O canal ocupa a faixa de 41 a 59. O fundo atravessa todo o recorte.

Reserve pelo menos um diâmetro do núcleo em volta de qualquer assinatura. Na horizontal, deixe 20 unidades entre símbolo e nome e alinhe seus centros ópticos. Na vertical, centralize o nome sob o símbolo. Preserve a proporção dos arquivos fornecidos.

## Cor e contraste

| Arquivo | Corpo e nome | Núcleo | Fundo recomendado |
| --- | --- | --- | --- |
| cor | Azul profundo `#101820` | Petróleo `#087F70` | Branco |
| negativa | Branco `#FFFFFF` | Menta `#7FE5CD` | Azul profundo |
| preta | Preto `#000000` | Preto | Papel claro |
| branca | Branco | Branco | Superfície escura |
| cinza | Grafite `#303030` | Cinza `#808080` | Branco |
| azul | Azul profundo | Azul profundo | Menta |

![Variantes do símbolo e das duas assinaturas, na ordem da tabela](variantes.png)

As artes têm fundo transparente. Em impressão de uma tinta use preta ou branca. Em fotografia com ruído, aplique uma base lisa com o respiro mínimo. Evite sombras, contornos, gradientes, inclinação e distorção. Mantenha o ponto central e a abertura sempre livres.

## Tipografia e voz

A assinatura usa **Inter Bold 700** convertida em curvas. A grafia é **DSLens**. Não redigite o nome na arte. Para materiais editoriais use Inter SemiBold 600 nos títulos, Inter Regular 400 no texto e JetBrains Mono nos seletores. No portal, a interface mantém as fontes do sistema. Use frases curtas com a ação e o dado consultado, como “Localize a URL do primeiro item”.

## Arquivos e uso digital

Cada pasta contém SVG e PNG transparentes. Prefira SVG para redimensionar e imprimir. Os PNGs indicam a largura em pixels no nome. Para telas de densidade dupla ou tripla escolha, respectivamente, duas ou três vezes a largura exibida. Mínimos recomendados de largura em tela são 16 px para o símbolo, 120 px para a horizontal e 96 px para a vertical. Abaixo desses limites use o ícone.

Use o favicon para abas e os ícones com fundo azul para instalação e atalhos. A versão maskable reserva espaço adicional para o recorte do sistema. Em links, o texto alternativo é “DSLens” quando a imagem é o único conteúdo. Se o nome já estiver ao lado, use alt vazio.

## Volume

Para uma peça tridimensional, extrude o corpo e o disco separadamente. Comece com profundidade de 8 unidades e chanfro de 1 unidade. Use acabamento acetinado, luz lateral difusa e perspectiva suave. Confira a silhueta de frente e preserve a separação do disco em todos os ângulos de apresentação.

## Referência de implementação

FT-20261228001 e FT-20261228002 · RCF.md, seção de validação, site e portal. A marca pertence ao site e aos materiais do projeto. O plugin não injeta identidade no documento consumidor. As páginas públicas usam caminhos relativos para ativos e URLs absolutas para identificação canônica e compartilhamento. O inventário do site inclui somente as versões utilizadas na publicação.
