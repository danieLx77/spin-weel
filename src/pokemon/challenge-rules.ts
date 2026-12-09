import { allTypes, byPokemonId, pokedex, type Pokemon, type PokemonType } from "./catalog.ts";
import { randomIndex } from "../logic.mjs";
import {
  availableDrawId, availableTypes, complete, confirmResult, currentPlayer, drawMode, eligiblePokemon, newRound, nextPlayerId,
  resolveRound, restoreGame, undoResult, updateTeams, type DraftCandidate, type DrawMode, type Game, type Player, type Round,
} from "./rules.ts";
import { isChallengeId, isChallengeSettings, type ChallengeId, type ChallengeSettings } from "./challenge-config.ts";
import type { ChallengeProgress, Combination, SharedRound } from "./challenge-state.ts";

import { powerIdentity } from "./power-state.ts";

type RandomIndex = (length: number) => number;
const catalogByPair = new Map<string, Pokemon[]>();
const pairKey = (generation: number, type: PokemonType) => `${generation}:${type}`;
for (const pokemon of pokedex) {
  for (const type of pokemon.types) {
    const key = pairKey(pokemon.generation, type);
    const pool = catalogByPair.get(key);
    if (pool) pool.push(pokemon);
    else catalogByPair.set(key, [pokemon]);
  }
}

export function draftIdentity(game: Game, pokemon: Pokemon) {
  return game.challenge?.settings.useRepeatFilters && (game.filters.uniqueTeam || game.filters.uniqueAcrossTeams)
    ? String(pokemon.dex) : pokemon.id;
}

export function draftGroups(pool: readonly Pokemon[], identity: (pokemon: Pokemon) => string) {
  const groups = new Map<string, Pokemon[]>();
  for (const pokemon of new Map(pool.map((entry) => [entry.id, entry])).values()) {
    const key = identity(pokemon);
    const group = groups.get(key);
    if (group) group.push(pokemon);
    else groups.set(key, [pokemon]);
  }
  return groups;
}

export function sampleDraft(
  pool: readonly Pokemon[], size: number, index: RandomIndex = randomIndex, identity = (pokemon: Pokemon) => pokemon.id,
) {
  // Draw uniformly over the configured identities, then over that identity's eligible forms.
  const remaining = [...draftGroups(pool, identity).values()];
  const picks = Math.min(size, remaining.length);
  for (let i = 0; i < picks; i++) {
    const selected = i + index(remaining.length - i);
    [remaining[i], remaining[selected]] = [remaining[selected], remaining[i]];
  }
  return remaining.slice(0, picks).map((forms) => forms[forms.length === 1 ? 0 : index(forms.length)].id);
}

export function rainbowTypes(player: Player, mode: ChallengeSettings["rainbow"]) {
  return new Set(player.team.flatMap(({ pokemonId }) => {
    const types = byPokemonId.get(pokemonId)?.types ?? [];
    return mode === "off" ? [] : mode === "primary" ? types.slice(0, 1) : types;
  }));
}

export function rivalTargets(game: Game, actor = game.currentId) {
  const start = game.players.findIndex(({ id }) => id === actor);
  return Array.from({ length: game.players.length - 1 }, (_, i) => game.players[(start + i + 1) % game.players.length])
    .filter(({ team }) => team.length < game.teamSize);
}

export function recipient(game: Game) {
  const state = game.challenge;
  if (!state || state.settings.rival === "off") return currentPlayer(game);
  const targets = rivalTargets(game);
  return state.settings.rival === "manual" && game.players.length > 2
    ? targets.find(({ id }) => id === state.target)
    : targets[0];
}

function filterFor(game: Game, player: Player, mode: DrawMode, pair: Combination) {
  const state = game.challenge!;
  const rule = state.settings;
  if (state.generations[player.id] && state.generations[player.id] !== pair.generation) return [];
  if (state.types[player.id] && state.types[player.id] !== pair.type) return [];
  if (mode === "starter" && rule.category !== "any") return [];
  const used = rainbowTypes(player, rule.rainbow);
  if (rule.rainbow === "all" && used.has(pair.type)) return [];
  const base = game.filters;
  const uniqueAcrossTeams = (rule.useRepeatFilters && base.uniqueAcrossTeams) || (rule.mirror && rule.mirrorUnique);
  const projected = {
    ...game, currentId: player.id, round: { ...newRound(mode), ...pair },
    filters: { ...base, uniqueAcrossTeams, uniqueTeam: rule.useRepeatFilters && base.uniqueTeam },
  };
  return eligiblePokemon(projected, catalogByPair.get(pairKey(pair.generation, pair.type)) ?? []).filter((pokemon) =>
    (!rule.little || pokemon.stage === 1 && !pokemon.final) &&
    (rule.category === "any" || (rule.category !== "mythical" && pokemon.legendary) ||
      (rule.category !== "legendary" && pokemon.mythical)) &&
    (rule.rainbow === "off" || !(rule.rainbow === "primary" ? pokemon.types.slice(0, 1) : pokemon.types).some((type) => used.has(type))));
}

