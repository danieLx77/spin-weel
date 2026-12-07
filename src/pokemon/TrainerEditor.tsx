import { createSignal, For, Show } from "solid-js";
import { avatarFor, avatars } from "./trainer-avatars";
import { regionIds, regions, type RegionId } from "./regions";
import { TrainerIdentity, TrainerAvatar } from "./TrainerIdentity";
import { trainerColors, type TrainerProfile } from "./trainers";

export function TrainerEditor(props: {
  initial: TrainerProfile;
  saved: TrainerProfile[];
  save: (profile: TrainerProfile) => boolean;
}) {
  const [draft, setDraft] = createSignal(props.initial);
  const [filter, setFilter] = createSignal("");
  const [message, setMessage] = createSignal("");
  const change = (value: Partial<TrainerProfile>) => setDraft((current) => ({ ...current, ...value }));
  return <form class="pk-trainer-editor" onSubmit={(event) => {
    event.preventDefault();
    if (!draft().name.trim()) setMessage("Informe um nome de treinador.");
    else if (!props.save(draft())) setMessage("Não foi possível salvar o perfil. Confira o armazenamento ou recarregue se outra aba alterou a partida.");
  }}>
    <div class="pk-trainer-fields">
      <label>Nome do treinador
        <input value={draft().name} maxLength={60} required onInput={(event) => change({ name: event.currentTarget.value })} />
      </label>
      <label>Região favorita
        <select value={draft().region ?? ""} onChange={(event) => change({ region: (event.currentTarget.value || undefined) as RegionId | undefined })}>
          <option value="">Sem preferência</option>
          <For each={regionIds}>{(region) => <option value={region}>{regions[region].name}</option>}</For>
        </select>
      </label>
      <label>Cor de destaque
        <select value={draft().color} onChange={(event) => change({ color: event.currentTarget.value })}>
          <For each={trainerColors}>{(color) => <option value={color.id}>{color.name}</option>}</For>
        </select>
      </label>
      <Show when={props.saved.length > 0}>
        <label>Perfil reutilizável
          <select value={draft().id} onChange={(event) => {
            const saved = props.saved.find(({ id }) => id === event.currentTarget.value);
            if (saved) setDraft(saved);
            else setDraft({ ...props.initial, id: "" });
          }}>
            <option value="">Novo perfil</option>
            <For each={props.saved}>{(profile) => <option value={profile.id}>{profile.name}</option>}</For>
          </select>
        </label>
      </Show>
    </div>
    <div class="pk-trainer-preview"><TrainerIdentity name={draft().name || "Treinador"} profile={draft()} />
      <span class="muted">{avatarFor(draft().avatar).name}</span></div>
    <label class="pk-avatar-filter">Filtrar avatares por região
      <select onChange={(event) => setFilter(event.currentTarget.value)}>
        <option value="">Todas as regiões</option>
        <For each={regionIds}>{(region) => <option value={region}>{regions[region].name}</option>}</For>
      </select>
    </label>
    <fieldset class="pk-avatar-grid">
      <legend class="sr-only">Avatares de treinador</legend>
      <For each={avatars.filter((avatar) => !avatar.region || !filter() || avatar.region === filter())}>{(avatar) =>
        <label class="pk-avatar-choice">
          <input type="radio" name="trainer-avatar" checked={draft().avatar === avatar.id} onChange={() => change({ avatar: avatar.id })} />
          <TrainerAvatar id={avatar.id} decorative />
          <strong>{avatar.name}</strong>
          <span class="muted">{avatar.game ?? "Emblema padrão"}</span>
        </label>}</For>
    </fieldset>
    <div class="pk-actions">
      <button class="primary" type="submit">Salvar perfil</button>
      <Show when={message()}><p role="alert">{message()}</p></Show>
    </div>
  </form>;
}
