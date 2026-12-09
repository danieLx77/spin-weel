import { allTypes, byPokemonId, type PokemonType } from "./catalog.ts";
import {
  canReceiveTrade, confirmTurn, draftCandidatePool, draftIdentity, playableCombinations, recipient, resolveTurn, restoreChallengeGame,
  sampleDraft, turnOptions, undoTurn,
} from "./challenge-rules.ts";
import { undoMatchesLastDraw, currentPlayer, type Game, type Round } from "./rules.ts";
import {
  itemIds, items, powerIdentity, validPowerConfig, type Item, type PowerConfig, type PowerOperation, type PowerUse,
} from "./power-state.ts";

const counts = new WeakMap<PowerUse[], { owners: Map<string, Map<Item, number>>; lastTrade?: PowerUse }>();
function ledger(uses: PowerUse[]) {
  const cached = counts.get(uses);
  if (cached) return cached;
  const owners = new Map<string, Map<Item, number>>();
  let lastTrade: PowerUse | undefined;
  for (const use of uses) {
    const entries = owners.get(use.owner) ?? new Map<Item, number>();
    entries.set(use.item, (entries.get(use.item) ?? 0) + 1);
    owners.set(use.owner, entries);
    if (use.item === "cable") lastTrade = use;
  }
  const index = { owners, lastTrade };
  counts.set(uses, index);
  return index;
}

export function usedCount(game: Game, owner: string, item: Item) {
  return game.powers ? ledger(game.powers.uses).owners.get(owner)?.get(item) ?? 0 : 0;
}

export function remaining(game: Game, owner: string, item: Item) {
  const config = game.powers?.config;
  const allowance = config?.allowances[item];
  return config?.enabled && allowance?.enabled ? allowance.quantity - usedCount(game, owner, item) : 0;
}

export function configurePowers(game: Game, config: PowerConfig): Game {
  if (!validPowerConfig(config) || !canConfigurePowers(game)) return game;
  return { ...game, powers: { config, uses: [] } };
}

export function canConfigurePowers(game: Game) {
  const view = turnOptions(game);
  return !game.history.length && !game.players.some(({ team }) => team.length) &&
    !game.powers?.uses.length && !game.powers?.operation && !game.challenge?.mirror &&
    !game.round.result && !game.round.draft && !game.round.draftProgress?.candidates.length &&
    (!game.round.generation || game.round.generation === view.fixedGeneration) &&
    (!game.round.type || game.round.type === view.fixedType);
}

const betweenRounds = (game: Game, view = turnOptions(game)) =>
  !game.round.result && !game.round.draft && !game.round.draftProgress?.candidates.length && !game.round.powers && !game.challenge?.mirror &&
  (!game.round.generation || game.round.generation === view.fixedGeneration) &&
  (!game.round.type || game.round.type === view.fixedType);

export function greatAlternatives(game: Game, candidateId?: string) {
  const { draft, result } = game.round;
  const key = draft ? draftIdentity : powerIdentity;
  const occupied = new Set((draft ?? (result ? [result] : [])).map((id) => key(game, byPokemonId.get(id)!)));
  const progress = game.round.draftProgress;
  const slots = draft && progress ? progress.candidates.filter(({ id }) => !candidateId || id === candidateId) : undefined;
  const pool = slots ? slots.flatMap((candidate) => draftCandidatePool(game, candidate)) : turnOptions(game).candidates;
  return pool.filter((pokemon) => !occupied.has(key(game, pokemon)));
}

function vetoCandidates(game: Game) {
  const candidates = turnOptions(game).candidates;
  return new Set(candidates.map((entry) => powerIdentity(game, entry))).size > 1 ? candidates : [];
}

// The classes of restrictions are shared by the standalone and custom modes.
export function powerCompatibility(game: Game, item: Item) {
  const state = game.challenge;
  const player = recipient(game);
  if (state?.settings.forced) return "A aceitação obrigatória deste desafio bloqueia itens.";
  if (item === "map" && player && state?.generations[player.id]) return "A geração está fixada pelo desafio.";
  if (item === "flute" && player && state?.types[player.id]) return "O tipo está fixado pelo desafio.";
  if (state?.mirror && (item === "map" || item === "flute" || item === "cable")) {
    return "A combinação compartilhada precisa permanecer até o fim da rodada.";
  }
  return "";
}

