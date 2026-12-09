import { byPokemonId, type Pokemon, type PokemonType } from "./catalog.ts";
import { canReceiveTrade, playableCombinations, turnOptions } from "./challenge-rules.ts";
import { remaining } from "./power-rules.ts";
import { itemIds, type Item } from "./power-state.ts";
import { complete, newRound, type Game, type TeamMember } from "./rules.ts";

type Pick = { id: string; generation: number; type: PokemonType };
type Operation = {
  id: string;
  owner: string;
  item: Item;
  slot?: string;
  choice?: string;
  target?: string;
  request?: string;
  proposed?: true;
  result?: Pick;
};
export type PostUse = {
  id: string;
  owner: string;
  item: Item;
  before: string;
  date: string;
  keptOriginal?: true;
  after: string;
  target?: string;
  offer?: string;
  request?: string;
};
export type PostTeam = { phase: "ready" | "items" | "completed"; operation?: Operation; uses: PostUse[]; original: Record<string, string[]> };

export function advancePostTeam(game: Game): Game {
  if (game.postTeam || !complete(game) || game.powers?.operation || game.round.result ||
      game.round.draft || game.round.draftProgress || game.challenge?.mirror) return game;
  return { ...game, postTeam: { phase: game.powers?.config.enabled ? "ready" : "completed", uses: [],
    original: Object.fromEntries(game.players.map(({ id, team }) => [id, team.map(({ pokemonId }) => pokemonId)])) } };
}

export function setPostPhase(game: Game, phase: "items" | "completed"): Game {
  const state = game.postTeam;
  if (!state || state.operation || state.phase === "completed" ||
      (phase === "items" && state.phase !== "ready")) return game;
  return { ...game, postTeam: { ...state, phase } };
}

export function postRemaining(game: Game, owner: string, item: Item) {
  return Math.max(0, remaining(game, owner, item) -
    (game.postTeam?.uses.filter((use) => use.owner === owner && use.item === item).length ?? 0));
}

function blocked(game: Game, owner: string, item: Item) {
  const challenge = game.challenge;
  if (challenge?.settings.forced || challenge?.settings.mirror || (challenge && challenge.settings.rival !== "off")) {
    return "Este desafio preserva as equipes obtidas na formação.";
  }
  if (item === "map" && challenge?.generations[owner]) return "A geração está fixada pelo desafio.";
  if (item === "flute" && challenge?.types[owner]) return "O tipo está fixado pelo desafio.";
  return "";
}

export function postUnavailable(game: Game, owner: string, item: Item) {
  if (!complete(game)) return "Disponível após a formação de todas as equipes.";
  if (game.postTeam?.phase !== "items") return "Disponível durante a fase de itens.";
  if (game.postTeam.operation) return "Conclua a operação em andamento.";
  return blocked(game, owner, item) || (postRemaining(game, owner, item) ? "" : "Sem usos disponíveis.");
}

function operationChange(game: Game, operation?: Operation): Game {
  return { ...game, postTeam: { ...game.postTeam!, operation } };
}

export function openPostItem(game: Game, owner: string, item: Item, id: string) {
  if (!id || !game.players.some((player) => player.id === owner) || postUnavailable(game, owner, item) ||
      game.postTeam?.uses.some((use) => use.id === id)) return game;
  return operationChange(game, { id, owner, item });
}

function active(game: Game, id: string) {
  const state = game.postTeam;
  return state?.phase === "items" && state.operation?.id === id ? state.operation : undefined;
}

export function editPostItem(game: Game, id: string, key: "slot" | "target" | "request" | "choice", value: string) {
  const op = active(game, id);
  if (!op || op.result || op.proposed) return game;
  if (key === "slot" && game.players.find(({ id }) => id === op.owner)?.team.some(({ drawId }) => drawId === value)) {
    return operationChange(game, { ...op, slot: value, choice: undefined, request: undefined });
  }
  if (key === "choice" && ["master", "map", "flute"].includes(op.item)) {
    const choices = replacementPool(game, op.owner, op.slot);
    const valid = !value || choices.some(({ generation, type, pokemon }) => op.item === "map" ? String(generation) === value
      : op.item === "flute" ? type === value : pokemon.some(({ id }) => id === value));
    return valid ? operationChange(game, { ...op, choice: value || undefined }) : game;
  }
  if (op.item !== "cable") return game;
  if (key === "target" && value !== op.owner && game.players.some(({ id }) => id === value)) {
    return operationChange(game, { ...op, target: value, request: undefined });
  }
  if (key === "request" && game.players.find(({ id }) => id === op.target)?.team.some(({ drawId }) => drawId === value)) {
    return operationChange(game, { ...op, request: value });
  }
  return game;
}

