import { batch, createMemo, createSignal, ErrorBoundary, For, lazy, onCleanup, onMount, Show, Suspense } from "solid-js";
import { Wheel, type WheelHandle, type WheelOption } from "../Wheel";
import { optionColors, randomIndex } from "../logic.mjs";
import { cacheLoadedFeatures } from "../offline-feature";
import { writeSnapshot } from "../persistence.mjs";
import { playWheelTones, prepareWheelSound } from "../sound";
import { allTypes, byPokemonId, defaultForm, generations, types, type Pokemon, type PokemonType } from "./catalog";
import {
  complete, currentPlayer, filterControls, MAX_TEAM_SIZE, newGame, newRound, STORAGE_KEY,
  type Filters, type Game, type Player,
} from "./rules";
import { createGameCommits } from "./game-commits";
import { downloadRecovery } from "./recovery-download";
import { PokemonTeams, PokemonHistory } from "./PokemonTeams";
import { ChallengeRoundInfo, PokemonChallenges } from "./PokemonChallenges";
import { PokemonCard } from "./PokemonCard";
import { PokemonDraft } from "./PokemonDraft";
import { PowerDialog, PowerSettings } from "./PokemonPowers";
import {
  acceptTrade, applyPower, authorizePower, cancelPower, canConfigurePowers, configurePowers,
  confirmPoweredTurn, drawGreatAlternative, powerUndoReason, proposeTrade, restorePoweredGame,
  selectPower, setTradeSelection, undoPoweredTurn,
} from "./power-rules";
import { PostInventory, PostTeamItems } from "./PostTeamItems";
import {
  advancePostTeam, cancelPostItem, commitReplacement, editPostItem, openPostItem, planReplacement,
  postTrade, replacementPool, resolveGreat, setPostPhase, validatePostTeam,
} from "./post-team";
import { defaultPowers, items, type Item, type PowerConfig } from "./power-state";
import { PRESET_KEY, challenges, challengeDefaults, readPresets, type ChallengeId, type ChallengePreset, type ChallengeSettings } from "./challenge-config";
import {
  abandonMirror, canDiscardTurn, manualRoundOptions, selectManualRound, commitDraftSpin, confirmDraftChoice, discardTurn, draftGroups, draftIdentity, draftSize, playableCombinations, recoverDraftCycle, trueDraftSize,
  recipient, recordWheelResult, resolveTurn, roundProtected, selectDraft,
  setChallengeTarget, startChallenge, turnOptions, updateChallengeTeams,
} from "./challenge-rules";
import { TypeTag } from "./PokemonCard";
import type { DexRequest } from "./PokemonDex";
import {
  APPEARANCE_KEY, captureDurations, pokemonSpinDuration, defaultAppearance, readAppearance, themes, wheelColors,
  wheelNames, wheelSteps, type Appearance, type ThemeId, type WheelStep,
} from "./appearance";
import { pokemonAudio } from "./audio";
import { createCapture, type CapturePhase } from "./capture";
import { ActionIcon } from "../Icons";
import { BallMark } from "../BallMark";
import { PokemonAppearance } from "./PokemonAppearance";
import { PokemonMenu } from "./PokemonMenu";
import { PokemonReveal } from "./PokemonReveal";
import { TrainerIdentity } from "./TrainerIdentity";
import { RegionalThemes } from "./RegionalThemes";
import { arenaRegionAccent } from "./regions";
import { editTrainer, readTrainers, renameTrainer, trainerFor, type TrainerProfile } from "./trainers";
import type { TrainerView } from "./TrainerWorkspace";
import "./pokemon.css";
import "./pokemon-trainers.css";
import "./pokemon-tokens.css";
import "./pokemon-station.css";

const generationColors = optionColors(generations.length);
const PokemonTeamAnalysis = lazy(() => import("./PokemonTeamAnalysis"));
const TrainerWorkspace = lazy(() => import("./TrainerWorkspace"));
const PokemonDex = lazy(() => import("./PokemonDex"));

