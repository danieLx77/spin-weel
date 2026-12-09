import type { PostTeam } from "./post-team.ts";
import {
  allTypes, byPokemonId, generations, pokedex, starterTypes, types,
  type Pokemon, type PokemonType,
} from "./catalog.ts";

import type { PowerState, RoundPowers } from "./power-state.ts";
import type { ChallengeHistory, ChallengeProgress } from "./challenge-state.ts";

import type { TrainerProfile } from "./trainers.ts";

export const STORAGE_KEY = "volta:pokemon:v1";
export const MAX_TEAM_SIZE = 30;

export const filterControls = [
  ["legendary", "Permitir lendários"],
  ["mythical", "Permitir míticos"],
  ["ultraBeast", "Permitir Ultra Beasts"],
  ["paradox", "Permitir Pokémon Paradoxo"],
  ["regional", "Permitir formas regionais"],
  ["alternative", "Permitir formas alternativas"],
  ["uniqueTeam", "Impedir repetidos na mesma equipe"],
  ["uniqueAcrossTeams", "Impedir repetidos entre equipes"],
  ["uniqueDrawnType", "Retirar tipos já sorteados na equipe (modo Normal)"],
  ["uniqueLine", "Impedir a mesma linha evolutiva na equipe"],
] as const;
type FilterFlag = typeof filterControls[number][0];
export type Filters = Record<FilterFlag, boolean> & {
  generations: number[];
  types: PokemonType[];
  stage: "all" | "first" | "last";
};

export type DrawMode = "starter" | "normal";
export type DraftCandidate = { id: string; generation: number; type: PokemonType };
export type DraftProgress = { candidates: DraftCandidate[]; automatic: boolean };
export type Round = {
  mode: DrawMode | null;
  generation: number | null;
  type: PokemonType | null;
  result: string | null;
  draft?: string[];
  draftProgress?: DraftProgress;
  choice?: string;
  powers?: RoundPowers;
};
export type TeamMember = { drawId: string; pokemonId: string; drawnType?: PokemonType };
export type Player = { id: string; name: string; team: TeamMember[]; trainerId?: string };
export type HistoryEntry = TeamMember & {
  playerId: string;
  playerName: string;
  date: string;
  challenge?: ChallengeHistory;
  poweredRound?: Round;
};
export type Game = {
  version: 1;
  postTeam?: PostTeam;
  players: Player[];
  currentId: string;
  teamSize: number;
  filters: Filters;
  round: Round;
  history: HistoryEntry[];
  challenge?: ChallengeProgress;
  powers?: PowerState;
  trainers?: TrainerProfile[];
};

export const newRound = (mode: Round["mode"] = null): Round => ({
  mode, generation: null, type: null, result: null,
});

export function newGame(): Game {
  return {
    version: 1,
    players: [
      { id: "player-1", name: "Jogador 1", team: [] },
      { id: "player-2", name: "Jogador 2", team: [] },
    ],
    currentId: "player-1",
    teamSize: 6,
    filters: {
      generations: generations.map(({ id }) => id),
      types: [...allTypes],
      stage: "all",
      legendary: true,
      mythical: true,
      ultraBeast: true,
      paradox: true,
      regional: false,
      alternative: false,
      uniqueTeam: true,
      uniqueAcrossTeams: false,
      uniqueLine: false,
      uniqueDrawnType: false,
    },
    round: newRound(),
    history: [],
  };
}

export function nextPlayerId(players: Player[], afterId: string, limit: number) {
  const index = players.findIndex(({ id }) => id === afterId);
  for (let step = 1; step <= players.length; step++) {
    const player = players[(index + step) % players.length];
    if (player.team.length < limit) return player.id;
  }
  return players[index]?.id ?? players[0].id;
}

export const currentPlayer = (game: Game) => game.players.find(({ id }) => id === game.currentId)!;
export const complete = (game: Game) => game.players.every(({ team }) => team.length >= game.teamSize);
export const drawMode = (game: Game) => game.round.mode ?? (currentPlayer(game).team.length ? "normal" : "starter");

export function availableTypes(game: Game) {
  const enabled = game.filters.types;
  if (drawMode(game) === "starter") return enabled.filter((type) => starterTypes.includes(type));
  if (!game.filters.uniqueDrawnType) return enabled;
  const used = new Set(currentPlayer(game).team.map(({ pokemonId, drawnType }) => {
    const pokemon = byPokemonId.get(pokemonId);
    return drawnType ?? pokemon?.starter ?? pokemon?.types[0];
  }));
  return enabled.filter((type) => !used.has(type));
}

