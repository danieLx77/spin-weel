import assert from "node:assert/strict";
import { test } from "node:test";
import { byPokemonId } from "../src/pokemon/catalog.ts";
import { challengeDefaults } from "../src/pokemon/challenge-config.ts";
import {
  commitDraftSpin, confirmDraftChoice, confirmTurn, discardTurn, draftIdentity, recoverDraftCycle, resolveTurn,
  restoreChallengeGame, selectDraft, startChallenge, turnOptions, undoTurn,
} from "../src/pokemon/challenge-rules.ts";
import { newGame, newRound } from "../src/pokemon/rules.ts";

const reload = game => restoreChallengeGame(JSON.stringify(game));
function start(generations = [1, 2, 3], types = ["ghost", "water", "flying"]) {
  const game = newGame();
  return resolveTurn({
    ...startChallenge(game, "draft", challengeDefaults("draft"), () => 0),
    filters: { ...game.filters, generations, types },
    round: newRound("normal"),
  });
}

function draw(game, candidate, automatic = false) {
  const { generation, types } = byPokemonId.get(candidate);
  const drawnType = types.find(type => game.filters.types.includes(type));
  assert.ok(turnOptions(game).generations.includes(generation));
  const generated = reload(commitDraftSpin(game, { ...game.round, generation }, automatic));
  assert.ok(turnOptions(generated).types.includes(drawnType));
  const typed = reload(commitDraftSpin(generated, { ...generated.round, type: drawnType }, automatic));
  assert.ok(turnOptions(typed).candidates.some(({ id }) => id === candidate));
  return reload(commitDraftSpin(typed, { ...typed.round, result: candidate }, automatic));
}

test("cada candidato usa sua combinação, persiste em cada etapa e só uma escolha entra na equipe", () => {
  let game = start();
  for (const id of ["gastly", "totodile", "mudkip"]) {
    game = draw(game, id, id !== "gastly");
    assert.equal(game.currentId, "player-1");
  }
  assert.deepEqual(game.round.draft, ["gastly", "totodile", "mudkip"]);
  assert.deepEqual(game.round.draftProgress.candidates.map(({ generation, type }) => [generation, type]),
    [[1, "ghost"], [2, "water"], [3, "water"]]);
  assert.equal(game.round.draftProgress.automatic, false);
  game = reload(selectDraft(game, "gastly"));
  const revealed = reload(confirmDraftChoice(game));
  assert.equal(revealed.round.generation, 1);
  assert.equal(revealed.round.type, "ghost");
  assert.equal(confirmDraftChoice(revealed), revealed);
  const captured = reload(confirmTurn(revealed, "draft-test", "2026-12-09T13:00:00Z"));
  assert.equal(captured.currentId, "player-2");
  assert.equal(captured.history.length, 1);
  assert.deepEqual(reload(undoTurn(captured)).round, revealed.round);
});

test("um pool de três não repete identidades e permite que geração e tipo saiam de novo", () => {
  let game = start([1], ["ghost"]);
  for (const id of ["gastly", "haunter", "gengar"]) game = draw(game, id);
  assert.equal(game.round.draft.length, 3);
  assert.equal(new Set(game.round.draft.map(id => draftIdentity(game, byPokemonId.get(id)))).size, 3);
  assert.equal(discardTurn(game).round.draftProgress, undefined);
});

test("pools vazios não abrem ciclos e pools com um ou dois candidatos terminam na escolha", () => {
  const empty = start([2], ["ghost"]);
  assert.deepEqual(turnOptions({ ...empty, filters: { ...empty.filters, types: [] } }).generations, []);
  const single = draw(empty, "misdreavus");
  assert.deepEqual(single.round.draft, ["misdreavus"]);
  const base = start([1], ["ghost"]);
  const restricted = { ...base, players: base.players.map((player, i) => i ? player :
    { ...player, team: [{ drawId: "existing", pokemonId: "gastly" }] }) };
  const two = draw(draw(restricted, "haunter"), "gengar");
  assert.deepEqual(two.round.draft, ["haunter", "gengar"]);
  assert.equal(two.round.result, null);
});

test("rejeita progresso duplicado, recupera combinação inválida e não sorteia candidatos adicionais", () => {
  const game = draw(start(), "gastly");
  const [candidate] = game.round.draftProgress.candidates;
  const corrupted = { ...game, round: { ...game.round,
    draftProgress: { automatic: true, candidates: [candidate, candidate] } } };
  assert.throws(() => reload(corrupted));
  const exhausted = draw(start([1, 2], ["ghost", "water"]), "misdreavus");
  const invalidPair = reload({ ...exhausted, round: { ...exhausted.round, generation: 2, type: "ghost" } });
  const repaired = recoverDraftCycle(invalidPair);
  assert.equal(repaired.round.type, null);
  assert.equal(repaired.round.generation, 2);
  assert.deepEqual(repaired.round.draftProgress.candidates, exhausted.round.draftProgress.candidates);
});