function PokemonWheel(props: {
  step: WheelStep;
  options: WheelOption[];
  active: boolean;
  busy: boolean;
  spinning: boolean;
  stateText: string;
  empty: boolean;
  blocked: boolean;
  reduced: boolean;
  duration: number;
  concealed: boolean;
  theme: ThemeId;
  tick: () => void;
  selected: string;
  selectedId: string | null;
  disabledText: string;
  register: (handle: WheelHandle) => void;
  spin: () => void;
}) {
  const name = () => wheelNames[props.step];
  const appearance = createMemo(() => {
    const theme = themes[props.theme];
    if ("rim" in theme) return {
      rim: theme.rim, well: theme.well, pin: theme.pin,
      colors: wheelColors(props.theme, props.options.map((option) => option.color)),
    };
  });
  const state = () => {
    if (props.concealed) return "capture";
    if (props.spinning) return "spinning";
    if (props.selected) return "complete";
    if (props.empty) return "empty";
    if (props.blocked) return "blocked";
    return props.active ? "ready" : "waiting";
  };
  return (
    <section class="pk-wheel-card" data-theme={props.theme} data-state={state()} data-step={props.step}>
      <div class="pk-wheel-heading">
        <h3>{name()}</h3>
        <span class="pk-wheel-status">
          <Show when={state() === "complete"}><ActionIcon name="check" /></Show>
          {props.stateText}
        </span>
      </div>
      <Show when={props.selected || props.disabledText}>
        <span class="pk-wheel-result">{props.selected || props.disabledText}</span>
      </Show>
      <div class="pk-wheel-display" classList={{ "pk-wheel-concealed": props.concealed }}>
        <Wheel name={name()} options={props.options} duration={props.duration} largeLabels uprightLabels immersiveMotion selectedId={props.selectedId}
          reduced={props.reduced} still={props.reduced} mystery={false}
          hideLabels={props.step === "result" && props.options.length > 24}
          appearance={appearance()} center={props.theme === "classic" ? undefined : <BallMark theme={props.theme} />}
          tick={props.tick} disabled={props.busy || !props.active || !props.options.length}
          register={props.register} onSpin={props.spin} />
      </div>
      <button class="secondary-button" disabled={props.busy || !props.active || !props.options.length} onClick={props.spin}>
        <Show when={state() === "ready" || state() === "spinning"}><ActionIcon name="spin" /></Show>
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
  maximumTeamSize: number;
  setFilters: (filters: Filters) => void;
  setTeamSize: (size: number) => void;
}) {
  return (
    <section class="pk-settings">
      <h3>Filtros e configurações</h3>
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
            <input type="number" min={props.minimumTeamSize} max={props.maximumTeamSize} step="1"
              value={props.teamSize} onChange={(e) => {
                const size = e.currentTarget.valueAsNumber;
                if (Number.isInteger(size) && size >= props.minimumTeamSize && size <= props.maximumTeamSize) {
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
    </section>
  );
}

export default function PokemonMode(props: { close: () => void; globalSound: boolean }) {
  onMount(() => {
    cacheLoadedFeatures();
    queueMicrotask(() => {
      if (!disposed && game().round.draftProgress?.automatic && !operation()) void run(true);
    });
  });
  let saved: string | null = null;
  let initial = newGame();
  let initialError = "";
  let recoveredCycle = false;
  try {
    saved = localStorage.getItem(STORAGE_KEY);
    const restored = restorePoweredGame(saved);
    const recovered = restored.powers?.operation ? restored : recoverDraftCycle(restored);
    recoveredCycle = restored !== recovered;
    initial = validatePostTeam(recovered);
    if (initial.trainers !== undefined) initial.trainers = readTrainers(initial.trainers);
    const links = new Set(initial.trainers?.map(({ id }) => id));
    initial.players = initial.players.map((player) => {
      if (player.trainerId === undefined) return player;
      const { trainerId, ...unlinked } = player;
      return links.delete(trainerId) ? player : unlinked;
    });
  } catch {
    initialError = "Não foi possível ler o progresso do Modo Pokémon. Recarregue ou reinicie a dinâmica para criar um novo progresso.";
  }
  let holdStorage = Boolean(initialError);
  let savedPresets: string | null = null;
  let initialPresets: ChallengePreset[] = [];
  let presetError = "";
  try {
    savedPresets = localStorage.getItem(PRESET_KEY);
    initialPresets = readPresets(savedPresets);
  } catch {
    presetError = "Não foi possível ler os presets existentes. Seus dados salvos foram preservados.";
  }
  const [presets, setPresets] = createSignal(initialPresets);
  const [presetsError, setPresetsError] = createSignal(presetError);
  function updatePresets(next: ChallengePreset[]) {
    if (presetError) return false;
    try {
      savedPresets = writeSnapshot(localStorage, PRESET_KEY, savedPresets, JSON.stringify(next));
      setPresetsError("");
      setPresets(next);
      return true;
    } catch {
      setPresetsError("Não foi possível salvar os presets. Recarregue a página se outra aba os alterou.");
      return false;
    }
  }
  const [storageError, setStorageError] = createSignal(initialError);
  const [recovery, setRecovery] = createSignal(initialError ? saved : null);
  const [game, setGame] = createSignal(initial);
  const [busy, setBusy] = createSignal(false);
  const [spinning, setSpinning] = createSignal<WheelStep>();
  let menu!: HTMLDialogElement;
  const [menuOpen, setMenuOpen] = createSignal(false);
  let station!: HTMLElement;
  const [notice, setNotice] = createSignal(recoveredCycle ? "A combinação ficou indisponível. Retome o candidato pela etapa indicada." : "");
  const [manualPlayer, setManualPlayer] = createSignal<Player>({ id: "manual", name: "Equipe manual", team: [] });
  const [manualOpen, setManualOpen] = createSignal(false);
  let manualDialog!: HTMLDialogElement;
  let manualOpener: HTMLButtonElement | undefined;
  let manualAdd!: HTMLButtonElement;
  let manualHeading!: HTMLHeadingElement;
  function openManualTeam(opener: HTMLButtonElement) {
    manualOpener = opener;
    setManualOpen(true);
    manualDialog.showModal();
    manualDialog.scrollTop = 0;
  }
  function closeManualTeam() {
    setManualOpen(false);
    manualOpener?.focus({ preventScroll: true });
    manualOpener = undefined;
  }
  function chooseManualPokemon(pokemon: Pokemon) {
    setManualPlayer((player) => player.team.length >= MAX_TEAM_SIZE ? player : {
      ...player, team: [...player.team, { drawId: crypto.randomUUID(), pokemonId: pokemon.id }],
    });
    dexDialog.close();
  }
  const [analysisId, setAnalysisId] = createSignal<string>();
  const analyzedPlayer = createMemo(() => game().players.find(({ id }) => id === analysisId()));
  let analysisDialog!: HTMLDialogElement;
  let analysisOpener: HTMLButtonElement | undefined;
  function openAnalysis(player: Player, opener: HTMLButtonElement) {
    analysisOpener = opener;
    setAnalysisId(player.id);
    analysisDialog.showModal();
    analysisDialog.scrollTop = 0;
  }
  function closeAnalysis() {
    setAnalysisId(undefined);
    analysisOpener?.focus({ preventScroll: true });
    analysisOpener = undefined;
  }
  const [trainerView, setTrainerView] = createSignal<TrainerView>();
  let trainerDialog!: HTMLDialogElement;
  let trainerOpener: HTMLButtonElement | undefined;
  function openTrainer(view: TrainerView, opener: HTMLButtonElement) {
    if (view.kind === "edit" && locked()) return;
    trainerOpener = opener;
    setTrainerView(view);
    trainerDialog.showModal();
    trainerDialog.scrollTop = 0;
  }
  function closeTrainer() {
    const view = trainerView();
    setTrainerView(undefined);
    const opener = trainerOpener?.isConnected ? trainerOpener :
      view?.kind === "edit" ? document.getElementById(`trainer-edit-${view.player.id}`) : undefined;
    opener?.focus({ preventScroll: true });
    trainerOpener = undefined;
  }
  function saveTrainer(id: string, profile: TrainerProfile) {
    const current = game();
    if (locked()) return false;
    return update(editTrainer(current, id, profile, crypto.randomUUID()));
  }
  const [dexRequest, setDexRequest] = createSignal<DexRequest>();
  let dexDialog!: HTMLDialogElement;
  let dexOpener: HTMLButtonElement | undefined;
  function openDex(request: DexRequest, opener: HTMLButtonElement) {
    if (dexDialog.open) return;
    dexOpener = opener;
    setDexRequest(request);
    dexDialog.showModal();
    dexDialog.scrollTop = 0;
  }
  function closeDex() {
    setDexRequest(undefined);
    const opener = dexOpener;
    dexOpener = undefined;
    (opener === manualAdd && manualAdd.disabled ? manualHeading : opener)?.focus({ preventScroll: true });
  }
  const openDexEntry = (pokemon: Pokemon, opener: HTMLButtonElement) => openDex({ pokemon }, opener);
  const handles: Partial<Record<WheelStep, WheelHandle>> = {};
  const [appearance, setAppearance] = createSignal(defaultAppearance());
  const [appearanceError, setAppearanceError] = createSignal(false);
  try { setAppearance(readAppearance(localStorage.getItem(APPEARANCE_KEY))); }
  catch { setAppearanceError(true); }
  const regionalTheme = () => appearance().region ?? "volta";
  const motion = matchMedia("(prefers-reduced-motion: reduce)");
  const [reduced, setReduced] = createSignal(motion.matches);
  const [phase, setPhase] = createSignal<CapturePhase>(initial.round.result ? "revealed" : "idle");
  const capturing = () => phase() === "capturing";
  const operation = () => game().powers?.operation;
  const animationBusy = () => busy() || capturing();
  const locked = () => animationBusy() || !!operation();
  const [powerFeedback, setPowerFeedback] = createSignal("");
  function finishPowerStep(action: "authorize" | "cancel" | "draw" | "apply" | "propose" | "accept") {
    const active = operation();
    if (!active || animationBusy()) return;
    const date = new Date().toISOString();
    const before = game();
    const next = action === "authorize" ? authorizePower(before, active.id)
      : action === "cancel" ? cancelPower(before, active.id)
        : action === "draw" ? drawGreatAlternative(before, active.id)
          : action === "propose" ? proposeTrade(before, active.id)
            : action === "accept" ? acceptTrade(before, active.id, date)
              : applyPower(before, active.id, date);
    if (next === before) return;
    const consumed = next.powers!.uses.length > before.powers!.uses.length;
    if (consumed) audio.unlock();
    update(next, consumed);
    if (consumed && game() === next) {
      if (before.round.result === next.round.result || !next.round.result) audio.play("confirm");
      setPowerFeedback(`${items[active.item].name} · 1 uso consumido.`);
    }
  }

  function closePower() {
    (menu.open ? menu.querySelector<HTMLElement>(".pk-menu-back") : document.getElementById("pk-round-title"))?.focus({ preventScroll: true });
  }
  const audio = pokemonAudio({
    settings: () => ({ sound: appearance().sound && props.globalSound, volume: appearance().volume }),
    prepare: prepareWheelSound, emit: playWheelTones,
  });
  let revealAnchor: HTMLDivElement | undefined;
  const capture = createCapture({
    change: (next) => {
      const restoreFocus = next === "revealed" && revealAnchor?.contains(document.activeElement);
      setPhase(next);
      if (restoreFocus) queueMicrotask(() => revealAnchor?.querySelector<HTMLButtonElement>("[data-confirm]")?.focus());
    },
    cue: audio.play, stopSound: audio.stop, restored: !!initial.round.result,
  });
  const changeMotion = (event: MediaQueryListEvent) => {
    setReduced(event.matches);
    if (event.matches) capture.skip();
  };
  motion.addEventListener("change", changeMotion);
  let disposed = false;
  let pendingSpin: { previous: Game; index: number; next: Game } | undefined;
  const reportConflict = () => setStorageError("Outra aba alterou esta dinâmica. Recarregue para acessar o progresso salvo.");
  const notifyStorageChange = (event: StorageEvent) => {
    if ((event.key === STORAGE_KEY || event.key === null) && localStorageChanged()) reportConflict();
  };
  window.addEventListener("storage", notifyStorageChange);
  let transitionTimer: ReturnType<typeof setTimeout> | undefined;
  let endTransition: (() => void) | undefined;
  onCleanup(() => {
    disposed = true;
    motion.removeEventListener("change", changeMotion);
    window.removeEventListener("storage", notifyStorageChange);
    clearTimeout(transitionTimer);
    endTransition?.();
    capture.reset();
  });

  function persist(next: Game) {
    if (holdStorage) {
      setStorageError(initialError);
      return false;
    }
    try {
      saved = writeSnapshot(localStorage, STORAGE_KEY, saved, JSON.stringify(next));
      setStorageError("");
      return true;
    } catch {
      setStorageError(localStorageChanged()
        ? "Outra aba alterou esta dinâmica. Recarregue para acessar o progresso salvo."
        : "O navegador não conseguiu salvar. A rodada anterior foi mantida. Libere espaço ou tente novamente.");
      return false;
    }
  }

  const commits = createGameCommits(persist, present);
  function update(next: Game, animate = false) {
    return !busy() && next !== game() && commits.commit(advancePostTeam(next), animate);
  }

  function present(next: Game, animate: boolean) {
    pendingSpin = undefined;
    const previous = game();
    const resultChanged = previous.round.result !== next.round.result || previous.currentId !== next.currentId;
    const newResult = !!next.round.result && resultChanged;
    batch(() => {
      if (previous.round.result && resultChanged) capture.reset();
      setGame(next);
      if (previous.postTeam?.phase !== next.postTeam?.phase && next.postTeam) {
        queueMicrotask(() => document.getElementById("pk-post-title")?.focus({ preventScroll: true }));
      }
      if (newResult) capture.start(next.round.result, animate ? appearance().capture : "off", reduced());
    });
    if (newResult && animate) queueMicrotask(() => {
      const anchor = revealAnchor;
      if (!disposed && !dexDialog.open && !analysisDialog.open && !trainerDialog.open && !menu.open && result()?.id === next.round.result && anchor &&
          anchor.getBoundingClientRect().bottom > window.innerHeight) {
        anchor.scrollIntoView({ block: "nearest" });
      }
    });
  }

  function updateAppearance(next: Appearance) {
    if (appearance().sound !== next.sound || appearance().volume !== next.volume) audio.stop();
    setAppearance(next);
    try {
      localStorage.setItem(APPEARANCE_KEY, JSON.stringify(next));
      setAppearanceError(false);
    } catch {
      setAppearanceError(true);
    }
  }

  function localStorageChanged() {
    try { return localStorage.getItem(STORAGE_KEY) !== saved; }
    catch { return false; }
  }

  const actor = () => currentPlayer(game());
  const player = () => recipient(game());
  const view = createMemo(() => turnOptions(game()));
  const mode = () => view().mode;
  const round = () => game().round;
  const done = () => complete(game());
  const candidates = () => view().candidates;
  const drawGroups = createMemo(() => draftSize(game()) ? draftGroups(candidates(), (pokemon) => draftIdentity(game(), pokemon)) : undefined);
  const result = () => byPokemonId.get(round().result ?? "");
  const draft = () => round().draft;
  const pendingChoice = () => !!draft() && !result();
  const progress = () => round().draftProgress?.candidates ?? [];
  const draftTarget = () => round().draftProgress || !draft() ? trueDraftSize(game()) : draftSize(game());
  const challenge = () => game().challenge;
  const protectedRound = () => roundProtected(game());
  const canDiscard = () => !operation() && canDiscardTurn(game());
  const shared = () => challenge()?.mirror;
  const editLocked = () => !!game().postTeam || locked() || !!round().powers || protectedRound() || !!shared() || !!draft() || !!round().draftProgress || (!!challenge() && !!result());
  const rosterLocked = () => editLocked() || !!challenge()?.settings.monotype || !!challenge()?.settings.regional;
  const teamLimit = () => challenge()?.settings.rainbow === "all" && challenge()?.settings.monotype ? 1
    : challenge() && challenge()?.settings.rainbow !== "off" ? 18 : MAX_TEAM_SIZE;
  const targetLocked = () => locked() || progress().length > 0 || !!round().type || (!!round().generation && !view().fixedGeneration);
  const possibleStarter = createMemo(() => !challenge() || playableCombinations(game(), "starter").length > 0);
  const step = (): WheelStep | undefined => {
    if (done() || !player() || !view().types.length || !view().generations.length || result() || draft()) return;
    if (!round().generation) return "generation";
    if (!round().type) return "type";
    if (mode() === "normal" && candidates().length) return "result";
  };
  const wheelOptions = {
    generation: createMemo(() => generations.filter(({ id }) => view().generations.includes(id) || view().fixedGeneration === id)
      .map(({ id, name }) => ({ id: String(id), label: name, color: generationColors[id - 1] }))),
    type: createMemo(() => (view().fixedType ? [view().fixedType!] : view().types).map((type) =>
      ({ id: type, label: types[type].name, color: types[type].color }))),
    result: createMemo(() => {
      const groups = drawGroups();
      if (groups) {
        const colors = optionColors(groups.size);
        return [...groups].map(([id, forms], index) => ({
          id, label: id === forms[0].id ? forms[0].name : defaultForm.get(forms[0].dex)?.name ?? forms[0].name, color: colors[index],
        }));
      }
      const colors = optionColors(candidates().length);
      return candidates().map((pokemon, index) => ({ id: pokemon.id, label: pokemon.name, color: colors[index] }));
    }),
  };

  const manual = () => manualRoundOptions(game());
  function chooseManual(step: "generation" | "type", value: string) {
    if (locked()) return;
    if (step === "type") audio.unlock();
    update(selectManualRound(game(), step, step === "generation" ? Number(value) || null : value || null), step === "type");
  }

  function waitForTransition() {
    return new Promise<void>((resolve) => {
      endTransition = resolve;
      transitionTimer = setTimeout(() => {
        endTransition = undefined;
        resolve();
      }, 230);
    });
  }

  function determineSpin(current: WheelStep, options: WheelOption[], automatic: boolean) {
    const previous = game();
    const index = randomIndex(options.length);
    const winner = options[index].id;
    const forms = current === "result" ? drawGroups()?.get(winner) : undefined;
    const nextRound = current === "generation" ? { ...previous.round, generation: Number(winner) }
      : current === "type" ? { ...previous.round, type: winner as PokemonType }
        : { ...previous.round, result: forms ? forms[forms.length > 1 ? randomIndex(forms.length) : 0].id : winner };
    const next = trueDraftSize(previous) ? commitDraftSpin(previous, nextRound, automatic)
      : recordWheelResult(previous, nextRound);
    return { previous, index, next };
  }

  async function run(automatic: boolean) {
    if (locked() || !step()) return;
    const opener = document.activeElement;
    const restore = opener instanceof HTMLElement && station.contains(opener);
    audio.unlock();
    setBusy(true);
    setNotice("");
    try {
      do {
        const current = step();
        if (!current) break;
        const options = wheelOptions[current]();
        if (!options.length) break;
        const handle = handles[current];
        if (!handle) throw new Error("Roleta indisponível");
        if (pendingSpin?.previous !== game()) pendingSpin = determineSpin(current, options, automatic);
        const { index, next: determined } = pendingSpin;
        if (determined === game()) {
          pendingSpin = undefined;
          const recovered = recoverDraftCycle(game());
          if (recovered !== game()) commits.commit(recovered);
          setNotice("A combinação ficou indisponível. Retome o candidato pela etapa indicada.");
          break;
        }
        const draftProgress = determined.round.draftProgress;
        const next = draftProgress && !determined.round.draft && draftProgress.automatic !== automatic
          ? { ...determined, round: { ...determined.round, draftProgress: { ...draftProgress, automatic } } }
          : determined;
        const show = commits.stage(next);
        if (!show) break;
        let completed = false;
        try {
          setSpinning(current);
          audio.play("start");
          completed = await handle.spin(index);
          if (completed && !disposed && next.round.result) audio.play("stop");
        } finally {
          if (!disposed) {
            setSpinning(undefined);
            show(completed);
          }
        }
        if (disposed || !completed) break;
        if (localStorageChanged()) {
          reportConflict();
          break;
        }
        if (step()) {
          audio.play("step");
          if (automatic && !reduced()) await waitForTransition();
        } else if (!next.round.result) audio.play("stop");
      } while (automatic && !disposed);
    } catch {
      setNotice("Não foi possível concluir o giro. Tente novamente.");
    } finally {
      if (!disposed) {
        setBusy(false);
        if (restore && !document.querySelector("dialog[open]") && (document.activeElement === opener || document.activeElement === document.body)) {
          const next = step();
          const selector = capturing() ? "[data-skip-capture]" : result() ? "[data-confirm]" :
            pendingChoice() ? "#pk-draft-title" : next ? `[data-step="${next}"] > button` : "#pk-round-title";
          station.querySelector<HTMLElement>(selector)?.focus({ preventScroll: true });
        }
      }
    }
  }

  function changeTeams(players: Player[], size?: number) {
    if (game().postTeam) return;
    setNotice("");
    update(updateChallengeTeams(game(), players, size));
  }

  function launch(id: ChallengeId, settings: ChallengeSettings, powers = game().powers?.config ?? defaultPowers()) {
    if (locked() || holdStorage) return false;
    const previous = game();
    if ((previous.history.length || previous.powers?.uses.length || previous.round.generation || previous.round.result || previous.round.draftProgress?.candidates.length ||
        previous.players.some(({ team }) => team.length)) &&
        !confirm("Iniciar outra dinâmica? As equipes, a rodada e o histórico atuais serão apagados, e os inventários voltarão às quantidades iniciais. Jogadores, filtros e presets serão mantidos.")) return false;
    const started = startChallenge(previous, id, settings);
    if (started === previous) return false;
    const { powers: _oldInventory, postTeam: _oldPostTeam, ...fresh } = started;
    const next = { ...fresh, powers: { config: powers, uses: [] } };
    setNotice("");
    setPowerFeedback("");
    update(next, true);
    return game() === next;
  }

  function applyPowerSettings(config: PowerConfig) {
    if (locked() || holdStorage) return;
    const active = challenge();
    if (canConfigurePowers(game())) {
      update(configurePowers(game(), config));
      return;
    }
    launch(active?.id ?? "classic", active?.settings ?? challengeDefaults("classic"), config);
  }

  function restart() {
    if (locked()) return;
    const active = challenge();
    if (active || game().powers?.config.enabled) {
      launch(active?.id ?? "classic", active?.settings ?? challengeDefaults("classic"));
      return;
    }
    if (!confirm(holdStorage
      ? "Substituir os dados que não puderam ser lidos por uma nova dinâmica? Baixe o progresso original antes de confirmar se quiser preservá-lo."
      : "Reiniciar a dinâmica? As equipes, as confirmações e as configurações atuais serão apagadas. Perfis e Equipes anteriores serão mantidos.")) return;
    const wasHeld = holdStorage;
    if (wasHeld && !localStorageChanged()) holdStorage = false;
    const fresh = newGame();
    const { trainers, players } = game();
    if (update({ ...fresh, trainers, currentId: players[0].id,
      players: players.map((player) => ({ ...player, team: [] })) })) {
      setNotice("");
      setRecovery(null);
      capture.reset();
    } else holdStorage = wasHeld;
  }

  function addToTeam() {
    const current = player();
    if (locked() || !result() || !current) return;
    const next = advancePostTeam(confirmPoweredTurn(game(), crypto.randomUUID(), new Date().toISOString()));
    if (next === game()) return;
    audio.unlock();
    update(next);
    if (game() === next) {
      audio.play(current.team.length + 1 === next.teamSize ? "team" : "confirm");
      setPowerFeedback("");
    }
  }

  function discard(mode = round().mode) {
    if (!busy() && !operation()) {
      update(discardTurn(game(), mode));
      setPowerFeedback("");
    }
  }

  function confirmDraft() {
    if (locked()) return;
    audio.unlock();
    update(confirmDraftChoice(game()), true);
  }

  function changeFilters(filters: Filters) {
    if (editLocked()) return;
    const state = challenge();
    if (state && (Object.values(state.generations).some((id) => !filters.generations.includes(id)) ||
        Object.values(state.types).some((type) => !filters.types.includes(type)))) {
      setNotice("O filtro precisa manter as gerações e os tipos fixados pelo desafio.");
      return;
    }
    setNotice("");
    const previous = round();
    const base = { ...game(), filters };
    const next = resolveTurn(state ? { ...base, round: newRound(previous.mode) } : base);
    if (previous.generation !== next.round.generation || previous.type !== next.round.type ||
        (previous.result && previous.result !== next.round.result)) {
      setNotice("A etapa afetada pelo filtro foi reiniciada.");
    }
    update(next);
  }

  const selected = {
    generation: () => generations.find(({ id }) => id === round().generation)?.name ?? "",
    type: () => { const value = round().type ?? view().fixedType; return value ? types[value].name : ""; },
    result: () => capturing() ? "" : result()?.name ?? "",
  };
  const selectedId = {
    generation: () => round().generation === null ? null : String(round().generation),
    type: () => round().type ?? view().fixedType ?? null,
    result: () => {
      const firstDraft = draft()?.[0];
      return firstDraft ? draftIdentity(game(), byPokemonId.get(firstDraft)!) : round().result;
    },
  };
  const empty = () => !!round().type && !candidates().length;
  const stageText = () => {
    if (capturing()) return "Captura em andamento…";
    if (result()) return "Confirme o Pokémon para continuar.";
    if (pendingChoice()) return "Escolha um candidato do Draft.";
    if (!player()) return "Escolha um destinatário para iniciar a rodada.";
    if (!game().filters.generations.length) return "Selecione pelo menos uma geração nos filtros.";
    if (challenge() && (!view().generations.length || !view().types.length || empty())) {
      return shared() ? "Esta combinação compartilhada ficou sem candidatos. Encerre a rodada para sortear outra."
        : "Nenhum Pokémon elegível para esta rodada. Revise os filtros, o modo Inicial/Normal ou as restrições da equipe.";
    }
    if (challenge()?.settings.category !== "any" && challenge() && !round().generation) {
      return "Este desafio começa no modo Normal. Gire a roleta de geração.";
    }
    if (!view().types.length) return mode() === "starter"
      ? "Selecione Planta, Fogo ou Água nos filtros para sortear um inicial."
      : game().filters.types.length
        ? "Todos os tipos habilitados já saíram para esta equipe. Ajuste os filtros para continuar."
        : "Selecione pelo menos um tipo nos filtros.";
    if (empty()) return "Nenhum Pokémon elegível para esta combinação. Reinicie a rodada ou ajuste os filtros.";
    if (challenge() && mode() === "starter" && round().type) return "A combinação está definida. Revele o inicial desta equipe.";
    if (step() === "result" && draftSize(game())) return `${drawGroups()?.size} opções nesta combinação. Gire para sortear um Pokémon.`;
    const next = step();
    return next ? `Gire a roleta de ${wheelNames[next].toLowerCase()}.` : "Aguardando a próxima etapa.";
  };

  const postOperation = () => game().postTeam?.operation;
  const postPool = createMemo(() => {
    const op = postOperation();
    return op && op.item !== "cable" && !op.result ? replacementPool(game(), op.owner, op.slot) : [];
  });
  const [itemWheels, setItemWheels] = createSignal<{ step: WheelStep; options: WheelOption[]; winner: string }[]>([]);
  const [itemCaptureDuration, setItemCaptureDuration] = createSignal(0);
  const [postMessage, setPostMessage] = createSignal("");
  const itemHandles: Partial<Record<WheelStep, WheelHandle>> = {};

  async function drawPostItem(selection: string) {
    const op = postOperation();
    if (!op || locked()) return;
    const plan = planReplacement(postPool(), op.item, selection, randomIndex);
    if (!plan) return;
    const before = game();
    const next = commitReplacement(before, op.id, plan.result);
    if (before === next) return;
    const show = commits.stage(next);
    if (!show) return;
    const { result, matching } = plan;
    const pairs = matching.filter(({ generation }) => generation === result.generation);
    const options = (entries: [string, string][]) => {
      const colors = optionColors(entries.length);
      return entries.map(([id, label], index) => ({ id, label, color: colors[index] }));
    };
    const wheels: ReturnType<typeof itemWheels> = [];
    if (op.item !== "master") {
      if (op.item !== "map") wheels.push({ step: "generation", winner: String(result.generation),
        options: options([...new Set(matching.map(({ generation }) => generation))]
          .map((generation) => [String(generation), generations[generation - 1].name])) });
      if (op.item !== "flute") wheels.push({ step: "type", winner: result.type,
        options: options(pairs.map(({ type }) => [type, types[type].name])) });
      wheels.push({ step: "result", winner: result.id,
        options: options(pairs.find(({ type }) => type === result.type)!.pokemon.map(({ id, name }) => [id, name])) });
    }
    setBusy(true);
    try {
      audio.unlock();
      setItemWheels(wheels);
      if (wheels.length) await Promise.resolve();
      for (const wheel of wheels) {
        if (disposed) return;
        setSpinning(wheel.step);
        audio.play("start");
        if (!await itemHandles[wheel.step]?.spin(wheel.options.findIndex(({ id }) => id === wheel.winner))) break;
        audio.play("step");
      }
      if (disposed) return;
      audio.play("stop");
      const speed = appearance().capture;
      setItemCaptureDuration(captureDurations[speed]);
      capture.reset();
      capture.start(result.id, speed, reduced());
    } finally {
      if (!disposed) {
        setItemWheels([]);
        setSpinning(undefined);
        show(false);
        setBusy(false);
        setPostMessage(op.item === "great" ? "" : `Substituição confirmada. ${byPokemonId.get(result.id)?.name} entrou na equipe.`);
      }
    }
  }

  function applyPostTrade(accept: boolean) {
    const op = postOperation();
    if (!op || locked()) return;
    const next = postTrade(game(), op.id, accept);
    if (next === game()) setPostMessage("A troca viola as regras de uma das equipes. Escolha outra combinação.");
    else if (update(next)) setPostMessage(accept ? "Troca realizada." : "");
  }

  const stationStep = () => spinning() ?? step() ??
    (mode() === "normal" && round().type ? "result" : round().generation ? "type" : "generation");
  const wheelStatus = (key: WheelStep) => {
    if (spinning() === key) return "Girando…";
    if (selected[key]()) return "Definido";
    if (key === "result" && empty()) return "Sem candidatos";
    if (step() === key) return "Pronta";
    if (!step()) return "Indisponível nesta rodada";
    return "Aguardando etapa anterior";
  };

  return (
    <main class="pk-page" data-region={regionalTheme()} style={{
      "--pk-region-accent": arenaRegionAccent[regionalTheme()],
    }}>
      <header class="pk-header">
        <h1 tabindex="-1" ref={(el) => queueMicrotask(() => el.focus())}><BallMark theme="poke" /> Modo Pokémon</h1>
        <div class="pk-header-actions">
          <button class="pk-header-action pk-header-dex" aria-haspopup="dialog" aria-controls="pk-dex-dialog"
            onClick={(event) => openDex({}, event.currentTarget)}><ActionIcon name="dex" />Pokédex</button>
          <button class="pk-header-action pk-header-menu" aria-haspopup="dialog" aria-controls="pk-menu-dialog"
            aria-expanded={menuOpen()} onClick={() => { menu.showModal(); setMenuOpen(true); }}>
            <ActionIcon name={menuOpen() ? "close" : "menu"} />Menu Pokémon
          </button>
          <button class="pk-header-action pk-header-return" aria-label="Voltar às roletas" disabled={busy()} onClick={props.close}>
            <ActionIcon name="back" /><span class="pk-return-full">Voltar às roletas</span><span class="pk-return-short">Roletas</span>
          </button>
        </div>
      </header>
      <Show when={storageError()}>
        <div class="save-failure" role="alert">
          <p>{storageError()}</p>
          <Show when={recovery()}>{(raw) =>
            <button class="secondary-button" onClick={() => downloadRecovery("volta-pokemon-recuperacao.json", raw())}>Baixar progresso original</button>}
          </Show>
        </div>
      </Show>

      <Show when={!done() || !!operation()}>
        <section ref={station} class="pk-draw" aria-labelledby="pk-round-title" data-review={!!result() || pendingChoice()}>
          <div class="pk-section-heading pk-round-heading">
            <div>
              <h2 id="pk-round-title" tabindex="-1">Vez de <TrainerIdentity name={actor().name} profile={trainerFor(game(), actor())} /></h2>
              <div class="pk-round-meta"><strong>{challenges[challenge()?.id ?? "classic"].name}</strong>
                <Show when={player()}>{(target) => <span>{target().team.length}/{game().teamSize} na equipe</span>}</Show>
                <Show when={trueDraftSize(game())}><span class="pk-round-rule">Três sorteios de candidatos</span></Show>
              </div>
              <p class="pk-status" role="status">{busy() ? "Sorteio em andamento…" : stageText()}</p>
            </div>
            <div class="pk-actions">
              <div class="mode-switch pk-mode-switch" role="group" aria-label="Tipo de sorteio">
                <For each={[["starter", "Inicial"], ["normal", "Normal"]] as const}>{([value, label]) => (
                  <button classList={{ active: mode() === value }} aria-pressed={mode() === value} disabled={busy() || !!draft() || progress().length > 0 || !canDiscard() || (value === "starter" && !possibleStarter())}
                    onClick={() => { if (mode() !== value) discard(value); }}>{label}</button>
                )}</For>
              </div>
              <a class="text-button pk-jump-teams" href="#pk-teams-title" onClick={(event) => {
                event.preventDefault();
                document.getElementById("pk-teams-title")?.focus();
              }}>Ver equipes</a>
              <button class="primary" hidden={!!result() || pendingChoice() || (mode() === "starter" && !!round().type)} disabled={locked() || !step()} onClick={() => void run(true)}><ActionIcon name="spin" />Sortear automaticamente</button>
              <Show when={challenge() && mode() === "starter" && round().type && candidates().length && !result()}>
                <button class="primary" disabled={locked()} onClick={() => {
                  audio.unlock();
                  update(resolveTurn(game()), true);
                }}>Revelar inicial</button>
              </Show>
            </div>
          </div>
          <Show when={challenge()}>
            <ChallengeRoundInfo game={game()} view={view()} targetLocked={targetLocked()}
              setTarget={(id) => update(setChallengeTarget(game(), id), true)} />
          </Show>
          <Show when={shared() && !view().types.length && !result()}>
            <button class="secondary-button" disabled={busy()} onClick={() => {
              if (confirm("Encerrar a rodada compartilhada mantendo os Pokémon já confirmados?")) update(abandonMirror(game()));
            }}>Encerrar rodada compartilhada</button>
          </Show>
          <Show when={notice()}><p class="pk-status" role="alert">{notice()}</p></Show>
          <Show when={powerFeedback()}><p class="pk-power-feedback" role="status">{powerFeedback()}</p></Show>
          <Show when={round().powers?.veto}>{(id) => <p class="pk-status">Repel · {byPokemonId.get(id())?.name} vetado nesta rodada.</p>}</Show>
          <Show when={trueDraftSize(game()) && !pendingChoice() && !result()}>
            <div class="pk-draft-progress">
              <p role="status">Candidato {progress().length + 1} de {draftTarget()}</p>
              <Show when={progress().length}>
                <ul aria-label="Candidatos obtidos">
                  <For each={progress()}>{(candidate) => <li><PokemonCard pokemon={byPokemonId.get(candidate.id)!} showBST /></li>}</For>
                </ul>
              </Show>
            </div>
          </Show>
          <ol class="pk-sequence" aria-label="Etapas do sorteio">
            <For each={wheelSteps}>{(key, index) => (
              <li aria-current={!result() && !pendingChoice() && stationStep() === key ? "step" : undefined}>
                <span class="pk-step-number" aria-hidden="true">{index() + 1}</span>
                <span><strong>{wheelNames[key]}</strong>
                  <small>{selected[key]() || (key === "result" && pendingChoice() ? "Draft" : key === "result" && capturing() ? "Captura" : "Pendente")}</small></span>
              </li>
            )}</For>
          </ol>
          <div class="pk-wheels" data-active-step={stationStep()} hidden={!!result() || pendingChoice()}
            data-count={mode() === "normal" ? 3 : 2}>
            <For each={wheelSteps}>{(key) => (
              <Show when={key !== "result" || mode() === "normal"}>
                <PokemonWheel step={key} options={wheelOptions[key]()} active={step() === key}
                  busy={locked()} spinning={spinning() === key} stateText={wheelStatus(key)}
                  empty={key === "result" && empty()} blocked={!step()} selected={selected[key]()} selectedId={selectedId[key]()}
                  reduced={reduced()} duration={pokemonSpinDuration(appearance().spinSpeed, reduced())} theme={appearance().wheels[key]}
                  concealed={key === "result" && capturing()} tick={() => audio.play("tick")}
                  disabledText={key === "result" && round().type
                    ? `${drawGroups()?.size ?? candidates().length} elegíveis` : ""}
                  register={(handle) => handles[key] = handle} spin={() => void run(false)} />
              </Show>
            )}</For>
          </div>
          <Show when={!result() && !pendingChoice() && mode() === "normal" && candidates().length > 0}>
            <details class="pk-candidates">
              <summary>Pokémon elegíveis ({candidates().length})</summary>
              <button class="secondary-button" aria-haspopup="dialog"
                onClick={(event) => openDex({ candidates: candidates() }, event.currentTarget)}>Ver candidatos na Pokédex</button>
              <ul><For each={candidates()}>{(p) => <li>{p.name}</li>}</For></ul>
            </details>
          </Show>
          <Show when={pendingChoice() && draft()}>
            <PokemonDraft ids={draft()!} choice={round().choice} size={draftTarget()}
              player={player()?.name ?? ""} trainer={trainerFor(game(), player())} choose={(id) => update(selectDraft(game(), id))}
              confirm={confirmDraft} cancel={canDiscard() ? () => {
                if (confirm("Cancelar o Draft e descartar estes candidatos?")) discard();
              } : undefined} openDex={openDexEntry} />
          </Show>
          <Show when={result()} keyed>{(pokemon) => (
            <div ref={revealAnchor}>
              <PokemonReveal pokemon={pokemon} player={player()?.name ?? ""} trainer={trainerFor(game(), player())} position={(player()?.team.length ?? 0) + 1}
                teamSize={game().teamSize} capturing={capturing()} duration={captureDurations[appearance().capture]}
                theme={appearance().wheels.result} skip={capture.skip} confirm={addToTeam}
                openDex={(opener) => openDexEntry(pokemon, opener)}
                discard={canDiscard() ? () => discard() : undefined} />
            </div>
          )}</Show>
          <details class="pk-manual">
            <summary>Usar geração e tipo de outra roleta</summary>
            <Show when={trueDraftSize(game()) && !draft()}><p>As escolhas externas valem apenas para o candidato {progress().length + 1}.</p></Show>
            <fieldset disabled={locked() || !!draft()} class="pk-settings-row">
              <label>Geração
                <select disabled={!manual().generation} onChange={(e) => chooseManual("generation", e.currentTarget.value)}>
                  <option value="" selected={round().generation === null}>Selecione a geração</option>
                  <For each={view().fixedGeneration ? [view().fixedGeneration!] : view().generations}>{(id) => (
                    <option value={id} selected={round().generation === id}>{generations[id - 1].name}</option>
                  )}</For>
                </select>
              </label>
              <label>Tipo
                <select disabled={!manual().type} onChange={(e) => chooseManual("type", e.currentTarget.value)}>
                  <option value="" selected={round().type === null}>Selecione o tipo</option>
                  <For each={view().fixedType ? [view().fixedType!] : view().types}>{(type) => (
                    <option value={type} selected={round().type === type}>{types[type].name}</option>
                  )}</For>
                </select>
              </label>
            </fieldset>
          </details>
          <Show when={canDiscard() && !draft() && (round().generation || progress().length) && (!result() || capturing())}>
            <button class="secondary-button pk-reroll" disabled={busy()} onClick={() => { if (!progress().length || confirm("Descartar a rodada e os candidatos já sorteados?")) discard(); }}>
              {empty() ? "Reiniciar rodada" : "Descartar rodada"}
            </button>
          </Show>
        </section>
      </Show>

      <Show when={game().postTeam}>
        <PostTeamItems game={game()} pool={postPool()} busy={locked()}
          changePhase={(phase) => { if (!locked() && update(setPostPhase(game(), phase))) setPostMessage(""); }}
          open={(owner, item) => {
            if (!locked() && update(openPostItem(game(), owner, item, crypto.randomUUID()))) setPostMessage("");
          }}
          edit={(key, value) => {
            const op = postOperation();
            if (op && !locked() && update(editPostItem(game(), op.id, key, value))) setPostMessage("");
          }}
          cancel={() => { const op = postOperation(); if (op && !locked() && update(cancelPostItem(game(), op.id))) setPostMessage(""); }}
          resolve={(replace) => { const op = postOperation(); if (op && !locked()) update(resolveGreat(game(), op.id, replace)); }}
          trade={applyPostTrade} draw={(selection) => void drawPostItem(selection)}
          openDex={(id, opener) => openDexEntry(byPokemonId.get(id)!, opener)} />
        <Show when={itemWheels().length}>
          <section class="pk-draw" aria-label="Sorteio de substituto">
            <div class="pk-wheels" data-active-step={spinning()} data-count={itemWheels().length}>
              <For each={itemWheels()}>{(wheel) => (
                <PokemonWheel step={wheel.step} options={wheel.options} active={false} busy spinning={spinning() === wheel.step}
                  stateText={spinning() === wheel.step ? "Girando…" : ""} empty={false} blocked={false}
                  reduced={reduced()} duration={pokemonSpinDuration(appearance().spinSpeed, reduced())} concealed={false}
                  theme={appearance().wheels[wheel.step]} tick={() => audio.play("tick")}
                  selected="" selectedId={null} disabledText="" register={(handle) => itemHandles[wheel.step] = handle} spin={() => {}} />
              )}</For>
            </div>
          </section>
        </Show>
        <Show when={capturing()}>
          <section class="pk-reveal" data-theme={appearance().wheels.result}>
            <div class="pk-capture">
              <div class="pk-capture-scene" style={{ "--capture-time": `${itemCaptureDuration()}ms` }} aria-hidden="true">
                <span class="pk-capture-ring" />
                <div class="pk-capture-ball"><BallMark theme={appearance().wheels.result === "classic" ? "poke" : appearance().wheels.result} /></div>
              </div>
              <div class="pk-reveal-controls"><h3>Capturando Pokémon…</h3>
                <button class="secondary-button" onClick={() => capture.skip()}>Pular animação</button>
              </div>
            </div>
          </section>
        </Show>
        <Show when={!capturing() && postMessage()}><p class="pk-status" role="status">{postMessage()}</p></Show>
      </Show>

      <PokemonMenu ref={(el) => menu = el} closed={() => setMenuOpen(false)} sections={{
        challenge: <PokemonChallenges game={game()} disabled={locked()} presets={presets()} presetsError={presetsError()}
          save={updatePresets} openManualTeam={openManualTeam} start={(...args) => {
            if (!launch(...args)) return false;
            menu.close();
            return true;
          }} />,
        filters: <><PokemonSettings filters={game().filters} busy={editLocked()} teamSize={game().teamSize} maximumTeamSize={teamLimit()}
          minimumTeamSize={Math.max(1, ...game().players.map(({ team }) => team.length))}
          setTeamSize={(size) => changeTeams(game().players, size)} setFilters={changeFilters} />
          <Show when={notice()}><p class="pk-status" role="status">{notice()}</p></Show></>,
        appearance: <PokemonAppearance reduced={reduced()} value={appearance()} disabled={locked()} globalSound={props.globalSound}
          storageError={appearanceError()} update={updateAppearance} preview={() => { audio.unlock(); audio.play("reveal"); }} />,
        regions: <RegionalThemes value={regionalTheme()} select={(region) => updateAppearance({ ...appearance(), region })} />,
        players: <section class="pk-menu-actions">
          <h3>Treinadores e equipes</h3>
          <For each={game().players}>{(target) =>
            <button class="secondary-button" aria-haspopup="dialog" disabled={locked()}
              onClick={(event) => openTrainer({ kind: "edit", player: target }, event.currentTarget)}>
              Editar perfil de <TrainerIdentity name={target.name} profile={trainerFor(game(), target)} />
            </button>
          }</For>
          <button class="secondary-button" aria-haspopup="dialog" onClick={(event) => openTrainer({ kind: "joint" }, event.currentTarget)}>Cartão da dinâmica</button>
          <button class="secondary-button" aria-haspopup="dialog" onClick={(event) => openTrainer({ kind: "save" }, event.currentTarget)}>Salvar dinâmica</button>
        </section>,
        powers: <section>
          <PowerSettings game={game()} disabled={locked()} apply={applyPowerSettings} />
          <Show when={game().powers?.config.enabled}>
            <h3>Inventários</h3>
            <For each={game().players}>{(target) => <PostInventory game={game()} player={target} consult />}</For>
          </Show>
        </section>,
        library: <section class="pk-menu-actions">
          <h3>Pokédex, análises e histórico</h3>
          <button class="secondary-button" aria-haspopup="dialog" onClick={(event) => openDex({}, event.currentTarget)}>Abrir Pokédex</button>
          <For each={game().players}>{(target) =>
            <button class="secondary-button" aria-haspopup="dialog"
              onClick={(event) => openAnalysis(target, event.currentTarget)}>
                Abrir análise de <TrainerIdentity name={target.name} profile={trainerFor(game(), target)} />
              </button>
          }</For>
          <button class="secondary-button" aria-haspopup="dialog" onClick={(event) => openTrainer({ kind: "history" }, event.currentTarget)}>Equipes anteriores</button>
          <PokemonHistory game={game()} />
        </section>,
      }} />

      <PokemonTeams game={game()} busy={locked()} rosterLocked={rosterLocked()}
        membersLocked={editLocked() || !!challenge()?.settings.forced}
        undoDisabled={!!game().postTeam || (!!challenge() && (!!result() || !!draft() || progress().length > 0 || protectedRound())) || !!powerUndoReason(game())}
        resetDisabled={locked()} openDex={openDexEntry}
        analyze={openAnalysis} openTrainer={openTrainer} add={() => {
        const labels = new Set(game().players.map(({ name }) => name));
        let number = game().players.length + 1;
        while (labels.has(`Jogador ${number}`)) number++;
        const players = [...game().players, { id: crypto.randomUUID(), name: `Jogador ${number}`, team: [] }];
        if (challenge()) changeTeams(players);
        else update({ ...game(), players });
      }} rename={(id, name) => {
        return update(renameTrainer(game(), id, name));
      }} remove={(id) => {
        const target = game().players.find((p) => p.id === id)!;
        if (target.team.length && !confirm(`Remover ${target.name} e sua equipe?`)) return;
        changeTeams(game().players.filter((p) => p.id !== id));
      }} removeMember={(playerId, drawId) => changeTeams(game().players.map((p) => p.id === playerId
        ? { ...p, team: p.team.filter((member) => member.drawId !== drawId) } : p))}
      resetTeam={(target: Player) => {
        if (confirm(`Limpar a equipe de ${target.name}?`)) {
          changeTeams(game().players.map((p) => p.id === target.id ? { ...p, team: [] } : p));
        }
      }} resetGame={restart} undo={() => { if (!game().postTeam) update(undoPoweredTurn(game())); }} />
      <PowerDialog game={game()} error={storageError()} action={finishPowerStep}
        select={(id) => { const active = operation(); if (active) update(selectPower(game(), active.id, id)); }}
        setTrade={(key, id) => { const active = operation(); if (active) update(setTradeSelection(game(), active.id, key, id)); }}
        openDex={openDexEntry} closed={closePower} />
      <dialog ref={manualDialog} class="pk-dex pk-analysis-dialog" aria-labelledby="manual-team-title" onClose={closeManualTeam}>
        <header class="dex-shell-header">
          <h2 id="manual-team-title" ref={manualHeading} tabindex="-1">Equipe manual</h2>
          <button class="secondary-button" autofocus onClick={() => manualDialog.close()}>Fechar equipe manual</button>
        </header>
        <Show when={manualOpen()}>
          <section class="dex-body pk-manual-team" aria-label="Montagem da equipe">
            <div class="pk-actions">
              <button ref={manualAdd} class="secondary-button" aria-haspopup="dialog"
                disabled={manualPlayer().team.length >= MAX_TEAM_SIZE}
                onClick={(event) => openDex({ choose: chooseManualPokemon }, event.currentTarget)}>Adicionar Pokémon</button>
              <span role="status">{manualPlayer().team.length} de {MAX_TEAM_SIZE} Pokémon</span>
            </div>
            <Show when={manualPlayer().team.length} fallback={<p>Adicione um Pokémon para ver a análise da equipe.</p>}>
              <ul class="pk-draft-grid">
                <For each={manualPlayer().team}>{(member) => {
                  const pokemon = byPokemonId.get(member.pokemonId)!;
                  return <li class="pk-draft-card">
                    <PokemonCard pokemon={pokemon} showBST />
                    <div class="pk-actions">
                      <button class="secondary-button" aria-haspopup="dialog" aria-label={`Ver ficha de ${pokemon.name}`}
                        onClick={(event) => openDexEntry(pokemon, event.currentTarget)}>Ver ficha</button>
                      <button class="secondary-button" aria-label={`Remover ${pokemon.name}`} onClick={() => {
                        setManualPlayer((player) => ({ ...player, team: player.team.filter((entry) => entry !== member) }));
                        manualAdd.focus();
                      }}>Remover</button>
                    </div>
                  </li>;
                }}</For>
              </ul>
              <ErrorBoundary fallback={<p role="alert">Análise indisponível. Abra o painel com conexão para preparar o acesso offline.</p>}>
                <Suspense fallback={<p role="status">Calculando a análise…</p>}>
                  <PokemonTeamAnalysis player={manualPlayer()} players={[manualPlayer()]} capacity={MAX_TEAM_SIZE}
                    openDex={openDexEntry} profile={(target) => trainerFor(game(), target)} />
                </Suspense>
              </ErrorBoundary>
            </Show>
          </section>
        </Show>
      </dialog>
      <dialog ref={analysisDialog} class="pk-dex pk-analysis-dialog" aria-labelledby="analysis-title" onClose={closeAnalysis}>
        <header class="dex-shell-header">
          <h2 id="analysis-title">Análise de equipe<Show when={analyzedPlayer()}> · <TrainerIdentity name={analyzedPlayer()!.name} profile={trainerFor(game(), analyzedPlayer())} /></Show></h2>
          <button class="secondary-button" autofocus onClick={() => analysisDialog.close()}>Fechar análise</button>
        </header>
        <Show when={analysisId()}>
          <ErrorBoundary fallback={<p class="dex-shell-message" role="alert">Análise indisponível. Abra o painel com conexão para preparar o acesso offline.</p>}>
            <Suspense fallback={<p class="dex-shell-message" role="status">Calculando a análise…</p>}>
              <Show when={analyzedPlayer()} fallback={<p class="dex-shell-message">Esta equipe foi removida da dinâmica.</p>}>{(player) => (
                <PokemonTeamAnalysis player={player()} players={game().players} capacity={game().teamSize} openDex={openDexEntry} profile={(target) => trainerFor(game(), target)} />
              )}</Show>
            </Suspense>
          </ErrorBoundary>
        </Show>
      </dialog>
      <dialog ref={trainerDialog} class="pk-dex pk-trainer-dialog" aria-labelledby="trainer-title" onClose={closeTrainer}>
        <header class="dex-shell-header">
          <h2 id="trainer-title">{trainerView()?.kind === "edit" ? "Editar treinador" :
            trainerView()?.kind === "history" ? "Equipes anteriores" : trainerView()?.kind === "save" ? "Salvar dinâmica" :
              trainerView()?.kind === "joint" ? "Cartão da dinâmica" : "Cartão de treinador"}</h2>
          <button class="secondary-button" autofocus onClick={() => trainerDialog.close()}>Fechar</button>
        </header>
        <Show when={trainerView()} keyed>{(view) =>
          <ErrorBoundary fallback={<p class="dex-shell-message" role="alert">Abra este painel com conexão uma vez para usá-lo offline.</p>}>
            <Suspense fallback={<p class="dex-shell-message" role="status">Carregando…</p>}>
              <TrainerWorkspace view={view} game={game()} theme={regionalTheme()} close={() => trainerDialog.close()}
                saveProfile={saveTrainer} openDex={openDexEntry} />
            </Suspense>
          </ErrorBoundary>}</Show>
      </dialog>
      <dialog ref={dexDialog} id="pk-dex-dialog" class="pk-dex" aria-labelledby="dex-title" onClose={closeDex}>
        <header class="dex-shell-header">
          <h2 id="dex-title"><BallMark theme="poke" />{dexRequest()?.choose ? "Adicionar Pokémon" : "Pokédex"}</h2>
          <button class="secondary-button" autofocus onClick={() => dexDialog.close()}>Fechar Pokédex</button>
        </header>
        <Show when={dexRequest()} keyed>{(request) => (
          <ErrorBoundary fallback={<p class="dex-shell-message" role="alert">Pokédex indisponível. Abra-a com conexão para preparar a consulta offline.</p>}>
            <Suspense fallback={<p class="dex-shell-message" role="status">Carregando Pokédex…</p>}>
              <PokemonDex request={request} viewport={dexDialog} />
            </Suspense>
          </ErrorBoundary>
        )}</Show>
      </dialog>
    </main>
  );
}