/** Match teams to distinct numbers without trying every possible combination. */
function distinctAssignment(options: number[][]) {
  const assigned = new Map<number, number>();
  function find(row: number, seen: Set<number>): boolean {
    for (const value of options[row]) {
      if (seen.has(value)) continue;
      seen.add(value);
      const owner = assigned.get(value);
      if (owner === undefined || find(owner, seen)) {
        assigned.set(value, row);
        return true;
      }
    }
    return false;
  }
  return options.every((_, row) => find(row, new Set())) ? new Map([...assigned].map(([value, row]) => [row, value])) : null;
}

function mirrorPlayers(game: Game) {
  const shared = game.challenge?.mirror;
  const ids = shared?.participants.filter((id) => !shared.confirmed.includes(id));
  return game.players.filter((player) => player.team.length < game.teamSize && (!ids || ids.includes(player.id)));
}

function poolFor(game: Game, player: Player, mode: DrawMode, pair: Combination) {
  const pool = game.challenge ? filterFor(game, player, mode, pair)
    : eligiblePokemon({ ...game, currentId: player.id, round: { ...newRound(mode), ...pair } },
      catalogByPair.get(pairKey(pair.generation, pair.type)) ?? []);
  const state = game.challenge;
  if (!pool.length || !state?.settings.mirror) return pool;
  const others = mirrorPlayers(game).filter(({ id }) => id !== player.id);
  const pools = others.map((other) => filterFor(game, other, mode, pair));
  if (pools.some((other) => !other.length)) return [];
  if (!state.settings.mirrorUnique && !(state.settings.useRepeatFilters && game.filters.uniqueAcrossTeams)) return pool;
  const numbers = pools.map((other) => [...new Set(other.map(({ dex }) => dex))]);
  const viable = new Map<number, boolean>();
  return pool.filter(({ dex }) => {
    if (!viable.has(dex)) viable.set(dex, Boolean(distinctAssignment(numbers.map((other) => other.filter((value) => value !== dex)))));
    return viable.get(dex);
  });
}

const combinationsCache = new WeakMap<Game, Map<DrawMode, Combination[]>>();
function draftPool(game: Game, player: Player, mode: DrawMode, pair: Combination) {
  const pool = withoutVeto(game, poolFor(game, player, mode, pair));
  const previous = game.round.draftProgress?.candidates;
  if (mode !== "normal" || !previous?.length || game.round.draft) return pool;
  const excluded = new Set(previous.map(({ id }) => draftIdentity(game, byPokemonId.get(id)!)));
  return pool.filter((pokemon) => !excluded.has(draftIdentity(game, pokemon)));
}

export function playableCombinations(game: Game, mode: DrawMode) {
  let byMode = combinationsCache.get(game);
  if (!byMode) {
    byMode = new Map();
    combinationsCache.set(game, byMode);
  }
  const cached = byMode.get(mode);
  if (cached) return cached;
  const player = recipient(game);
  const shared = game.challenge?.mirror;
  const generations = shared ? [shared.generation] : game.filters.generations;
  const types = shared ? [shared.type] : game.filters.types;
  const combinations = player && !complete(game) ? generations.flatMap((generation) => types
    .filter((type) => draftPool(game, player, mode, { generation, type }).length)
    .map((type) => ({ generation, type }))) : [];
  byMode.set(mode, combinations);
  return combinations;
}

export function turnMode(game: Game): DrawMode {
  if (!game.challenge) return drawMode(game);
  const shared = game.challenge.mirror;
  if (shared) return shared.mode;
  if (game.round.mode) return game.round.mode;
  const player = recipient(game);
  const opening = player && !player.team.length &&
    (!game.challenge.settings.mirror || mirrorPlayers(game).every(({ team }) => !team.length));
  return opening && playableCombinations(game, "starter").length ? "starter" : "normal";
}

