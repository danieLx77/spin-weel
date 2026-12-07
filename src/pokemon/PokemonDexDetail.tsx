import { createMemo, For, Show } from "solid-js";
import { byPokemonId, generations, types, type Pokemon } from "./catalog";
import { defensiveProfile, dexNumber, evolutionOf, formsOf, getBaseStats, getBST, multiplierOrder,
  speciesOf, statNames, BASE_STAT_SCALE, type DexDetails, type LocalizedName } from "./dex-data";
import { evolutionLabels, formatVersion } from "./dex-evolution";
import { PokemonImage, TypeTag } from "./PokemonCard";

const number = new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 2 });
const categoryLabels = { legendary: "Lendário", mythical: "Mítico", ultraBeast: "Ultra Beast", paradox: "Paradoxo" } as const;
const categoryKeys = Object.keys(categoryLabels) as (keyof typeof categoryLabels)[];
const multipliers = { 4: "Fraqueza ×4", 2: "Fraqueza ×2", 1: "Neutro ×1", 0.5: "Resistência ×0,5", 0.25: "Resistência ×0,25", 0: "Imunidade ×0" };

function Localized(props: { value: LocalizedName }) {
  return <><span lang={props.value[1]}>{props.value[0]}</span>{props.value[1] === "en" && <small class="dex-language"><span aria-hidden="true">EN</span><span class="sr-only">em inglês</span></small>}</>;
}

function EvolutionPokemon(props: { pokemon: Pokemon; active: boolean; open: () => void }) {
  return (
    <button type="button" class="dex-evolution-pokemon" aria-current={props.active ? "true" : undefined} onClick={props.open}>
      <PokemonImage pokemon={props.pokemon} size={48} />
      <span><small>{dexNumber(props.pokemon)}</small><strong>{props.pokemon.name}</strong></span>
    </button>
  );
}

