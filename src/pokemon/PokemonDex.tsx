import { createMemo, createResource, createSignal, For, onMount, Show } from "solid-js";
import { allTypes, generations, types, type Pokemon } from "./catalog";
import { defaultDexFilters, dexOrders, queryDex, type DexFilters, type DexOrder } from "./dex-query";
import { type DexDetails } from "./dex-data";
import { PokemonCard } from "./PokemonCard";
import { PokemonDexDetail } from "./PokemonDexDetail";
import { cacheLoadedFeatures } from "../offline-feature";
import detailsUrl from "./dex-details.json?url";
import "./pokemon-dex.css";

export type DexRequest = {
  pokemon?: Pokemon;
  candidates?: readonly Pokemon[];
  choose?: (pokemon: Pokemon) => void;
};
const PAGE_SIZE = 24;

type Choice = readonly [value: string, label: string];
function DexSelect(props: { label: string; value: string; options: readonly Choice[]; change: (value: string) => void }) {
  return (
    <label>
      <span>{props.label}</span>
      <select aria-label={props.label} value={props.value} onChange={(event) => props.change(event.currentTarget.value)}>
        <For each={props.options}>{([value, label]) => <option value={value}>{label}</option>}</For>
      </select>
    </label>
  );
}

async function fetchDetails() {
  try {
    const response = await fetch(detailsUrl);
    if (!response.ok) return null;
    const data = await response.json() as DexDetails;
    cacheLoadedFeatures();
    return data;
  } catch {
    return null;
  }
}

