import { For, createMemo } from "solid-js";
import { avatarFor } from "./trainer-avatars";
import { avatarSize, getAvatarArt } from "./trainer-avatar-art";
import { trainerColor, type TrainerDetails } from "./trainers";

export function TrainerAvatar(props: { id?: string; decorative?: boolean }) {
  const savedAvatar = createMemo(() => avatarFor(props.id));
  const art = createMemo(() => getAvatarArt(savedAvatar().id));
  return <svg class="pk-trainer-avatar" data-avatar={savedAvatar().id} data-avatar-art={art().id}
    width={avatarSize} height={avatarSize} viewBox={`0 0 ${avatarSize} ${avatarSize}`} shape-rendering="crispEdges"
    role={props.decorative ? undefined : "img"} aria-hidden={props.decorative || undefined}
    aria-label={props.decorative ? undefined : `Avatar: ${art().name}`} style={{ "--avatar-tint": art().tint }}>
    <For each={art().runs}>{({ x, y, width, color }) => <rect x={x} y={y} width={width} height="1" fill={color} />}</For>
  </svg>;
}

export function TrainerIdentity(props: { name: string; profile?: TrainerDetails }) {
  return <span class="pk-trainer-identity" style={{ "--trainer-accent": trainerColor(props.profile?.color).value }}>
    <TrainerAvatar id={props.profile?.avatar} decorative /><span>{props.name}</span>
  </span>;
}
