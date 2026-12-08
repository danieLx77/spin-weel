import { createMemo, createSignal, For, Show } from "solid-js";
import { generations, spriteRoot, types, type Pokemon, type PokemonType } from "./catalog";
import { dexNumber, getBST, speciesOf } from "./dex-data";

export function TypeTag(props: { type: PokemonType }) {
  const info = () => types[props.type];
  return <span class="pk-type" style={{ "--type-color": info().color }}>{info().name}</span>;
}

export function PokemonImage(props: { pokemon: Pokemon; art?: string | null; size?: number; descriptive?: boolean }) {
  const [failed, setFailed] = createSignal<Set<string>>(new Set());
  const source = createMemo(() => {
    const choices = [
      { path: props.art, name: `Arte de ${props.pokemon.name}` },
      { path: props.pokemon.sprite, name: `Sprite de ${props.pokemon.name}` },
      { path: speciesOf(props.pokemon).sprite, name: `Sprite da forma padrão de ${speciesOf(props.pokemon).name}` },
    ];
    return choices.find((item) => item.path && !failed().has(item.path));
  });
  return (
    <Show when={source()} keyed fallback={
      <span class="pk-sprite-placeholder" role={props.descriptive ? "img" : undefined}
        aria-label={props.descriptive ? "Imagem indisponível" : undefined} aria-hidden={props.descriptive ? undefined : true}>◇</span>
    }>{(image) => (
      <img src={spriteRoot + image.path} alt={props.descriptive ? image.name : ""}
        width={props.size ?? 58} height={props.size ?? 58} decoding="async"
        loading={props.descriptive ? "eager" : "lazy"}
        onError={() => setFailed((paths) => new Set([...paths, image.path!]))} />
    )}</Show>
  );
}

export function PokemonCard(props: { pokemon: Pokemon; showBST?: boolean }) {
  return (
    <div class="pk-member">
      <PokemonImage pokemon={props.pokemon} />
      <div>
        <strong>{props.pokemon.name}</strong>
        <p class="muted">{dexNumber(props.pokemon)} · {generations[props.pokemon.generation - 1].name}
          <Show when={props.showBST}> · <b class="pk-bst-label">BST {getBST(props.pokemon.id)}</b></Show>
        </p>
        <div class="pk-tags"><For each={props.pokemon.types}>{(type) => <TypeTag type={type} />}</For></div>
      </div>
    </div>
  );
}
