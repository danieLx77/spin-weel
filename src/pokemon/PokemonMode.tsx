import { createMemo, createSignal, For, onMount, Show } from "solid-js";
import { Wheel, type WheelHandle, type WheelOption } from "../Wheel";
import { optionColors, randomIndex } from "../logic.mjs";
import { cacheLoadedFeatures } from "../offline-feature";
import { writeSnapshot } from "../persistence.mjs";
import { allTypes, byPokemonId, generations, types, type PokemonType } from "./catalog";
import {
  availableTypes, complete, confirmResult, currentPlayer, drawMode, eligiblePokemon,
  filterControls, MAX_TEAM_SIZE, newGame, newRound, resolveRound, restoreGame, STORAGE_KEY, undoResult,
  updateTeams, type Filters, type Game, type Player, type Round,
} from "./rules";
import { PokemonCard, PokemonTeams, TypeTag } from "./PokemonTeams";
import "./pokemon.css";

type Step = "generation" | "type" | "result";
const generationColors = optionColors(generations.length);
const stepNames: Record<Step, string> = {
  generation: "Geração",
  type: "Tipo",
  result: "Pokémon",
};

function PokemonWheel(props: {
  step: Step;
  options: WheelOption[];
  active: boolean;
  busy: boolean;
  selected: string;
  disabledText: string;
  register: (handle: WheelHandle) => void;
  spin: () => void;
}) {
  const name = () => stepNames[props.step];
  return (
    <section class="pk-wheel-card" classList={{ "pk-current": props.active }}>
      <h3>{name()}</h3>
      <output class="pk-wheel-result">{props.selected || props.disabledText}</output>
      <Wheel name={name()} options={props.options} duration={2000}
        reduced={matchMedia("(prefers-reduced-motion: reduce)").matches} mystery={false}
        hideLabels={props.step === "result" && props.options.length > 24}
        disabled={props.busy || !props.active || !props.options.length} register={props.register} onSpin={props.spin} />
      <button class="secondary-button" disabled={props.busy || !props.active || !props.options.length} onClick={props.spin}>
        Girar {name().toLowerCase()}
      </button>
    </section>
  );
}

function PokemonSettings(props: {
  filters: Filters;
  busy: boolean;
  teamSize: number;
  minimumTeamSize: number;
  setFilters: (filters: Filters) => void;
  setTeamSize: (size: number) => void;
}) {
  return (
    <details class="pk-panel pk-settings">
      <summary>Filtros e configurações</summary>
      <fieldset disabled={props.busy} class="pk-settings-body">
        <div class="pk-settings-row">
          <label>Estágio no modo Normal
            <select value={props.filters.stage} onChange={(e) => props.setFilters({
              ...props.filters, stage: e.currentTarget.value as Filters["stage"],
            })}>
              <option value="all">Todos os estágios</option>
              <option value="first">Apenas primeiro estágio</option>
              <option value="last">Apenas estágio final</option>
            </select>
          </label>
          <label>Tamanho máximo das equipes
            <input type="number" min={props.minimumTeamSize} max={MAX_TEAM_SIZE} step="1"
              value={props.teamSize} onChange={(e) => {
                const size = e.currentTarget.valueAsNumber;
                if (Number.isInteger(size) && size >= props.minimumTeamSize && size <= MAX_TEAM_SIZE) {
                  props.setTeamSize(size);
                } else {
                  e.currentTarget.value = String(props.teamSize);
                }
              }} />
          </label>
        </div>
        <fieldset>
          <legend>Regras de elegibilidade</legend>
          <div class="pk-check-grid">
            <For each={filterControls}>{([key, label]) => (
              <label><input type="checkbox" checked={props.filters[key]} onChange={(e) =>
                props.setFilters({ ...props.filters, [key]: e.currentTarget.checked })} /> {label}</label>
            )}</For>
          </div>
        </fieldset>
        <fieldset class="pk-choice-field">
          <legend>Gerações disponíveis</legend>
          <div class="pk-check-grid">
            <For each={generations}>{({ id, name }) => (
              <label><input type="checkbox" checked={props.filters.generations.includes(id)} onChange={(e) =>
                props.setFilters({ ...props.filters, generations: e.currentTarget.checked
                  ? generations.map((generation) => generation.id).filter((value) => value === id || props.filters.generations.includes(value))
                  : props.filters.generations.filter((value) => value !== id) })} /> {name}</label>
            )}</For>
          </div>
        </fieldset>
        <fieldset class="pk-choice-field">
          <legend>Tipos disponíveis</legend>
          <div class="pk-check-grid">
            <For each={allTypes}>{(type) => (
              <label><input type="checkbox" aria-label={types[type].name} checked={props.filters.types.includes(type)} onChange={(e) =>
                props.setFilters({ ...props.filters, types: e.currentTarget.checked
                  ? allTypes.filter((value) => value === type || props.filters.types.includes(value))
                  : props.filters.types.filter((value) => value !== type) })} /> <TypeTag type={type} /></label>
            )}</For>
          </div>
        </fieldset>
      </fieldset>
    </details>
  );
}

