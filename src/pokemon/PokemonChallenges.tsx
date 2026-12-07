import { trainerFor } from "./trainers";
import { TrainerIdentity } from "./TrainerIdentity";
import { PowerFields } from "./PokemonPowers";
import { defaultPowers, type PowerConfig } from "./power-state";
import { createMemo, createSignal, For, Show, type JSX } from "solid-js";
import { allTypes, generations, types } from "./catalog";
import {
  challengeDefaults, challenges, savePreset, type ChallengeId, type ChallengePreset, type ChallengeSettings,
} from "./challenge-config";
import { challengePreview, rainbowTypes, recipient, rivalTargets, type turnOptions } from "./challenge-rules";
import { TypeTag } from "./PokemonCard";
import type { Game } from "./rules";
import "./pokemon-challenges.css";

const challengeIds = Object.keys(challenges) as ChallengeId[];

function Toggle(props: { value: boolean; set: (value: boolean) => void; children: JSX.Element }) {
  return <label class="pk-challenge-toggle"><input type="checkbox" checked={props.value}
    onChange={(event) => props.set(event.currentTarget.checked)} />{props.children}</label>;
}

function Choice(props: {
  label: string; value: string | number; options: readonly (readonly [string | number, string])[];
  set: (value: string) => void;
}) {
  return <label class="pk-challenge-choice">{props.label}
    <select aria-label={props.label} value={props.value} onChange={(event) => props.set(event.currentTarget.value)}>
      <For each={props.options}>{([value, label]) => <option value={value} selected={String(value) === String(props.value)}>{label}</option>}</For>
    </select>
  </label>;
}

