import assert from "node:assert/strict";
import { test } from "node:test";
import { newGame, newRound } from "../src/pokemon/rules.ts";
import { challengeDefaults } from "../src/pokemon/challenge-config.ts";
import { manualRoundOptions, selectManualRound, startChallenge, canDiscardTurn } from "../src/pokemon/challenge-rules.ts";
import { restorePoweredGame, undoPoweredTurn, confirmPoweredTurn } from "../src/pokemon/power-rules.ts";
import { readTrainerHistory, recoverTrainerHistory, packTrainerHistory, snapshot } from "../src/pokemon/trainer-history.ts";
import { createGameCommits } from "../src/pokemon/game-commits.ts";
import { writeSnapshot } from "../src/persistence.mjs";

const date = "2026-12-07T13:00:00.000Z";
const starter = (game = newGame()) => ({ ...game, round: { ...newRound("starter"), generation: 1, type: "grass", result: "bulbasaur" } });

test("durante a animação só o sorteio persistido pode ser publicado", () => {
  const initial = newGame();
  const next = { ...initial, round: { ...initial.round, generation: 1 } };
  let saved = initial, shown = initial;
  const commits = createGameCommits((game) => { saved = game; return true; }, (game) => { shown = game; });
  const finish = commits.stage(next);
  assert.ok(finish);
  assert.equal(saved, next);
  assert.equal(shown, initial);
  assert.equal(commits.commit({ ...initial, players: [] }), false);
  assert.equal(saved, next);
  finish();
  assert.equal(shown, next);
  finish();
  assert.equal(shown, saved);
});

test("quota, serialização, armazenamento indisponível e abas obsoletas não avançam a interface", () => {
  for (const failure of ["quota", "serialize", "unavailable", "conflict"]) {
    const initial = newGame();
    const original = JSON.stringify(initial);
    let saved = failure === "conflict" ? original + " " : original;
    let shown = initial;
    let retry = false;
    const storage = {
      getItem: () => { if (!retry && failure === "unavailable") throw new Error("indisponível"); return saved; },
      setItem: (_, raw) => { if (!retry && failure === "quota") throw new DOMException("cheio", "QuotaExceededError"); saved = raw; },
    };
    const record = { ...initial, round: { ...initial.round, generation: 1 } };
    const commits = createGameCommits((state) => {
      try {
        if (!retry && failure === "serialize") JSON.stringify({ invalid: 1n });
        writeSnapshot(storage, "game", original, JSON.stringify(state));
        return true;
      } catch { return false; }
    }, (state) => { shown = state; });
    assert.equal(commits.stage(record), undefined, failure);
    assert.equal(commits.commit(record), false, failure);
    assert.equal(shown, initial, failure);
    assert.equal(saved, failure === "conflict" ? original + " " : original);
    retry = true;
    if (failure === "conflict") assert.equal(commits.stage(record), undefined);
    else { commits.stage(record)(); assert.equal(shown, record); }
  }
});

test("IDs duplicados locais, entre equipes e no histórico são rejeitados sem perder os dados brutos", () => {
  const valid = confirmPoweredTurn(starter(), "a", date);
  const [p, q] = valid.players;
  const duplicate = { ...p.team[0], pokemonId: "charmander" };
  for (const snapshot of [
    { ...valid, players: [{ ...p, team: [...p.team, duplicate] }, q] },
    { ...valid, players: [p, { ...q, team: [duplicate] }] },
    { ...valid, history: [...valid.history, { ...valid.history[0], pokemonId: "charmander" }] },
    { ...valid, history: [{ ...valid.history[0], playerId: q.id }] },
  ]) {
    const raw = JSON.stringify(snapshot);
    assert.throws(() => restorePoweredGame(raw), /progresso/i);
    assert.equal(undoPoweredTurn(snapshot), snapshot);
  }
});

test("desfazer preserva membros após remoção, restauração antiga e jogador excluído", () => {
  const valid = confirmPoweredTurn(starter(), "first", date);
  const later = confirmPoweredTurn(starter(valid), "second", date);
  const removed = { ...later, players: [later.players[0], { ...later.players[1], team: [] }] };
  const legacy = JSON.parse(JSON.stringify(removed));
  delete legacy.filters.uniqueDrawnType;
  assert.equal(undoPoweredTurn(restorePoweredGame(JSON.stringify(legacy))).players[0].team[0].drawId, "first");
  const absent = { ...removed, currentId: "player-1", players: [removed.players[0], { id: "player-3", name: "3", team: [] }] };
  const cleaned = undoPoweredTurn(restorePoweredGame(JSON.stringify(absent)));
  assert.equal(cleaned.history.length, 1);
  assert.deepEqual(cleaned.players, absent.players);
  assert.deepEqual(restorePoweredGame(JSON.stringify(cleaned)), cleaned);
});

test("histórico misto conserva os íntegros, deriva agregados e retém os brutos em recargas", () => {
  const empty = snapshot(newGame(), "volta", "empty", date);
  const valid = snapshot(confirmPoweredTurn(starter(), "a", date), "volta", "valid", date);
  const bad = { ...empty, id: "bad", capacity: 999 };
  const wrong = { ...empty, complete: true, teams: empty.teams.map((t) => ({ ...t, bst: { total: 999, average: -2 } })) };
  const recovered = recoverTrainerHistory(JSON.stringify([valid, bad, wrong, valid]));
  assert.deepEqual(recovered.records.map((x) => x.id), ["valid", "empty"]);
  assert.equal(recovered.records[1].complete, false);
  assert.deepEqual(recovered.records[1].teams[0].bst, { total: 0, average: null });
  assert.equal(recovered.repaired, 1);
  const unchanged = JSON.parse(JSON.stringify([bad, valid]));
  assert.deepEqual(recovered.quarantine, unchanged);
  const raw = packTrainerHistory(recovered.records.slice(1), recovered.quarantine);
  assert.deepEqual(readTrainerHistory(raw), [empty]);
  assert.deepEqual(recoverTrainerHistory(raw).quarantine, unchanged);
  assert.equal(recoverTrainerHistory(raw).repaired, 0);
  assert.deepEqual(recoverTrainerHistory('[{"id":"bad"}]').records, []);
  assert.throws(() => recoverTrainerHistory('{'), SyntaxError);
});

test("Nuzlocke aceita a primeira entrada manual por etapa e veda alterações posteriores", () => {
  for (const [id, settings] of [
    ["nuzlocke", challengeDefaults("nuzlocke")],
    ["custom", { ...challengeDefaults("custom"), forced: true }],
  ]) {
    const initial = startChallenge(newGame(), id, settings, () => 0);
    const first = selectManualRound(initial, "generation", 1);
    assert.equal(first.round.generation, 1);
    assert.deepEqual(manualRoundOptions(first), { generation: false, type: true });
    assert.equal(selectManualRound(first, "generation", 2), first);
    assert.equal(selectManualRound(first, "type", "ghost"), first);
    const next = selectManualRound(restorePoweredGame(JSON.stringify(first)), "type", "grass");
    assert.equal(next.round.result, "bulbasaur");
    assert.equal(canDiscardTurn(next), false);
    assert.equal(selectManualRound(next, "type", "fire"), next);
    assert.equal(selectManualRound(next, "type", null), next);
    assert.deepEqual(restorePoweredGame(JSON.stringify(next)), next);
  }
});