function withoutVeto(game: Game, pool: Pokemon[]) {
  const veto = game.round.powers?.veto;
  const pokemon = veto && byPokemonId.get(veto);
  return pokemon ? pool.filter((entry) => powerIdentity(game, entry) !== powerIdentity(game, pokemon)) : pool;
}

export function canReceiveTrade(game: Game, player: Player, member: Player["team"][number]) {
  const pokemon = byPokemonId.get(member.pokemonId);
  if (!pokemon) return false;
  const drawn = member.drawnType ?? pokemon.types[0];
  const type = game.challenge?.types[player.id] ?? drawn;
  const team = { ...player, team: player.team.filter(({ drawId }) => drawId !== member.drawId) };
  const projected = {
    ...game, currentId: player.id,
    players: game.players.map((entry) => entry.id === player.id ? team : entry),
    round: { ...newRound("normal"), generation: pokemon.generation, type },
  };
  if (!availableTypes(projected).includes(drawn)) return false;
  return poolFor({ ...projected, filters: { ...projected.filters, uniqueDrawnType: false } }, team, "normal", { generation: pokemon.generation, type })
    .some(({ id }) => id === pokemon.id);
}

export function turnOptions(game: Game) {
  const mode = turnMode(game);
  if (!game.challenge) return {
    mode, generations: game.filters.generations, types: availableTypes(game), candidates: withoutVeto(game, eligiblePokemon(game)),
    fixedGeneration: undefined, fixedType: undefined,
  };
  const player = recipient(game);
  const combinations = playableCombinations(game, mode);
  const shared = game.challenge.mirror;
  const generation = game.round.generation;
  const type = game.round.type;
  return {
    mode, generations: [...new Set(combinations.map((pair) => pair.generation))],
    types: [...new Set(combinations.filter((pair) => !generation || pair.generation === generation).map((pair) => pair.type))],
    candidates: player && generation && type ? draftPool(game, player, mode, { generation, type }) : [],
    fixedGeneration: shared?.generation ?? (player && game.challenge.generations[player.id]),
    fixedType: shared?.type ?? (player && game.challenge.types[player.id]),
  };
}

export function resolveTurn(game: Game): Game {
  if (!game.challenge) return resolveRound(game);
  const view = turnOptions(game);
  const player = recipient(game);
  if (!player || complete(game)) return game;
  const generation = view.fixedGeneration ?? game.round.generation;
  const type = generation ? view.fixedType ?? game.round.type : null;
  const round = { ...game.round, generation, type };
  if (!generation || !type) return { ...game, round };
  const existing = game.challenge.mirror;
  const pair = { generation, type };
  const pool = poolFor(game, player, view.mode, pair);
  if (!pool.length) return { ...game, round };
  const mirror = game.challenge.settings.mirror && !existing ? {
    ...pair, id: game.history.length + 1, participants: mirrorPlayers(game).map(({ id }) => id), confirmed: [], mode: view.mode,
  } : existing;
  return {
    ...game, challenge: { ...game.challenge, mirror },
    round: { ...round, result: view.mode === "starter" ? pool[0].id : round.result },
  };
}

export function setChallengeTarget(game: Game, target: string) {
  if (!game.challenge || game.challenge.settings.rival !== "manual" || game.players.length <= 2 || game.round.draftProgress?.candidates.length ||
      (game.round.generation && !turnOptions(game).fixedGeneration) || game.round.type || game.round.result ||
      (target && !rivalTargets(game).some(({ id }) => id === target))) return game;
  return resolveTurn({ ...game, round: newRound(), challenge: { ...game.challenge, target: target || null } });
}

export const draftSize = (game: Game) => turnMode(game) === "normal" ? game.challenge?.settings.draft ?? 0 : 0;

export const trueDraftSize = (game: Game) => draftSize(game) ? 3 : 0;

export function draftCandidatePool(game: Game, candidate: DraftCandidate) {
  const player = recipient(game);
  return player ? poolFor(game, player, "normal", candidate) : [];
}

