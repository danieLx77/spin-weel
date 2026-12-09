# Volta

Roletas simples para decidir, sortear e formar equipes. Feito com SolidJS, TypeScript, Tailwind CSS e Vite, sem conta ou servidor. As listas e os históricos são salvos automaticamente neste navegador. No primeiro acesso, há apenas “Minha roleta”, com “Opção 1” a “Opção 8”. Listas já salvas são preservadas.

## Executar

```sh
npm install
npm run dev
```

## Validar e gerar produção

```sh
npm test
npm run build
npm run check:dist
npm run preview
```

## Modos

As quatro opções da barra superior reutilizam as listas salvas:

- **Uma roleta:** todas as opções elegíveis têm a mesma chance.
- **Roletas simultâneas:** até seis roletas com giros individuais ou em conjunto, com chances iguais por opção em cada roleta.
- **Roleta com pesos:** cada opção aceita peso inteiro de 1 a 1.000. O editor mostra as chances e os setores da roda são proporcionais aos pesos. Peso 2 tem o dobro da chance de peso 1. Os pesos ficam guardados na lista, mas só são usados neste modo.
- **Gerar equipes:** escolha a quantidade de equipes ou o máximo de pessoas por equipe. O resultado pode aparecer diretamente ou ser revelado com um giro por participante, incluindo o último. A distribuição é equilibrada, com diferença de no máximo uma pessoa entre equipes. “Parar após este giro” mantém as pessoas já distribuídas e identifica o resultado como incompleto.

Equipes consideram todas as opções ativas, inclusive as já sorteadas na rodada, e ignoram os pesos. Cada participação entra uma única vez. Nomes iguais continuam sendo participações distintas. As equipes não alteram as opções, a rodada nem o histórico de giros. É possível copiar o resultado em texto; ele fica disponível até trocar de modo, de lista ou recarregar.

## Modo Pokémon

Abra **Modo Pokémon** na barra lateral. A dinâmica começa com dois jogadores, seis vagas por equipe e um inicial para o primeiro sorteio de cada jogador. Edite os nomes nos cartões, adicione jogadores e ajuste o tamanho em **Menu Pokémon → Filtros e configurações**.

- **Inicial** sorteia a geração e um dos tipos Planta, Fogo e Água habilitados. O resultado é o primeiro estágio do trio tradicional daquela geração.
- **Normal** sorteia a geração e o tipo, carrega os candidatos compatíveis e gira a terceira roleta. Um Pokémon de dois tipos entra uma vez se qualquer um dos tipos corresponder. Cada candidato da terceira roleta tem a mesma chance.
- Gire cada roleta separadamente ou use **Sortear automaticamente** para animar as etapas em sequência. Abra **Usar geração e tipo de outra roleta** para escolher a combinação nos seletores. Quando a combinação estiver vazia, reinicie a rodada ou ajuste os filtros para atualizar os candidatos.
- Use **Adicionar à equipe** para confirmar e passar ao próximo jogador com vagas. Cada jogador pode remover membros, limpar sua equipe e compartilhar os resultados via **Copiar equipes**. Também é possível desfazer a última confirmação, consultar o histórico e reiniciar a dinâmica.
- As equipes, o histórico e os filtros ficam salvos neste navegador. O sorteio é gravado antes da animação, então recarregar durante o giro mantém o resultado da etapa.


A **estação de sorteio** reúne treinador da vez, desafio, progresso e rodas. No desktop, o modo Normal mostra as três rodas juntas. Em telas de até 800 px, aparece a roda da etapa atual e uma sequência mostra geração, tipo e Pokémon. Captura, resultado e Draft ocupam o espaço da estação. As equipes ficam logo abaixo, com sprites que abrem a Pokédex. Use **Gerenciar equipe** para remover membros ou limpar a composição.

| No Menu Pokémon | Onde ir |
| --- | --- |
| Dinâmica | Modos de desafio, filtros e tamanho das equipes |
| Experiência | Temas das rodas, som, captura e temas regionais |
| Jogadores | Perfis, cartão conjunto, salvamento, inventários e configuração de itens |
| Biblioteca | Pokédex, análises, confirmações, consumos e equipes anteriores |

Quando um item pode ser utilizado, seu atalho aparece na estação. O inventário indica quantidade e motivos de bloqueio. O menu lateral vira uma janela de tela cheia no celular. **Escape** fecha a janela atual e devolve o foco ao controle que a abriu. As etapas e os controles também identificam o estado por texto e respeitam a preferência de movimento reduzido.

