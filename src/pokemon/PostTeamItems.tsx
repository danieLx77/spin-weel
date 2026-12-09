import { createEffect, createMemo, createSignal, For, on, Show } from "solid-js";
import { allTypes, byPokemonId, generations, types, type PokemonType } from "./catalog";
import { defaultDexFilters, queryDex } from "./dex-query";
import { PokemonCard } from "./PokemonCard";
import { ItemMark } from "./PokemonPowers";
import { itemIds, items, type Item } from "./power-state";
import { postRemaining, postUnavailable, type ReplacementPool } from "./post-team";
import type { Game, Player } from "./rules";

export function PostInventory(props: {
  game: Game; player: Player; consult?: boolean; busy?: boolean;
  open?: (owner: string, item: Item) => void;
}) {
  return <details class="pk-inventory" open={!props.consult}>
    <summary>Inventário de {props.player.name}</summary>
    <ul><For each={itemIds}>{(item) => {
      const reason = () => postUnavailable(props.game, props.player.id, item);
      return <li>
        <div class="pk-item-line"><ItemMark item={item} /><strong>{items[item].name}</strong>
          <span>{postRemaining(props.game, props.player.id, item)} restantes</span>
        </div>
        <p>{items[item].effect}</p>
        <Show when={reason()}><p class="muted">{reason()}</p></Show>
        <Show when={!props.consult}>
          <button class="secondary-button" disabled={props.busy || !!reason()}
            onClick={() => props.open?.(props.player.id, item)}>Usar {items[item].name}</button>
        </Show>
      </li>;
    }}</For></ul>
  </details>;
}

