import { createEffect, createMemo, createSignal, For, onCleanup, Show } from "solid-js";
import { cardFilename, cardPages, cardSize, cardStyles, renderTrainerCard, type CardStyle } from "./trainer-card";
import { formatBST, roster, type TrainerSnapshot } from "./trainer-history";
import { PokemonCard } from "./PokemonCard";
import { TrainerIdentity } from "./TrainerIdentity";
import { ActionIcon } from "../Icons";
import type { Pokemon } from "./catalog";

export type OpenTrainerDex = (pokemon: Pokemon, opener: HTMLButtonElement) => void;
export function TrainerCards(props: { record: TrainerSnapshot; playerId?: string; openDex: OpenTrainerDex }) {
  const [style, setStyle] = createSignal<CardStyle>("regional");
  const [pageIndex, setPageIndex] = createSignal(0);
  const [image, setImage] = createSignal("");
  const [error, setError] = createSignal("");
  const [retry, setRetry] = createSignal(0);
  const pages = createMemo(() => cardPages(props.record, props.playerId));
  const page = () => pages()[pageIndex()];
  createEffect(() => {
    retry();
    const record = props.record;
    const current = page();
    const model = style();
    const index = pageIndex();
    const total = pages().length;
    setImage("");
    setError("");
    let currentRequest = true;
    let url = "";
    onCleanup(() => {
      currentRequest = false;
      if (url) URL.revokeObjectURL(url);
    });
    if (!current) return;
    void renderTrainerCard(record, current, model, index, total).then((blob) => {
      if (!currentRequest) return;
      url = URL.createObjectURL(blob);
      setImage(url);
    }).catch(() => {
      if (currentRequest) setError("Não foi possível gerar a imagem.");
    });
  });
  return <div class="pk-trainer-cards">
    <div class="pk-actions pk-card-controls">
      <label>Modelo do cartão <select value={style()} onChange={(event) => setStyle(event.currentTarget.value as CardStyle)}>
        <For each={Object.entries(cardStyles)}>{([id, name]) => <option value={id}>{name}</option>}</For>
      </select></label>
      <Show when={image()}>
        <a class="secondary-button pk-download" href={image()} download={cardFilename(props.record, props.playerId, pageIndex(), pages().length)}>
          <ActionIcon name="download" />Baixar PNG
        </a>
      </Show>
    </div>
    <Show when={pages().length > 1}>
      <div class="pk-actions pk-card-pagination" role="group" aria-label="Páginas do cartão">
        <button class="secondary-button" disabled={pageIndex() === 0} onClick={() => setPageIndex(pageIndex() - 1)}>Anterior</button>
        <span role="status">Página {pageIndex() + 1} de {pages().length}</span>
        <button class="secondary-button" disabled={pageIndex() + 1 === pages().length} onClick={() => setPageIndex(pageIndex() + 1)}>Próxima</button>
      </div>
    </Show>
    <Show when={error()}><p role="alert">{error()} <button class="text-button" onClick={() => setRetry(retry() + 1)}>Tentar de novo</button></p></Show>
    <Show when={image() ? page() : undefined} keyed fallback={<Show when={!error()}><p role="status">Preparando a prévia…</p></Show>}>
      {(current) => {
        const { width, height } = cardSize(current);
        return <img class="pk-card-preview" src={image()} width={width} height={height}
          alt={`Prévia do cartão ${cardStyles[style()]}, página ${pageIndex() + 1}`} />;
      }}
    </Show>
    <For each={page()?.sections}>{({ team, start, slots }) =>
      <section class="pk-card-members">
        <h3><TrainerIdentity name={team.profile.name} profile={team.profile} /></h3>
        <p>{team.pokemon.length}/{props.record.capacity} Pokémon · BST total {formatBST(team.bst.total)} · BST médio {formatBST(team.bst.average)}</p>
        <ul class="pk-card-members-grid">
          <For each={roster(team).slice(start, start + slots)} fallback={<li>Nenhum Pokémon nesta página.</li>}>{({ pokemon }) => <li>
            <PokemonCard pokemon={pokemon} showBST />
            <button class="text-button" aria-haspopup="dialog" aria-label={`Ver ${pokemon.name} na Pokédex`}
              onClick={(event) => props.openDex(pokemon, event.currentTarget)}>Pokédex</button>
          </li>}</For>
        </ul>
      </section>}</For>
  </div>;
}