As gerações e os tipos ativos definem as duas primeiras roletas. Por padrão, a terceira usa apenas formas padrão. O modo Normal permite controlar lendários, míticos, Ultra Beasts, Paradoxos, formas regionais, outras formas e estágio evolutivo. Espécies de estágio único contam como primeiro e último estágio. O filtro de linha evolutiva bloqueia a família na equipe atual. Os bloqueios de repetição usam o número da Pokédex e abrangem todas as formas da mesma espécie. O modo Inicial usa apenas o trio da geração e também aplica as restrições de repetição e família.

Em **Filtros e configurações**, a opção **Retirar tipos já sorteados na equipe (modo Normal)** retira da roleta o tipo usado para confirmar cada Pokémon da equipe atual. Para membros salvos antes dessa opção, vale o tipo do trio inicial ou o tipo principal da espécie.

### Modos de desafio

Em **Menu Pokémon → Modos de desafio**, escolha um cartão e confira o resumo de jogadores, vagas e filtros. **Iniciar** aplica a configuração. Se houver progresso, confirme a troca para começar novas equipes e histórico, mantendo os jogadores, filtros, aparência e presets.

| Modo | Como funciona |
| --- | --- |
| **Clássico** | Fluxo original com Inicial e Normal e todos os filtros existentes. |
| **Draft** | O Inicial continua individual. No Normal, faça até três ciclos completos de geração, tipo e Pokémon. Cada ciclo registra um candidato diferente. |
| **Monotype** | Cada equipe recebe um tipo fixo, manual ou sorteado, individual ou compartilhado. O tipo pode ser primário ou secundário; a roleta de tipo indica a atribuição fixa. |
| **Rainbow** | Os tipos já usados ficam bloqueados por equipe. O padrão compara todos os tipos. A opção de tipos primários só compara o primeiro tipo de cada Pokémon. |
| **Regional** | Fixa a geração de introdução de cada equipe. Permite escolher ou sortear, compartilhar a mesma geração ou evitar repetições. As variantes seguem sua própria geração de introdução quando habilitadas. |
| **Little Cup** | Aceita apenas Pokémon de primeiro estágio que ainda podem evoluir. |
| **Legendary** | Permite lendários, míticos ou ambos e começa no Normal. Ultra Beasts e Paradoxos continuam categorias distintas. |
| **Mirror** | Geração e tipo são compartilhados até todos confirmarem. Cada equipe recebe um sorteio próprio. Pode bloquear a mesma espécie entre jogadores, com verificação prévia de opções distintas. |
| **Rival** | O jogador da vez sorteia para outro. Com dois jogadores, a troca é direta. Com três ou mais, use a ordem circular ou escolha o destinatário da rodada. |
| **Nuzlocke** | O primeiro resultado válido da rodada é obrigatório. O descarte e a edição de filtros ficam bloqueados durante a rodada protegida. A configuração pode desligar os filtros de espécies repetidas. |
| **Personalizado** | Combina regras compatíveis. Permite salvar, recuperar, editar, duplicar e excluir presets. |

No **Draft**, gire cada etapa manualmente ou use **Sortear automaticamente** para concluir todos os ciclos, inclusive após começar à mão. Cada nova geração e tipo volta a ser sorteada entre as combinações que ainda têm um Pokémon elegível. Geração e tipo podem se repetir. O jogo sorteia uniformemente a geração, depois o tipo daquela geração e então a identidade dentro da combinação. Com filtros de espécies repetidas, o número nacional recebe um bilhete e a forma elegível é sorteada dentro dele. Com esses filtros desligados, cada forma recebe um bilhete. O sorteio hierárquico não é uniforme sobre o catálogo global. BST serve apenas para consulta.

A rodada para ao obter três candidatos ou esgotar os elegíveis. Geração e tipo externos valem apenas para o candidato atual. Consulte a Pokédex, clique em **Escolher** e em **Confirmar escolha** para iniciar a captura. Finalize com **Adicionar à equipe** para passar a vez. Recarregar preserva os resultados já gravados e retoma o modo automático quando estava em execução. Listas salvas pela versão anterior podem ser concluídas com suas opções originais. O modo Inicial mantém seu sorteio individual.

Os desafios aplicam os filtros gerais, as regras do modo e as restrições da equipe antes da seleção aleatória. Um inicial participa das restrições do desafio. Quando não houver inicial compatível, a abertura usa o Normal. No Mirror, a combinação permanece até a última equipe confirmar; uma rodada compartilhada sem opção pode ser encerrada mantendo as confirmações anteriores. Nos modos com atribuição fixa, configure o elenco antes de iniciar. Para mudar o tipo ou geração atribuídos, inicie outra dinâmica com a configuração desejada.

