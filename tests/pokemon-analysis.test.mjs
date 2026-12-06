import test from "node:test";
import assert from "node:assert/strict";
import { allTypes } from "../src/pokemon/catalog.ts";
import { BASE_STAT_SCALE, getBST, multiplierOrder, typeEffectiveness } from "../src/pokemon/dex-data.ts";
import { analyzeTeam, comparisonPlayers } from "../src/pokemon/team-analysis.ts";
import { newGame } from "../src/pokemon/rules.ts";
import { acceptTrade, configurePowers, openPower, proposeTrade, setTradeSelection } from "../src/pokemon/power-rules.ts";
import { defaultPowers } from "../src/pokemon/power-state.ts";

const roster = (...ids) => ids.map((pokemonId, index) => ({ drawId: `draw-${index}`, pokemonId }));
const ids = (members) => members.map(({ pokemon }) => pokemon.id);

test("equipe vazia não fabrica médias, extremos ou lacunas de cobertura", () => {
  const result = analyzeTeam([]);
  assert.equal(result.size, 0);
  assert.deepEqual(result.bst, { total: 0, average: null, max: null, min: null, highest: [], lowest: [] });
  assert.equal(result.stats.length, 6);
  assert.ok(result.stats.every(({ average, min }) => average === null && min === null));
  assert.ok(result.distribution.every(({ count, share }) => !count && !share));
  assert.deepEqual(result.covered, []);
  assert.deepEqual(result.uncovered, []);
});

test("BST usa a forma sorteada e divide somente por membros confirmados", () => {
  const result = analyzeTeam(roster("charizard", "gyarados", "bulbasaur"));
  assert.deepEqual(result.members.map(({ bst }) => bst), [534, 540, 318]);
  assert.equal(result.bst.total, 1392);
  assert.equal(result.bst.average, 464);
  assert.equal(result.bst.max, 540);
  assert.equal(result.bst.min, 318);
  assert.deepEqual(ids(result.bst.highest), ["gyarados"]);
  assert.deepEqual(ids(result.bst.lowest), ["bulbasaur"]);
  const alternative = analyzeTeam(roster("charizard-mega-x"));
  assert.equal(alternative.bst.average, getBST("charizard-mega-x"));
  assert.equal(alternative.bst.total, 634);
});

test("os seis atributos preservam somas, escala fixa, extremos e todos os empatados", () => {
  const result = analyzeTeam(roster("charizard", "bulbasaur", "bulbasaur"));
  assert.equal(BASE_STAT_SCALE, 255);
  assert.deepEqual(result.stats.map(({ total }) => total), [168, 182, 176, 239, 215, 190]);
  const [hp, attack] = result.stats;
  assert.equal(hp.average, 56);
  assert.equal(attack.average, 182 / 3);
  assert.equal(attack.max, 84);
  assert.equal(attack.min, 49);
  assert.equal(attack.lowest.length, 2);
  assert.deepEqual(attack.lowest.map(({ drawId }) => drawId), ["draw-1", "draw-2"]);
  const tie = analyzeTeam(roster("bulbasaur", "bulbasaur"));
  assert.deepEqual(ids(tie.stats[0].highest), ["bulbasaur", "bulbasaur"]);
  assert.equal(tie.bst.highest.length, 2);
  assert.equal(tie.bst.lowest.length, 2);
});

test("distribuição usa os dois tipos e a geração de introdução das formas", () => {
  const result = analyzeTeam(roster("charizard", "gyarados", "vulpix-alola", "pikachu"));
  assert.equal(result.distribution.length, 18);
  assert.equal(result.distribution[0].type, "flying");
  assert.equal(result.distribution[0].count, 2);
  assert.equal(result.distribution[0].share, 0.5);
  assert.deepEqual(ids(result.distribution[0].members), ["charizard", "gyarados"]);
  assert.equal(result.typeCount, 5);
  assert.equal(result.distribution.reduce((sum, row) => sum + row.share, 0), 1.5);
  assert.equal(result.generationDistribution.length, 9);
  assert.equal(result.generationCount, 2);
  assert.equal(result.generationDistribution[0].count, 3);
  assert.equal(result.generationDistribution[6].share, 0.25);
  assert.deepEqual(ids(result.generationDistribution[6].members), ["vulpix-alola"]);
});