export function eligiblePokemon(game: Game, catalog: Pokemon[] = pokedex) {
  const { filters, round } = game;
  const { generation, type } = round;
  if (!generation || !type || !filters.generations.includes(generation) || !availableTypes(game).includes(type)) {
    return [];
  }
  const teamDex = new Set<number>();
  const otherDex = new Set<number>();
  const teamLines = new Set<number>();
  for (const player of game.players) {
    for (const member of player.team) {
      const pokemon = byPokemonId.get(member.pokemonId);
      if (!pokemon) continue;
      if (player.id === game.currentId) {
        teamDex.add(pokemon.dex);
        teamLines.add(pokemon.line);
      } else {
        otherDex.add(pokemon.dex);
      }
    }
  }
  return catalog.filter((p) => {
    if (p.generation !== generation || !p.types.includes(type)) return false;
    if (filters.uniqueTeam && teamDex.has(p.dex)) return false;
    if (filters.uniqueAcrossTeams && otherDex.has(p.dex)) return false;
    if (filters.uniqueLine && teamLines.has(p.line)) return false;
    if (drawMode(game) === "starter") return p.starter === type;
    return (filters.legendary || !p.legendary)
      && (filters.mythical || !p.mythical)
      && (filters.ultraBeast || !p.ultraBeast)
      && (filters.paradox || !p.paradox)
      && (filters.regional || p.form !== "regional")
      && (filters.alternative || p.form !== "alternative")
      && (filters.stage !== "first" || p.stage === 1)
      && (filters.stage !== "last" || p.final);
  });
}

export function resolveRound(game: Game): Game {
  const { round, filters } = game;
  if (round.generation === null) return game;
  if (!filters.generations.includes(round.generation)) {
    return { ...game, round: newRound(round.mode) };
  }
  if (round.type === null) return game;
  if (!availableTypes(game).includes(round.type)) {
    return { ...game, round: { ...round, type: null, result: null } };
  }
  const eligible = eligiblePokemon(game);
  const result = drawMode(game) === "starter"
    ? eligible[0]?.id ?? null
    : eligible.some((pokemon) => pokemon.id === round.result) ? round.result : null;
  return { ...game, round: { ...round, result } };
}

export function availableDrawId(game: Game, drawId: string) {
  return !!drawId.trim() && !game.history.some((entry) => entry.drawId === drawId) &&
    !game.players.some(({ team }) => team.some((member) => member.drawId === drawId));
}

export function confirmResult(game: Game, drawId: string, date: string): Game {
  const player = currentPlayer(game);
  const pokemonId = game.round.result;
  const drawnType = game.round.type;
  if (!pokemonId || !drawnType || player.team.length >= game.teamSize || !availableDrawId(game, drawId) ||
      !eligiblePokemon(game).some((p) => p.id === pokemonId)) return game;
  const member = { drawId, pokemonId, drawnType };
  const players = game.players.map((p) => p.id === player.id
    ? { ...p, team: [...p.team, member] }
    : p);
  return {
    ...game,
    players,
    currentId: nextPlayerId(players, player.id, game.teamSize),
    round: newRound(),
    history: [...game.history, { ...member, playerId: player.id, playerName: player.name, date }],
  };
}

export function undoMatchesLastDraw(game: Game) {
  const last = game.history.at(-1);
  if (!last) return true;
  const owners = game.players.flatMap((player) => player.team
    .filter((member) => member.drawId === last.drawId)
    .map((member) => ({ player, member })));
  return game.history.findIndex(({ drawId }) => drawId === last.drawId) === game.history.length - 1 &&
    (owners.length === 0 || (owners.length === 1 && owners[0].player.id === last.playerId &&
      owners[0].member.pokemonId === last.pokemonId));
}

export function undoResult(game: Game): Game {
  const last = game.history.at(-1);
  if (!last || !undoMatchesLastDraw(game)) return game;
  const players = game.players.map((p) => {
    if (p.id !== last.playerId) return p;
    const index = p.team.findIndex(({ drawId }) => drawId === last.drawId);
    return index < 0 ? p : { ...p, team: [...p.team.slice(0, index), ...p.team.slice(index + 1)] };
  });
  const player = players.find(({ id }) => id === last.playerId);
  return {
    ...game,
    players,
    currentId: player && player.team.length < game.teamSize ? player.id : game.currentId,
    history: game.history.slice(0, -1),
    round: newRound(),
  };
}