O seletor impede combinações incompatíveis, como Draft com aceitação obrigatória, Mirror com Rival e Monotype com Rainbow de todos os tipos em equipes de mais de uma vaga. A prévia verifica disponibilidade, vagas, gerações distintas e casos evidentes de esgotamento. Ela não procura soluções completas para toda a partida. Se as escolhas anteriores esgotarem a rodada, o painel orienta a revisar filtros, usar Inicial/Normal quando disponível ou iniciar outro desafio explicitamente.

Os dados dos desafios são uma extensão do progresso `volta:pokemon:v1`. As partidas antigas abrem como Clássico. Nos desafios, cada resultado de roleta é gravado antes da animação. O histórico identifica rodada, autor, destinatário, geração, tipo e candidatos do Draft. Desfazer retira o último membro e recupera a escolha quando ainda compatível com a dinâmica. Os presets ficam na chave independente `volta:pokemon:challenge-presets:v1`. As regras e validações ficam em `src/pokemon/challenge-rules.ts`; as configurações, em `challenge-config.ts`. As roletas e a Pokédex reutilizam os componentes dos milestones anteriores e funcionam offline depois de preparar o cache.

### Itens e poderes especiais

O sistema começa desativado. Em **Menu Pokémon → Itens e poderes especiais**, ative os itens que deseja usar e aplique a configuração. Cada jogador recebe as mesmas quantidades iniciais e gasta apenas do próprio inventário. Cada quantidade aceita de zero a dez. Alterar a configuração depois de começar uma partida exige confirmar o reinício das equipes, do histórico e dos inventários. Os presets personalizados também podem guardar a configuração dos itens. Presets antigos e partidas anteriores abrem com os poderes desativados.

| Item | Usos padrão | Quando e como usar |
| --- | ---: | --- |
| **Great Ball** | 2 | Depois da revelação Normal, sorteie uma alternativa e escolha qual resultado manter. No Draft, selecione um candidato com alternativa elegível na combinação que o gerou. Uma segunda chance por rodada. |
| **Master Ball** | 1 | Com geração e tipo definidos, pesquise e escolha qualquer elegível antes da revelação final, inclusive fora da lista apresentada pelo Draft. |
| **Repel** | 1 | Vete uma identidade antes do giro de Pokémon ou do Draft. O conjunto precisa manter pelo menos um candidato. No Draft, o veto expira ao registrar o candidato atual. Fora dele, expira ao concluir ou descartar a rodada. |
| **Poké Flute** | 1 | Depois da geração e antes de determinar o tipo, escolha entre os tipos que ainda têm candidatos. A roleta indica a escolha manual. |
| **Town Map** | 1 | Antes de definir a geração, escolha uma geração com candidatos compatíveis com a rodada. |
| **Link Cable** | 1 | Entre rodadas, ofereça um Pokémon confirmado em troca de outro. O destinatário aceita ou recusa no mesmo dispositivo. Só uma troca aceita consome o item. |

Abra o inventário no cartão do jogador. Consultar a Pokédex, abrir opções ou cancelar antes do efeito preserva os usos. Na Great Ball Normal, é possível cancelar antes de revelar a alternativa. Depois da revelação, é preciso concluir a escolha entre os dois resultados, que voltam após recarregar. No Draft, a troca de candidato e o consumo acontecem juntos na confirmação do item. A nova captura é animada quando um poder determina um Pokémon diferente; manter o resultado original aproveita a revelação já feita.

**Compatibilidade.** Clássico e Draft aplicam os filtros da rodada. Monotype bloqueia a Poké Flute com tipo fixo. Regional bloqueia o Town Map com geração fixa. Rainbow, Little Cup e Legendary filtram as opções e revalidam as equipes após uma troca. Mirror preserva a combinação estabelecida até o fim da rodada compartilhada, e as trocas aguardam o intervalo. Em Rival, os itens de sorteio usam o inventário do destinatário e exigem a autorização dele. O Link Cable usa o inventário de quem propõe a troca. Nuzlocke e qualquer preset com aceitação obrigatória bloqueiam os seis itens. O Personalizado combina as mesmas validações das regras que estiverem ativas.

