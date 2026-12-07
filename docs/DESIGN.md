# Volta — sistema de interface

Reformulação solicitada e aplicada em 29/10/2026. Substitui a identidade anterior verde/dourada por uma interface de operação neutra.

## A. Diagnóstico

- Saturação visual na navegação, repetição de mensagens e indicadores e dourados com brilho competiam com a tarefa.
- Gradientes, contornos concêntricos e marca repetida no miolo da roda não ajudavam a escolher, editar ou sortear.
- O CSS tinha sucessivas camadas de sobrescrita, tornando os estilos difíceis de prever.
- A cor era escolhida com módulo de uma lista de oito itens, repetindo a partir da nona opção.

## B. Remoções

- Gradientes da roda, reflexo, órbitas, acabamento dourado e ícone no cubo.
- Slogan da navegação, frase de encerramento e frase promocional do editor.
- Cores decorativas nos ícones de navegação, badges coloridos e bordas com halos.
- Regras CSS antigas e sobrescritas; a folha foi substituída por um sistema único.
- Escolha de cor pelo resto da divisão do número de opções por oito.

## C. Estrutura e regras

Modo: Operate. Uso em navegador, com leitura e edição contínuas; superfícies claras neutras favorecem a leitura e deixam a cor concentrada na roleta.

- Neutros zinc: fundo #fafafa, superfícies #ffffff, texto #27272a, apoio #52525b e divisórias #e4e4e7. Ações primárias #18181b; vermelho para exclusão/erros.
- Escala tipográfica: 11/12 px para metadados, 13/14 px para campos e ações, 16/17 px para subtítulos e 26/28 px para títulos. Peso 400/500 para corpo, 550/600 para hierarquia.
- Espaçamento em múltiplos de 4 px, bordas de 1 px e raios de 6–12 px. Sombras apenas onde há elevação funcional: diálogo, aviso e roda.
- Navegação lateral de 224 px, área principal com cabeçalho, seletor de modo, título e conteúdo. No modo individual, roda e editor lado a lado; no simultâneo, repetição funcional de roletas em grade. Não há Bento Grid de métricas ou cartões decorativos.
- Campos e abas mantêm foco visível, navegação por teclado, controles nativos, painel identificado, gestão de foco do resultado e estado explícito de salvamento. Controles do editor móvel têm áreas de 44 × 44 px.
- A cor representa cada opção, não a estrutura da página. Há 24 cores base e geração determinística adicional. Novas opções e lotes evitam valores já usados; até 500 opções podem receber hexadecimais distintos. Cores próximas podem ser difíceis de distinguir em listas grandes: o texto continua sendo a identificação principal.
- A ação “Renovar cores” aplica a nova sequência a uma roleta existente; cores personalizadas não são substituídas silenciosamente.
- O movimento do ponteiro e os pinos são funcionais e foram preservados, assim como o tamanho das rodas, a duração do giro e as probabilidades iguais.

## Referências

