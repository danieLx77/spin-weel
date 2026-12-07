import { byPokemonId, types } from "./catalog.ts";
import { challenges } from "./challenge-config.ts";
import { complete, MAX_TEAM_SIZE, type Game } from "./rules.ts";
import { isRegion, type RegionalTheme } from "./regions.ts";
import { summarizeRoster, type AnalyzedMember } from "./team-analysis.ts";
import { readTrainers, trainerFor, type TrainerProfile } from "./trainers.ts";

export const TRAINER_HISTORY_KEY = "volta:pokemon:trainer-history:v1";
export const HISTORY_LIMIT = 50;
const HISTORY_SIZE_LIMIT = 524288;

export type TrainerSnapshot = {
  id: string;
  date: string;
  challenge: string;
  settings: Pick<Game, "filters"> & { challenge?: Omit<NonNullable<Game["challenge"]>, "target" | "mirror">; powers?: NonNullable<Game["powers"]>["config"] };
  theme: RegionalTheme;
  capacity: number;
  complete: boolean;
  teams: { playerId: string; profile: TrainerProfile; pokemon: string[]; bst: { total: number; average: number | null } }[];
};

export function snapshot(game: Game, theme: RegionalTheme, id: string, date: string): TrainerSnapshot {
  const { challenge } = game;
  const rules = challenge && { id: challenge.id, settings: challenge.settings, types: challenge.types, generations: challenge.generations };
  return {
    id, date, theme, complete: complete(game), capacity: game.teamSize,
    challenge: challenges[game.challenge?.id ?? "classic"].name,
    settings: structuredClone({ filters: game.filters, challenge: rules, powers: game.powers?.config }),
    teams: game.players.map((player) => {
      const { bst } = summarizeRoster(player.team);
      return { playerId: player.id, profile: trainerFor(game, player), pokemon: player.team.map(({ pokemonId }) => pokemonId),
        bst: { total: bst.total, average: bst.average } };
    }),
  };
}

export function readTrainerHistory(raw: string | null): TrainerSnapshot[] {
  if (raw === null) return [];
  const records = JSON.parse(raw) as TrainerSnapshot[];
  if (!Array.isArray(records) || !records.every((record) => record && typeof record.id === "string" &&
    Number.isFinite(Date.parse(record.date)) && typeof record.challenge === "string" && record.settings &&
    Number.isInteger(record.capacity) && record.capacity >= 1 && record.capacity <= MAX_TEAM_SIZE &&
    typeof record.complete === "boolean" && Array.isArray(record.teams) && record.teams.length >= 2 &&
    record.teams.every((team) => team && typeof team.playerId === "string" &&
      typeof team.profile?.name === "string" && Array.isArray(team.pokemon) && team.pokemon.length <= record.capacity &&
      team.pokemon.every((id) => byPokemonId.has(id)) && Number.isFinite(team.bst?.total) &&
      (team.bst.average === null || Number.isFinite(team.bst.average))))) throw new Error("Histórico inválido.");
  return records.map((record) => ({ ...record, theme: isRegion(record.theme) ? record.theme : "volta",
    teams: record.teams.map((team) => {
      const sanitized = readTrainers([{ ...team.profile, id: team.playerId }])[0];
      return { ...team, profile: { ...sanitized, id: team.profile.id ?? "", name: team.profile.name,
        avatar: sanitized?.avatar ?? "neutral", color: sanitized?.color ?? "indigo" } };
    }) }));
}

export function addTrainerSnapshot(records: TrainerSnapshot[], record: TrainerSnapshot) {
  const { id: _id, date: _date, ...contents } = record;
  const signature = JSON.stringify(contents);
  if (records.some(({ id, date, ...existing }) => JSON.stringify(existing) === signature)) {
    throw new Error("Esta dinâmica já está salva com as mesmas equipes e configurações.");
  }
  if (records.length >= HISTORY_LIMIT) throw new Error("Limite de 50 registros. Exclua um registro em Equipes anteriores para liberar espaço.");
  const next = [record, ...records];
  if (JSON.stringify(next).length > HISTORY_SIZE_LIMIT) {
    throw new Error("O histórico atingiu o limite de espaço. Você pode baixar o cartão ou excluir registros para liberar espaço.");
  }
  return next;
}

export const formatBST = (value: number | null) =>
  value === null ? "—" : new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 1 }).format(value);

export function roster(team: TrainerSnapshot["teams"][number]): AnalyzedMember[] {
  return summarizeRoster(team.pokemon.map((pokemonId, slot) => ({ pokemonId, drawId: String(slot) }))).members;
}

export function snapshotText(record: TrainerSnapshot) {
  return [
    `${record.challenge} · ${record.complete ? "Equipes completas" : "Equipes incompletas"} · ${new Date(record.date).toLocaleDateString("pt-BR")}`,
    ...record.teams.map((team) => [`${team.profile.name} · ${team.pokemon.length}/${record.capacity} · BST ${formatBST(team.bst.total)} / média ${formatBST(team.bst.average)}`,
      ...roster(team).map(({ pokemon, bst }) => `- ${pokemon.name} · ${pokemon.types.map((type) => types[type].name).join(" / ")} · BST ${bst}`)].join("\n")),
  ].join("\n\n");
}