O registro `volta:pokemon:v1` guarda configuração, operação pendente, vetos, escolhas e histórico de consumo no mesmo snapshot da partida. O contador individual é derivado desse histórico. Desfazer a última captura recupera o resultado da rodada com os itens já consumidos. Uma troca concluída estabelece um limite para desfazer capturas anteriores, protegendo os Pokémon já transferidos. O domínio fica em `power-rules.ts` e reutiliza a elegibilidade do M3. A interface fica em `PokemonPowers.tsx`. As operações funcionam offline após o primeiro carregamento do Modo Pokémon. A consulta à Pokédex segue o cache descrito abaixo.

### Aparência, captura e som

Em **Aparência e experiência**, escolha individualmente o tema de cada roleta. O padrão é Poké Ball na geração, Great Ball (Super Ball) no tipo e Ultra Ball no Pokémon. A opção **Tradicional** recupera a aparência original da roda. Os temas alteram também os setores. A Super Ball usa azul-marinho `#16366B`, azul `#28569B`, vermelho `#C93649`, branco frio `#EAF1FB` e contorno `#10294F`. O tema Tradicional mantém as cores semânticas na roleta de tipos. Etiquetas e Pokédex usam as cores do catálogo em todos os temas. O botão central e os botões externos giram a etapa disponível e podem ser acionados pelo teclado.

No modo Normal, a captura começa após a roleta de Pokémon. No modo Inicial, começa assim que a geração e o tipo definem o inicial, inclusive quando informados manualmente. A captura completa dura 3,4 s, a rápida dura 1,45 s e a opção desativada revela de imediato. **Pular animação** revela o mesmo Pokémon. Com a preferência de movimento reduzido do sistema, as roletas mostram o setor de destino ao fim da etapa e a captura é imediata. O cartão mostra o Pokémon, seus tipos, o jogador e a posição na equipe. Só **Adicionar à equipe** confirma o sorteio e passa a vez. Reabrir o modo ou recarregar durante a captura exibe o resultado já salvo para confirmação.

Os efeitos sonoros são originais, sintetizados em Web Audio após a interação com a página. Os sons do modo têm ativação, volume e prévia próprios e respeitam o silenciamento e o volume global. As preferências deste modo são salvas neste navegador. **Restaurar aparência padrão** redefine essas preferências sem apagar equipes, filtros ou histórico.

As ilustrações geométricas das bolas e as animações são implementadas em CSS, e as roletas usam o Canvas existente. O código e os efeitos originais acompanham a [licença do projeto](LICENSE). Os nomes, designs de Pokébolas e Pokémon pertencem a seus respectivos titulares. As fontes dos dados e sprites estão abaixo. Temas, captura e áudio funcionam offline depois que o Modo Pokémon é aberto online e seus recursos entram no cache. Se um sprite estiver indisponível, o cartão usa um marcador visual e mantém os dados do Pokémon.

### Pokédex

Abra **Pokédex** no cabeçalho do modo Pokémon. Use **Ver na Pokédex** na revelação, o sprite de um Pokémon confirmado nas equipes ou **Ver candidatos na Pokédex** na lista de Pokémon elegíveis. Fechar a janela ou pressionar **Escape** devolve o foco ao controle que abriu a consulta. A dinâmica continua em memória e o Pokémon pendente fica disponível para confirmação.

A consulta mostra até 24 cartões por página. Pesquise por nome, número nacional (com ou sem `#` e zeros à esquerda) ou ID da forma, como `vulpix-alola`. Combine geração de introdução da forma, tipo, categoria, estágio evolutivo e forma. Ordene por número, nome ou BST. A lista de candidatos consulta apenas os elegíveis da rodada que abriu a janela. Os filtros de consulta são independentes dos filtros de sorteio.

A ficha mostra dimensões, categoria, habilidades comuns e ocultas, arte ou sprite, relações evolutivas e as seis barras de atributos base (escala fixa de 0 a 255). O **BST** soma os seis atributos da forma. Serve para consulta e ordenação na Pokédex. Ao escolher outra forma ou seguir um ramo de evolução, a ficha muda e a equipe permanece intacta.

A efetividade defensiva usa a tabela de tipos da **Geração IX**. Para um Pokémon de dois tipos, a ficha multiplica os dois fatores e agrupa os 18 tipos atacantes, de ×4 a ×0. O cálculo usa somente os tipos. As relações evolutivas ligam as formas correspondentes e mostram versões e condições registradas na fonte. Variantes cosméticas sem caminho próprio podem consultar o da forma padrão. Condições especiais que a fonte não descreve em linguagem natural aparecem sinalizadas. As regras apresentadas na ficha são de evolução nos jogos.

### Análise de equipe

