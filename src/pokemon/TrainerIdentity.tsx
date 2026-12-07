import { For } from "solid-js";
import { avatarFor, avatarPixels } from "./trainer-avatars";
import { regionTheme } from "./regions";
import { trainerColor, type TrainerDetails } from "./trainers";

export function TrainerAvatar(props: { id?: string; decorative?: boolean }) {
  const avatar = () => avatarFor(props.id);
  const palette = () => regionTheme(avatar().region ?? "volta");
  return <svg class="pk-trainer-avatar" data-avatar={avatar().id} viewBox="0 0 12 12" shape-rendering="crispEdges"
    role={props.decorative ? undefined : "img"} aria-hidden={props.decorative || undefined}
    aria-label={props.decorative ? undefined : `Emblema de treinador: ${avatar().name}`}>
    <rect width="12" height="12" rx="2" fill={palette().tint} />
    <For each={avatarPixels(avatar())}>{([x, y]) => <rect x={x + 2} y={y + 2} width="1" height="1" fill={palette().accent} />}</For>
  </svg>;
}

export function TrainerIdentity(props: { name: string; profile?: TrainerDetails }) {
  return <span class="pk-trainer-identity" style={{ "--trainer-accent": trainerColor(props.profile?.color).value }}>
    <TrainerAvatar id={props.profile?.avatar} decorative /><span>{props.name}</span>
  </span>;
}