export function powerOptions(game: Game, item: Item): readonly string[] {
  const view = turnOptions(game);
  switch (item) {
    case "map": return [...new Set(playableCombinations(game, view.mode).map(({ generation }) => String(generation)))];
    case "flute": return [...new Set(playableCombinations(game, view.mode)
      .filter(({ generation }) => generation === game.round.generation).map(({ type }) => type))];
    case "master": return view.candidates.map(({ id }) => id);
    case "repel": return vetoCandidates(game).map(({ id }) => id);
    case "great": return (game.round.draft ?? []).filter((id) => greatAlternatives(game, id).length);
    case "cable": return [];
  }
}

export function unavailable(game: Game, owner: string, item: Item) {
  if (game.powers?.operation) return "Conclua a operação em andamento.";
  if (!game.players.some(({ id }) => id === owner)) return "Jogador indisponível.";
  if (!remaining(game, owner, item)) return "Sem usos disponíveis.";
  const incompatibility = powerCompatibility(game, item);
  if (incompatibility) return incompatibility;
  if (item === "cable") {
    if (!betweenRounds(game)) return "Proponha a troca entre rodadas.";
    if (!game.players.some((player) => player.id === owner && player.team.length) ||
        !game.players.some((player) => player.id !== owner && player.team.length)) return "Duas equipes precisam ter Pokémon confirmados.";
    return "";
  }
  if (recipient(game)?.id !== owner) return "Este inventário não é o do destinatário da rodada.";
  const { generation, type, result, draft, powers } = game.round;
  const mode = turnOptions(game).mode;
  switch (item) {
    case "map":
      if (generation) return "Use antes de definir a geração.";
      return powerOptions(game, item).length ? "" : "Nenhuma geração tem combinação elegível.";
    case "flute":
      if (!generation || type) return "Use depois da geração e antes de definir o tipo.";
      return powerOptions(game, item).length ? "" : "Nenhum tipo tem combinação elegível.";
    case "repel":
      if (mode !== "normal" || !type || result || draft || powers?.veto) return "Use uma vez antes do sorteio de Pokémon ou do Draft.";
      return vetoCandidates(game).length ? "" : "O veto deixaria a rodada sem candidatos.";
    case "master":
      if (mode !== "normal" || !type || result) return "Use antes do resultado final de uma rodada Normal ou Draft.";
      return powerOptions(game, item).length ? "" : "Nenhum Pokémon elegível.";
    case "great":
      if (mode !== "normal" || (!result && !draft) || (result && draft) || powers?.master) return "Use na revelação Normal ou antes da escolha final do Draft.";
      if (powers?.uses.some((id) => game.powers?.uses.some((use) => use.id === id && use.item === "great"))) {
        return "A segunda chance já foi usada nesta rodada.";
      }
      return greatAlternatives(game).length ? "" : "Nenhum Pokémon alternativo elegível.";
  }
}

export function openPower(game: Game, owner: string, item: Item, id: string): Game {
  if (!game.powers || !id || game.powers.uses.some((use) => use.id === id) || unavailable(game, owner, item)) return game;
  const actor = item === "cable" ? owner : currentPlayer(game).id;
  return { ...game, powers: { ...game.powers, operation: { id, item, owner, actor, authorized: actor === owner } } };
}

export function authorizePower(game: Game, id: string): Game {
  const operation = game.powers?.operation;
  return operation?.id === id && !operation.authorized
    ? changeOperation(game, { ...operation, authorized: true }) : game;
}

function changeOperation(game: Game, operation?: PowerOperation): Game {
  return game.powers ? { ...game, powers: { ...game.powers, operation } } : game;
}

export function cancelPower(game: Game, id: string): Game {
  const operation = game.powers?.operation;
  return operation?.id === id && !operation.alternative ? changeOperation(game) : game;
}

export function selectPower(game: Game, id: string, selection: string): Game {
  const operation = game.powers?.operation;
  if (operation?.id !== id || !operation.authorized || operation.item === "cable") return game;
  const options = operation.item === "great" && operation.alternative
    ? [game.round.result, operation.alternative] : powerOptions(game, operation.item);
  return options.includes(selection) ? changeOperation(game, { ...operation, selection }) : game;
}

