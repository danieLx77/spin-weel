import { trainerFor } from "./trainers";
import { TrainerIdentity } from "./TrainerIdentity";
import { createEffect, createMemo, createSignal, For, Show, onCleanup } from "solid-js";
import { byPokemonId, generations, types, type Pokemon, type PokemonType } from "./catalog";
import { PokemonCard } from "./PokemonCard";
import { defaultDexFilters, queryDex } from "./dex-query";
import { defaultPowers, itemIds, items, MAX_ITEM_COUNT, type Item, type PowerConfig } from "./power-state";
import {
  canConfigurePowers, powerOptions, remaining, tradeIssue, tradeMembers, unavailable, usedCount,
} from "./power-rules";
import type { Game, Player } from "./rules";
import { recipient } from "./challenge-rules";
import "./pokemon-powers.css";

export function ItemMark(props: { item: Item }) {
  return <svg viewBox="0 0 28 28" class="pk-item-icon" data-item={props.item} aria-hidden="true">
    <Show when={props.item === "great" || props.item === "master"}>
      <circle cx="14" cy="14" r="10.5" fill="#fff" />
      <path d="M3.5 14a10.5 10.5 0 0 1 21 0" fill="var(--item-fill)" />
      <path d="M7 7.5 10 10m11-2.5L18 10" stroke="var(--item-accent)" stroke-width="2.5" />
      <circle cx="14" cy="14" r="10.5" fill="none" stroke="currentColor" stroke-width="1.5" />
      <path d="M4 14h20" stroke="currentColor" stroke-width="2" />
      <circle cx="14" cy="14" r="3.1" fill="white" stroke="currentColor" stroke-width="1.5" />
    </Show>
    <Show when={props.item === "repel"}><path d="M11 7V4h6v3m0-3h4m-1 8v10a2 2 0 0 1-2 2h-8a2 2 0 0 1-2-2V12l3-5h6z" fill="#b6efe0" stroke="currentColor" stroke-width="1.5" /><path d="M9 14h10v5H9" fill="#fff" stroke="currentColor" /></Show>
    <Show when={props.item === "flute"}><path d="m6 20 13-13 3 3-13 13-4 1z" fill="#ffc7da" stroke="currentColor" stroke-width="1.5" /><path d="m11 17 1 1m2-4 1 1m2-4 1 1" stroke="currentColor" stroke-width="1.5" /></Show>
    <Show when={props.item === "map"}><path d="m4 8 7-4 6 4 7-4v16l-7 4-6-4-7 4z" fill="#ffe8ac" stroke="currentColor" stroke-width="1.5" /><path d="M11 4v16M17 8v16" stroke="currentColor" stroke-width="1.3" /><path d="m7 16 2-2 4 1 2-4 5 1" fill="none" stroke="#96593a" stroke-width="1.4" /></Show>
    <Show when={props.item === "cable"}><path d="M6 9v8a4 4 0 0 0 8 0v-6a4 4 0 0 1 8 0v8" fill="none" stroke="currentColor" stroke-width="1.7" /><path d="M3 4h6v6H3zm16 14h6v6h-6z" fill="#bedcff" stroke="currentColor" stroke-width="1.5" /></Show>
  </svg>;
}

export function PowerFields(props: { value: PowerConfig; change: (value: PowerConfig) => void }) {
  return (
    <div class="pk-power-fields">
      <label class="pk-challenge-toggle"><input type="checkbox" checked={props.value.enabled}
        onChange={(e) => props.change({ ...props.value, enabled: e.currentTarget.checked })} />Ativar itens especiais</label>
      <fieldset disabled={!props.value.enabled} class="pk-power-allowances">
        <legend>Usos iniciais por jogador</legend>
        <For each={itemIds}>{(item) => {
          const allowance = () => props.value.allowances[item];
          return <div class="pk-power-allowance">
            <label><ItemMark item={item} /><input type="checkbox" checked={allowance().enabled}
              onChange={(e) => props.change({ ...props.value, allowances: {
                ...props.value.allowances, [item]: { ...allowance(), enabled: e.currentTarget.checked },
              } })} />{items[item].name}</label>
            <input type="number" aria-label={`Usos iniciais de ${items[item].name}`} min="0" max={MAX_ITEM_COUNT}
              step="1" value={allowance().quantity} disabled={!allowance().enabled}
              onChange={(e) => {
                const quantity = e.currentTarget.valueAsNumber;
                if (!Number.isInteger(quantity) || quantity < 0 || quantity > MAX_ITEM_COUNT) {
                  e.currentTarget.value = String(allowance().quantity);
                  return;
                }
                props.change({ ...props.value, allowances: { ...props.value.allowances, [item]: { ...allowance(), quantity } } });
              }} />
            <p>{items[item].effect}</p>
          </div>;
        }}</For>
      </fieldset>
      <button class="secondary-button" onClick={() => props.change({ ...defaultPowers(), enabled: props.value.enabled })}>
        Restaurar quantidades padrão
      </button>
    </div>
  );
}

