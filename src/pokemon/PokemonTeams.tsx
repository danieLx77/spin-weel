import { ActionIcon } from "../Icons";
import { TrainerAvatar } from "./TrainerIdentity";
import { trainerColor, trainerFor } from "./trainers";
import { regions } from "./regions";
import type { TrainerView } from "./TrainerWorkspace";
import { createSignal, For, Show } from "solid-js";
import { byPokemonId, generations, types, type Pokemon } from "./catalog";
import { complete, teamsText, type Game, type Player } from "./rules";
import { challenges } from "./challenge-config";
import { PokemonImage } from "./PokemonCard";
import { PowerHistory } from "./PokemonPowers";
import { powerUndoReason } from "./power-rules";

export function PokemonTeams(props: {
  game: Game;
  busy: boolean;
  rosterLocked: boolean;
  membersLocked: boolean;
  undoDisabled: boolean;
  resetDisabled: boolean;
  add: () => void;
  rename: (id: string, name: string) => boolean;
  remove: (id: string) => void;
  removeMember: (playerId: string, drawId: string) => void;
  resetTeam: (player: Player) => void;
  resetGame: () => void;
  undo: () => void;
  openTrainer: (view: TrainerView, button: HTMLButtonElement) => void;
  analyze: (player: Player, opener: HTMLButtonElement) => void;
  openDex: (pokemon: Pokemon, opener: HTMLButtonElement) => void;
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
    <section class="pk-teams" aria-labelledby="pk-teams-title">
      <div class="pk-section-heading">
        <h2 id="pk-teams-title" tabindex="-1">{complete(props.game) ? "Equipes completas" : "Equipes"}</h2>
        <div class="pk-actions">
          <button class="secondary-button" disabled={props.rosterLocked} onClick={props.add}>Adicionar jogador</button>
          <button class="secondary-button" disabled={!props.game.players.some((p) => p.team.length)} onClick={() => void copy()}>Copiar equipes</button>
        </div>
      </div>
      <Show when={complete(props.game)}>
        <div class="pk-finished" role="status">
          <strong>Todas as equipes estão completas.</strong>
          <button class="primary" disabled={props.resetDisabled} onClick={props.resetGame}>Iniciar outra dinâmica</button>
        </div>
      </Show>
      <p role="status" class="pk-status">{copyStatus()}</p>
      <Show when={showText()}>
        <textarea aria-label="Equipes em texto" readonly value={teamsText(props.game)} />
      </Show>
      <div class="pk-team-grid">
        <For each={props.game.players}>{(player, index) => {
          const profile = () => trainerFor(props.game, player);
          const active = () => props.game.currentId === player.id && !complete(props.game);
          return (
          <article class="pk-team" style={{ "--trainer-accent": trainerColor(profile().color).value }} classList={{ "pk-current": active() }}>
            <div class="pk-team-heading">
              <TrainerAvatar id={profile().avatar} />
              <label>
                <span class="sr-only">Nome do jogador {index() + 1}</span>
                <input title={player.name} value={player.name} maxLength={60} disabled={props.busy} onChange={(event) => {
                  const name = event.currentTarget.value.trim();
                  event.currentTarget.value = name || player.name;
                  if (name && name !== player.name && !props.rename(player.id, name)) event.currentTarget.value = player.name;
                }} />
              </label>
              <div class="pk-team-progress">
                <span aria-hidden="true">{player.team.length}/{props.game.teamSize}</span>
                <progress max={props.game.teamSize} value={player.team.length} aria-label={`Progresso da equipe de ${player.name}`}
                  aria-valuetext={`${player.team.length} de ${props.game.teamSize}`} />
              </div>
            </div>
            <div class="pk-team-meta">
              <Show when={active()}>
                <p class="pk-active-label">Jogador da rodada</p>
              </Show>
              <Show when={profile().region}>{(region) => <p class="muted pk-favorite-region">Região favorita <strong>{regions[region()].name}</strong></p>}</Show>
            </div>
            <div class="pk-roster-frame">
              <ul class="pk-roster" aria-label={`Pokémon de ${player.name}`}>
                <For each={player.team}>{(member) => (
                  <li>
                    <button class="pk-roster-pokemon" aria-haspopup="dialog" aria-label={`Ver ${byPokemonId.get(member.pokemonId)!.name} na Pokédex`}
                      onClick={(event) => props.openDex(byPokemonId.get(member.pokemonId)!, event.currentTarget)}>
                      <PokemonImage pokemon={byPokemonId.get(member.pokemonId)!} size={52} />
                      <span>{byPokemonId.get(member.pokemonId)!.name}</span>
                    </button>
                  </li>
                )}</For>
                <For each={Array.from({ length: Math.min(6, props.game.teamSize) - Math.min(6, player.team.length) })}>{() =>
                  <li class="pk-empty-team" aria-hidden="true">
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5">
                      <circle cx="12" cy="12" r="9" />
                      <path d="M3 12h6m6 0h6" />
                      <circle cx="12" cy="12" r="3" />
                    </svg>
                  </li>
                }</For>
              </ul>
              <Show when={!player.team.length}><span class="sr-only">Equipe vazia</span></Show>
            </div>
            <div class="pk-actions pk-team-actions">
              <button id={`trainer-edit-${player.id}`} class="secondary-button" aria-haspopup="dialog"
                aria-label={`Editar treinador: ${player.name}`} disabled={props.busy} onClick={(event) => props.openTrainer({ kind: "edit", player }, event.currentTarget)}><ActionIcon name="settings" />Editar treinador</button>
              <button class="secondary-button" aria-haspopup="dialog" aria-label={`Cartão de treinador: ${player.name}`}
                onClick={(event) => props.openTrainer({ kind: "card", player }, event.currentTarget)}><ActionIcon name="dex" />Cartão de treinador</button>
              <button class="secondary-button" type="button" aria-haspopup="dialog" aria-label={`Analisar equipe de ${player.name}`}
                onClick={(event) => props.analyze(player, event.currentTarget)}><ActionIcon name="list" />Analisar equipe</button>
            </div>
            <details class="pk-team-options">
              <summary>Gerenciar equipe</summary>
              <div class="pk-actions">
                <For each={player.team}>{(member) => <button class="text-button pk-remove" disabled={props.membersLocked}
                  aria-label={`Remover ${byPokemonId.get(member.pokemonId)!.name} da equipe de ${player.name}`}
                  onClick={() => props.removeMember(player.id, member.drawId)}>Remover {byPokemonId.get(member.pokemonId)!.name}</button>}</For>
                <button class="text-button" disabled={props.membersLocked || !player.team.length} onClick={() => props.resetTeam(player)}>Limpar equipe</button>
                <Show when={props.game.players.length > 2}>
                  <button class="text-button pk-remove" disabled={props.rosterLocked} onClick={() => props.remove(player.id)}>Remover jogador</button>
                </Show>
              </div>
            </details>
          </article>
        ); }}</For>
      </div>
      <div class="pk-actions pk-team-footer">
        <button class="secondary-button" disabled={props.busy || props.undoDisabled || !props.game.history.length} onClick={props.undo}>Desfazer última confirmação</button>
        <button class="secondary-button danger" disabled={props.resetDisabled} onClick={props.resetGame}>Reiniciar dinâmica</button>
      </div>
      <Show when={powerUndoReason(props.game)}>{(reason) => <p class="pk-status">{reason()}</p>}</Show>
    </section>
  );
}

export function PokemonHistory(props: { game: Game }) {
  return <>
      <PowerHistory game={props.game} />
      <details class="pk-history">
        <summary>Histórico de confirmações ({props.game.history.length})</summary>
        <ol>
          <For each={[...props.game.history].reverse()} fallback={<li class="muted">Nenhum sorteio confirmado.</li>}>{(entry) => (
            <li>
              <strong>{byPokemonId.get(entry.pokemonId)?.name}</strong>
              <span>{props.game.players.find((p) => p.id === entry.playerId)?.name ?? entry.playerName}</span>
              <Show when={entry.challenge}>{(draw) => (
                <span class="pk-history-challenge">
                  {challenges[draw().mode].name} · Rodada {draw().roundId} · {generations[draw().generation - 1]?.name}
                  {" · "}{types[draw().type].name} · Sorteio por {draw().actorName}
                  <Show when={draw().draft?.length}>
                    <span> · Candidatos {draw().draft!.map((id) => byPokemonId.get(id)?.name).join(", ")}</span>
                  </Show>
                </span>
              )}</Show>
              <time class="muted" datetime={entry.date}>{new Date(entry.date).toLocaleString("pt-BR")}</time>
            </li>
          )}</For>
        </ol>
      </details>
  </>;
}