function draftChoiceRound(game: Game, choice: string) {
  const candidate = game.round.draftProgress?.candidates.find(({ id }) => id === choice);
  if (!candidate) return game.round.draftProgress ? undefined :
    turnOptions(game).candidates.some(({ id }) => id === choice) ? game.round : undefined;
  if (!draftCandidatePool(game, candidate).some(({ id }) => id === choice)) return;
  return { ...game.round, generation: candidate.generation, type: candidate.type };
}

function finishDraft(game: Game, candidates: DraftCandidate[]): Game {
  return {
    ...game, round: { ...game.round, result: null, draft: candidates.map(({ id }) => id),
      draftProgress: { candidates, automatic: false } },
  };
}

export function commitDraftSpin(game: Game, round: Round, automatic: boolean): Game {
  const size = trueDraftSize(game);
  if (!size || game.round.draft || game.round.result) return game;
  const view = turnOptions(game);
  const { generation, type, result } = round;
  if (!generation || !view.generations.includes(generation)) return game;
  if (game.round.generation && generation !== game.round.generation) return game;
  if (type && (!game.round.generation || !view.types.includes(type))) return game;
  if (game.round.type && type !== game.round.type) return game;
  const progress = { candidates: game.round.draftProgress?.candidates ?? [], automatic };
  const next = { ...game, round: { ...round, draftProgress: progress } };
  if (!result) return resolveTurn(next);
  if (!type || !view.candidates.some(({ id }) => id === result)) return game;
  const candidates = [...progress.candidates, { id: result, generation, type }];
  if (candidates.length === size) return finishDraft(next, candidates);
  const fresh = resolveTurn({
    ...next,
    round: { ...newRound("normal"), draftProgress: { candidates, automatic } },
  });
  return playableCombinations(fresh, "normal").length ? fresh : finishDraft(next, candidates);
}

export function recordWheelResult(game: Game, round: Round, candidates?: string[]) {
  if (candidates?.length) return { ...game, round: { ...round, draft: candidates, result: null } };
  return resolveTurn({ ...game, round });
}

export function selectDraft(game: Game, choice: string) {
  if (!game.round.draft?.includes(choice) || game.round.result || !draftChoiceRound(game, choice)) return game;
  return { ...game, round: { ...game.round, choice } };
}

export function confirmDraftChoice(game: Game) {
  const { choice, result, draft } = game.round;
  const selected = choice && !result && draft?.includes(choice) ? draftChoiceRound(game, choice) : undefined;
  return selected && choice ? { ...game, round: { ...selected, result: choice } } : game;
}

export function roundProtected(game: Game) {
  const state = game.challenge;
  if (!state?.settings.forced) return false;
  const player = recipient(game);
  const { generation, type, result, draft } = game.round;
  return !!(result || draft || (generation && generation !== state.generations[player?.id ?? ""]) ||
    (type && type !== state.types[player?.id ?? ""]));
}

export function canDiscardTurn(game: Game) {
  if (game.challenge?.mirror) return false;
  if (!roundProtected(game)) return true;
  // A genuinely empty combination has no result to accept.
  return !game.round.result && !game.round.draft && !playableCombinations(game, turnMode(game)).some(
    ({ generation, type }) => (!game.round.generation || generation === game.round.generation) &&
      (!game.round.type || type === game.round.type));
}

export function manualRoundOptions(game: Game) {
  const { round, challenge } = game;
  const view = turnOptions(game);
  if (complete(game) || challenge?.mirror || round.draft || game.powers?.operation) return { generation: false, type: false };
  const protectedStep = roundProtected(game);
  return {
    generation: !view.fixedGeneration && !protectedStep && !(round.powers && round.generation),
    type: !!round.generation && !view.fixedType && !(round.powers && round.type) &&
      (!protectedStep || (!round.type && !round.result)),
  };
}

export function selectManualRound(game: Game, step: "generation" | "type", value: number | string | null): Game {
  if (!manualRoundOptions(game)[step] || (value === null && game.challenge?.settings.forced)) return game;
  const view = turnOptions(game);
  if (step === "generation") {
    if (value !== null && (typeof value !== "number" || !view.generations.includes(value))) return game;
    return resolveTurn({ ...game, round: { ...newRound(game.round.mode), draftProgress: game.round.draftProgress, generation: value === null ? null : Number(value) } });
  }
  const type = value === null ? null : view.types.find((entry) => entry === value);
  if (type === undefined) return game;
  return resolveTurn({ ...game, round: { ...game.round, type, result: null } });
}