export default function PokemonDex(props: { request: DexRequest; viewport: HTMLDialogElement }) {
  const [filters, setFilters] = createSignal(defaultDexFilters);
  const [active, setActive] = createSignal(props.request.pokemon);
  const [page, setPage] = createSignal(1);
  const [needsDetails, setNeedsDetails] = createSignal(Boolean(props.request.pokemon));
  const [details, { refetch }] = createResource(needsDetails, fetchDetails);
  const filtered = createMemo(() => queryDex(filters(), props.request.candidates));
  const pageCount = () => Math.max(1, Math.ceil(filtered().length / PAGE_SIZE));
  const cards = createMemo(() => filtered().slice((page() - 1) * PAGE_SIZE, page() * PAGE_SIZE));
  const selectedIndex = createMemo(() => filtered().findIndex(({ id }) => id === active()?.id));
  const previous = () => filtered()[selectedIndex() - 1];
  const next = () => selectedIndex() < 0 ? undefined : filtered()[selectedIndex() + 1];
  let search!: HTMLInputElement;
  let listHeading!: HTMLHeadingElement;
  let listScroll = 0;
  let lastCard: string | undefined;
  onMount(cacheLoadedFeatures);

  function setFilter<Key extends keyof DexFilters>(key: Key, value: DexFilters[Key]) {
    setFilters((old) => ({ ...old, [key]: value }));
    setPage(1);
  }

  function open(pokemon: Pokemon) {
    if (pokemon.id === active()?.id) return;
    if (!active()) {
      listScroll = props.viewport.scrollTop;
      lastCard = pokemon.id;
    }
    setActive(pokemon);
    setNeedsDetails(true);
  }

  function focusHeading(element: HTMLHeadingElement) {
    queueMicrotask(() => {
      if (!element.isConnected) return;
      props.viewport.scrollTop = 0;
      element.focus({ preventScroll: true });
    });
  }

  function showList() {
    setActive(undefined);
    queueMicrotask(() => {
      if (!search?.isConnected) return;
      const opener = lastCard && props.viewport.querySelector<HTMLButtonElement>(`[data-dex-card="${CSS.escape(lastCard)}"]`);
      (opener || search).focus({ preventScroll: true });
      props.viewport.scrollTop = listScroll;
    });
  }

  function goToPage(value: number) {
    setPage(value);
    listHeading.focus();
    props.viewport.scrollTop = 0;
  }

  return (
    <div class="dex-body">
      <Show when={active()} keyed fallback={
        <div class="dex-catalog">
          <h3 tabindex="-1" ref={listHeading}>{props.request.choose ? "Escolha um Pokémon para a equipe" :
            props.request.candidates ? "Candidatos da rodada" : "Catálogo nacional"}</h3>
          <div class="dex-search">
            <label><span>Buscar Pokémon</span>
              <input type="search" ref={search} value={filters().search} placeholder="Nome, número ou ID da forma"
                onInput={(event) => setFilter("search", event.currentTarget.value)} />
            </label>
            <DexSelect label="Ordenação" value={filters().order} options={Object.entries(dexOrders)}
              change={(value) => setFilter("order", value as DexOrder)} />
          </div>
          <fieldset class="dex-filters">
            <legend>Filtros da Pokédex</legend>
            <DexSelect label="Geração" value={String(filters().generation)}
              options={[["0", "Todas"], ...generations.map(({ id, name }): Choice => [String(id), name])]}
              change={(value) => setFilter("generation", Number(value))} />
            <DexSelect label="Tipo" value={filters().type}
              options={[["", "Todos"], ...allTypes.map((type): Choice => [type, types[type].name])]}
              change={(value) => setFilter("type", value as DexFilters["type"])} />
            <DexSelect label="Categoria" value={filters().category}
              options={[["", "Todas"], ["legendary", "Lendários"], ["mythical", "Míticos"],
                ["ultraBeast", "Ultra Beasts"], ["paradox", "Paradoxo"]]}
              change={(value) => setFilter("category", value as DexFilters["category"])} />
            <DexSelect label="Estágio" value={filters().stage}
              options={[["", "Todos"], ["first", "Primeiro"], ["middle", "Intermediário"],
                ["last", "Final"], ["single", "Sem evolução"]]}
              change={(value) => setFilter("stage", value as DexFilters["stage"])} />
            <DexSelect label="Forma" value={filters().form}
              options={[["", "Todas"], ["default", "Padrão"], ["regional", "Regional"], ["alternative", "Outras alternativas"]]}
              change={(value) => setFilter("form", value as DexFilters["form"])} />
          </fieldset>
          <div class="dex-list-status">
            <p role="status">{filtered().length ? `${number.format(filtered().length)} resultados` : "Nenhum Pokémon encontrado."}</p>
            <button class="text-button" onClick={() => { setFilters(defaultDexFilters); setPage(1); search.focus(); }}>Limpar filtros</button>
          </div>
          <ul class="dex-grid">
            <For each={cards()}>{(pokemon) => (
              <li><button class="dex-card" type="button" data-dex-card={pokemon.id}
                style={{ "--dex-type": types[pokemon.types[0]].color }}
                onClick={() => props.request.choose ? props.request.choose(pokemon) : open(pokemon)}>
                <PokemonCard pokemon={pokemon} showBST />
              </button></li>
            )}</For>
          </ul>
          <Show when={pageCount() > 1}>
            <nav class="dex-pagination" aria-label="Páginas da Pokédex">
              <button class="secondary-button" disabled={page() === 1} onClick={() => goToPage(page() - 1)}>Anterior</button>
              <span>Página {page()} de {pageCount()}</span>
              <button class="secondary-button" disabled={page() === pageCount()} onClick={() => goToPage(page() + 1)}>Próxima</button>
            </nav>
          </Show>
        </div>
      }>{(pokemon) => (
        <>
          <nav class="dex-detail-nav" aria-label="Navegação entre fichas">
            <button class="secondary-button" onClick={showList}>{props.request.pokemon ? "Ver lista" : "Voltar à lista"}</button>
            <div>
              <button class="secondary-button" disabled={!previous()} onClick={() => { const entry = previous(); if (entry) open(entry); }}>Anterior</button>
              <button class="secondary-button" disabled={!next()} onClick={() => { const entry = next(); if (entry) open(entry); }}>Próximo</button>
            </div>
          </nav>
          <PokemonDexDetail pokemon={pokemon} data={details.loading ? undefined : details() ?? undefined}
            loading={details.loading} failed={!details.loading && details() === null}
            retry={() => void refetch()} open={open} focusHeading={focusHeading} />
        </>
      )}</Show>
    </div>
  );
}

const number = new Intl.NumberFormat("pt-BR");
