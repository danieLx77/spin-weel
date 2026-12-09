import { createMemo, createSignal, For, onMount, Show } from "solid-js";
import { cacheLoadedFeatures } from "../offline-feature";
import { writeSnapshot } from "../persistence.mjs";
import { downloadRecovery } from "./recovery-download";
import { TrainerEditor } from "./TrainerEditor";
import { TrainerCards, type OpenTrainerDex } from "./TrainerCards";
import { TrainerIdentity } from "./TrainerIdentity";
import { addTrainerSnapshot, recoverTrainerHistory, packTrainerHistory, snapshot, snapshotText, TRAINER_HISTORY_KEY, type TrainerSnapshot } from "./trainer-history";
import { reusableTrainers, trainerFor, type TrainerProfile } from "./trainers";
import type { RegionalTheme } from "./regions";
import type { Game, Player } from "./rules";

export type TrainerView = { kind: "edit" | "card"; player: Player } | { kind: "joint" | "history" | "save" };

export default function TrainerWorkspace(props: {
  view: TrainerView;
  game: Game;
  theme: RegionalTheme;
  close: () => void;
  saveProfile: (id: string, profile: TrainerProfile) => boolean;
  openDex: OpenTrainerDex;
}) {
  onMount(cacheLoadedFeatures);
  const player = () => {
    const view = props.view;
    return "player" in view ? props.game.players.find(({ id }) => id === view.player.id) : undefined;
  };
  const [message, setMessage] = createSignal("");
  const [copy, setCopy] = createSignal("");
  const [selection, setSelection] = createSignal<{ record: TrainerSnapshot; playerId?: string }>();
  let selectedFrom: HTMLElement | undefined;
  let back!: HTMLButtonElement;
  let saved: string | null = null;
  let initial: TrainerSnapshot[] = [];
  let readError = false;
  let quarantine: unknown[] = [];
  let repaired = 0;
  if (props.view.kind === "history" || props.view.kind === "save") {
    try {
      saved = localStorage.getItem(TRAINER_HISTORY_KEY);
      const history = recoverTrainerHistory(saved);
      initial = history.records;
      quarantine = history.quarantine;
      repaired = history.repaired;
    } catch {
      readError = true;
      setMessage("Não foi possível ler as equipes anteriores. Os dados salvos foram preservados.");
    }
  }
  const [records, setRecords] = createSignal(initial);
  const current = createMemo(() => snapshot(props.game, props.theme, crypto.randomUUID(), new Date().toISOString()));
  function persist(next: TrainerSnapshot[]) {
    if (readError) return false;
    try {
      saved = writeSnapshot(localStorage, TRAINER_HISTORY_KEY, saved, packTrainerHistory(next, quarantine));
      setRecords(next);
      return true;
    } catch {
      setMessage("Não foi possível salvar. Libere espaço de armazenamento ou recarregue se outra aba alterou o histórico.");
      return false;
    }
  }
  function save() {
    try {
      if (persist(addTrainerSnapshot(records(), current(), quarantine))) setMessage("Dinâmica salva em Equipes anteriores.");
    } catch (error) {
      setMessage((error as Error).message);
    }
  }
  function open(record: TrainerSnapshot, opener: HTMLElement, playerId?: string) {
    selectedFrom = opener;
    setSelection({ record, playerId });
    back.focus();
  }
  async function copyRecord(record: TrainerSnapshot) {
    const summary = snapshotText(record);
    try {
      await navigator.clipboard.writeText(summary);
      setCopy("");
      setMessage("Resumo copiado.");
    } catch {
      setCopy(summary);
      setMessage("Selecione o resumo abaixo para copiar.");
    }
  }
  return <div class="pk-trainer-workspace">
    <Show when={props.view.kind === "edit" && player()}>{(editing) =>
      <TrainerEditor initial={trainerFor(props.game, editing())} saved={reusableTrainers(props.game, editing().id)}
        save={(profile) => {
          if (!props.saveProfile(editing().id, profile)) return false;
          props.close();
          return true;
        }} />}</Show>
    <Show when={props.view.kind === "card" && player()}>
      <TrainerCards record={current()} playerId={player()?.id} openDex={props.openDex} />
    </Show>
    <Show when={props.view.kind === "joint"}>
      <TrainerCards record={current()} openDex={props.openDex} />
    </Show>
    <Show when={props.view.kind === "save"}>
      <p>{current().challenge} · {current().complete ? "Equipes completas" : "Equipes incompletas"}</p>
      <p>Serão registrados os perfis e os Pokémon confirmados até o momento.</p>
      <Show when={current().postTeam && current().postTeam?.phase !== "completed"}>
        <p>Finalize a dinâmica para registrar as equipes definitivas.</p>
      </Show>
      <button class="primary" disabled={readError || Boolean(current().postTeam && current().postTeam?.phase !== "completed")} onClick={save}>Confirmar salvamento</button>
    </Show>
    <Show when={props.view.kind === "history"}>
      <Show when={quarantine.length || repaired || readError}>
        <div class="pk-status" role="status">
          <Show when={quarantine.length}><p>Registros preservados para recuperação: {quarantine.length}.</p></Show>
          <Show when={repaired}><p>Registros com dados derivados recuperados: {repaired}.</p></Show>
          <Show when={readError ? saved !== null : quarantine.length > 0}>
            <button class="secondary-button" onClick={() => downloadRecovery("volta-equipes-recuperacao.json",
              readError ? saved! : JSON.stringify(quarantine, null, 2))}>Baixar dados de recuperação</button>
          </Show>
        </div>
      </Show>
      <div hidden={!!selection()}>
        <p class="muted">{records().length} / 50 registros</p>
        <Show when={copy()}><textarea aria-label="Resumo da dinâmica" rows={8} readonly value={copy()} /></Show>
        <ul class="pk-trainer-records">
          <For each={records()} fallback={<li class="muted">Nenhuma dinâmica salva.</li>}>{(record) =>
            <li class="pk-trainer-record">
              <h3>{record.challenge} · {record.complete ? "Completa" : "Incompleta"}</h3>
              <p><time datetime={record.date}>{new Date(record.date).toLocaleString("pt-BR")}</time></p>
              <ul class="pk-snapshot-teams"><For each={record.teams}>{(team) => <li>
                <TrainerIdentity name={team.profile.name} profile={team.profile} />
                <span>{team.pokemon.length}/{record.capacity}</span>
                <button class="text-button" onClick={(event) => open(record, event.currentTarget, team.playerId)}
                  aria-label={`Cartão anterior de ${team.profile.name}`}>Ver equipe</button>
              </li>}</For></ul>
              <div class="pk-actions">
                <button class="secondary-button" onClick={(event) => open(record, event.currentTarget)}>Cartão conjunto</button>
                <button class="secondary-button" onClick={() => void copyRecord(record)}>Copiar resumo em texto</button>
                <button class="text-button pk-remove" onClick={() => {
                  if (confirm("Excluir este registro de equipes anteriores?") &&
                      persist(records().filter(({ id }) => id !== record.id))) setMessage("Registro excluído.");
                }}>Excluir registro</button>
              </div>
            </li>}</For>
        </ul>
      </div>
      <Show when={selection()}>{(selected) => <>
        <button ref={back} class="secondary-button" onClick={() => {
          setSelection(undefined);
          selectedFrom?.focus();
        }}>Voltar aos registros</button>
        <TrainerCards record={selected().record} playerId={selected().playerId} openDex={props.openDex} />
      </>}</Show>
    </Show>
    <p role="status" class="pk-status">{message()}</p>
  </div>;
}
