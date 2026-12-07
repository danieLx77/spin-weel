import { ActionIcon } from "../Icons";
import { For, createSignal, type JSX } from "solid-js";

const groups = [
  ["Dinâmica", [["challenge", "Modos de desafio"], ["filters", "Filtros e configurações"]]],
  ["Experiência", [["appearance", "Aparência e experiência"], ["regions", "Temas regionais"]]],
  ["Jogadores", [["players", "Treinadores e equipes"], ["powers", "Itens e poderes especiais"]]],
  ["Biblioteca", [["library", "Pokédex, análises e histórico"]]],
] as const;
type MenuView = typeof groups[number][1][number][0];

export function PokemonMenu(props: {
  ref: (dialog: HTMLDialogElement) => void;
  closed: () => void;
  sections: Record<MenuView, JSX.Element>;
}) {
  let dialog!: HTMLDialogElement;
  let title!: HTMLHeadingElement;
  const [view, setView] = createSignal<MenuView>();
  let backTo: HTMLButtonElement | undefined;

  function openView(id: MenuView, button: HTMLButtonElement) {
    backTo = button;
    setView(id);
    dialog.scrollTop = 0;
    title.focus();
  }

  function back() {
    setView(undefined);
    backTo?.focus();
  }

  return <dialog ref={(el) => { dialog = el; props.ref(el); }} id="pk-menu-dialog" class="pk-menu" aria-labelledby="pk-menu-title"
    onClose={() => { setView(undefined); backTo = undefined; props.closed(); }}>
    <header class="pk-menu-header">
      <h2 id="pk-menu-title" tabindex="-1" ref={title}>Menu Pokémon</h2>
      <button class="secondary-button" autofocus onClick={() => dialog.close()}>Fechar menu</button>
    </header>
    <nav aria-label="Funcionalidades Pokémon" hidden={!!view()} class="pk-menu-index">
      <For each={groups}>{([group, entries]) => <section>
        <h3>{group}</h3>
        <ul><For each={entries}>{([id, label]) => <li>
          <button onClick={(event) => openView(id, event.currentTarget)}>{label}<ActionIcon name="back" /></button>
        </li>}</For></ul>
      </section>}</For>
    </nav>
    <div hidden={!view()}>
      <button class="text-button pk-menu-back" onClick={back}>Voltar ao menu</button>
    </div>
    <For each={groups}>{([, entries]) =>
      <For each={entries}>{([id, label]) => <section class="pk-menu-content" hidden={view() !== id} aria-label={label}>
        {props.sections[id]}
      </section>}</For>
    }</For>
  </dialog>;
}
