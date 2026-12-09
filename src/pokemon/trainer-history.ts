import { allTypes, byPokemonId, types } from "./catalog.ts";
import { challenges, isChallengeId, isChallengeSettings } from "./challenge-config.ts";
import { complete, MAX_TEAM_SIZE, validFilters, type Game } from "./rules.ts";
import { validPowerConfig } from "./power-state.ts";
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
  postTeam?: Pick<NonNullable<Game["postTeam"]>, "phase" | "original" | "uses">;
  teams: { playerId: string; profile: TrainerProfile; pokemon: string[]; bst: { total: number; average: number | null } }[];
};

export function snapshot(game: Game, theme: RegionalTheme, id: string, date: string): TrainerSnapshot {
  const { challenge } = game;
  const rules = challenge && { id: challenge.id, settings: challenge.settings, types: challenge.types, generations: challenge.generations };
  return {
    id, date, theme,
    ...(game.postTeam && { postTeam: structuredClone({
      phase: game.postTeam.phase, original: game.postTeam.original, uses: game.postTeam.uses,
    }) }),
    complete: complete(game), capacity: game.teamSize,
    challenge: challenges[game.challenge?.id ?? "classic"].name,
    settings: structuredClone({ filters: game.filters, challenge: rules, powers: game.powers?.config }),
    teams: game.players.map((player) => {
      const { bst } = summarizeRoster(player.team);
      return { playerId: player.id, profile: trainerFor(game, player), pokemon: player.team.map(({ pokemonId }) => pokemonId),
        bst: { total: bst.total, average: bst.average } };
    }),
  };
}

function validAssignments(map: unknown, allowed: Set<string>, check: (value: unknown) => boolean) {
  return !!map && typeof map === "object" && !Array.isArray(map) &&
    Object.entries(map).every(([id, value]) => allowed.has(id) && check(value));
}

function normalizeRecord(value: unknown): TrainerSnapshot | undefined {
  const record = value as TrainerSnapshot | null;
  if (!record || typeof record.id !== "string" || !record.id.trim() ||
      typeof record.date !== "string" || !Number.isFinite(Date.parse(record.date)) ||
      !Object.values(challenges).some(({ name }) => name === record.challenge) ||
      !Number.isInteger(record.capacity) || record.capacity < 1 || record.capacity > MAX_TEAM_SIZE ||
      !record.settings || !Array.isArray(record.teams) || record.teams.length < 2) return;
  let filters = record.settings.filters;
  if (filters && filters.uniqueDrawnType === undefined) filters = { ...filters, uniqueDrawnType: false };
  if (!validFilters(filters)) return;
  const playerIds = new Set<string>();
  const profileIds = new Set<string>();
  const teams: TrainerSnapshot["teams"] = [];
  for (const team of record.teams) {
    if (!team || typeof team.playerId !== "string" || !team.playerId.trim() || playerIds.has(team.playerId) ||
        typeof team.profile?.name !== "string" || !team.profile.name.trim() ||
        !Array.isArray(team.pokemon) || team.pokemon.length > record.capacity ||
        !team.pokemon.every((id) => byPokemonId.has(id))) return;
    playerIds.add(team.playerId);
    const cleaned = readTrainers([{ ...team.profile, id: team.playerId }])[0];
    if (!cleaned) return;
    const id = typeof team.profile.id === "string" ? team.profile.id.trim() : "";
    if (id && profileIds.has(id)) return;
    if (id) profileIds.add(id);
    const profile = { ...cleaned, id, name: team.profile.name };
    const { bst } = summarizeRoster(team.pokemon.map((pokemonId, slot) => ({ pokemonId, drawId: String(slot) })));
    teams.push({ playerId: team.playerId, profile, pokemon: team.pokemon, bst: { total: bst.total, average: bst.average } });
  }
  const { challenge, powers } = record.settings;
  if (powers !== undefined && !validPowerConfig(powers)) return;
  if (challenge !== undefined && (!challenge || !isChallengeId(challenge.id) ||
      challenges[challenge.id].name !== record.challenge || !isChallengeSettings(challenge.settings) ||
      !validAssignments(challenge.types, playerIds, (value) => allTypes.some((type) => type === value)) ||
      !validAssignments(challenge.generations, playerIds, (value) => typeof value === "number" && Number.isInteger(value) && value >= 1 && value <= 9))) return;
  return {
    ...record,
    settings: { filters, challenge, powers },
    theme: isRegion(record.theme) ? record.theme : "volta",
    complete: teams.every(({ pokemon }) => pokemon.length === record.capacity),
    teams,
  };
}

export function recoverTrainerHistory(raw: string | null) {
  const data = JSON.parse(raw ?? "[]");
  const records: TrainerSnapshot[] = [];
  const ids = new Set<string>();
  let repaired = 0;
  const legacy = Array.isArray(data);
  if (!legacy && (data?.version !== 1 || !Array.isArray(data.records) || !Array.isArray(data.quarantine))) {
    throw new Error("Histórico inválido.");
  }
  const quarantine: unknown[] = legacy ? [] : [...data.quarantine];
  for (const entry of legacy ? data : data.records) {
    const valid = normalizeRecord(entry);
    if (!valid || ids.has(valid.id)) {
      quarantine.push(entry);
      continue;
    }
    if (JSON.stringify(valid) !== JSON.stringify(entry)) repaired++;
    records.push(valid);
    ids.add(valid.id);
  }
  return { records, quarantine, repaired };
}

export function readTrainerHistory(raw: string | null) {
  const history = recoverTrainerHistory(raw);
  if (history.quarantine.length && !history.records.length) throw new Error("Histórico inválido.");
  return history.records;
}

export function packTrainerHistory(records: TrainerSnapshot[], quarantine: unknown[]) {
  return JSON.stringify(quarantine.length ? { version: 1, records, quarantine } : records);
}

export function addTrainerSnapshot(records: TrainerSnapshot[], record: TrainerSnapshot, quarantine: unknown[] = []) {
  const { id: _id, date: _date, ...contents } = record;
  const signature = JSON.stringify(contents);
  if (records.some(({ id, date, ...existing }) => JSON.stringify(existing) === signature)) {
    throw new Error("Esta dinâmica já está salva com as mesmas equipes e configurações.");
  }
  if (records.length >= HISTORY_LIMIT) throw new Error("Limite de 50 registros. Exclua um registro em Equipes anteriores para liberar espaço.");
  const next = [record, ...records];
  if (packTrainerHistory(next, quarantine).length > HISTORY_SIZE_LIMIT) {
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