export function drawGreatAlternative(game: Game, id: string, index?: (size: number) => number): Game {
  const operation = game.powers?.operation;
  if (operation?.id !== id || operation.item !== "great" || !operation.authorized || operation.alternative ||
      !game.round.result || unavailable(changeOperation(game), operation.owner, "great")) return game;
  const [alternative] = sampleDraft(greatAlternatives(game), 1, index, (pokemon) => powerIdentity(game, pokemon));
  return alternative ? changeOperation(game, { ...operation, alternative, selection: game.round.result }) : game;
}

function logUse(game: Game, operation: PowerOperation, date: string, effect: Omit<PowerUse,
  "id" | "item" | "owner" | "actor" | "beneficiary" | "names" | "phase" | "date" | "confirmationCount">, beneficiary = operation.owner): Game {
  const state = game.powers!;
  const name = (id: string) => game.players.find((player) => player.id === id)?.name ?? id;
  const { item, owner, actor } = operation;
  const phase: PowerUse["phase"] = item === "map" ? "generation" : item === "flute" ? "type" : item === "cable" ? "between"
    : item === "great" && !game.round.draft ? "revealed" : "selection";
  return {
    ...game, powers: {
      ...state, operation: undefined, uses: [...state.uses, {
        id: operation.id, item, actor, owner, beneficiary, phase, date, confirmationCount: game.history.length,
        names: { owner: name(owner), actor: name(actor), beneficiary: name(beneficiary) }, ...effect,
      }],
    },
  };
}

export function applyPower(game: Game, id: string, date: string, index?: (size: number) => number): Game {
  const operation = game.powers?.operation;
  if (operation?.id !== id || !operation.authorized || !operation.selection || operation.item === "cable" ||
      unavailable(changeOperation(game), operation.owner, operation.item)) return game;
  const { item, selection } = operation;
  const round = game.round;
  const powers = { ...round.powers, uses: [...(round.powers?.uses ?? []), id] };
  if (item === "great" && operation.alternative) {
    if (selection !== round.result && selection !== operation.alternative) return game;
    return logUse({ ...game, round: { ...round, result: selection, powers } }, operation, date, {
      before: { pokemon: [round.result!, operation.alternative] }, after: { pokemon: [selection] },
    });
  }
  if (!powerOptions(game, item).includes(selection)) return game;
  switch (item) {
    case "map": {
      const generation = Number(selection);
      return logUse(resolveTurn({ ...game, round: { ...round, generation, powers } }), operation, date, { after: { generation } });
    }
    case "flute": {
      if (!allTypes.includes(selection as PokemonType)) return game;
      const type = selection as PokemonType;
      return logUse(resolveTurn({ ...game, round: { ...round, type, powers } }), operation, date, { after: { type } });
    }
    case "repel":
      return logUse({ ...game, round: { ...round, powers: { ...powers, veto: selection } } }, operation, date,
        { before: { pokemon: [selection] } });
    case "master":
      return logUse({ ...game, round: { ...round, result: selection, choice: round.draft ? selection : undefined,
        powers: { ...powers, master: true } } }, operation, date, {
        before: round.draft ? { pokemon: round.draft } : undefined, after: { pokemon: [selection] },
      });
    case "great": {
      if (!round.draft) return game;
      const [alternative] = sampleDraft(greatAlternatives(game, selection), 1, index, (pokemon) => draftIdentity(game, pokemon));
      if (!alternative) return game;
      const draft = round.draft.map((entry) => entry === selection ? alternative : entry);
      const draftProgress = round.draftProgress && { ...round.draftProgress,
        candidates: round.draftProgress.candidates.map((candidate) =>
          candidate.id === selection ? { ...candidate, id: alternative } : candidate),
      };
      return logUse({ ...game, round: { ...round, draft, draftProgress, choice: round.choice === selection ? undefined : round.choice, powers } },
        operation, date, { before: { pokemon: round.draft }, after: { pokemon: draft } });
    }
  }
}

export function tradeMembers(game: Game) {
  const operation = game.powers?.operation;
  const trade = operation?.trade;
  const source = game.players.find(({ id }) => id === operation?.owner);
  const target = trade?.target === source?.id ? undefined : game.players.find(({ id }) => id === trade?.target);
  const offer = source?.team.find(({ drawId }) => drawId === trade?.offer);
  const request = target?.team.find(({ drawId }) => drawId === trade?.request);
  return { source, target, offer, request };
}

