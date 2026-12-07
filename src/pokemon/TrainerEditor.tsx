import { createMemo, createSignal, For, Show } from "solid-js";
import { ActionIcon } from "../Icons";
import { avatarChoices, avatarFor } from "./trainer-avatars";
import { getAvatarArt } from "./trainer-avatar-art";
import { regionIds, regions, type RegionId } from "./regions";
import { TrainerAvatar } from "./TrainerIdentity";
import { trainerColor, trainerColors, type TrainerProfile } from "./trainers";

export function TrainerEditor(props: {
  initial: TrainerProfile;
  saved: TrainerProfile[];
  save: (profile: TrainerProfile) => boolean;
}) {
  const [draft, setDraft] = createSignal(props.initial);
  const [category, setCategory] = createSignal<"items" | "default">("items");
  const [message, setMessage] = createSignal("");
  const selected = createMemo(() => avatarFor(draft().avatar));
  const art = createMemo(() => getAvatarArt(selected().id));
  const color = createMemo(() => trainerColor(draft().color));
  const change = (value: Partial<TrainerProfile>) => setDraft((current) => ({ ...current, ...value }));
  const choices = () => avatarChoices.filter(({ id }) => (id === "neutral") === (category() === "default"));

  return <form class="pk-trainer-editor" onSubmit={(event) => {
    event.preventDefault();
    if (!draft().name.trim()) setMessage("Informe um nome de treinador.");
    else if (!props.save(draft())) setMessage("Não foi possível salvar o perfil. Confira o armazenamento ou recarregue se outra aba alterou a partida.");
  }}>
    <div class="pk-profile-form">
      <div class="pk-trainer-fields">
        <label>Nome do treinador
          <input name="trainer-name" autocomplete="off" value={draft().name} maxLength={60} required
            onInput={(event) => change({ name: event.currentTarget.value })} />
        </label>
        <label>Região favorita
          <select name="trainer-region" value={draft().region ?? ""} onChange={(event) => change({ region: (event.currentTarget.value || undefined) as RegionId | undefined })}>
            <option value="">Sem preferência</option>
            <For each={regionIds}>{(region) => <option value={region}>{regions[region].name}</option>}</For>
          </select>
        </label>
        <label>Cor de destaque
          <select name="trainer-color" value={draft().color} onChange={(event) => change({ color: event.currentTarget.value })}>
            <For each={trainerColors}>{(color) => <option value={color.id}>{color.name}</option>}</For>
          </select>
        </label>
        <Show when={props.saved.length > 0}>
          <label>Perfil reutilizável
            <select name="trainer-profile" value={draft().id} onChange={(event) => {
              const saved = props.saved.find(({ id }) => id === event.currentTarget.value);
              setDraft(saved ?? { ...props.initial, id: "" });
            }}>
              <option value="">Novo perfil</option>
              <For each={props.saved}>{(profile) => <option value={profile.id}>{profile.name}</option>}</For>
            </select>
          </label>
        </Show>
      </div>
      <aside class="pk-trainer-preview" aria-label="Prévia do treinador" style={{ "--trainer-accent": color().value }}>
        <TrainerAvatar id={draft().avatar} />
        <div>
          <strong>{draft().name || "Treinador"}</strong>
          <span class="pk-preview-color"><span aria-hidden="true" />{color().name}</span>
          <Show when={selected().region} fallback={<small>{art().name}</small>}>
            <small>O avatar anterior de {selected().name} aparece como {art().name}.</small>
          </Show>
        </div>
      </aside>
    </div>

    <div class="pk-avatar-heading">
      <h3 id="pk-avatar-heading">Avatar</h3>
      <div class="pk-avatar-categories" role="group" aria-label="Categoria de avatares">
        <button type="button" aria-pressed={category() === "items"} onClick={() => setCategory("items")}>Itens</button>
        <button type="button" aria-pressed={category() === "default"} onClick={() => setCategory("default")}>Padrão</button>
      </div>
    </div>
    <fieldset class="pk-avatar-grid" aria-labelledby="pk-avatar-heading">
      <For each={choices()}>{(avatar) =>
        <label class="pk-avatar-choice">
          <input type="radio" name="trainer-avatar" checked={draft().avatar === avatar.id} onChange={() => change({ avatar: avatar.id })} />
          <span class="pk-avatar-choice-mark"><ActionIcon name="check" /></span>
          <TrainerAvatar id={avatar.id} decorative />
          <strong>{avatar.name}</strong>
        </label>}</For>
    </fieldset>
    <div class="pk-actions pk-editor-actions">
      <button class="primary" type="submit">Salvar perfil</button>
      <Show when={message()}><p role="alert">{message()}</p></Show>
    </div>
  </form>;
}