- [Geist: cores](https://vercel.com/geist/colors) e [tipografia](https://vercel.com/geist/typography): hierarquia de superfície, texto e controles.
- [Radix: acessibilidade](https://www.radix-ui.com/primitives/docs/overview/accessibility): semântica, foco e operação por teclado. Foram usados os padrões, sem adicionar uma biblioteca React ao projeto SolidJS.
- [Linear: refinamento da interface](https://linear.app/now/behind-the-latest-design-refresh): hierarquia e redução de ruído.

Nenhuma dependência, fonte externa, imagem remota ou chamada de rede foi adicionada. O resultado é uma interpretação desses padrões, sem alegação de certificação WCAG ou implementação integral de Geist, Radix ou Material Design.

## Extensões de operação

Apresentação reduz a interface à roda, controles de giro, som e rodada, com saída acessível. Não adiciona efeitos decorativos. “Sem repetição” é configurado por roleta e mostra apenas o progresso da rodada e a ação de reiniciar. Itens já sorteados permanecem no editor com texto riscado. A exclusão usa recuperação por ação, em vez de uma confirmação bloqueante, e respeita os limites de armazenamento ao restaurar.

## Simplificação de novembro

A navegação principal separa quatro tarefas: uma roleta, roletas simultâneas, roleta com pesos e gerar equipes. Cada tarefa reutiliza as listas existentes e mostra apenas seus próprios controles. Pesos e porcentagens ficam exclusivos do modo ponderado. Equipes oferecem resultado direto ou um giro por participante, com progresso e interrupção após o giro atual.

Ações de importar/exportar JSON/CSV e o catálogo de modelos foram removidos. Cópia de texto continua disponível. A engrenagem representa configurações; a paleta abre exclusivamente a personalização da apresentação. Os dois painéis compartilham comportamento de fechamento por Escape, clique fora e reposicionamento em telas pequenas.

## Modo Pokémon — Arena escura

Modo de uso misto. A estação é o centro da experiência de sorteio. Menu, pesquisa, análise e edição usam o mesmo sistema nas tarefas de operação. A distribuição da tela segue a rodada, as roletas e as equipes.

| Papel | Token | Valor |
| --- | --- | --- |
| Fundo da viewport | `--pk-canvas` | `#0d1424` |
| Estação e cartões | `--pk-surface` | `#151f33` |
| Diálogos, menu e área ativa | `--pk-raised` | `#1d2a41` |
| Campos e posições de equipe | `--pk-well` | `#101a2b` |
| Hover | `--pk-hover` | `#293954` |
| Divisor e contorno de controle | `--pk-line` / `--pk-control-line` | `#33445f` / `#6b7e9b` |
| Texto principal e secundário | `--pk-ink` / `--pk-muted` | `#eef2fa` / `#b0bfd4` |
| Marca e referência à Pokédex | `--pk-brand` | `#ffa4ac` |
| Ação principal, foco e rodada | `--pk-signal` / `--pk-on-signal` | `#f5c65d` / `#211707` |
| Erro ou ação destrutiva | `--pk-danger` / `--pk-danger-tint` | `#ffabb5` / `#3d2637` |
| Conclusão | `--pk-success` / `--pk-success-tint` | `#a3e9c8` / `#173834` |

- Os tokens vivem em `src/pokemon/pokemon-tokens.css`. O fundo e o esquema de cores do navegador acompanham a presença de `.pk-page`. A escala usa a fonte de sistema existente, rótulos em 0,9375 rem, metadados em 0,875 rem, títulos em 1,35–1,75 rem e números tabulares no progresso. Controles têm altura de referência de 44 px. O espaçamento usa incrementos de 4 e 8 px.
- Primários recebem preenchimento âmbar. O giro individual fica em contorno âmbar. Ações secundárias usam a superfície elevada e ações de apoio ficam sobre o próprio fundo. Estados indisponíveis preservam o nome da ação. Abas e seleção mostram diferença de forma, texto, ícone ou sublinhado conforme o componente.
- A estação mantém duas rodas no Inicial e três no Normal, com dimensão máxima de 360 px para o palco de cada roda no desktop. Até 800 px, a trilha de etapas acompanha uma roda por vez. Captura e Draft ocupam a estação quando a rodada exige revisão. Os setores, o aro e o miolo usam a paleta de cada Pokébola.
- A ficha do treinador usa avatar com contorno da cor do perfil, nome editável, progresso nativo, indicação textual da vez e posições da equipe gravadas na própria superfície. As posições ficam em seis colunas quando há largura no cartão e em três quando o cartão é estreito. Os sprites abrem a Pokédex. Edição, cartão, análise e gerenciamento ficam no rodapé da ficha.
- Cada região usa um acento em `arenaRegionAccent`, em `regions.ts`, aplicado a amostras, abas e seleções. `--pk-region-tint` mistura esse acento com a superfície elevada. O fundo comum, o âmbar, as paletas das rodas e as paletas de exportação continuam com papéis próprios.
- Diálogos centralizados e menu lateral compartilham superfície, scrim, contornos de controles, rolagem interna e foco visível. A sombra indica elevação de sobreposição. A transição curta dos controles e do menu respeita a preferência por movimento reduzido.

A composição adota camadas de superfície do [Carbon](https://www.carbondesignsystem.com/building-blocks/foundations/color/guidelines) e a distinção entre fundo base e elevado do [Apple HIG](https://developer.apple.com/design/human-interface-guidelines/dark-mode). A hierarquia segue escala, proximidade e contraste descritos pelo [NN/g](https://www.nngroup.com/articles/principles-visual-design/). O [Game Accessibility Guidelines](https://gameaccessibilityguidelines.com/provide-high-contrast-between-text-ui-and-background/) fundamenta o uso de fundos estáveis sob texto e a [WCAG 2.2](https://www.w3.org/TR/WCAG22/) orienta os alvos e critérios de contraste.