export function cancelPostItem(game: Game, id: string) {
  const op = active(game, id);
  return op && !op.result ? operationChange(game) : game;
}

export type ReplacementPool = { generation: number; type: PokemonType; pokemon: Pokemon[] }[];
export function replacementPool(game: Game, owner: string, slot?: string): ReplacementPool {
  const source = game.players.find(({ id }) => id === owner);
  const original = source?.team.find(({ drawId }) => drawId === slot);
  if (!original) return [];
  const projected: Game = {
    ...game, currentId: owner, round: newRound("normal"),
    players: game.players.map((player) => player.id === owner
      ? { ...player, team: player.team.filter(({ drawId }) => drawId !== slot) } : player),
  };
  const originalDex = byPokemonId.get(original.pokemonId)!.dex;
  return playableCombinations(projected, "normal").flatMap(({ generation, type }) => {
    const pokemon = turnOptions({ ...projected, round: { ...projected.round, generation, type } })
      .candidates.filter(({ dex }) => dex !== originalDex);
    return pokemon.length ? [{ generation, type, pokemon }] : [];
  });
}

export function planReplacement(pool: ReplacementPool, item: Item, selection: string,
  index: (length: number) => number) {
  const choose = <T,>(values: T[]) => values.length ? values[index(values.length)] : undefined;
  const matching = pool.filter(({ generation, type, pokemon }) => {
    if (item === "map") return String(generation) === selection;
    if (item === "flute") return type === selection;
    if (item === "master") return pokemon.some(({ id }) => id === selection);
    return item === "great" || item === "repel";
  });
  const generations = [...new Set(matching.map(({ generation }) => generation))];
  const generation = item === "master" ? generations[0] : choose(generations);
  const pairs = matching.filter((entry) => entry.generation === generation);
  const pair = item === "master" ? pairs[0] : choose(pairs);
  if (!pair) return;
  const id = item === "master" ? selection : choose(pair.pokemon)?.id;
  if (id) return { result: { id, generation: pair.generation, type: pair.type }, matching };
}

function log(game: Game, op: Operation, effect: Omit<PostUse, "id" | "owner" | "item" | "date">, pending?: Operation): Game {
  const { id, owner, item } = op;
  return { ...game, postTeam: { ...game.postTeam!, phase: "items", operation: pending,
    uses: [...game.postTeam!.uses, { id, owner, item, date: new Date().toISOString(), ...effect }] } };
}

function replace(game: Game, op: Operation, result: Pick) {
  const member: TeamMember = { drawId: op.id, pokemonId: result.id, drawnType: result.type };
  return game.players.map((player) => player.id === op.owner
    ? { ...player, team: player.team.map((entry) => entry.drawId === op.slot ? member : entry) } : player);
}

export function commitReplacement(game: Game, id: string, result: Pick): Game {
  const op = active(game, id);
  if (!op || op.result || op.item === "cable" || blocked(game, op.owner, op.item) || !postRemaining(game, op.owner, op.item)) return game;
  const choice = op.choice;
  if ((op.item === "master" && choice !== result.id) ||
      (op.item === "map" && choice !== String(result.generation)) ||
      (op.item === "flute" && choice !== result.type)) return game;
  const source = game.players.find((player) => player.id === op.owner);
  const member = source?.team.find(({ drawId }) => drawId === op.slot);
  if (!member || game.players.some(({ team }) => team.some(({ drawId }) => drawId === id)) ||
      !replacementPool(game, op.owner, op.slot).some(({ generation, type, pokemon }) =>
        generation === result.generation && type === result.type && pokemon.some((entry) => entry.id === result.id))) return game;
  const effect = { before: member.pokemonId, after: result.id };
  return op.item === "great" ? log(game, op, effect, { ...op, result })
    : log({ ...game, players: replace(game, op, result) }, op, effect);
}