export function PostTeamItems(props: {
  game: Game; busy: boolean; pool: ReplacementPool;
  changePhase: (phase: "items" | "completed") => void;
  open: (owner: string, item: Item) => void;
  edit: (key: "slot" | "target" | "request" | "choice", value: string) => void;
  resolve: (replace: boolean) => void;
  trade: (accept: boolean) => void;
  cancel: () => void;
  draw: (selection: string) => void;
  openDex: (id: string, opener: HTMLButtonElement) => void;
}) {
  const phase = () => props.game.postTeam?.phase;
  const op = () => props.game.postTeam?.operation;
  const owner = () => props.game.players.find(({ id }) => id === op()?.owner);
  const target = () => props.game.players.find(({ id }) => id === op()?.target);
  const original = () => owner()?.team.find(({ drawId }) => drawId === op()?.slot)?.pokemonId;
  const requested = () => target()?.team.find(({ drawId }) => drawId === op()?.request)?.pokemonId;
  const selection = () => op()?.choice ?? "";
  const select = (choice: string) => props.edit("choice", choice);
  const [search, setSearch] = createSignal("");
  const [generation, setGeneration] = createSignal(0);
  const [type, setType] = createSignal<"" | PokemonType>("");
  let heading!: HTMLSpanElement;
  createEffect(on(() => op()?.id, (id) => {
    if (id) queueMicrotask(() => heading?.focus({ preventScroll: true }));
  }));
  createEffect(on([() => op()?.id, () => op()?.slot], () => {
    setSearch("");
    setGeneration(0);
    setType("");
  }));
  const results = createMemo(() => queryDex({ ...defaultDexFilters, search: search(), generation: generation(), type: type() },
    [...new Map(props.pool.flatMap(({ pokemon }) => pokemon.map((entry) => [entry.id, entry] as const))).values()]));
  const pokemon = (id: string) => <div>
    <PokemonCard pokemon={byPokemonId.get(id)!} showBST />
    <button class="text-button" onClick={(event) => props.openDex(id, event.currentTarget)}>Ver {byPokemonId.get(id)?.name} na Pokédex</button>
  </div>;
  return <section class="pk-draw pk-post-team" aria-labelledby="pk-post-title">
    <h2 id="pk-post-title" tabindex="-1">{phase() === "completed" ? "Dinâmica finalizada" :
      phase() === "items" ? "Itens pós-equipe" : "Equipes completas!"}</h2>
    <Show when={phase() === "ready"}>
      <p>Use os inventários para ajustar as equipes ou finalize com os Pokémon sorteados.</p>
      <div class="pk-actions">
        <button class="primary" onClick={() => props.changePhase("items")}>Iniciar fase de itens</button>
        <button class="secondary-button" onClick={() => props.changePhase("completed")}>Finalizar sem usar itens</button>
      </div>
    </Show>
    <Show when={phase() === "items"}>
      <Show when={op()} fallback={<div class="pk-post-inventories">
        <For each={props.game.players}>{(player) =>
          <PostInventory game={props.game} player={player} open={props.open} busy={props.busy} />}
        </For>
      </div>}>{(operation) =>
        <fieldset class="pk-post-operation" disabled={props.busy}>
          <legend><span ref={heading} tabindex="-1">{items[operation().item].name} · {owner()?.name}</span></legend>
          <p>{items[operation().item].effect}</p>
          <Show when={!operation().result && !operation().proposed}>
            <p>{postRemaining(props.game, operation().owner, operation().item)} usos restantes</p>
            <label>Pokémon da equipe
              <select aria-label="Pokémon da equipe" value={operation().slot ?? ""} onChange={(event) => props.edit("slot", event.currentTarget.value)}>
                <option value="">Selecione um Pokémon</option>
                <For each={owner()?.team}>{(member) => <option value={member.drawId} selected={operation().slot === member.drawId}>{byPokemonId.get(member.pokemonId)?.name}</option>}</For>
              </select>
            </label>
          </Show>
          <Show when={original()}>{(id) => pokemon(id())}</Show>
          <Show when={operation().item === "cable"} fallback={
            <Show when={operation().result} fallback={<Show when={original()}>
              <Show when={props.pool.length} fallback={<p role="status">Nenhum Pokémon elegível para esta substituição.</p>}>
                <Show when={operation().item === "master"}>
                  <label>Buscar substituto <input type="search" value={search()} onInput={(event) => setSearch(event.currentTarget.value)} /></label>
                  <label>Filtrar por geração
                    <select aria-label="Filtrar por geração" value={generation()} onChange={(event) => setGeneration(Number(event.currentTarget.value))}>
                      <option value="0">Todas as gerações</option>
                      <For each={generations}>{({ id, name }) => <option value={id} selected={generation() === id}>{name}</option>}</For>
                    </select>
                  </label>
                  <label>Filtrar por tipo
                    <select aria-label="Filtrar por tipo" value={type()} onChange={(event) => setType(event.currentTarget.value as "" | PokemonType)}>
                      <option value="">Todos os tipos</option>
                      <For each={allTypes}>{(value) => <option value={value} selected={type() === value}>{types[value].name}</option>}</For>
                    </select>
                  </label>
                  <Show when={!results().length}><p role="status">Nenhum Pokémon corresponde aos filtros.</p></Show>
                  <label>Substituto
                    <select aria-label="Substituto" value={selection()} onChange={(event) => select(event.currentTarget.value)}>
                      <option value="">Selecione um Pokémon</option>
                      <For each={results()}>{(entry) => <option value={entry.id} selected={selection() === entry.id}>{entry.name}</option>}</For>
                    </select>
                  </label>
                  <Show when={selection()}>{(id) => pokemon(id())}</Show>
                </Show>
                <Show when={operation().item === "map" || operation().item === "flute"}>
                  <label>{operation().item === "map" ? "Geração" : "Tipo"}
                    <select aria-label={operation().item === "map" ? "Geração" : "Tipo"} value={selection()} onChange={(event) => select(event.currentTarget.value)}>
                      <option value="">Selecione uma opção</option>
                      <For each={[...new Set(props.pool.map(({ generation, type }) =>
                        operation().item === "map" ? String(generation) : type))]}>{(value) =>
                          <option value={value} selected={selection() === value}>{generations[Number(value) - 1]?.name ?? types[value as keyof typeof types]?.name}</option>}
                      </For>
                    </select>
                  </label>
                </Show>
                <p>{operation().item === "great" ? "O sorteio consome 1 uso. Depois, você pode manter o Pokémon original." :
                  "A confirmação consome 1 uso. O novo Pokémon ocupa a vaga selecionada."}</p>
                <button class="primary" disabled={["master", "map", "flute"].includes(operation().item) && !selection()}
                  onClick={() => props.draw(selection())}>{operation().item === "master" ? "Confirmar substituição" : "Confirmar sorteio"}</button>
              </Show>
            </Show>}>{(result) => <>
              <h3>Alternativa sorteada</h3>
              {pokemon(result().id)}
              <div class="pk-actions">
                <button class="primary" onClick={() => props.resolve(true)}>Escolher alternativa</button>
                <button class="secondary-button" onClick={() => props.resolve(false)}>Manter original</button>
              </div>
            </>}</Show>
          }>
            <Show when={!operation().proposed}>
              <label>Treinador destinatário
                <select aria-label="Treinador destinatário" value={operation().target ?? ""} onChange={(event) => props.edit("target", event.currentTarget.value)}>
                  <option value="">Selecione um treinador</option>
                  <For each={props.game.players.filter(({ id }) => id !== operation().owner)}>{(player) =>
                    <option value={player.id} selected={operation().target === player.id}>{player.name}</option>}</For>
                </select>
              </label>
              <Show when={target()}>{(player) => <label>Pokémon de {player().name}
                <select aria-label={`Pokémon de ${player().name}`} value={operation().request ?? ""} onChange={(event) => props.edit("request", event.currentTarget.value)}>
                  <option value="">Selecione um Pokémon</option>
                  <For each={player().team}>{(member) => <option value={member.drawId} selected={operation().request === member.drawId}>{byPokemonId.get(member.pokemonId)?.name}</option>}</For>
                </select>
              </label>}</Show>
            </Show>
            <Show when={requested()}>{(id) => pokemon(id())}</Show>
            <Show when={operation().proposed} fallback={<button class="primary" disabled={!original() || !requested()}
              onClick={() => props.trade(false)}>Propor troca</button>}>
              <p>{target()?.name}, deseja aceitar esta troca?</p>
              <button class="primary" onClick={() => props.trade(true)}>Aceitar troca</button>
            </Show>
          </Show>
          <Show when={!operation().result}>
            <button class="secondary-button" onClick={props.cancel}>{operation().proposed ? "Recusar troca" : "Cancelar"}</button>
          </Show>
        </fieldset>
      }</Show>
      <button class="secondary-button" disabled={props.busy || !!op()}
        onClick={() => props.changePhase("completed")}>Finalizar dinâmica</button>
    </Show>
    <Show when={props.game.postTeam?.uses.length}>
      <details><summary>Histórico de itens pós-equipe</summary>
        <ol><For each={props.game.postTeam?.uses}>{(use) =>
          <li>{props.game.players.find(({ id }) => id === use.owner)?.name} · {items[use.item].name} ·
            {" "}{byPokemonId.get(use.before)?.name} → {byPokemonId.get(use.after)?.name}
            <Show when={use.keptOriginal}> · original mantido</Show>
            <Show when={use.target}> · troca com {props.game.players.find(({ id }) => id === use.target)?.name}</Show>
          </li>}</For></ol>
      </details>
    </Show>
  </section>;
}