Use **Analisar equipe** no cartão de qualquer jogador, inclusive após completar a dinâmica. O painel usa apenas os Pokémon confirmados nas equipes atuais. Remoções, trocas, desfazer e recuperação da partida refletem no cálculo. A Pokédex abre sobre o painel e devolve o foco à ficha, tabela ou destaque consultado, preservando a aba e a comparação.

O **BST total** soma os seis atributos base de cada membro. O **BST médio** divide o total pela quantidade de Pokémon presentes. Os gráficos usam médias dos atributos entre 0 e 255, na mesma escala da Pokédex. É possível expandir cada atributo para ver a soma, os extremos e os Pokémon com o maior valor. Empates incluem todos os membros com o mesmo valor. Formas alternativas usam seus próprios atributos e a geração de introdução registrada no catálogo.

Um Pokémon de tipo duplo contribui para os dois tipos. Cada percentual usa o número de membros como denominador, então os percentuais dos tipos podem somar mais de 100%. A distribuição por geração conta cada membro uma vez.

A **matriz defensiva** calcula a efetividade de cada um dos 18 tipos atacantes contra cada Pokémon pela tabela da Geração IX. A aba Defesa destaca fraquezas de dois ou mais membros e identifica resistências e imunidades. Habilidades, itens, clima, terreno, movimentos e Terastalização ficam fora do cálculo. A **cobertura teórica por STAB** considera os tipos dos membros contra um tipo defensor de cada vez. Ela indica onde existe um tipo de ataque super-efetivo potencial, sem presumir movimentos conhecidos.

A **comparação** permite escolher duas equipes e apresenta tamanho, BST, médias, tipos, gerações, defesa e cobertura teórica. Em equipes de tamanhos diferentes, o BST total reflete também a quantidade de Pokémon. As médias comparam os atributos por membro. Equipes vazias não recebem barras de atributos ou valores de média.

Os cálculos de `team-analysis.ts` reutilizam os índices de `dex-data.ts`, e a interface de `PokemonTeamAnalysis.tsx` carrega ao abrir o painel. As análises são derivadas do elenco em memória. O progresso salvo, as regras de sorteio e o histórico continuam usando os mesmos formatos. Abra o painel online uma vez para preparar os recursos offline. Sprites e fichas completas seguem o cache da Pokédex.

### Base de dados e atualização

O catálogo estático versionado em `src/pokemon/catalog.json` acompanha o site. A geração padrão vem da espécie. Para variantes, vale a geração de estreia da forma. Os tipos e caminhos evolutivos seguem o recorte atual das gerações I a IX da PokéAPI, inclusive evoluções adicionadas depois da estreia da espécie. A lista segue introdução nacional e tipos atuais, sem recorte por disponibilidade em uma versão específica do jogo.