export function resolveGreat(game: Game, id: string, replaceOriginal: boolean): Game {
  const op = active(game, id);
  if (!op?.result || op.item !== "great") return game;
  const next = operationChange(replaceOriginal ? { ...game, players: replace(game, op, op.result) } : game);
  return replaceOriginal ? next : { ...next, postTeam: { ...next.postTeam!,
    uses: next.postTeam!.uses.map((use) => use.id === id ? { ...use, keptOriginal: true } : use) } };
}

function trade(game: Game, op: Operation) {
  const source = game.players.find(({ id }) => id === op.owner);
  const target = game.players.find(({ id }) => id === op.target);
  const offer = source?.team.find(({ drawId }) => drawId === op.slot);
  const request = target?.team.find(({ drawId }) => drawId === op.request);
  if (!source || !target || source === target || !offer || !request || offer.pokemonId === request.pokemonId) return;
  const exchange = (team: TeamMember[], outgoing: TeamMember, incoming: TeamMember) =>
    team.map((member) => member === outgoing ? incoming : member);
  const ownerNext = { ...source, team: exchange(source.team, offer, request) };
  const targetNext = { ...target, team: exchange(target.team, request, offer) };
  const players = game.players.map((player) => player === source ? ownerNext : player === target ? targetNext : player);
  const projected = { ...game, players };
  if (canReceiveTrade(projected, ownerNext, request) && canReceiveTrade(projected, targetNext, offer)) {
    return { players, effect: { before: offer.pokemonId, after: request.pokemonId,
      target: target.id, offer: offer.drawId, request: request.drawId } };
  }
}

export function postTrade(game: Game, id: string, accept: boolean) {
  const op = active(game, id);
  if (!op || op.item !== "cable" || Boolean(op.proposed) !== accept ||
      blocked(game, op.owner, op.item) || !postRemaining(game, op.owner, op.item)) return game;
  const exchange = trade(game, op);
  if (!exchange) return game;
  return accept ? log({ ...game, players: exchange.players }, op, exchange.effect)
    : operationChange(game, { ...op, proposed: true });
}

export function validatePostTeam(game: Game): Game {
  const state = game.postTeam;
  if (!state) return advancePostTeam(game);
  const owners = new Set(game.players.map(({ id }) => id));
  const valid = (entry: { id: string; owner: string; item: Item }) => !!entry && typeof entry.id === "string" &&
    !!entry.id && owners.has(entry.owner) && itemIds.includes(entry.item);
  const op = state.operation;
  if (!complete(game) || !["ready", "items", "completed"].includes(state.phase) ||
      game.round.result || game.round.draft || game.round.draftProgress || game.powers?.operation ||
      !state.original || Object.keys(state.original).length !== owners.size ||
      Object.entries(state.original).some(([id, roster]) => !owners.has(id) || !Array.isArray(roster) ||
        roster.length !== game.teamSize || roster.some((id) => !byPokemonId.has(id))) ||
      (state.phase !== "completed" && !game.powers?.config.enabled) ||
      !Array.isArray(state.uses) || new Set(state.uses.map((use) => use?.id)).size !== state.uses.length ||
      state.uses.some((use) => !valid(use) || !byPokemonId.has(use.before) || !byPokemonId.has(use.after) || !Number.isFinite(Date.parse(use.date)) ||
        (use.item === "cable" && (!use.target || !owners.has(use.target) || use.target === use.owner || !use.offer || !use.request)) ||
        state.uses.filter((entry) => entry.owner === use.owner && entry.item === use.item).length > remaining(game, use.owner, use.item)) ||
      (op && (state.phase !== "items" || !valid(op) ||
        (op.slot !== undefined && !game.players.find(({ id }) => id === op.owner)?.team.some(({ drawId }) => drawId === op.slot)) ||
        (op.proposed && (op.item !== "cable" || !trade(game, op))) ||
        (op.result && (op.item !== "great" || !state.uses.some((use) => use.id === op.id && use.after === op.result!.id) ||
          !replacementPool(game, op.owner, op.slot).some(({ generation, type, pokemon }) =>
            generation === op.result!.generation && type === op.result!.type && pokemon.some(({ id }) => id === op.result!.id))))))) {
    throw new Error("A fase de itens salva é inválida.");
  }
  return game;
}
