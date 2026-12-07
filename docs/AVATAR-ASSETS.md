# Origem dos avatares do Modo Pokémon

| Material consultado | Condições verificadas |
| --- | --- |
| [Pokémon Support](https://support.pokemon.com/hc/en-us/articles/360000634094-Can-I-use-Pok%C3%A9mon-images-or-materials) e [informações legais da Pokémon](https://www.pokemon.com/br/legal/) | O suporte pede que projetos evitem usar a propriedade intelectual da marca. A página jurídica esclarece que o tratamento dado a fan art não concede ao autor direitos sobre essa propriedade para distribuição pública. |
| [Kit de imprensa da Pokémon](https://press.pokemon.com/en/Assets-Use-Terms) | A licença limitada é editorial ou informativa e não permite modificar ou sublicenciar os materiais. |
| [Catálogo de protagonistas da Bulbapedia](https://bulbapedia.bulbagarden.net/wiki/Player_character) e [política dos Bulbagarden Archives](https://archives.bulbagarden.net/wiki/Archives:Copyrights) | Usados para conferir personagens e jogos. A política descreve a maior parte dos arquivos como materiais sem licença, publicados sob a alegação de uso justo pelo próprio arquivo. |
| [Catálogo do Pokémon Showdown](https://play.pokemonshowdown.com/sprites/trainers/) | Reúne sprites dos jogos e contribuições de artistas. O aviso pede atribuição e veda edição sem autorização. Os créditos dessa coleção não documentam autorização suficiente para redistribuir os protagonistas no Volta. |

Os retratos dos protagonistas ficaram fora desta versão. `trainer-avatars.ts` preserva os identificadores e as referências originais dos 20 personagens das nove regiões. Perfis e registros que usam esses IDs exibem a Poké Ball neutra. A troca de avatar é explícita e usa o mesmo salvamento de perfil.

As 11 ilustrações temáticas em `trainer-avatar-art.ts` foram desenhadas para o Volta e são distribuídas como parte do código do projeto, sob os termos de [LICENSE](../LICENSE) na medida dos direitos sobre a implementação original. Nenhum sprite de terceiro foi copiado para o catálogo de avatares. Nomes, marcas e conceitos de Pokémon continuam pertencendo aos respectivos titulares. A licença do projeto não concede direitos sobre essas propriedades.

A interface desenha os avatares em SVG e a exportação em PNG usa as mesmas coordenadas e cores no Canvas. A arte acompanha os módulos do Modo Pokémon, sem arquivos externos para baixar. O ícone da entrada reutiliza a mesma Poké Ball CSS do cabeçalho e dos controles temáticos.