export default function PokemonMode(props: { close: () => void }) {
  onMount(cacheLoadedFeatures);
  let saved: string | null = null;
  let initial = newGame();
  let initialError = "";
  try {
    saved = localStorage.getItem(STORAGE_KEY);
    initial = restoreGame(saved);
  } catch {
    initialError = "Não foi possível ler o progresso do Modo Pokémon. Recarregue ou reinicie a dinâmica para criar um novo progresso.";
  }
  let holdStorage = Boolean(initialError);
  const [storageError, setStorageError] = createSignal(initialError);
  const [game, setGame] = createSignal(initial);
  const [busy, setBusy] = createSignal(false);
  const [notice, setNotice] = createSignal("");
  const handles: Partial<Record<Step, WheelHandle>> = {};

  function update(next: Game) {
    setGame(next);
    if (holdStorage) return;
    try {
      saved = writeSnapshot(localStorage, STORAGE_KEY, saved, JSON.stringify(next));
      setStorageError("");
    } catch {
      setStorageError(localStorageChanged()
        ? "Outra aba alterou esta dinâmica. Recarregue para acessar o progresso salvo."
        : "O navegador não conseguiu salvar o progresso. Mantenha esta aba aberta para continuar.");
    }
  }

  function localStorageChanged() {
    try { return localStorage.getItem(STORAGE_KEY) !== saved; }
    catch { return false; }
  }

  const player = () => currentPlayer(game());
  const mode = () => drawMode(game());
  const round = () => game().round;
  const done = () => complete(game());
  const ready = () => game().filters.generations.length > 0 && availableTypes(game()).length > 0;
  const candidates = createMemo(() => eligiblePokemon(game()));
  const result = () => byPokemonId.get(round().result ?? "");
  const step = (): Step | undefined => {
    if (done() || !ready() || result()) return;
    if (!round().generation) return "generation";
    if (!round().type) return "type";
    if (mode() === "normal" && candidates().length) return "result";
  };
  const wheelOptions = {
    generation: createMemo(() => generations.filter(({ id }) => game().filters.generations.includes(id))
      .map(({ id, name }) => ({ id: String(id), label: name, color: generationColors[id - 1] }))),
    type: createMemo(() => availableTypes(game()).map((type) =>
      ({ id: type, label: types[type].name, color: types[type].color }))),
    result: createMemo(() => {
      const colors = optionColors(candidates().length);
      return candidates().map((pokemon, index) => ({ id: pokemon.id, label: pokemon.name, color: colors[index] }));
    }),
  };

  function updateRound(next: Round) {
    update(resolveRound({ ...game(), round: next }));
  }

  async function run(automatic: boolean) {
    if (busy() || !step()) return;
    setBusy(true);
    setNotice("");
    try {
      do {
        const current = step();
        if (!current) break;
        const options = wheelOptions[current]();
        const index = randomIndex(options.length);
        const handle = handles[current];
        if (!handle) throw new Error("Roleta indisponível");
        if (!await handle.spin(index)) break;
        const winner = options[index].id;
        if (current === "generation") updateRound({ ...round(), generation: Number(winner) });
        else if (current === "type") updateRound({ ...round(), type: winner as PokemonType });
        else updateRound({ ...round(), result: winner });
      } while (automatic);
    } catch {
      setNotice("Não foi possível concluir o giro. Tente novamente.");
    } finally {
      setBusy(false);
    }
  }

  function changeTeams(players: Player[], size?: number) {
    setNotice("");
    update(updateTeams(game(), players, size));
  }

  function restart() {
    if (!confirm("Reiniciar a dinâmica? As equipes, o histórico e as configurações serão apagados.")) return;
    if (holdStorage && !localStorageChanged()) holdStorage = false;
    setNotice("");
    update(newGame());
  }

  const selected = {
    generation: () => generations.find(({ id }) => id === round().generation)?.name ?? "",
    type: () => round().type ? types[round().type!].name : "",
    result: () => result()?.name ?? "",
  };
  const empty = () => !!round().type && !candidates().length;
  const stageText = () => {
    if (!game().filters.generations.length) return "Selecione pelo menos uma geração nos filtros.";
    if (!availableTypes(game()).length) return mode() === "starter"
      ? "Selecione Planta, Fogo ou Água nos filtros para sortear um inicial."
      : game().filters.types.length
        ? "Todos os tipos habilitados já saíram para esta equipe. Ajuste os filtros para continuar."
        : "Selecione pelo menos um tipo nos filtros.";
    if (result()) return "Confirme o Pokémon para continuar.";
    if (empty()) return "Nenhum Pokémon elegível para esta combinação. Reinicie a rodada ou ajuste os filtros.";
    return `Gire a roleta de ${stepNames[step()!].toLowerCase()}.`;
  };

  return (
    <main class="pk-page">
      <header class="pk-header">
        <h1 tabindex="-1" ref={(el) => queueMicrotask(() => el.focus())}>Modo Pokémon</h1>
        <button class="secondary-button" disabled={busy()} onClick={props.close}>Voltar às roletas</button>
      </header>
      <Show when={storageError()}><p class="save-failure" role="alert">{storageError()}</p></Show>

      <Show when={!done()} fallback={<p class="pk-complete" role="status">Todas as equipes estão completas.</p>}>
        <section class="pk-panel pk-draw" aria-labelledby="pk-round-title">
          <div class="pk-section-heading">
            <div>
              <h2 id="pk-round-title">Vez de {player().name}</h2>
              <p class="pk-status" role="status">{busy() ? "Sorteio em andamento…" : stageText()}</p>
            </div>
            <div class="pk-actions">
              <div class="mode-switch pk-mode-switch" role="group" aria-label="Tipo de sorteio">
                <For each={[["starter", "Inicial"], ["normal", "Normal"]] as const}>{([value, label]) => (
                  <button classList={{ active: mode() === value }} aria-pressed={mode() === value} disabled={busy()}
                    onClick={() => { if (mode() !== value) updateRound(newRound(value)); }}>{label}</button>
                )}</For>
              </div>
              <button class="primary" disabled={busy() || !step()} onClick={() => void run(true)}>Sortear automaticamente</button>
            </div>
          </div>
          <Show when={notice()}><p class="pk-status" role="alert">{notice()}</p></Show>
          <div class="pk-wheels">
            <For each={["generation", "type", "result"] as const}>{(key) => (
              <Show when={key !== "result" || mode() === "normal"}>
                <PokemonWheel step={key} options={wheelOptions[key]()} active={step() === key}
                  busy={busy()} selected={selected[key]()}
                  disabledText={key === "result" && round().type ? `${candidates().length} elegíveis` : "Aguardando sorteio"}
                  register={(handle) => handles[key] = handle} spin={() => void run(false)} />
              </Show>
            )}</For>
          </div>
          <Show when={mode() === "normal" && candidates().length > 0}>
            <details class="pk-candidates">
              <summary>Pokémon elegíveis ({candidates().length})</summary>
              <ul><For each={candidates()}>{(p) => <li>{p.name}</li>}</For></ul>
            </details>
          </Show>
          <Show when={result()} keyed>{(pokemon) => (
            <div class="pk-result" aria-label="Pokémon sorteado">
              <PokemonCard pokemon={pokemon} />
              <button class="primary" disabled={busy()} onClick={() => update(
                confirmResult(game(), crypto.randomUUID(), new Date().toISOString()),
              )}>Adicionar à equipe</button>
            </div>
          )}</Show>
          <details class="pk-manual">
            <summary>Usar geração e tipo de outra roleta</summary>
            <fieldset disabled={busy()} class="pk-settings-row">
              <label>Geração
                <select onChange={(e) => updateRound({
                  ...newRound(round().mode), generation: Number(e.currentTarget.value) || null,
                })}>
                  <option value="" selected={round().generation === null}>Selecione a geração</option>
                  <For each={game().filters.generations}>{(id) => (
                    <option value={id} selected={round().generation === id}>{generations[id - 1].name}</option>
                  )}</For>
                </select>
              </label>
              <label>Tipo
                <select disabled={!round().generation} onChange={(e) => updateRound({
                  ...round(), type: (e.currentTarget.value || null) as PokemonType | null, result: null,
                })}>
                  <option value="" selected={round().type === null}>Selecione o tipo</option>
                  <For each={availableTypes(game())}>{(type) => (
                    <option value={type} selected={round().type === type}>{types[type].name}</option>
                  )}</For>
                </select>
              </label>
            </fieldset>
          </details>
          <Show when={round().generation}>
            <button class="secondary-button pk-reroll" disabled={busy()} onClick={() => updateRound(newRound(round().mode))}>
              {empty() ? "Reiniciar rodada" : "Descartar rodada"}
            </button>
          </Show>
        </section>
      </Show>

      <PokemonSettings filters={game().filters} busy={busy()} teamSize={game().teamSize}
        minimumTeamSize={Math.max(1, ...game().players.map(({ team }) => team.length))}
        setTeamSize={(size) => changeTeams(game().players, size)} setFilters={(filters) => {
          setNotice("");
          const previous = round();
          const next = resolveRound({ ...game(), filters });
          if (previous.generation !== next.round.generation || previous.type !== next.round.type ||
              (previous.result && previous.result !== next.round.result)) {
            setNotice("A etapa afetada pelo filtro foi reiniciada.");
          }
          update(next);
        }} />

      <PokemonTeams game={game()} busy={busy()} add={() => {
        const labels = new Set(game().players.map(({ name }) => name));
        let number = game().players.length + 1;
        while (labels.has(`Jogador ${number}`)) number++;
        update({ ...game(), players: [...game().players, { id: crypto.randomUUID(), name: `Jogador ${number}`, team: [] }] });
      }} rename={(id, name) => update({
        ...game(), players: game().players.map((p) => p.id === id ? { ...p, name } : p),
      })} remove={(id) => {
        const target = game().players.find((p) => p.id === id)!;
        if (target.team.length && !confirm(`Remover ${target.name} e sua equipe?`)) return;
        changeTeams(game().players.filter((p) => p.id !== id));
      }} removeMember={(playerId, drawId) => changeTeams(game().players.map((p) => p.id === playerId
        ? { ...p, team: p.team.filter((member) => member.drawId !== drawId) } : p))}
      resetTeam={(target: Player) => {
        if (confirm(`Limpar a equipe de ${target.name}?`)) {
          changeTeams(game().players.map((p) => p.id === target.id ? { ...p, team: [] } : p));
        }
      }} resetGame={restart} undo={() => update(undoResult(game()))} />
    </main>
  );
}