export function discardTurn(game: Game, mode = game.round.mode): Game {
  if (!canDiscardTurn(game)) return game;
  const challenge = game.challenge;
  return resolveTurn({ ...game, round: newRound(mode), ...(challenge ? { challenge: { ...challenge, mirror: null, target: null } } : {}) });
}

function nextRivalActor(game: Game, actor: string) {
  const start = game.players.findIndex(({ id }) => id === actor);
  for (let offset = 1; offset <= game.players.length; offset++) {
    const player = game.players[(start + offset) % game.players.length];
    if (rivalTargets(game, player.id).length) return player.id;
  }
  return actor;
}

export function confirmTurn(game: Game, drawId: string, date: string): Game {
  const state = game.challenge;
  if (!state) return confirmResult(game, drawId, date);
  const player = recipient(game);
  const { generation, type, result, draft } = game.round;
  if (!player || !generation || !type || !result || player.team.length >= game.teamSize || !availableDrawId(game, drawId) ||
      !turnOptions(game).candidates.some(({ id }) => id === result) ||
      (draftSize(game) > 0 && (!game.round.powers?.master && (!draft?.includes(result) || game.round.choice !== result)))) return game;
  const member = { drawId, pokemonId: result, drawnType: type };
  const players = game.players.map((entry) => entry.id === player.id ? { ...entry, team: [...entry.team, member] } : entry);
  let mirror = state.mirror;
  if (mirror) {
    mirror = { ...mirror, confirmed: [...mirror.confirmed, player.id] };
    if (mirror.participants.every((id) => mirror!.confirmed.includes(id))) mirror = null;
  }
  const currentId = state.settings.rival !== "off" ? nextRivalActor({ ...game, players }, game.currentId)
    : nextPlayerId(players, player.id, game.teamSize);
  const next = {
    ...game, players, currentId, round: newRound(), challenge: { ...state, mirror, target: null },
    history: [...game.history, {
      ...member, playerId: player.id, playerName: player.name, date,
      challenge: {
        mode: state.id, actorId: game.currentId, actorName: currentPlayer(game).name, generation, type,
        roundId: state.mirror?.id ?? game.history.length + 1, draft,
        before: { round: game.round, mirror: state.mirror, target: state.target },
      },
    }],
  };
  const prepared = resolveTurn(next);
  // A fixed pair can determine the next starter immediately. Require a fresh
  // reveal action so a second confirmation click cannot add another member.
  return prepared.round.result
    ? { ...prepared, round: { ...prepared.round, result: null } } : prepared;
}

export function undoTurn(game: Game): Game {
  if (!game.challenge) return undoResult(game);
  const last = game.history.at(-1);
  if (!last?.challenge || game.round.result || game.round.draft || game.round.draftProgress?.candidates.length || roundProtected(game)) return game;
  const next = undoResult(game);
  if (next === game) return game;
  const { before, actorId } = last.challenge;
  if (!next.players.some(({ id }) => id === actorId) || !next.players.some(({ id }) => id === last.playerId)) return next;
  const historical = {
    ...next, currentId: actorId, round: before.round,
    challenge: { ...game.challenge, mirror: before.mirror, target: before.target },
  };
  return validShared(historical, before.mirror) &&
    turnOptions(historical).candidates.some(({ id }) => id === historical.round.result) ? historical : resolveTurn(next);
}

export function abandonMirror(game: Game): Game {
  if (!game.challenge?.mirror || turnOptions(game).types.length || game.round.result) return game;
  return resolveTurn({ ...game, round: newRound(), challenge: { ...game.challenge, mirror: null } });
}

export function updateChallengeTeams(game: Game, players: Player[], size?: number) {
  if (!game.challenge) return updateTeams(game, players, size);
  const next = updateTeams(game, players, size);
  if (game.challenge.settings.rival === "off") return resolveTurn(next);
  const actor = players.some(({ id }) => id === game.currentId) ? game.currentId : next.currentId;
  const base = { ...next, currentId: actor, challenge: { ...game.challenge, target: null } };
  return resolveTurn(rivalTargets(base).length ? base : { ...base, currentId: nextRivalActor(base, base.currentId) });
}

