import { ActionIcon } from "../Icons";
import { TrainerIdentity } from "./TrainerIdentity";
import type { TrainerDetails } from "./trainers";
import { For, Show } from "solid-js";
import { byPokemonId, type Pokemon } from "./catalog";
import { PokemonCard } from "./PokemonCard";

export function PokemonDraft(props: {
  ids: string[]; choice?: string; size: number; player: string; trainer: TrainerDetails;
  choose: (id: string) => void; confirm: () => void; cancel?: () => void;
  openDex: (pokemon: Pokemon, button: HTMLButtonElement) => void;
}) {
  return (
    <section class="pk-draft" aria-labelledby="pk-draft-title">
      <div class="pk-section-heading">
        <div>
          <h3 id="pk-draft-title" tabindex="-1">Draft de <TrainerIdentity name={props.player} profile={props.trainer} /></h3>
          <p role="status">{props.ids.length < props.size
            ? `A rodada tem ${props.ids.length} de ${props.size} candidatos. Os filtros e as regras limitaram o sorteio.`
            : `Escolha um dos ${props.ids.length} candidatos.`}</p>
        </div>
      </div>
      <ul class="pk-draft-grid">
        <For each={props.ids}>{(id) => {
          const pokemon = byPokemonId.get(id)!;
          return <li class="pk-draft-card" classList={{ "pk-draft-selected": props.choice === id }}>
            <PokemonCard pokemon={pokemon} showBST />
            <div class="pk-actions">
              <button type="button" class="secondary-button" aria-pressed={props.choice === id}
                aria-label={props.choice === id ? `Selecionado: ${pokemon.name}` : `Escolher ${pokemon.name}`} onClick={() => props.choose(id)}>
                <Show when={props.choice === id} fallback="Escolher"><ActionIcon name="check" />Selecionado</Show>
              </button>
              <button type="button" class="text-button" aria-haspopup="dialog" aria-label={`Ver ${pokemon.name} na Pokédex`}
                onClick={(event) => props.openDex(pokemon, event.currentTarget)}>Ver na Pokédex</button>
            </div>
          </li>;
        }}</For>
      </ul>
      <div class="pk-actions pk-draft-footer">
        <button type="button" class="primary" disabled={!props.choice} onClick={props.confirm}>Confirmar escolha</button>
        <Show when={props.cancel}><button type="button" class="secondary-button" onClick={() => props.cancel?.()}>Cancelar Draft</button></Show>
        <Show when={props.choice}>{(id) => <span role="status">Selecionado · {byPokemonId.get(id())?.name}</span>}</Show>
      </div>
    </section>
  );
}