O gerador usa as [tabelas oficiais da PokéAPI](https://github.com/PokeAPI/pokeapi/tree/master/data/v2/csv) para espécies, formas, tipos, gerações, evoluções, lendários e míticos. Os [27 iniciais](https://bulbapedia.bulbagarden.net/wiki/First_partner_Pok%C3%A9mon), as [Ultra Beasts](https://bulbapedia.bulbagarden.net/wiki/Ultra_Beast) e os [Pokémon Paradoxo](https://bulbapedia.bulbagarden.net/wiki/Paradox_Pok%C3%A9mon) usam listas complementares identificadas pelo número da Pokédex. Formas de batalha e cosméticas presentes nas tabelas são opcionais. Quando a PokéAPI não possui um sprite específico da forma, o cartão usa o sprite da espécie e indica essa condição no texto alternativo. Os sprites são carregados do [repositório de imagens da PokéAPI](https://github.com/PokeAPI/sprites) e podem ficar indisponíveis offline. O sorteio usa o catálogo local; após abrir o modo online e preparar o cache, pode funcionar offline.

O mesmo gerador produz `dex-index.json`, com os seis atributos alinhados à ordem do catálogo compacto e a tabela de efetividade, e `dex-details.json`, com os dados de espécies, formas e métodos evolutivos. A versão atual cobre **1.025 espécies e 553 variantes**, totalizando 1.578 entradas. O modo usa o índice para calcular o BST. A interface da Pokédex é carregada sob demanda, e o JSON detalhado só é solicitado ao abrir uma ficha.

Os atributos vêm de `pokemon_stats`, as medidas em decímetros e hectogramas vêm de `pokemon` e as habilidades vêm de `pokemon_abilities` e `ability_names`. As categorias vêm de `pokemon_species_names`. A tabela defensiva vem de `type_efficacy`. As notas em português descrevem fatos de `pokemon_species`, `pokemon_colors`, `pokemon_shapes` e `pokemon_habitats`. São descrições próprias da espécie baseadas nesses campos. Os nomes com versão brasileira disponível usam essa versão, e as categorias, habilidades ou itens disponíveis apenas em inglês recebem o indicador **EN**. Medidas e habilidades ausentes na fonte aparecem como indisponíveis.

As revisões fixadas estão em `scripts/generate-pokemon.py`. Abra o modo Pokémon e uma ficha online para preparar o catálogo e os detalhes para uso offline. A arte oficial, os sprites e as imagens alternativas são opcionais e remotos. Quando uma imagem não carrega, a ficha tenta o sprite da forma, o da espécie e, por fim, um marcador visual.

Para regenerar a base a partir das revisões fixadas, use Python 3.9+ com acesso à internet. Para atualizar para novas revisões, passe os SHAs de cada repositório e confira a cobertura das listas complementares antes de versionar o JSON.

```sh
python3 scripts/generate-pokemon.py
# Opcional: python3 scripts/generate-pokemon.py --data-revision SHA_DADOS --sprites-revision SHA_SPRITES
npm test
BASE_PATH=/spin-weel/ npm run build
BASE_PATH=/spin-weel/ npm run check:dist
```

O gerador aceita `--csv-dir` com os CSVs da mesma revisão. Se a API do GitHub limitar a consulta dos índices de imagens, execute `GH_TOKEN="$(gh auth token)" python3 scripts/generate-pokemon.py` em um terminal com GitHub CLI autenticado.

Os testes de navegador usam Chromium. Após gerar o build, use a mesma `BASE_PATH` que foi usada na compilação.

```sh
BASE_PATH=/spin-weel/ CHROMIUM_PATH=/usr/bin/google-chrome npm run test:browser
```

## Listas e sorteios

- Criar, editar, duplicar e excluir listas, com até 500 opções por lista, 100 listas e 5.000 opções no conjunto.
- Colar uma lista de nomes, buscar sem distinguir caixa ou acentos, ordenar A–Z/Z–A, embaralhar, filtrar duplicados e selecionar várias opções.
- Ativar ou desativar participações sem excluí-las. Nomes duplicados são participações separadas.
- Ajustar cores, renovar a paleta e reorganizar opções. A ordem visual não altera as chances.
- Girar pelo botão central sem símbolo, pelo botão principal ou com Enter fora dos campos e controles.
- Usar “Sem repetição” para retirar vencedores apenas da rodada. Reiniciar restaura as participações da rodada, sem reativar ausentes.
- Sortear vários vencedores em sequência, sem repetir a mesma participação, nos modos de roleta individual e com pesos.
- Copiar resultados e históricos como texto.
- Desfazer exclusões pela barra, pelo aviso ou por Ctrl/Cmd+Z fora dos campos de edição. Até 20 ações ficam disponíveis durante o uso; recarregar ou fechar o aviso limpa essa recuperação.

Não há importação ou exportação de arquivos JSON/CSV nem catálogo de modelos. As roletas já salvas continuam disponíveis. Os dados pertencem ao navegador e à origem onde o site é aberto; limpar os dados do navegador remove as listas e históricos. Não há sincronização entre dispositivos.

## Configurações e apresentação

A **engrenagem** abre duração do giro (4, 9 ou 14 segundos), volume, modo surpresa, compartilhamento, instalação e diagnóstico local.

O ícone de **paleta**, separado da engrenagem, abre a personalização da apresentação: título do evento (80 caracteres), mensagem do resultado (120 caracteres) e fundo neutro, areia, céu ou menta. As preferências ficam neste navegador. O botão de tela cheia entra no modo apresentação, ocultando a navegação e o editor; Escape ou o botão de sair retornam ao modo normal. Nesse modo, clique no título do evento ou no nome de cada roleta para editar diretamente. Os campos aceitam até 80 caracteres e são salvos automaticamente; Enter encerra a edição. O título pode ficar vazio e nomes vazios de roleta voltam a “Sem título”. Durante o giro, os campos ficam desativados.

Modo surpresa oculta os nomes na roda e revela os resultados. É um efeito visual: editor, histórico e links continuam contendo os nomes.

## Compartilhamento

Links compartilham uma cópia da roleta pelo fragmento do endereço, sem servidor, histórico ou sessões. O link respeita as chances do modo atual: opções com chances iguais em “Uma roleta”, pesos preservados em “Roleta com pesos”. Quem recebe vê uma prévia antes de adicionar. Listas compartilhadas com pesos diferentes de 1 abrem no modo com pesos. Opções desativadas continuam desativadas. O link não é criptografado e tem limite de 8.000 caracteres.

## Histórico por sessão de sorteio

Na aba Histórico, “Sessões de sorteio” guarda participantes, pesos efetivamente usados, datas e resultados em ordem de sorteio. O primeiro giro inicia uma sessão automaticamente; é possível iniciar outra com nome ou encerrá-la. Alterar os participantes, sua ordem, nomes ou pesos efetivos inicia outra sessão no próximo giro.

O histórico recente de 20 resultados é independente das sessões. Cada roleta mantém até 20 sessões; o conjunto admite até 5.000 resultados e 10.000 participações arquivadas. Os próximos giros são bloqueados ao atingir esses limites. Copie os resultados e exclua sessões antigas para liberar espaço. Sequências reservam espaço para os vencedores solicitados e giros interrompidos não viram resultados. A exclusão de sessões pode ser desfeita durante o uso, respeitando os limites do conjunto.

No modo simultâneo, até 20 combinações de listas podem ser salvas para reutilização.

## Instalação, offline e desempenho

O build gera manifesto, ícones e service worker. A instalação depende do navegador; no Safari, use Compartilhar → Adicionar à Tela de Início. Após o primeiro acesso online e a preparação do cache, o app funciona offline. O diagnóstico opcional fica disponível offline após o primeiro uso online. A disponibilidade depende de o navegador preservar seu cache.

Atualizações ficam pendentes até “Atualizar aplicativo”; giros e recuperação de dados bloqueiam a atualização. O worker controla apenas o próprio subcaminho e remove somente os caches do Volta nesse escopo.

A seleção usa `crypto.getRandomValues()` com amostragem por rejeição. A roda termina no centro do setor sorteado. O Canvas é redesenhado apenas ao alterar sua aparência; durante o giro, requestAnimationFrame atualiza a rotação e o ponteiro. A duração conta o tempo decorrido desde o início, mesmo em outra aba. Uma verificação por temporizador permite concluir o giro em segundo plano; ao voltar, a roda e o resultado são atualizados pelo mesmo relógio, sem reiniciar ou repetir o sorteio. Se o navegador suspender totalmente a página, o estado é atualizado ao retomá-la. Movimento reduzido suaviza a reação do ponteiro, preservando a animação solicitada.

Listas com mais de 50 opções usam páginas de 50 linhas; busca e seleção abrangem todas as páginas. O diagnóstico opcional guarda até 30 visitas localmente, sem nomes, URLs ou envio externo. Consulte [SECURITY.md](SECURITY.md) e [a auditoria de produção](docs/PRODUCTION-AUDIT.md) para os limites de segurança e hospedagem.

## Publicação no GitHub Pages

O workflow `.github/workflows/pages.yml` valida e publica `main` em <https://danielx77.github.io/spin-weel/>. Em pull requests, executa apenas a validação. Usa Node 22, dependências do lockfile e Actions oficiais fixadas por SHA.

```sh
BASE_PATH=/spin-weel/ npm run build
BASE_PATH=/spin-weel/ npm run check:dist
```

A pasta `dist` pode ser hospedada em qualquer servidor estático com HTTPS. O build gera CSP no HTML e `dist/_headers` para plataformas compatíveis.

### Perfis de treinador, cartões e equipes anteriores

- **Editar treinador** permite trocar nome, avatar, cor e região favorita durante uma dinâmica. Os perfis ficam no progresso `volta:pokemon:v1`, com ID próprio e uma referência por jogador. Os jogadores existentes mantêm seus IDs, nomes e equipes e começam com a Poké Ball padrão. É possível associar a uma vaga um perfil salvo que ainda não esteja em uso na dinâmica. A região favorita só personaliza a apresentação.
- O editor oferece uma Poké Ball padrão e dez itens desenhados para o Volta. Os perfis e registros antigos mantêm os 20 IDs de protagonista. Eles exibem a Poké Ball padrão até que o jogador escolha outro avatar. Os jogos e os personagens correspondem ao [catálogo da Bulbapedia](https://bulbapedia.bulbagarden.net/wiki/Player_character). Veja as [fontes e condições de reutilização](docs/AVATAR-ASSETS.md).
- **Temas regionais** oferece as nove regiões e o padrão Volta. A seleção é imediata, fica em `volta:pokemon:appearance:v1` e preserva as opções individuais de Poké Ball, Great Ball, Ultra Ball e Tradicional, assim como as cores dos tipos.
- **Cartão de treinador** e **Cartão da dinâmica** oferecem os modelos **Clássico**, **Moderno** e **Regional**, com prévia do próprio PNG a 2×. Cada página apresenta até seis vagas por treinador, e o cartão conjunto agrupa até dois treinadores lado a lado. Para equipes maiores, navegue e baixe as páginas separadamente. As vagas abertas aparecem no cartão. Os nomes completos também aparecem na lista acessível abaixo da imagem, com acesso à Pokédex.
- **Salvar dinâmica** cria um registro explícito, inclusive para equipes incompletas. **Equipes anteriores** permite consultar equipes, baixar os cartões novamente, copiar o resumo em texto e excluir registros. O histórico separado guarda até 50 registros e cerca de 512 mil caracteres de dados estruturados em `volta:pokemon:trainer-history:v1` e preserva os dados no momento do salvamento. PNGs não ocupam espaço no armazenamento local. O limite exige liberar espaço manualmente.
- O painel de perfis, cartões e histórico carrega sob demanda. Depois de abri-lo com conexão e preparar o cache da PWA, as três funções ficam disponíveis offline. A mesma arte local de avatar é usada na interface e nos PNGs. Os sprites dos Pokémon reaproveitam a fonte indicada na seção da Pokédex. A renderização usa Canvas com imagens autorizadas por CORS, e uma forma geométrica local ocupa o espaço de cada sprite indisponível, inclusive offline. A Pokédex usa seu próprio cache.

`trainers.ts` administra perfis e associações. `regions.ts` e `trainer-avatars.ts` definem as paletas regionais e as referências de avatar. `trainer-avatar-art.ts` reúne a arte usada pelo SVG e pelo Canvas. `trainer-history.ts` valida e prepara os registros, e `trainer-card.ts` organiza as páginas e renderiza os PNGs. O BST total e médio usam o mesmo cálculo da análise de equipes em `team-analysis.ts`.

### Confiabilidade e recuperação do Modo Pokémon

A rodada é determinada e gravada antes de começar a animação. Durante o giro, a interface ainda mostra a etapa anterior e as ações que alteram a partida aguardam. Ao terminar, o movimento apresenta a rodada já salva. Ao recarregar, ela pode ser retomada mesmo que o giro anterior não tenha acabado. Se a gravação falhar, a rodada visível fica na etapa anterior. Um novo clique pode tentar gravar o mesmo resultado enquanto a partida seguir nessa etapa. Inventário, efeitos e operação pendente são gravados juntos, de modo que uma gravação rejeitada não consome uso.

Cada gravação compara o valor bruto já lido com a cópia atual no navegador. Se outra aba gravou nesse intervalo, o aplicativo informa o conflito e pede recarga. Essa verificação usa o mesmo registro para a partida inteira e não fornece transações atômicas entre abas ou entre chaves distintas de `localStorage`. Use uma aba para editar a partida. Preferências e histórico usam registros separados.

Na recuperação da partida, os identificadores de captura precisam ser únicos em todas as equipes e nas confirmações. O histórico pode conservar confirmações de Pokémon removidos ou trocados, inclusive de jogadores que saíram. O Link Cable preserva o identificador do membro e registra a transferência. Uma partida inconsistente permanece disponível para download do registro original antes de um reinício confirmado. Ausência de preferências antigas usa o padrão. Vínculos de perfil ausentes ou duplicados voltam ao avatar neutro e preservam o nome do jogador.

Em **Equipes anteriores**, registros legíveis continuam disponíveis. Registros inválidos ficam preservados para exportação e separados dos registros ativos. A recuperação recalcula BST e conclusão da equipe com o catálogo atual, preservando os IDs dos Pokémon, a ordem e a composição histórica. O histórico sem registros inválidos mantém o formato de lista anterior. O formato versionado de recuperação armazena os dados legíveis e inválidos na mesma chave, uma única vez. As preferências e o histórico não são alterados ao reiniciar a partida.

No **Nuzlocke**, é possível informar manualmente a geração e o tipo na primeira definição de cada etapa. Escolhas já feitas são protegidas, e o primeiro Pokémon revelado deve ser confirmado.

O CI instala o Chromium da versão de Playwright fixada pelo lockfile, executa `npm run test:browser` com o build do Pages e anexa logs, capturas e traces de falhas. Para rodar a mesma suíte localmente:

```sh
npx --no-install playwright-core install chromium
BASE_PATH=/spin-weel/ npm run build
BASE_PATH=/spin-weel/ SPIN_BROWSER_ARTIFACTS=browser-artifacts npm run test:browser
```