export function challengePreview(game: Game, id: ChallengeId, settings: ChallengeSettings) {
  if (id === "classic") return { error: "", assignments: [] as { type: PokemonType | null; generations: number[][] }[] };
  const s = settings;
  const fail = (error: string) => ({ error, assignments: [] as { type: PokemonType | null; generations: number[][] }[] });
  if (s.monotype && s.rainbow === "all" && game.teamSize > 1) return fail("Monotype e Rainbow de todos os tipos só podem coexistir em equipes de uma vaga.");
  if (s.rainbow !== "off" && game.teamSize > 18) return fail("Rainbow permite no máximo 18 vagas por equipe.");
  if (s.draft && s.forced) return fail("Draft exige escolha entre candidatos. Desative Draft ou a aceitação obrigatória.");
  if (s.mirror && s.rival !== "off") return fail("Mirror e Rival exigem ordens de rodada distintas. Selecione apenas um.");
  if (s.mirror && s.regional && !s.sameGeneration) return fail("Combine Mirror e geração fixa usando a mesma geração para todos.");
  if (s.mirror && s.monotype && !s.sameType) return fail("Combine Mirror e Monotype usando o mesmo tipo para todos.");
  if (s.regional && s.sameGeneration && s.uniqueGenerations) return fail("Escolha entre uma geração compartilhada e gerações sem repetição.");
  if (s.regional && s.uniqueGenerations && game.players.length > game.filters.generations.length) return fail("Não há gerações habilitadas suficientes para todos os jogadores.");
  const state: ChallengeProgress = { id, settings: s, types: {}, generations: {}, mirror: null, target: null };
  const empty = { ...game, players: game.players.map((player) => ({ ...player, team: [] })), round: newRound("normal"), challenge: state };
  const first = empty.players[0];
  const possible = s.mirror ? playableCombinations(empty, "normal") : game.filters.generations.flatMap((generation) => game.filters.types
    .filter((type) => filterFor(empty, first, "normal", { generation, type }).length)
    .map((type) => ({ generation, type })));
  if (!possible.length) return fail("Nenhum Pokémon atende aos filtros e regras escolhidos.");
  const overall = possible.flatMap((pair) => filterFor(empty, first, "normal", pair));
  const species = new Set(overall.map(({ dex }) => dex)).size;
  if ((s.useRepeatFilters && game.filters.uniqueTeam && species < game.teamSize) ||
      (game.filters.uniqueLine && new Set(overall.map(({ line }) => line)).size < game.teamSize) ||
      ((s.mirror && s.mirrorUnique || s.useRepeatFilters && game.filters.uniqueAcrossTeams) &&
        species < game.teamSize * game.players.length)) {
    return fail("O conjunto de espécies ou famílias é pequeno demais para preencher as vagas com os filtros de repetição atuais.");
  }
  const keys = empty.players.map(({ id }) => id);
  const choices = keys.map((key) => s.monotype && s.typeMethod === "manual" ? s.typeChoices[s.sameType ? "shared" : key] : undefined);
  const generations = keys.map((key) => s.regional && s.generationMethod === "manual" ?
    s.generationChoices[s.sameGeneration ? "shared" : key] : undefined);
  if (s.monotype && s.typeMethod === "manual" && choices.some((value) => !value)) return fail("Escolha o tipo principal indicado para cada equipe.");
  if (s.regional && s.generationMethod === "manual" && generations.some((value) => !value)) return fail("Escolha a geração indicada para cada equipe.");
  const sharedTypes = s.monotype && s.sameType ? [...new Set(possible.map(({ type }) => type))] : [null];
  const sharedGenerations = s.regional && s.sameGeneration ? [...new Set(possible.map(({ generation }) => generation))] : [null];
  const assignments = sharedTypes.flatMap((type) => sharedGenerations.flatMap((generation) => {
    const options = keys.map((_, i) => [...new Set(possible.filter((pair) =>
      (!type || type === pair.type) && (!choices[i] || choices[i] === pair.type) &&
      (!generation || generation === pair.generation) && (!generations[i] || generations[i] === pair.generation))
      .map((pair) => pair.generation))]);
    return options.every((values) => values.length) && (!s.regional || !s.uniqueGenerations || distinctAssignment(options))
      ? [{ type, generations: options }] : [];
  }));
  return assignments.length ? { error: "", assignments } : fail("As escolhas fixas não têm candidatos compatíveis ou gerações distintas suficientes.");
}

