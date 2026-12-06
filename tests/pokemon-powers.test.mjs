import test from "node:test";
import assert from "node:assert/strict";
import { newGame, newRound } from "../src/pokemon/rules.ts";
import { challengeDefaults, challenges, readPresets } from "../src/pokemon/challenge-config.ts";
import { recordWheelResult, resolveTurn, startChallenge, discardTurn, turnOptions } from "../src/pokemon/challenge-rules.ts";
import { defaultPowers } from "../src/pokemon/power-state.ts";
import {
  acceptTrade, applyPower, authorizePower, cancelPower, configurePowers, confirmPoweredTurn,
  drawGreatAlternative, openPower, powerCompatibility, powerOptions, powerUndoReason, proposeTrade, remaining,
  restorePoweredGame, selectPower, setTradeSelection, tradeIssue, unavailable, undoPoweredTurn,
} from "../src/pokemon/power-rules.ts";

const p1 = "player-1", p2 = "player-2";
const date = "2026-12-06T22:00:00Z";
const first = () => 0;
const config = () => ({ ...defaultPowers(), enabled: true });
const withPowers = () => configurePowers(newGame(), config());
const reload = (game) => restorePoweredGame(JSON.stringify(game));
const round = (game, type = "ghost", result = null) => resolveTurn({
  ...game, round: { ...newRound("normal"), generation: 1, type, result },
});
function choose(game, item, value, id = item, owner = p1) {
  return selectPower(openPower(game, owner, item, id), id, value);
}

test("migra partidas e presets antigos e configura usos iguais com consumo individual", () => {
  assert.equal(reload(newGame()).powers, undefined);
  const old = [{ id: "old", name: "Draft", settings: challengeDefaults("draft") }];
  assert.equal(readPresets(JSON.stringify(old))[0].powers, undefined);
  const customized = config();
  customized.allowances.master.quantity = 3;
  customized.allowances.repel.enabled = false;
  let game = configurePowers(newGame(), customized);
  assert.equal(remaining(game, p1, "master"), 3);
  assert.equal(remaining(game, p2, "great"), 2);
  assert.equal(remaining(game, p2, "repel"), 0);
  game = applyPower(choose(round(game), "master", "haunter"), "master", date);
  assert.equal(remaining(reload(game), p1, "master"), 2);
  assert.equal(remaining(game, p2, "master"), 3);
  assert.equal(configurePowers(game, customized), game);
  assert.equal(applyPower(game, "master", date), game);
  assert.throws(() => reload({ ...game, powers: { ...game.powers, uses: [...game.powers.uses, game.powers.uses[0]] } }));
});

test("Great Ball mantém original e alternativa na recarga e consome só ao escolher", () => {
  let game = round(withPowers(), "ghost", "gastly");
  const opened = openPower(game, p1, "great", "cancelled");
  assert.equal(remaining(opened, p1, "great"), 2);
  assert.equal(cancelPower(opened, "cancelled").powers.operation, undefined);
  game = openPower(game, p1, "great", "second");
  game = reload(drawGreatAlternative(game, "second", first));
  assert.equal(game.round.result, "gastly");
  assert.equal(game.powers.operation.alternative, "haunter");
  assert.equal(remaining(game, p1, "great"), 2);
  assert.equal(drawGreatAlternative(game, "second", first), game);
  assert.equal(cancelPower(game, "second"), game);
  assert.equal(selectPower(game, "second", "gengar"), game);
  game = applyPower(selectPower(game, "second", "haunter"), "second", date);
  assert.equal(game.round.result, "haunter");
  assert.equal(remaining(game, p1, "great"), 1);
  assert.match(unavailable(game, p1, "great"), /já foi usada/);
  const confirmed = reload(confirmPoweredTurn(game, "draw", date));
  const undone = reload(undoPoweredTurn(confirmed));
  assert.equal(undone.round.result, "haunter");
  assert.equal(undone.history.length, 0);
  assert.equal(remaining(undone, p1, "great"), 1);
});