export function PowerSettings(props: { game: Game; disabled: boolean; apply: (config: PowerConfig) => void }) {
  const saved = createMemo(() => props.game.powers?.config);
  const [settings, set] = createSignal(saved() ?? defaultPowers());
  createEffect(() => set(saved() ?? defaultPowers()));
  return (
    <section class="pk-power-settings">
      <h3>Itens e poderes especiais · {props.game.powers?.config.enabled ? "Ativos" : "Desativados"}</h3>
      <fieldset class="pk-power-fields" disabled={props.disabled}>
        <legend class="sr-only">Configuração dos itens</legend>
        <PowerFields value={settings()} change={set} />
        <p class="muted">Nuzlocke e aceitação obrigatória bloqueiam itens. Tipos e gerações fixos bloqueiam os itens que os escolheriam. No Mirror, a combinação em andamento é preservada.</p>
        <Show when={!canConfigurePowers(props.game)}><p>A alteração das quantidades exige reiniciar a partida e o histórico.</p></Show>
        <button class="primary" onClick={() => props.apply(settings())}>Aplicar configuração de itens</button>
      </fieldset>
    </section>
  );
}

export function PlayerInventory(props: {
  game: Game; player: Player; disabled: boolean; open: (item: Item, button: HTMLButtonElement) => void;
}) {
  const reasons = createMemo(() => itemIds.map((item) => unavailable(props.game, props.player.id, item)));
  return (
    <details class="pk-inventory">
      <summary>Inventário de <TrainerIdentity name={props.player.name} profile={trainerFor(props.game, props.player)} /></summary>
      <ul>
        <For each={itemIds}>{(item, index) => {
          const left = () => remaining(props.game, props.player.id, item);
          const used = () => usedCount(props.game, props.player.id, item);
          const reason = () => props.disabled ? "Aguarde o fim da animação." : reasons()[index()];
          return <li classList={{ "pk-item-ready": !reason() }}>
            <div class="pk-item-line"><ItemMark item={item} /><strong>{items[item].name}</strong><span>{left()} restante{left() === 1 ? "" : "s"}</span></div>
            <p>{items[item].effect}</p>
            <Show when={used()}><p>{used()} usado{used() === 1 ? "" : "s"}</p></Show>
            <Show when={reason()}><p class="muted">{reason()}</p></Show>
            <button class="secondary-button" disabled={!!reason()} aria-haspopup="dialog"
              onClick={(event) => props.open(item, event.currentTarget)}>Usar {items[item].name}</button>
          </li>;
        }}</For>
      </ul>
    </details>
  );
}

export function PowerHistory(props: { game: Game }) {
  function describe(value?: { pokemon?: string[]; generation?: number; type?: PokemonType }) {
    if (!value) return "";
    if (value.pokemon) return value.pokemon.map((id) => byPokemonId.get(id)?.name ?? id).join(", ");
    if (value.generation) return generations[value.generation - 1]?.name ?? "";
    if (value.type) return types[value.type].name;
    return "";
  }
  const phases = { generation: "Geração", type: "Tipo", selection: "Seleção", revealed: "Revelação", between: "Entre rodadas" };
  return (
    <Show when={props.game.powers?.uses.length}>
      <details class="pk-power-history">
        <summary>Histórico de itens ({props.game.powers!.uses.length})</summary>
        <ol><For each={[...props.game.powers!.uses].reverse()}>{(use) => (
          <li><strong>{items[use.item].name}</strong> · {use.names.actor} · {phases[use.phase]}
            <Show when={use.actor !== use.owner}> · Inventário de {use.names.owner}</Show>
            <Show when={use.owner !== use.beneficiary}> · Destino {use.names.beneficiary}</Show>
            {" · 1 uso"} <time dateTime={use.date}>{new Date(use.date).toLocaleString("pt-BR")}</time>
            <Show when={use.before || use.after}><div>
              {describe(use.before)}{use.before && use.after ? " → " : ""}{describe(use.after)}
            </div></Show>
          </li>
        )}</For></ol>
      </details>
    </Show>
  );
}