export function PokemonChallenges(props: {
  game: Game; disabled: boolean; presets: ChallengePreset[]; presetsError: string;
  save: (presets: ChallengePreset[]) => boolean;
  start: (id: ChallengeId, settings: ChallengeSettings, powers?: PowerConfig) => boolean;
}) {
  const [selected, select] = createSignal<ChallengeId>(props.game.challenge?.id ?? "classic");
  const [settings, update] = createSignal(props.game.challenge?.settings ?? challengeDefaults("classic"));
  const [powerConfig, setPowerConfig] = createSignal(props.game.powers?.config ?? defaultPowers());
  const [presetId, setPresetId] = createSignal("");
  const [presetName, setPresetName] = createSignal("");
  const [presetStatus, setPresetStatus] = createSignal("");
  const preview = createMemo(() => challengePreview(props.game, selected(), settings()));
  const custom = () => selected() === "custom";
  const set = <K extends keyof ChallengeSettings>(key: K, value: ChallengeSettings[K]) =>
    update((current) => ({ ...current, [key]: value }));
  const method = [["random", "Sortear"], ["manual", "Escolher"]] as const;
  const over = () => props.game.players.map(({ name }) => name).join(", ");
  const activeRules = () => [
    settings().draft ? `Draft de ${settings().draft} candidatos no Normal` : "",
    settings().monotype ? `Tipo fixo ${settings().sameType ? "compartilhado" : "por equipe"}` : "",
    settings().rainbow === "all" ? "Todos os tipos exclusivos" : settings().rainbow === "primary" ? "Tipos primários exclusivos" : "",
    settings().regional ? `Geração fixa ${settings().sameGeneration ? "compartilhada" : "por equipe"}` : "",
    settings().little ? "Primeiro estágio com evolução" : "",
    settings().category !== "any" ? ({ legendary: "Somente lendários", mythical: "Somente míticos", both: "Lendários e míticos" } as const)[settings().category as "legendary" | "mythical" | "both"] : "",
    settings().mirror ? "Geração e tipo compartilhados por rodada" : "",
    settings().rival !== "off" ? "Sorteio para outra equipe" : "",
    settings().forced ? "Primeiro resultado válido obrigatório" : "",
  ].filter(Boolean);

  function choose(id: ChallengeId) {
    select(id);
    update(id === props.game.challenge?.id ? props.game.challenge.settings : challengeDefaults(id));
    setPowerConfig(props.game.powers?.config ?? defaultPowers());
    setPresetId("");
    setPresetName("");
    setPresetStatus("");
  }

  function writePreset(copy = false) {
    const name = presetName().trim();
    if (!name) return;
    const id = copy ? crypto.randomUUID() : presetId() || crypto.randomUUID();
    const label = copy ? `${name.slice(0, 52)} (cópia)` : name;
    if (props.save(savePreset(props.presets, { id, name: label, settings: settings(), powers: powerConfig() }))) {
      setPresetId(id);
      setPresetName(label);
      setPresetStatus(copy ? "Preset duplicado." : "Preset salvo.");
    }
  }

  return (
    <details class="pk-panel pk-challenge-config">
      <summary>Modo de desafio · {challenges[props.game.challenge?.id ?? "classic"].name}</summary>
      <fieldset disabled={props.disabled} class="pk-challenge-body">
        <legend class="sr-only">Selecionar desafio</legend>
        <div class="pk-challenge-grid">
          <For each={challengeIds}>{(id) => (
            <label class="pk-challenge-option">
              <input type="radio" class="sr-only" name="pokemon-challenge" value={id} checked={selected() === id}
                aria-label={challenges[id].name} onChange={() => choose(id)} />
              <span class="pk-challenge-card">
                <span aria-hidden="true" class="pk-challenge-icon">{challenges[id].icon}</span>
                <strong>{challenges[id].name}</strong>
                <span>{challenges[id].description}</span>
              </span>
            </label>
          )}</For>
        </div>
        <Show when={selected() !== "classic"}>
          <fieldset class="pk-challenge-fields">
            <legend>Regras de {challenges[selected()].name}</legend>
            <Show when={custom()}>
              <div class="pk-challenge-config-line">
                <Toggle value={settings().draft > 0} set={(value) => set("draft", value ? 3 : 0)}>Usar Draft</Toggle>
                <Toggle value={settings().monotype} set={(value) => set("monotype", value)}>Fixar tipo principal</Toggle>
                <Toggle value={settings().regional} set={(value) => set("regional", value)}>Fixar geração</Toggle>
                <Toggle value={settings().little} set={(value) => set("little", value)}>Somente primeiro estágio com evolução</Toggle>
                <Toggle value={settings().mirror} set={(value) => set("mirror", value)}>Compartilhar geração e tipo</Toggle>
                <Toggle value={settings().forced} set={(value) => set("forced", value)}>Obrigar aceitação do resultado</Toggle>
              </div>
            </Show>
            <div class="pk-challenge-config-line">
              <Show when={settings().draft > 0}>
                <Choice label="Candidatos por rodada" value={settings().draft}
                  options={[2, 3, 4, 5].map((n) => [n, String(n)] as const)} set={(value) => set("draft", Number(value))} />
              </Show>
              <Show when={custom() || selected() === "rainbow"}>
                <Choice label="Bloqueio de tipos" value={settings().rainbow}
                  options={[...(custom() ? [["off", "Sem bloqueio"]] as const : []), ["all", "Todos os tipos"], ["primary", "Somente primários"]]}
                  set={(value) => set("rainbow", value as ChallengeSettings["rainbow"])} />
              </Show>
              <Show when={custom() || selected() === "legendary"}>
                <Choice label="Categorias do desafio" value={settings().category}
                  options={[...(custom() ? [["any", "Usar filtros gerais"]] as const : []), ["legendary", "Apenas lendários"], ["mythical", "Apenas míticos"], ["both", "Lendários e míticos"]]}
                  set={(value) => set("category", value as ChallengeSettings["category"])} />
              </Show>
              <Show when={custom() || selected() === "rival"}>
                <Choice label="Destinatário Rival" value={settings().rival}
                  options={[...(custom() ? [["off", "Própria equipe"]] as const : []), ["circle", "Ordem circular"], ["manual", "Escolher com 3 ou mais jogadores"]]}
                  set={(value) => set("rival", value as ChallengeSettings["rival"])} />
              </Show>
              <Show when={settings().mirror}>
                <Toggle value={settings().mirrorUnique} set={(value) => set("mirrorUnique", value)}>Impedir a mesma espécie entre jogadores</Toggle>
              </Show>
              <Show when={settings().forced}>
                <Toggle value={settings().useRepeatFilters} set={(value) => set("useRepeatFilters", value)}>Aplicar filtros de Pokémon repetidos</Toggle>
              </Show>
            </div>
            <Show when={settings().monotype}>
              <div class="pk-challenge-config-line">
                <Choice label="Definição do tipo principal" value={settings().typeMethod} options={method}
                  set={(value) => set("typeMethod", value as ChallengeSettings["typeMethod"])} />
                <Toggle value={settings().sameType} set={(value) => set("sameType", value)}>Mesmo tipo para todos</Toggle>
                <Show when={settings().typeMethod === "manual"}>
                  <For each={settings().sameType ? [{ id: "shared", name: "todas as equipes" }] : props.game.players}>{(player) => (
                    <Choice label={`Tipo de ${player.name}`} value={settings().typeChoices[player.id] ?? ""}
                      options={[["", "Selecionar"], ...props.game.filters.types.map((type) => [type, types[type].name] as const)]}
                      set={(value) => {
                        const choices = { ...settings().typeChoices };
                        if (allTypes.includes(value as keyof typeof types)) choices[player.id] = value as keyof typeof types;
                        else delete choices[player.id];
                        set("typeChoices", choices);
                      }} />
                  )}</For>
                </Show>
              </div>
            </Show>
            <Show when={settings().regional}>
              <div class="pk-challenge-config-line">
                <Choice label="Definição da geração fixa" value={settings().generationMethod} options={method}
                  set={(value) => set("generationMethod", value as ChallengeSettings["generationMethod"])} />
                <Toggle value={settings().sameGeneration} set={(value) => set("sameGeneration", value)}>Mesma geração para todos</Toggle>
                <Toggle value={settings().uniqueGenerations} set={(value) => set("uniqueGenerations", value)}>Impedir gerações repetidas</Toggle>
                <Show when={settings().generationMethod === "manual"}>
                  <For each={settings().sameGeneration ? [{ id: "shared", name: "todas as equipes" }] : props.game.players}>{(player) => (
                    <Choice label={`Geração de ${player.name}`} value={settings().generationChoices[player.id] ?? ""}
                      options={[["", "Selecionar"], ...generations.filter(({ id }) => props.game.filters.generations.includes(id)).map(({ id, name }) => [id, name] as const)]}
                      set={(value) => {
                        const choices = { ...settings().generationChoices };
                        if (value) choices[player.id] = Number(value);
                        else delete choices[player.id];
                        set("generationChoices", choices);
                      }} />
                  )}</For>
                </Show>
              </div>
            </Show>
          </fieldset>
        </Show>
        <Show when={custom()}>
          <details>
            <summary>Itens e poderes do preset</summary>
            <PowerFields value={powerConfig()} change={setPowerConfig} />
          </details>
          <fieldset class="pk-challenge-fields">
            <legend>Presets personalizados</legend>
            <div class="pk-challenge-config-line">
              <Choice label="Preset salvo" value={presetId()} options={[["", "Novo preset"], ...props.presets.map(({ id, name }) => [id, name] as const)]}
                set={(id) => {
                  setPresetId(id);
                  const preset = props.presets.find((entry) => entry.id === id);
                  setPresetName(preset?.name ?? "");
                  setPresetStatus("");
                  if (preset) update(preset.settings);
                  setPowerConfig(preset?.powers ?? defaultPowers());
                }} />
              <label class="pk-challenge-choice">Nome do preset<input value={presetName()} maxlength="60"
                onInput={(event) => setPresetName(event.currentTarget.value)} /></label>
              <button class="secondary-button" disabled={!presetName().trim() || !!preview().error || !!props.presetsError}
                onClick={() => writePreset()}>Salvar preset</button>
              <button class="secondary-button" disabled={!presetId() || !presetName().trim() || !!preview().error || !!props.presetsError}
                onClick={() => writePreset(true)}>Duplicar preset</button>
              <button class="secondary-button danger" disabled={!presetId() || !!props.presetsError} onClick={() => {
                if (props.save(props.presets.filter(({ id }) => id !== presetId()))) {
                  setPresetId("");
                  setPresetName("");
                  setPresetStatus("Preset excluído.");
                }
              }}>Excluir preset</button>
            </div>
            <p role="status">{props.presetsError || presetStatus()}</p>
          </fieldset>
        </Show>
        <div class="pk-challenge-preview">
          <div>
            <strong>{challenges[selected()].name}</strong>
            <p>{over()} · {props.game.teamSize} vagas por equipe</p>
            <p>{props.game.filters.generations.length} gerações · {props.game.filters.types.length} tipos habilitados nos filtros</p>
            <details class="pk-challenge-availability">
              <summary>Ver gerações e tipos habilitados</summary>
              <p>{generations.filter(({ id }) => props.game.filters.generations.includes(id)).map(({ name }) => name).join(" · ") || "Nenhuma geração habilitada"}</p>
              <p>{props.game.filters.types.map((type) => types[type].name).join(" · ") || "Nenhum tipo habilitado"}</p>
            </details>
            <Show when={activeRules().length}><p>{activeRules().join(" · ")}</p></Show>
            <Show when={settings().category !== "any"}><p>O primeiro sorteio será Normal.</p></Show>
            <Show when={settings().draft > 0}><p>O inicial compatível continua sendo sorteado individualmente.</p></Show>
            <Show when={preview().error}><p class="pk-challenge-error" role="status">{preview().error}</p></Show>
          </div>
          <button class="primary" disabled={!!preview().error} onClick={(event) => {
            if (props.start(selected(), settings(), custom() ? powerConfig() : undefined)) event.currentTarget.closest("details")?.removeAttribute("open");
          }}>Iniciar {challenges[selected()].name}</button>
        </div>
      </fieldset>
    </details>
  );
}