export function setTradeSelection(game: Game, id: string, key: "target" | "offer" | "request", value: string): Game {
  const operation = game.powers?.operation;
  if (operation?.id !== id || operation.item !== "cable" || operation.trade?.proposed) return game;
  const { source, target } = tradeMembers(game);
  if (value && (key === "offer" && !source?.team.some(({ drawId }) => drawId === value) ||
      key === "request" && !target?.team.some(({ drawId }) => drawId === value) ||
      key === "target" && !game.players.some((player) => player.id === value && player.id !== source?.id && player.team.length))) return game;
  const trade = { ...operation.trade, [key]: value || undefined, ...(key === "target" ? { request: undefined } : {}) };
  return changeOperation(game, { ...operation, trade });
}

function swappedTeams(game: Game) {
  const { source, target, offer, request } = tradeMembers(game);
  if (!source || !target || !offer || !request || offer.drawId === request.drawId || offer.pokemonId === request.pokemonId) return;
  const sourceNext = { ...source, team: source.team.map((member) => member === offer ? request : member) };
  const targetNext = { ...target, team: target.team.map((member) => member === request ? offer : member) };
  const players = game.players.map((player) => player.id === source.id ? sourceNext : player.id === target.id ? targetNext : player);
  const projected = { ...game, players };
  if (canReceiveTrade(projected, sourceNext, request) && canReceiveTrade(projected, targetNext, offer)) return players;
}

export function tradeIssue(game: Game) {
  const operation = game.powers?.operation;
  if (!operation || operation.item !== "cable") return "Nenhuma troca em andamento.";
  const { source, target, offer, request } = tradeMembers(game);
  if (!source || !target || !offer || !request) return "Escolha as duas equipes e os Pokémon da troca.";
  return unavailable(changeOperation(game), operation.owner, "cable") ||
    (!swappedTeams(game) ? "A troca é incompatível com os filtros ou com as regras de uma das equipes." : "");
}

export function proposeTrade(game: Game, id: string): Game {
  const operation = game.powers?.operation;
  return operation?.id === id && operation.item === "cable" && !operation.trade?.proposed && !tradeIssue(game)
    ? changeOperation(game, { ...operation, trade: { ...operation.trade, proposed: true } }) : game;
}

export function acceptTrade(game: Game, id: string, date: string): Game {
  const operation = game.powers?.operation;
  if (operation?.id !== id || operation.item !== "cable" || !operation.trade?.proposed || tradeIssue(game)) return game;
  const { target, offer, request } = tradeMembers(game);
  return logUse({ ...game, players: swappedTeams(game)! }, operation, date, {
    before: { pokemon: [offer!.pokemonId, request!.pokemonId] }, after: { pokemon: [request!.pokemonId, offer!.pokemonId] },
    trade: { offer: offer!.drawId, request: request!.drawId },
  }, target!.id);
}

export function confirmPoweredTurn(game: Game, drawId: string, date: string): Game {
  if (game.powers?.operation || (game.round.powers && !turnOptions(game).candidates.some(({ id }) => id === game.round.result))) return game;
  const next = confirmTurn(game, drawId, date);
  if (next === game || !game.round.powers?.uses.length) return next;
  const last = next.history.at(-1)!;
  return { ...next, history: [...next.history.slice(0, -1), { ...last, poweredRound: game.round }] };
}

export function powerUndoReason(game: Game) {
  if (game.powers?.operation || game.round.powers) return "Conclua ou descarte a rodada atual antes de desfazer.";
  const trade = game.powers && ledger(game.powers.uses).lastTrade;
  if (trade && game.history.length <= trade.confirmationCount) return "A última troca confirmada impede desfazer confirmações anteriores.";
  return undoMatchesLastDraw(game) ? "" : "A confirmação não corresponde a um único Pokémon desta equipe.";
}

export function undoPoweredTurn(game: Game): Game {
  if (powerUndoReason(game)) return game;
  const last = game.history.at(-1);
  const next = undoTurn(game);
  const round = last?.poweredRound;
  if (next === game || game.challenge || !round) return next;
  const restored = { ...next, round };
  return turnOptions(restored).candidates.some(({ id }) => id === round.result) ? restored : next;
}

function validRoundPowers(round: Round, uses: PowerUse[]) {
  const effects = round.powers;
  return effects === undefined || (!!effects && Array.isArray(effects.uses) && effects.uses.length > 0 &&
    new Set(effects.uses).size === effects.uses.length && effects.uses.every((id) => uses.some((use) => use.id === id && use.item !== "cable")) &&
    (effects.veto === undefined || byPokemonId.has(effects.veto) && uses.some((use) =>
      use.item === "repel" && effects.uses.includes(use.id) && use.before?.pokemon?.includes(effects.veto!))) &&
    (effects.master === undefined || effects.master === true && uses.some((use) =>
      use.item === "master" && effects.uses.includes(use.id) && use.after?.pokemon?.includes(round.result!))));
}

