import { TrainerIdentity } from "./TrainerIdentity";
import type { TrainerDetails } from "./trainers";
import { Show } from "solid-js";
import { BallMark } from "./PokemonAppearance";
import { PokemonCard } from "./PokemonCard";
import type { Pokemon } from "./catalog";
import type { ThemeId } from "./appearance";

export function PokemonReveal(props: {
  pokemon: Pokemon;
  player: string; trainer: TrainerDetails;
  position: number;
  teamSize: number;
  capturing: boolean;
  duration: number;
  theme: ThemeId;
  skip: () => void;
  confirm: () => void;
  discard?: () => void;
  openDex: (opener: HTMLButtonElement) => void;
}) {
  return (
    <section class="pk-reveal" aria-label="Resultado do sorteio" data-theme={props.theme}>
      <Show when={!props.capturing} fallback={
        <div class="pk-capture">
          <div class="pk-capture-scene" style={{ "--capture-time": `${props.duration}ms` }} aria-hidden="true">
            <span class="pk-capture-ring" />
            <div class="pk-capture-ball"><BallMark theme={props.theme === "classic" ? "poke" : props.theme} /></div>
          </div>
          <div class="pk-reveal-controls">
            <h3>Capturando Pokémon…</h3>
            <button data-skip-capture class="secondary-button" onClick={props.skip}>Pular animação</button>
          </div>
        </div>
      }>
        <div class="pk-reveal-content">
          <div class="pk-reveal-details">
            <h3 aria-live="polite" class="sr-only">{props.pokemon.name} foi capturado</h3>
            <PokemonCard pokemon={props.pokemon} showBST />
            <p class="pk-reveal-slot"><TrainerIdentity name={props.player} profile={props.trainer} /> <span>·</span> Posição {props.position} de {props.teamSize}</p>
          </div>
          <div class="pk-reveal-controls">
            <button data-confirm class="primary" onClick={props.confirm}>Adicionar à equipe</button>
            <button class="secondary-button" aria-haspopup="dialog" onClick={(event) => props.openDex(event.currentTarget)}>Ver na Pokédex</button>
            <Show when={props.discard}><button class="secondary-button" onClick={() => props.discard?.()}>Descartar rodada</button></Show>
          </div>
        </div>
      </Show>
    </section>
  );
}