export function startChallenge(game: Game, id: ChallengeId, settings: ChallengeSettings, index: RandomIndex = randomIndex) {
  const preview = challengePreview(game, id, settings);
  if (preview.error) return game;
  const players = game.players.map((player) => ({ ...player, team: [] }));
  const { challenge: _previous, ...base } = game;
  const fresh = { ...base, players, currentId: players[0].id, round: newRound(), history: [] };
  if (id === "classic") return fresh;
  const challenge: ChallengeProgress = { id, settings, target: null, mirror: null, types: {}, generations: {} };
  if (!settings.regional && !settings.monotype) return resolveTurn({ ...fresh, challenge });
  const setup = preview.assignments[preview.assignments.length === 1 ? 0 : index(preview.assignments.length)];
  const available = settings.regional ? setup.generations.map((options) => {
    const remaining = [...options];
    const sequence: number[] = [];
    while (remaining.length) sequence.push(remaining.splice(index(remaining.length), 1)[0]);
    return sequence;
  }) : setup.generations;
  const unique = settings.regional && settings.uniqueGenerations ? distinctAssignment(available) : null;
  for (const [i, player] of players.entries()) {
    const generation = unique?.get(i) ?? available[i][0];
    if (settings.regional) challenge.generations[player.id] = generation;
    if (settings.monotype) {
      const manual = settings.typeChoices[settings.sameType ? "shared" : player.id];
      const valid = game.filters.types.filter((type) =>
        available[i].some((gen) => (!settings.regional || gen === generation) &&
          filterFor({ ...fresh, challenge }, player, "normal", { generation: gen, type }).length));
      challenge.types[player.id] = setup.type ?? (settings.typeMethod === "manual" ? manual : valid[index(valid.length)]);
    }
  }
  return resolveTurn({ ...fresh, challenge });
}

function validShared(game: Game, shared: SharedRound | null) {
  if (shared === null) return true;
  if (!shared || typeof shared !== "object") return false;
  const { participants, confirmed } = shared;
  return Number.isInteger(shared.id) && shared.id > 0 && game.filters.generations.includes(shared.generation) &&
    game.filters.types.includes(shared.type) && ["starter", "normal"].includes(shared.mode) &&
    Array.isArray(participants) && participants.length > 0 && new Set(participants).size === participants.length &&
    participants.every((id) => game.players.some((player) => player.id === id)) &&
    Array.isArray(confirmed) && new Set(confirmed).size === confirmed.length && confirmed.every((id) => participants.includes(id));
}

function validHistoricalRound(round: Round | undefined) {
  return !!round && [null, "starter", "normal"].includes(round.mode) &&
    Number.isInteger(round.generation) && allTypes.includes(round.type!) &&
    typeof round.result === "string" && byPokemonId.has(round.result) &&
    (round.draft === undefined || (Array.isArray(round.draft) && (round.powers?.master || round.draft.includes(round.result)) &&
      round.choice === round.result && round.draft.every((id) => byPokemonId.has(id))));
}

function validAssignments(map: unknown, valid: (value: unknown) => boolean) {
  return !!map && typeof map === "object" && !Array.isArray(map) && Object.values(map).every(valid);
}

function validDraftProgress(game: Game) {
  const { draft, choice, result, draftProgress } = game.round;
  if (!draftProgress || !trueDraftSize(game) || typeof draftProgress.automatic !== "boolean" ||
      !Array.isArray(draftProgress.candidates) || draftProgress.candidates.length > trueDraftSize(game)) return false;
  const candidates = draftProgress.candidates;
  const identities = new Set<string>();
  for (const candidate of candidates) {
    if (!candidate || !game.filters.generations.includes(candidate.generation) || !game.filters.types.includes(candidate.type)) return false;
    const pokemon = byPokemonId.get(candidate.id);
    if (!pokemon || !draftCandidatePool(game, candidate).some(({ id }) => id === candidate.id)) return false;
    const identity = draftIdentity(game, pokemon);
    if (identities.has(identity)) return false;
    identities.add(identity);
  }
  if (draft === undefined) return choice === undefined && candidates.length < trueDraftSize(game) &&
    (result === null || !!game.round.powers?.master);
  return Array.isArray(draft) && !!draft.length && !draftProgress.automatic &&
    draft.length === candidates.length && draft.every((id, index) => id === candidates[index].id) &&
    (choice === undefined || draft.includes(choice) || !!game.round.powers?.master) &&
    (result === null || result === choice);
}