export function PokemonDexDetail(props: {
  pokemon: Pokemon;
  data: DexDetails | undefined;
  loading: boolean;
  failed: boolean;
  retry: () => void;
  open: (pokemon: Pokemon) => void;
  focusHeading: (element: HTMLHeadingElement) => void;
}) {
  const form = () => props.data?.forms[props.pokemon.id];
  const species = () => props.data?.species[props.pokemon.dex];
  const attributes = () => getBaseStats.get(props.pokemon.id) ?? [];
  const efficacy = createMemo(() => defensiveProfile(props.pokemon.types));
  const evolution = createMemo(() => props.data && evolutionOf(props.pokemon, props.data));
  return (
    <article class="dex-detail">
      <header class="dex-hero" style={{ "--dex-type": types[props.pokemon.types[0]].color }}>
        <div class="dex-art"><PokemonImage pokemon={props.pokemon} art={form()?.art} size={200} descriptive /></div>
        <div class="dex-identification">
          <p class="dex-meta">{dexNumber(props.pokemon)} · {generations[props.pokemon.generation - 1].name}</p>
          <h3 tabindex="-1" ref={props.focusHeading}>{props.pokemon.name}</h3>
          <Show when={props.pokemon.form !== "default"}>
            <p>Espécie {speciesOf(props.pokemon).name}
              <Show when={form()?.formName}>{(name) => <> · Forma <Localized value={[name(), "en"]} /></>}</Show>
            </p>
            <Show when={props.pokemon.generation !== props.pokemon.speciesGeneration}>
              <p class="dex-meta">Geração da espécie {generations[props.pokemon.speciesGeneration - 1].name}</p>
            </Show>
          </Show>
          <Show when={species()?.category}>{(category) => <p class="dex-category"><Localized value={category()} /></p>}</Show>
          <div class="pk-tags">
            <For each={props.pokemon.types}>{(type) => <TypeTag type={type} />}</For>
            <For each={categoryKeys.filter((key) => props.pokemon[key])}>{(key) => <span class="dex-category-tag">{categoryLabels[key]}</span>}</For>
          </div>
          <Show when={formsOf(props.pokemon).length > 1}>
            <label class="dex-form-select"><span id="dex-form-label">Forma</span>
              <select aria-labelledby="dex-form-label" value={props.pokemon.id} onChange={(event) => {
                const next = byPokemonId.get(event.currentTarget.value);
                if (next) props.open(next);
              }}>
                <For each={formsOf(props.pokemon)}>{(candidate) => (
                  <option value={candidate.id}>{candidate.form === "default" ? "Padrão" : candidate.name}</option>
                )}</For>
              </select>
            </label>
          </Show>
        </div>
      </header>

      <Show when={props.loading}><p class="dex-status" role="status">Carregando informações da ficha…</p></Show>
      <Show when={props.failed}>
        <div class="dex-status" role="status">Informações detalhadas indisponíveis. Abra uma ficha online para prepará-las para uso offline.
          <button class="secondary-button" onClick={props.retry}>Tentar novamente</button>
        </div>
      </Show>
      <Show when={form()}>{(info) => (
        <section class="dex-section">
          <h4>Sobre a espécie</h4>
          <Show when={species()?.description}><p>{species()?.description}</p></Show>
          <dl class="dex-facts">
            <div><dt>Altura</dt><dd>{info().height === null ? "Indisponível" : `${number.format(info().height! / 10)} m`}</dd></div>
            <div><dt>Peso</dt><dd>{info().weight === null ? "Indisponível" : `${number.format(info().weight! / 10)} kg`}</dd></div>
            <div><dt>Habilidades</dt><dd>
              <For each={info().abilities} fallback="Indisponíveis">{([name, lang, hidden]) => (
                <span class="dex-ability"><Localized value={[name, lang]} />{hidden && <small>Oculta</small>}</span>
              )}</For>
            </dd></div>
          </dl>
        </section>
      )}</Show>

      <section class="dex-section">
        <div class="dex-section-heading"><h4>Atributos base</h4><p class="dex-bst">BST <strong>{getBST(props.pokemon.id)}</strong></p></div>
        <dl class="dex-stats">
          <For each={statNames}>{(name, index) => (
            <div>
              <dt>{name}</dt>
              <dd><span class="dex-meter" aria-hidden="true"><span style={{ width: `${attributes()[index()] / BASE_STAT_SCALE * 100}%` }} /></span>
                <strong>{attributes()[index()]}</strong></dd>
            </div>
          )}</For>
        </dl>
      </section>

      <Show when={evolution()}>{(family) => (
        <section class="dex-section">
          <h4>Linha evolutiva</h4>
          <Show when={family().reference.id !== props.pokemon.id && family().hasPath}>
            <p class="dex-meta">A linha desta variante segue a forma padrão da espécie.</p>
          </Show>
          <Show when={!family().hasPath}>
            <p class="dex-meta">Nenhuma evolução registrada para esta forma{family().edges.length ? ". Outras formas da linha aparecem abaixo." : "."}</p>
          </Show>
          <ul class="dex-evolutions">
            <For each={family().edges}>{(edge) => (
              <li classList={{ "dex-evolution-current": edge.from === family().reference.id || edge.to === family().reference.id }}>
                <div class="dex-evolution-path">
                  <EvolutionPokemon pokemon={edge.source} active={edge.from === props.pokemon.id} open={() => props.open(edge.source)} />
                  <span><span aria-hidden="true">→</span><span class="sr-only">evolui para</span></span>
                  <EvolutionPokemon pokemon={edge.target} active={edge.to === props.pokemon.id} open={() => props.open(edge.target)} />
                </div>
                <ul class="dex-evolution-methods">
                  <For each={edge.methods}>{(method) => (
                    <li>
                      <For each={evolutionLabels(method)}>{(label, index) => (
                        <>{index() > 0 ? " · " : ""}<Localized value={label} /></>
                      )}</For>
                      <Show when={method.version}>{(version) => <small class="dex-version" lang="en">{formatVersion(version())}</small>}</Show>
                    </li>
                  )}</For>
                </ul>
              </li>
            )}</For>
          </ul>
        </section>
      )}</Show>

      <section class="dex-section">
        <h4>Efetividade defensiva</h4>
        <p class="dex-meta">Geração IX · cálculo pelos tipos da forma selecionada.</p>
        <dl class="dex-effectiveness">
          <For each={multiplierOrder}>{(value) => (
            <div>
              <dt>{multipliers[value]}</dt>
              <dd class="pk-tags"><For each={efficacy()[value]} fallback={<span class="dex-meta">Nenhum</span>}>
                {(type) => <TypeTag type={type} />}
              </For></dd>
            </div>
          )}</For>
        </dl>
      </section>
    </article>
  );
}