test("Great Ball no Draft troca somente o candidato escolhido e Master preserva a lista anterior", () => {
  const settings = { ...challengeDefaults("draft"), draft: 2 };
  let game = configurePowers(startChallenge(newGame(), "draft", settings, first), config());
  game = round(game);
  game = recordWheelResult(game, game.round, ["gastly", "haunter"]);
  game = applyPower(choose(game, "great", "gastly"), "great", date, first);
  assert.deepEqual(game.round.draft, ["gengar", "haunter"]);
  assert.deepEqual(game.powers.uses[0].before.pokemon, ["gastly", "haunter"]);
  game = applyPower(choose(game, "master", "gastly"), "master", date);
  assert.equal(game.round.result, "gastly");
  assert.deepEqual(game.round.draft, ["gengar", "haunter"]);
  const confirmed = reload(confirmPoweredTurn(reload(game), "special-draft", date));
  assert.deepEqual(confirmed.history[0].challenge.draft, ["gengar", "haunter"]);
  assert.equal(confirmed.history[0].pokemonId, "gastly");
  assert.equal(reload(undoPoweredTurn(confirmed)).round.result, "gastly");
});

test("Master Ball pode preceder a roleta do Draft e respeita geração, tipo e repetição", () => {
  let game = configurePowers(startChallenge(newGame(), "draft", challengeDefaults("draft"), first), config());
  game = round({ ...game, players: game.players.map((player) => player.id === p1
    ? { ...player, team: [{ drawId: "existing", pokemonId: "gastly", drawnType: "ghost" }] } : player) });
  const opened = openPower(game, p1, "master", "choice");
  for (const id of ["gastly", "pikachu", "misdreavus"]) assert.equal(selectPower(opened, "choice", id), opened);
  const done = reload(applyPower(selectPower(opened, "choice", "haunter"), "choice", date));
  assert.equal(done.round.draft, undefined);
  assert.equal(confirmPoweredTurn(done, "confirmed", date).history[0].pokemonId, "haunter");
});

test("Repel vence apenas a rodada e veta uma identidade sem esvaziar o conjunto", () => {
  let game = round(withPowers());
  game = reload(applyPower(choose(game, "repel", "gastly"), "repel", date));
  assert.deepEqual(turnOptions(game).candidates.map(({ id }) => id), ["haunter", "gengar"]);
  assert.equal(remaining(game, p1, "repel"), 0);
  assert.equal(discardTurn(game).round.powers, undefined);
  const only = resolveTurn({ ...withPowers(), round: { ...newRound("normal"), type: "ghost", generation: 2 } });
  assert.equal(turnOptions(only).candidates.length, 1);
  assert.match(unavailable(only, p1, "repel"), /sem candidatos/);
  let draft = configurePowers(startChallenge(newGame(), "draft", challengeDefaults("draft"), first), config());
  draft = round(draft);
  draft = applyPower(choose(draft, "repel", "gastly"), "repel", date);
  draft = recordWheelResult(draft, draft.round, ["haunter", "gengar"]);
  assert.deepEqual(reload(draft).round.draft, ["haunter", "gengar"]);
  assert.match(unavailable(draft, p1, "repel"), /Sem usos/);
});

test("Town Map e Poké Flute só oferecem combinações que podem ser concluídas", () => {
  let game = { ...withPowers(), round: newRound("normal") };
  const open = openPower(game, p1, "map", "map");
  assert.equal(cancelPower(open, "map").powers.uses.length, 0);
  game = applyPower(selectPower(open, "map", "1"), "map", date);
  assert.equal(game.round.generation, 1);
  assert.equal(game.round.type, null);
  assert.ok(!powerOptions(game, "flute").includes("dark"));
  game = reload(applyPower(choose(game, "flute", "ghost"), "flute", date));
  assert.equal(game.round.type, "ghost");
  assert.deepEqual(game.powers.uses.map(({ item }) => item), ["map", "flute"]);
});

function seededTrade() {
  let game = withPowers();
  game = confirmPoweredTurn(round(game, "electric", "pikachu"), "offered", date);
  game = confirmPoweredTurn(round(game, "water", "squirtle"), "requested", date);
  return game;
}

function prepareTrade(game, id = "trade") {
  let pending = openPower(game, p1, "cable", id);
  pending = setTradeSelection(pending, id, "offer", "offered");
  pending = setTradeSelection(pending, id, "target", p2);
  return setTradeSelection(pending, id, "request", "requested");
}