export function recoverDraftCycle(game: Game): Game {
  const { round } = game;
  if (!round.draftProgress || round.draft || round.result) return game;
  const pairs = playableCombinations(game, "normal");
  const last = round.draftProgress.candidates.at(-1);
  if (!pairs.length && last) {
    return finishDraft({ ...game, round: { ...round, generation: last.generation, type: last.type, powers: undefined } },
      round.draftProgress.candidates);
  }
  if (round.generation && !pairs.some(({ generation }) => generation === round.generation)) {
    return resolveTurn({ ...game, round: { ...round, generation: null, type: null, powers: undefined } });
  }
  if (round.type && !pairs.some(({ generation, type }) => generation === round.generation && type === round.type)) {
    return resolveTurn({ ...game, round: { ...round, type: null, powers: undefined } });
  }
  return game;
}

export function restoreChallengeGame(raw: string | null): Game {
  return restoreGame(raw, (game) => {
    const { round, challenge } = game;
    if (!challenge) return round.draftProgress === undefined && round.draft === undefined && round.choice === undefined &&
      (round.generation === null || game.filters.generations.includes(round.generation)) &&
      (round.type === null || !!round.generation && availableTypes(game).includes(round.type)) &&
      (round.result === null || eligiblePokemon(game).some((p) => p.id === round.result));
    const challengeId: unknown = challenge.id;
    if (!isChallengeId(challengeId) || challengeId === "classic" || !isChallengeSettings(challenge.settings) ||
        !validAssignments(challenge.types, (value) => allTypes.some((type) => type === value)) ||
        !validAssignments(challenge.generations, (value) => typeof value === "number" && Number.isInteger(value) && value >= 1 && value <= 9) ||
        (challenge.mirror !== null && !challenge.settings.mirror) ||
        (challenge.target !== null && challenge.settings.rival !== "manual") ||
        !game.players.every(({ id }) => (!challenge.settings.monotype || allTypes.includes(challenge.types[id])) &&
          (!challenge.settings.regional || Number.isInteger(challenge.generations[id]) &&
            challenge.generations[id] >= 1 && challenge.generations[id] <= 9)) ||
        (challenge.target !== null && !rivalTargets(game).some(({ id }) => id === challenge.target)) ||
        !validShared(game, challenge.mirror) ||
        (round.generation !== null && !game.filters.generations.includes(round.generation)) ||
        (round.type !== null && (!round.generation || !game.filters.types.includes(round.type)))) return false;
    if (challenge.mirror && (round.generation !== challenge.mirror.generation || round.type !== challenge.mirror.type ||
        !challenge.mirror.participants.includes(game.currentId) || challenge.mirror.confirmed.includes(game.currentId))) return false;
    const choices = turnOptions(game).candidates;
    const pool = new Set(choices.map(({ id }) => id));
    if (round.draftProgress !== undefined) {
      if (!validDraftProgress(game)) return false;
    } else if (round.draft !== undefined) {
      const size = draftSize(game);
      if (!size || !Array.isArray(round.draft) || !round.draft.length ||
          round.draft.length !== Math.min(size, draftGroups(choices, (pokemon) => draftIdentity(game, pokemon)).size) ||
          new Set(round.draft).size !== round.draft.length || !round.draft.every((id) => pool.has(id)) ||
          new Set(round.draft.map((id) => draftIdentity(game, byPokemonId.get(id)!))).size !== round.draft.length ||
          (round.choice !== undefined && !round.powers?.master && !round.draft.includes(round.choice)) ||
          (round.result !== null && round.result !== round.choice)) return false;
    } else if (round.choice !== undefined || (round.result !== null && draftSize(game) && !round.powers?.master)) return false;
    if (game.history.some(({ pokemonId, challenge: entry }) => !entry || entry.mode !== challenge.id ||
        typeof entry.actorId !== "string" || typeof entry.actorName !== "string" || !allTypes.includes(entry.type) ||
        !Number.isInteger(entry.generation) || !Number.isInteger(entry.roundId) ||
        !validHistoricalRound(entry.before?.round) || entry.before.round.result !== pokemonId ||
        (entry.draft !== undefined && (!Array.isArray(entry.draft) || !entry.draft.every((id) => byPokemonId.has(id)))))) return false;
    return round.result === null || pool.has(round.result);
  });
}