test("matriz defensiva inclui os 18 ataques, seis multiplicadores e membros classificados", () => {
  const result = analyzeTeam(roster("charizard", "gyarados", "bulbasaur"));
  const row = (type) => result.defense.find(({ attack }) => attack === type);
  assert.deepEqual(result.defense.map(({ attack }) => attack), allTypes);
  assert.deepEqual(row("rock").cells, [4, 2, 1]);
  assert.deepEqual(row("electric").cells, [2, 4, 0.5]);
  assert.deepEqual(row("bug").cells, [0.25, 0.5, 1]);
  assert.deepEqual(row("ground").cells, [0, 0, 1]);
  assert.deepEqual(ids(row("ground").buckets[0]), ["charizard", "gyarados"]);
  assert.ok(result.sharedWeaknesses.some(({ attack, weak }) => attack === "rock" && weak === 2));
  assert.equal(row("bug").resistant, 2);
  assert.equal(row("rock").weak, 2);
  assert.ok(result.defense.every(({ buckets, cells }) =>
    multiplierOrder.reduce((total, value) => total + buckets[value].length, 0) === cells.length));
});

test("cobertura teórica usa a direção ataque → defesa sem pressupor movimentos", () => {
  const result = analyzeTeam(roster("charizard", "gyarados", "bulbasaur"));
  assert.equal(typeEffectiveness("fire", "rock"), 0.5);
  assert.equal(typeEffectiveness("rock", "fire"), 2);
  assert.deepEqual(result.coverage.find(({ defending }) => defending === "rock").matching.map(({ member, attacks }) =>
    [member.pokemon.id, attacks]), [["gyarados", ["water"]], ["bulbasaur", ["grass"]]]);
  assert.deepEqual(result.coverage.find(({ defending }) => defending === "grass").matching[0].attacks, ["fire", "flying"]);
  assert.ok(result.uncovered.includes("dragon"));
  assert.equal(result.covered.length + result.uncovered.length, 18);
});

test("equipes de até 30 membros e mais de dois jogadores seguem comparáveis", () => {
  const ids = roster(...Array(30).fill("pikachu"));
  const one = analyzeTeam(ids.slice(0, 1));
  const full = analyzeTeam(ids);
  assert.equal(full.bst.total, one.bst.total * 30);
  assert.equal(full.bst.average, one.bst.average);
  assert.equal(full.defense[0].cells.length, 30);
  const players = newGame().players;
  players.push({ id: "player-3", name: "Jogador 3", team: ids });
  assert.equal(comparisonPlayers(players, "player-3", "player-2").first.id, "player-3");
  assert.equal(comparisonPlayers(players, "player-3", "player-3").second.id, "player-1");
  assert.equal(comparisonPlayers(players.slice(0, 2), "removido", "").second.id, "player-2");
  assert.equal(comparisonPlayers(players.slice(0, 1), "", "").second, undefined);
});

test("análise deriva do elenco após Link Cable, sem depender do histórico", () => {
  let game = configurePowers(newGame(), { ...defaultPowers(), enabled: true });
  game = { ...game, players: game.players.map((player, index) => ({
    ...player, team: [{ drawId: `trade-${index}`, pokemonId: index ? "gyarados" : "bulbasaur" }],
  })) };
  const original = JSON.stringify(game);
  assert.equal(analyzeTeam(game.players[0].team).bst.total, 318);
  assert.equal(JSON.stringify(game), original);
  let next = openPower(game, "player-1", "cable", "exchange");
  next = setTradeSelection(next, "exchange", "offer", "trade-0");
  next = setTradeSelection(next, "exchange", "target", "player-2");
  next = setTradeSelection(next, "exchange", "request", "trade-1");
  next = acceptTrade(proposeTrade(next, "exchange"), "exchange", "2026-12-06T22:00:00.000Z");
  assert.equal(analyzeTeam(next.players[0].team).bst.total, 540);
  assert.equal(analyzeTeam(next.players[1].team).bst.total, 318);
  assert.equal(next.history.length, 0);
});