export function updateTeams(game: Game, players: Player[], teamSize = game.teamSize): Game {
  const active = players.find(({ id }) => id === game.currentId);
  return {
    ...game,
    players,
    teamSize,
    currentId: active && active.team.length < teamSize
      ? active.id
      : nextPlayerId(players, game.currentId, teamSize),
    round: newRound(),
  };
}

function validClassicRound(game: Game) {
  return (game.round.generation === null || game.filters.generations.includes(game.round.generation)) &&
    (game.round.type === null || !!game.round.generation && availableTypes(game).includes(game.round.type)) &&
    (game.round.result === null || eligiblePokemon(game).some((p) => p.id === game.round.result));
}

function validDrawReferences(game: Game) {
  const draws = new Map(game.history.map((entry) => [entry.drawId, entry]));
  const owners = new Map(game.history.map(({ drawId, playerId }) => [drawId, playerId]));
  const uses = game.powers?.uses;
  if (Array.isArray(uses)) {
    for (const use of uses) {
      if (use?.item === "cable" && use.trade) {
        owners.set(use.trade.offer, use.beneficiary);
        owners.set(use.trade.request, use.owner);
      }
    }
  }
  if (Array.isArray(game.postTeam?.uses)) {
    for (const use of game.postTeam.uses) {
      if (use?.item === "cable" && use.offer && use.request && use.target) {
        owners.set(use.offer, use.target);
        owners.set(use.request, use.owner);
      }
    }
  }
  const seen = new Set<string>();
  return draws.size === game.history.length && game.players.every(({ id, team }) => team.every((member) => {
    if (seen.has(member.drawId)) return false;
    seen.add(member.drawId);
    const entry = draws.get(member.drawId);
    return !entry || (entry.pokemonId === member.pokemonId && owners.get(member.drawId) === id &&
      (entry.drawnType === undefined || member.drawnType === undefined || entry.drawnType === member.drawnType));
  }));
}

export function validFilters(value: unknown): value is Filters {
  const filters = value as Filters | null;
  return !!filters && filterControls.every(([key]) => typeof filters[key] === "boolean") &&
    Array.isArray(filters.generations) && new Set(filters.generations).size === filters.generations.length &&
    filters.generations.every((id) => generations.some((generation) => generation.id === id)) &&
    Array.isArray(filters.types) && new Set(filters.types).size === filters.types.length &&
    filters.types.every((type) => allTypes.includes(type)) && ["all", "first", "last"].includes(filters.stage);
}

export function restoreGame(raw: string | null, validRound = validClassicRound): Game {
  if (raw === null) return newGame();
  const game = JSON.parse(raw) as Game;
  if (game?.filters && game.filters.uniqueDrawnType === undefined) game.filters.uniqueDrawnType = false;
  const validMember = (m: TeamMember) => !!m && typeof m.drawId === "string" && !!m.drawId.trim() && byPokemonId.has(m.pokemonId) &&
    (m.drawnType === undefined || allTypes.includes(m.drawnType));
  if (game?.version !== 1 || !Array.isArray(game.players) || game.players.length < 2 ||
      !game.players.every((p) => p && typeof p.id === "string" && !!p.id.trim() && typeof p.name === "string" &&
        Array.isArray(p.team) && p.team.every(validMember)) ||
      new Set(game.players.map(({ id }) => id)).size !== game.players.length ||
      !game.players.some(({ id }) => id === game.currentId) ||
      !Number.isInteger(game.teamSize) || game.teamSize < 1 || game.teamSize > MAX_TEAM_SIZE ||
      game.players.some(({ team }) => team.length > game.teamSize) ||
      !Array.isArray(game.history) || !game.history.every((entry) => validMember(entry) &&
        typeof entry.playerId === "string" && !!entry.playerId.trim() && typeof entry.playerName === "string" &&
        typeof entry.date === "string" && Number.isFinite(Date.parse(entry.date))) || !validDrawReferences(game) ||
      !validFilters(game.filters) ||
      !game.round || ![null, "starter", "normal"].includes(game.round.mode) ||
      !validRound(game)) {
    throw new Error("O progresso do Modo Pokémon não pôde ser lido.");
  }
  return game;
}

export function teamsText(game: Game) {
  return game.players.map((player) => {
    const team = player.team.map(({ pokemonId }) => {
      const p = byPokemonId.get(pokemonId)!;
      return `- #${String(p.dex).padStart(4, "0")} ${p.name} · ${generations[p.generation - 1].name} · ${p.types.map((type) => types[type].name).join(" / ")}`;
    });
    return [player.name, ...team].join("\n");
  }).join("\n\n");
}