export function PowerDialog(props: {
  game: Game;
  error: string;
  action: (event: "authorize" | "cancel" | "draw" | "apply" | "propose" | "accept") => void;
  select: (id: string) => void;
  setTrade: (key: "target" | "offer" | "request", id: string) => void;
  openDex: (pokemon: Pokemon, opener: HTMLButtonElement) => void;
  closed: () => void;
}) {
  const operation = () => props.game.powers?.operation;
  const player = () => props.game.players.find(({ id }) => id === operation()?.owner);
  const [query, search] = createSignal("");
  const [limit, setLimit] = createSignal(24);
  let dialog!: HTMLDialogElement;
  createEffect(() => {
    if (operation() && !dialog.open) {
      search("");
      setLimit(24);
      dialog.showModal();
    } else if (!operation() && dialog.open) {
      dialog.close();
      props.closed();
    }
    if (operation()) queueMicrotask(() => {
      if (dialog.open && !dialog.contains(document.activeElement) && !document.querySelector(".pk-dex[open]:not(.pk-power-dialog)")) {
        dialog.querySelector<HTMLElement>("button:not(:disabled), input:not(:disabled), select:not(:disabled)")?.focus({ preventScroll: true });
      }
    });
  });
  onCleanup(() => { if (dialog.open) dialog.close(); });

  const cards = createMemo(() => {
    const active = operation();
    if (!active?.authorized || (active.item !== "master" && active.item !== "repel" && active.item !== "great")) return [];
    const ids = active.alternative ? [props.game.round.result!, active.alternative] : powerOptions(props.game, active.item);
    const pool = ids.map((id) => byPokemonId.get(id)!).filter(Boolean);
    return active.item === "great" ? pool : queryDex({ ...defaultDexFilters, search: query() }, pool);
  });
  const trade = createMemo(() => tradeMembers(props.game));
  const issue = createMemo(() => operation()?.item === "cable" ? tradeIssue(props.game) : "");
  const selectedPokemon = () => byPokemonId.get(operation()?.selection ?? "");

  function tradeSelect(key: "offer" | "request", team: Player["team"]) {
    return <select aria-label={key === "offer" ? "Pokémon oferecido" : "Pokémon solicitado"} value={operation()?.trade?.[key] ?? ""}
      onChange={(e) => props.setTrade(key, e.currentTarget.value)}>
      <option value="">Selecionar Pokémon</option>
      <For each={team}>{(member) => <option value={member.drawId} selected={operation()?.trade?.[key] === member.drawId}>
        {byPokemonId.get(member.pokemonId)?.name}
      </option>}</For>
    </select>;
  }

  return (
    <dialog ref={dialog} class="pk-dex pk-power-dialog" aria-labelledby="pk-power-title" onCancel={(event) => {
      event.preventDefault();
      props.action("cancel");
    }}>
      <header class="dex-shell-header">
        <h2 id="pk-power-title"><Show when={operation()}>{(active) => <><ItemMark item={active().item} />{items[active().item].name}</>}</Show></h2>
        <Show when={!operation()?.alternative}><button class="secondary-button" autofocus onClick={() => props.action("cancel")}>
          {operation()?.trade?.proposed ? "Recusar troca" : "Cancelar operação"}
        </button></Show>
      </header>
      <Show when={operation()}>{(active) => (
        <div class="pk-power-body">
          <Show when={props.error}><p class="pk-challenge-error" role="alert">{props.error}</p></Show>
          <Show when={active().authorized} fallback={
            <div>
              <p>O inventário é de {player()?.name}. O destinatário precisa autorizar o uso neste dispositivo.</p>
              <button class="primary" onClick={() => props.action("authorize")}>Autorizar como {player()?.name}</button>
            </div>
          }>
            <Show when={active().item === "cable"}>
              <Show when={!active().trade?.proposed} fallback={<p>{trade().target?.name}, aceite ou recuse a proposta de {trade().source?.name} neste dispositivo.</p>}>
                <div class="pk-power-selection">
                  <label>Pokémon oferecido {tradeSelect("offer", trade().source?.team ?? [])}</label>
                  <label>Equipe destinatária
                    <select aria-label="Equipe destinatária" value={active().trade?.target ?? ""} onChange={(e) => props.setTrade("target", e.currentTarget.value)}>
                      <option value="">Selecionar equipe</option>
                      <For each={props.game.players.filter(({ id, team }) => id !== active().owner && team.length)}>{(player) =>
                        <option value={player.id} selected={active().trade?.target === player.id}>{player.name}</option>}
                      </For>
                    </select>
                  </label>
                  <label>Pokémon solicitado {tradeSelect("request", trade().target?.team ?? [])}</label>
                </div>
              </Show>
              <div class="pk-power-cards">
                <For each={[
                  { member: trade().offer, from: trade().source, to: trade().target },
                  { member: trade().request, from: trade().target, to: trade().source },
                ]}>{({ member, from, to }) => <Show when={member && byPokemonId.get(member.pokemonId)}>{(pokemon) => (
                  <article><p>{from?.name} → {to?.name ?? "Equipe destinatária"}</p><PokemonCard pokemon={pokemon()} showBST />
                    <button class="text-button" onClick={(e) => props.openDex(pokemon(), e.currentTarget)}>Ver {pokemon().name} na Pokédex</button>
                  </article>
                )}</Show>}</For>
              </div>
              <Show when={issue()}><p role="status">{issue()}</p></Show>
              <button class="primary" disabled={!!issue()} onClick={() => props.action(active().trade?.proposed ? "accept" : "propose")}>
                {active().trade?.proposed ? "Aceitar troca" : "Propor troca"}
              </button>
            </Show>
            <Show when={active().item !== "cable"}>
              <Show when={active().item === "great" && !props.game.round.draft && !active().alternative}>
                <p>O resultado atual será preservado. Depois do sorteio alternativo, escolha uma das duas opções para concluir a utilização.</p>
                <button class="primary" onClick={() => props.action("draw")}>Sortear alternativa</button>
              </Show>
              <Show when={active().item === "master" || active().item === "repel"}>
                <label class="pk-power-search">Pesquisar Pokémon<input type="search" value={query()}
                  onInput={(e) => { search(e.currentTarget.value); setLimit(24); }} /></label>
                <p role="status">{cards().length} resultado{cards().length === 1 ? "" : "s"}</p>
              </Show>
              <Show when={active().item === "map" || active().item === "flute"}>
                <label class="pk-power-search">{active().item === "map" ? "Geração permitida" : "Tipo permitido"}
                  <select aria-label={active().item === "map" ? "Geração permitida" : "Tipo permitido"} value={active().selection ?? ""}
                    onChange={(e) => props.select(e.currentTarget.value)}>
                    <option value="">Selecione uma opção</option>
                    <For each={powerOptions(props.game, active().item)}>{(value) =>
                      <option value={value} selected={active().selection === value}>{active().item === "map"
                        ? generations[Number(value) - 1]?.name : types[value as PokemonType].name}</option>}
                    </For>
                  </select>
                </label>
              </Show>
              <Show when={active().item === "great" && props.game.round.draft}><p>Escolha qual candidato do Draft substituir.</p></Show>
              <Show when={active().alternative}><p>Escolha o resultado que deseja manter. Confirmar consome uma Great Ball.</p></Show>
              <div class="pk-power-cards">
                <For each={cards().slice(0, limit())}>{(pokemon) => (
                  <article classList={{ "pk-power-picked": active().selection === pokemon.id }}>
                    <Show when={active().alternative}><p>{props.game.round.result === pokemon.id ? "Resultado original" : "Alternativa"}</p></Show>
                    <PokemonCard pokemon={pokemon} showBST />
                    <div class="pk-actions">
                      <button class="secondary-button" aria-pressed={active().selection === pokemon.id}
                        aria-label={`Selecionar ${pokemon.name}`} onClick={() => props.select(pokemon.id)}>Selecionar</button>
                      <button class="text-button" aria-haspopup="dialog" aria-label={`Ver ${pokemon.name} na Pokédex`}
                        onClick={(e) => props.openDex(pokemon, e.currentTarget)}>Pokédex</button>
                    </div>
                  </article>
                )}</For>
              </div>
              <Show when={cards().length > limit()}><button class="secondary-button" onClick={() => setLimit((n) => n + 24)}>Mostrar mais</button></Show>
              <Show when={active().item !== "great" || props.game.round.draft || active().alternative}>
                <div class="pk-actions">
                  <button class="primary" disabled={!active().selection} onClick={() => props.action("apply")}>Confirmar uso</button>
                  <Show when={selectedPokemon()}>{(pokemon) => <span role="status">Selecionado · {pokemon().name}</span>}</Show>
                </div>
              </Show>
            </Show>
          </Show>
        </div>
      )}</Show>
    </dialog>
  );
}

export function ContextPowers(props: {
  game: Game; disabled: boolean; open: (owner: string, item: Item, button: HTMLButtonElement) => void;
}) {
  const ready = createMemo(() => {
    if (!props.game.powers?.config.enabled || props.disabled) return [];
    const target = recipient(props.game);
    return itemIds.flatMap((item) => {
      if (target && !unavailable(props.game, target.id, item)) return [{ item, owner: target, alternate: false }];
      if (item !== "cable") return [];
      const owner = props.game.players.find((player) => !unavailable(props.game, player.id, item));
      return owner ? [{ item, owner, alternate: true }] : [];
    });
  });
  return <Show when={ready().length}>
    <div class="pk-context-items" role="group" aria-label="Itens disponíveis nesta etapa">
      <span>Itens disponíveis</span>
      <For each={ready()}>{({ item, owner, alternate }) =>
        <button class="secondary-button" aria-haspopup="dialog"
          onClick={(event) => props.open(owner.id, item, event.currentTarget)}>
          <ItemMark item={item} />Usar {items[item].name}{alternate ? ` com ${owner.name}` : ""}
        </button>
      }</For>
    </div>
  </Show>;
}