test("Link Cable salva a proposta, recusa sem consumo e troca por aceitação única", () => {
  const game = seededTrade();
  const proposed = reload(proposeTrade(prepareTrade(game), "trade"));
  assert.deepEqual(cancelPower(proposed, "trade").players, game.players);
  assert.equal(remaining(cancelPower(proposed, "trade"), p1, "cable"), 1);
  const swapped = reload(acceptTrade(proposed, "trade", date));
  assert.equal(swapped.players[0].team[0].pokemonId, "squirtle");
  assert.equal(swapped.players[1].team[0].pokemonId, "pikachu");
  assert.equal(swapped.history.length, 2);
  assert.deepEqual(swapped.powers.uses[0].trade, { offer: "offered", request: "requested" });
  assert.equal(remaining(swapped, p1, "cable"), 0);
  assert.equal(acceptTrade(swapped, "trade", date), swapped);
  assert.match(powerUndoReason(swapped), /troca confirmada/);
  assert.equal(undoPoweredTurn(swapped), swapped);
});

test("Link Cable revalida restrições das equipes e impede trocar com a própria equipe", () => {
  const game = seededTrade();
  const open = openPower(game, p1, "cable", "trade");
  assert.equal(setTradeSelection(open, "trade", "target", p1), open);
  const monotype = startChallenge(newGame(), "monotype", {
    ...challengeDefaults("monotype"), typeMethod: "manual", typeChoices: { [p1]: "electric", [p2]: "water" },
  }, first);
  const fixed = { ...game, challenge: monotype.challenge, round: newRound() };
  const invalid = prepareTrade(fixed);
  assert.match(tradeIssue(invalid), /incompatível/);
  assert.equal(proposeTrade(invalid, "trade"), invalid);
  assert.equal(remaining(invalid, p1, "cable"), 1);
});

test("compatibilidade cobre os 11 desafios e exige autorização do destinatário Rival", () => {
  for (const id of Object.keys(challenges)) {
    const game = configurePowers(startChallenge(newGame(), id, challengeDefaults(id), first), config());
    assert.ok(game.powers, id);
    for (const item of Object.keys(config().allowances)) {
      const reason = powerCompatibility(game, item);
      if (id === "nuzlocke") assert.match(reason, /obrigatória/);
      else if (id === "regional" && item === "map") assert.match(reason, /fixada/);
      else if (id === "monotype" && item === "flute") assert.match(reason, /fixado/);
      else assert.equal(reason, "", `${id}/${item}`);
    }
  }
  const custom = configurePowers(startChallenge(newGame(), "custom", { ...challengeDefaults("custom"), forced: true }, first), config());
  assert.match(unavailable(custom, p1, "map"), /obrigatória/);
  const mirror = configurePowers(startChallenge(newGame(), "mirror", challengeDefaults("mirror"), first), config());
  const mirrored = resolveTurn({ ...mirror, round: { ...newRound("normal"), generation: 1, type: "ghost" } });
  assert.match(powerCompatibility(mirrored, "map"), /compartilhada/);
  assert.equal(powerCompatibility(mirrored, "master"), "");
  const rival = configurePowers(startChallenge(newGame(), "rival", challengeDefaults("rival"), first), config());
  const open = reload(openPower(rival, p2, "map", "authorized"));
  assert.equal(open.powers.operation.authorized, false);
  assert.equal(selectPower(open, "authorized", "1"), open);
  const authorized = authorizePower(open, "authorized");
  const done = applyPower(selectPower(authorized, "authorized", "1"), "authorized", date);
  assert.equal(remaining(done, p1, "map"), 1);
  assert.equal(remaining(done, p2, "map"), 0);
});

test("Repel agrupa formas por espécie e Master Ball mantém as categorias do desafio", () => {
  const base = withPowers();
  const game = {
    ...base, filters: { ...base.filters, alternative: true },
    round: { ...newRound("normal"), type: "psychic", generation: 3 },
  };
  assert.ok(turnOptions(game).candidates.filter(({ dex }) => dex === 386).length > 1);
  const veto = applyPower(choose(game, "repel", "deoxys-normal"), "repel", date);
  assert.ok(turnOptions(veto).candidates.every(({ dex }) => dex !== 386));
  const mythical = configurePowers(startChallenge(newGame(), "legendary",
    { ...challengeDefaults("legendary"), category: "mythical" }, first), config());
  const conditioned = round(mythical, "psychic");
  assert.deepEqual(powerOptions(conditioned, "master"), ["mew"]);
  const opened = openPower(conditioned, p1, "master", "legendary-only");
  assert.equal(selectPower(opened, "legendary-only", "mewtwo"), opened);
});
