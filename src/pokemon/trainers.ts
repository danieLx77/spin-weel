import type { Game, Player } from "./rules.ts";
import { isRegion, type RegionId } from "./regions.ts";
import { avatarFor } from "./trainer-avatars.ts";

export const trainerColors = [
  { id: "indigo", name: "Índigo", value: "#454f9b" },
  { id: "berry", name: "Framboesa", value: "#a13259" },
  { id: "pine", name: "Pinheiro", value: "#17684e" },
  { id: "ocean", name: "Oceano", value: "#1d6281" },
  { id: "amber", name: "Âmbar", value: "#865718" },
  { id: "violet", name: "Violeta", value: "#703f9b" },
] as const;

export type TrainerDetails = { avatar: string; color: string; region?: RegionId };
export type TrainerProfile = TrainerDetails & { id: string; name: string };
export const trainerColor = (id?: string) => trainerColors.find((color) => color.id === id) ?? trainerColors[0];

export function trainerFor(game: Pick<Game, "trainers">, player?: Player): TrainerProfile {
  const profile = game.trainers?.find(({ id }) => id === player?.trainerId);
  return { id: profile?.id ?? "", name: player?.name ?? "", avatar: avatarFor(profile?.avatar).id,
    color: trainerColor(profile?.color).id, region: isRegion(profile?.region) ? profile.region : undefined };
}

export function readTrainers(value: unknown): TrainerProfile[] {
  if (!Array.isArray(value)) return [];
  const ids = new Set<string>();
  return value.flatMap((item) => {
    if (!item || typeof item.id !== "string" || !item.id || ids.has(item.id) ||
        typeof item.name !== "string" || !item.name.trim()) return [];
    ids.add(item.id);
    return [{ id: item.id, name: item.name.trim().slice(0, 60), avatar: avatarFor(item.avatar).id,
      color: trainerColor(item.color).id, region: isRegion(item.region) ? item.region : undefined }];
  });
}

export function reusableTrainers(game: Game, playerId: string) {
  const occupied = new Set(game.players.filter(({ id }) => id !== playerId).map(({ trainerId }) => trainerId));
  return (game.trainers ?? []).filter(({ id }) => !occupied.has(id));
}

export function editTrainer(game: Game, playerId: string, profile: TrainerProfile, newId: string): Game {
  const player = game.players.find(({ id }) => id === playerId);
  const name = profile.name.trim().slice(0, 60);
  if (!player || !name || (profile.id && !reusableTrainers(game, playerId).some(({ id }) => id === profile.id))) return game;
  const entry = { id: profile.id || newId, name, avatar: avatarFor(profile.avatar).id,
    color: trainerColor(profile.color).id, region: isRegion(profile.region) ? profile.region : undefined };
  const trainers = [...(game.trainers ?? []).filter(({ id }) => id !== entry.id), entry];
  return { ...game, trainers, players: game.players.map((p) => p.id === playerId
    ? { ...p, name, trainerId: entry.id } : p) };
}

export function renameTrainer(game: Game, playerId: string, name: string): Game {
  const trainerId = game.players.find(({ id }) => id === playerId)?.trainerId;
  return { ...game, trainers: game.trainers?.map((profile) => profile.id === trainerId ? { ...profile, name } : profile),
    players: game.players.map((player) => player.id === playerId ? { ...player, name } : player) };
}
