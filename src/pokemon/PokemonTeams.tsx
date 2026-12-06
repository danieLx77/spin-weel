import { createSignal, For, Show } from "solid-js";
import { byPokemonId, defaultForm, generations, spriteRoot, types, type Pokemon } from "./catalog";
import { complete, teamsText, type Game, type Player } from "./rules";

export function TypeTag(props: { type: keyof typeof types }) {
  const info = () => types[props.type];
  return <span class="pk-type" style={{ "--type-color": info().color }}>{info().name}</span>;
}

export function PokemonCard(props: { pokemon: Pokemon }) {
  const [failed, setFailed] = createSignal<string>();
  const sprite = () => props.pokemon.sprite ?? defaultForm.get(props.pokemon.dex)?.sprite;
  const fallback = () => !props.pokemon.sprite;
  return (
    <div class="pk-member">
      <Show when={sprite() && failed() !== sprite()} fallback={<span class="pk-sprite-placeholder" aria-hidden="true">◇</span>}>
        <img src={spriteRoot + sprite()} alt={fallback() ? "Sprite da forma padrão" : ""} width="58" height="58"
          onError={() => setFailed(sprite() ?? undefined)} />
      </Show>
      <div>
        <strong>{props.pokemon.name}</strong>
        <p class="muted">#{String(props.pokemon.dex).padStart(4, "0")} · {generations[props.pokemon.generation - 1].name}</p>
        <div class="pk-tags"><For each={props.pokemon.types}>{(type) => <TypeTag type={type} />}</For></div>
      </div>
    </div>
  );
}

export function PokemonTeams(props: {
  game: Game;
  busy: boolean;
  resetDisabled: boolean;
  add: () => void;
  rename: (id: string, name: string) => void;
  remove: (id: string) => void;
  removeMember: (playerId: string, drawId: string) => void;
  resetTeam: (player: Player) => void;
  resetGame: () => void;
  undo: () => void;
}) {
  const [copyStatus, setCopyStatus] = createSignal("");
  const [showText, setShowText] = createSignal(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(teamsText(props.game));
      setCopyStatus("Equipes copiadas.");
      setShowText(false);
    } catch {
      setCopyStatus("Selecione o texto abaixo para copiar as equipes.");
      setShowText(true);
    }
  };
  return (
    <section class="pk-panel pk-teams" aria-labelledby="pk-teams-title">
      <div class="pk-section-heading">
        <h2 id="pk-teams-title">{complete(props.game) ? "Equipes completas" : "Equipes"}</h2>
        <div class="pk-actions">
          <button class="secondary-button" disabled={props.busy} onClick={props.add}>Adicionar jogador</button>
          <button class="secondary-button" disabled={!props.game.players.some((p) => p.team.length)} onClick={() => void copy()}>Copiar equipes</button>
        </div>
      </div>
      <p role="status" class="pk-status">{copyStatus()}</p>
      <Show when={showText()}>
        <textarea aria-label="Equipes em texto" readonly value={teamsText(props.game)} />
      </Show>
      <div class="pk-team-grid">
        <For each={props.game.players}>{(player, index) => (
          <article class="pk-team" classList={{ "pk-current": props.game.currentId === player.id && !complete(props.game) }}>
            <div class="pk-team-heading">
              <label>
                <span class="sr-only">Nome do jogador {index() + 1}</span>
                <input value={player.name} maxLength={60} disabled={props.busy} onChange={(event) => {
                  const name = event.currentTarget.value.trim();
                  event.currentTarget.value = name || player.name;
                  if (name && name !== player.name) props.rename(player.id, name);
                }} />
              </label>
              <span class="muted">{player.team.length}/{props.game.teamSize}</span>
            </div>
            <Show when={props.game.currentId === player.id && !complete(props.game)}>
              <p class="pk-active-label">Jogador da rodada</p>
            </Show>
            <ul class="pk-roster">
              <For each={player.team} fallback={<li class="muted pk-empty-team">Equipe vazia</li>}>{(member) => (
                <li>
                  <PokemonCard pokemon={byPokemonId.get(member.pokemonId)!} />
                  <button class="text-button pk-remove" disabled={props.busy}
                    aria-label={`Remover ${byPokemonId.get(member.pokemonId)!.name} da equipe de ${player.name}`}
                    onClick={() => props.removeMember(player.id, member.drawId)}>Remover</button>
                </li>
              )}</For>
            </ul>
            <div class="pk-actions">
              <button class="text-button" disabled={props.busy || !player.team.length} onClick={() => props.resetTeam(player)}>Limpar equipe</button>
              <Show when={props.game.players.length > 2}>
                <button class="text-button pk-remove" disabled={props.busy} onClick={() => props.remove(player.id)}>Remover jogador</button>
              </Show>
            </div>
          </article>
        )}</For>
      </div>
      <div class="pk-actions pk-team-footer">
        <button class="secondary-button" disabled={props.busy || !props.game.history.length} onClick={props.undo}>Desfazer última confirmação</button>
        <button class="secondary-button danger" disabled={props.resetDisabled} onClick={props.resetGame}>Reiniciar dinâmica</button>
      </div>
      <details class="pk-history">
        <summary>Histórico de confirmações ({props.game.history.length})</summary>
        <ol>
          <For each={[...props.game.history].reverse()} fallback={<li class="muted">Nenhum sorteio confirmado.</li>}>{(entry) => (
            <li>
              <strong>{byPokemonId.get(entry.pokemonId)?.name}</strong>
              <span>{props.game.players.find((p) => p.id === entry.playerId)?.name ?? entry.playerName}</span>
              <time class="muted" datetime={entry.date}>{new Date(entry.date).toLocaleString("pt-BR")}</time>
            </li>
          )}</For>
        </ol>
      </details>
    </section>
  );
}