function validEffect(use: PowerUse) {
  const before = use.before?.pokemon;
  const after = use.after?.pokemon;
  const list = (values: string[] | undefined) => Array.isArray(values) && values.length > 0 &&
    values.every((id) => byPokemonId.has(id));
  switch (use.item) {
    case "map": return use.phase === "generation" && Number.isInteger(use.after?.generation) &&
      use.after!.generation! >= 1 && use.after!.generation! <= 9;
    case "flute": return use.phase === "type" && allTypes.includes(use.after?.type!);
    case "repel": return use.phase === "selection" && list(before) && before?.length === 1;
    case "master": return use.phase === "selection" && list(after) && after?.length === 1 &&
      (before === undefined || list(before));
    case "great": return list(before) && list(after) &&
      (use.phase === "revealed" ? before?.length === 2 && after?.length === 1 && before.includes(after[0])
        : use.phase === "selection" && before?.length === after?.length);
    case "cable": return use.phase === "between" && use.owner !== use.beneficiary && use.actor === use.owner &&
      typeof use.trade?.offer === "string" && !!use.trade.offer && typeof use.trade.request === "string" &&
      !!use.trade.request && use.trade.offer !== use.trade.request && list(before) && list(after) &&
      before?.length === 2 && after?.length === 2 && before[0] === after[1] && before[1] === after[0];
  }
}

export function restorePoweredGame(raw: string | null): Game {
  const game = restoreChallengeGame(raw);
  const state = game.powers;
  if (!state && !game.round.powers && !game.history.some(({ poweredRound, challenge }) => poweredRound || challenge?.before.round.powers)) return game;
  const invalid = () => { throw new Error("O inventário e a operação pendente não puderam ser recuperados."); };
  if (!state || !validPowerConfig(state.config) || !Array.isArray(state.uses) ||
      !state.uses.every((use) => use && typeof use.id === "string" && use.id &&
        itemIds.includes(use.item) && typeof use.owner === "string" && typeof use.actor === "string" &&
        typeof use.beneficiary === "string" && typeof use.date === "string" && Number.isFinite(Date.parse(use.date)) &&
        ["generation", "type", "selection", "revealed", "between"].includes(use.phase) &&
        !!use.names && [use.names.owner, use.names.actor, use.names.beneficiary].every((name) => typeof name === "string") &&
        Number.isInteger(use.confirmationCount) && use.confirmationCount >= 0 &&
        validEffect(use)) ||
      new Set(state.uses.map(({ id }) => id)).size !== state.uses.length ||
      state.uses.some(({ owner, item }) => !state.config.enabled || !state.config.allowances[item].enabled ||
        usedCount(game, owner, item) > state.config.allowances[item].quantity) ||
      !validRoundPowers(game.round, state.uses) || game.history.some(({ poweredRound, challenge }) =>
        (poweredRound && !validRoundPowers(poweredRound, state.uses)) ||
        (challenge?.before.round && !validRoundPowers(challenge.before.round, state.uses))) ||
      (game.round.powers && game.round.result && !turnOptions(game).candidates.some(({ id }) => id === game.round.result))) return invalid();
  const operation = state.operation;
  if (operation === undefined) return game;
  if (!operation || typeof operation !== "object") return invalid();
  if (!itemIds.includes(operation.item) || typeof operation.id !== "string" || !operation.id ||
      state.uses.some(({ id }) => id === operation.id) || typeof operation.authorized !== "boolean" ||
      operation.actor !== (operation.item === "cable" ? operation.owner : game.currentId) ||
      (!operation.authorized && (operation.actor === operation.owner || operation.selection || operation.alternative)) ||
      unavailable(changeOperation(game), operation.owner, operation.item) ||
      (operation.alternative !== undefined && (operation.item !== "great" || !game.round.result ||
        !greatAlternatives(game).some(({ id }) => id === operation.alternative))) ||
      (operation.selection !== undefined && selectPower(game, operation.id, operation.selection) === game) ||
      (operation.trade?.proposed && tradeIssue(game))) return invalid();
  return game;
}