export function ChallengeRoundInfo(props: {
  game: Game; view: ReturnType<typeof turnOptions>; targetLocked: boolean; setTarget: (id: string) => void;
}) {
  const state = () => props.game.challenge!;
  const receiver = () => recipient(props.game);
  const used = createMemo(() => {
    const player = receiver();
    return player ? rainbowTypes(player, state().settings.rainbow) : new Set();
  });
  return (
    <div class="pk-challenge-round">
      <strong>{challenges[state().id].name}</strong>
      <Show when={state().settings.rival !== "off"}>
        <span>Destinatário · <Show when={receiver()} fallback="aguardando seleção">{(player) => <TrainerIdentity name={player().name} profile={trainerFor(props.game, player())} />}</Show></span>
        <Show when={state().settings.rival === "manual" && props.game.players.length > 2}>
          <fieldset disabled={props.targetLocked}><Choice label="Destinatário da rodada" value={state().target ?? ""}
            options={[["", "Selecionar"], ...rivalTargets(props.game).map(({ id, name }) => [id, name] as const)]}
            set={props.setTarget} /></fieldset>
        </Show>
      </Show>
      <Show when={receiver()}>{(player) => <span>Equipe {player().team.length}/{props.game.teamSize}</span>}</Show>
      <Show when={props.view.fixedGeneration}>{(generation) => <span>Geração fixa · {generations[generation() - 1].name}</span>}</Show>
      <Show when={props.view.fixedType}>{(type) => <span>Tipo fixo · <TypeTag type={type()} /></span>}</Show>
      <Show when={state().mirror}>{(round) => <span>Combinação compartilhada · {round().confirmed.length}/{round().participants.length} confirmados</span>}</Show>
      <Show when={state().settings.draft}><span>Até {state().settings.draft} candidatos nas rodadas normais</span></Show>
      <Show when={state().settings.little}><span>Primeiro estágio com evolução</span></Show>
      <Show when={state().settings.category !== "any"}>
        <span>{state().settings.category === "both" ? "Lendários e míticos" : state().settings.category === "legendary" ? "Somente lendários" : "Somente míticos"}</span>
      </Show>
      <Show when={state().settings.rainbow !== "off"}>
        <div class="pk-challenge-types">
          <strong>{state().settings.rainbow === "all" ? "Bloqueio de todos os tipos" : "Bloqueio entre tipos primários"}</strong>
          <span>Usados <For each={allTypes.filter((type) => used().has(type))} fallback={<span>Nenhum</span>}>{(type) => <TypeTag type={type} />}</For></span>
          <span>Livres <For each={allTypes.filter((type) => !used().has(type))}>{(type) => <TypeTag type={type} />}</For></span>
        </div>
      </Show>
      <Show when={state().settings.forced}><span>O primeiro resultado válido é obrigatório.</span></Show>
    </div>
  );
}
