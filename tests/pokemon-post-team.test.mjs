import assert from "node:assert/strict";
import test from "node:test";
import { readAppearance, pokemonSpinDuration, spinSpeedIds } from "../src/pokemon/appearance.ts";
import { defaultPowers } from "../src/pokemon/power-state.ts";
import { newGame } from "../src/pokemon/rules.ts";
import { restorePoweredGame } from "../src/pokemon/power-rules.ts";
import {
  advancePostTeam, cancelPostItem, commitReplacement, editPostItem, openPostItem, planReplacement,
  postRemaining, postTrade, postUnavailable, replacementPool, resolveGreat, setPostPhase, validatePostTeam,
} from "../src/pokemon/post-team.ts";

const first = () => 0;
function ready(enabled = true) {
  const game = newGame();
  game.teamSize = 1;
  game.powers = { config: { ...defaultPowers(), enabled }, uses: [] };
  game.players[0].team = [{ drawId: "one", pokemonId: "bulbasaur", drawnType: "grass" }];
  game.players[1].team = [{ drawId: "two", pokemonId: "charmander", drawnType: "fire" }];
  return advancePostTeam(game);
}
const reload = (game) => validatePostTeam(restorePoweredGame(JSON.stringify(game)));
const start = () => setPostPhase(ready(), "items");
function operation(game, item) {
  const owner = game.players[0].id;
  return editPostItem(openPostItem(game, owner, item, item), item, "slot", "one");
}

test("formation, optional items and explicit finalization", () => {
  const fresh = newGame();
  assert.equal(advancePostTeam(fresh), fresh);
  assert.match(postUnavailable(fresh, fresh.currentId, "great"), /formação/);
  assert.equal(ready(false).postTeam.phase, "completed");
  assert.equal(reload(ready()).postTeam.phase, "ready");
  assert.equal(setPostPhase(ready(), "completed").postTeam.phase, "completed");
  const items = operation(start(), "great");
  assert.equal(setPostPhase(items, "completed"), items);
  assert.equal(setPostPhase(cancelPostItem(items, "great"), "completed").postTeam.phase, "completed");
});

for (const item of ["great", "master", "repel", "map", "flute"]) {
  test(`${item} uses an eligible replacement and consumes exactly once`, () => {
    const game = operation(start(), item);
    const owner = game.players[0].id;
    const pool = replacementPool(game, owner, "one");
    assert.ok(pool.length);
    assert.ok(!pool.some(({ pokemon }) => pokemon.some(({ id }) => id === "bulbasaur")));
    const pair = pool[0];
    const selection = { master: pair.pokemon[0].id, map: String(pair.generation), flute: pair.type }[item] ?? "";
    const { result } = planReplacement(pool, item, selection, first);
    const selected = selection ? editPostItem(game, item, "choice", selection) : game;
    const next = commitReplacement(selected, item, result);
    assert.notEqual(next, selected);
    assert.equal(commitReplacement(next, item, result), next);
    assert.equal(postRemaining(next, owner, item), postRemaining(game, owner, item) - 1);
    const restored = reload(next);
    if (item === "great") {
      assert.equal(restored.players[0].team[0].pokemonId, "bulbasaur");
      assert.equal(cancelPostItem(restored, item), restored);
      assert.equal(resolveGreat(restored, item, false).players[0].team[0].pokemonId, "bulbasaur");
      assert.equal(resolveGreat(restored, item, true).players[0].team[0].pokemonId, result.id);
    } else {
      assert.equal(restored.players[0].team[0].pokemonId, result.id);
    }
    assert.ok(next.players.every(({ team }) => team.length === 1));
  });
}

test("trade requires a persisted proposal, supports declining, and preserves identities", () => {
  let game = operation(start(), "cable");
  game = editPostItem(game, "cable", "target", game.players[1].id);
  game = editPostItem(game, "cable", "request", "two");
  assert.equal(postTrade(game, "cable", true), game);
  const proposed = reload(postTrade(game, "cable", false));
  assert.ok(proposed.postTeam.operation.proposed);
  assert.equal(cancelPostItem(proposed, "cable").postTeam.uses.length, 0);
  const swapped = reload(postTrade(proposed, "cable", true));
  assert.deepEqual(swapped.players.map(({ team }) => team[0].drawId), ["two", "one"]);
  assert.equal(swapped.postTeam.uses.length, 1);
  assert.equal(postTrade(swapped, "cable", true), swapped);
});

test("replacement excludes unavailable types, keeps the removed slot's type eligible and rejects empty pools", () => {
  const game = operation(start(), "repel");
  game.filters.uniqueDrawnType = true;
  game.filters.types = ["grass"];
  const owner = game.players[0].id;
  assert.ok(replacementPool(game, owner, "one").some(({ type }) => type === "grass"));
  game.filters.types = [];
  assert.deepEqual(replacementPool(game, owner, "one"), []);
  assert.equal(commitReplacement(game, "repel", { id: "oddish", type: "grass", generation: 1 }), game);
});

test("stored speed migrates and reduced motion overrides each configured duration", () => {
  assert.equal(readAppearance('{"capture":"quick"}').spinSpeed, "immersive");
  assert.equal(readAppearance('{"capture":"quick"}').capture, "quick");
  assert.deepEqual(spinSpeedIds.map((speed) => pokemonSpinDuration(speed, false)), [1500, 3000, 5000, 8000]);
  for (const speed of spinSpeedIds) {
    assert.equal(readAppearance(JSON.stringify({ spinSpeed: speed })).spinSpeed, speed);
    assert.equal(pokemonSpinDuration(speed, true), 80);
  }
});

test("all challenge/item pairs follow their configured invariants", async () => {
  const { challenges, challengeDefaults } = await import("../src/pokemon/challenge-config.ts");
  const { itemIds } = await import("../src/pokemon/power-state.ts");
  for (const id of Object.keys(challenges)) {
    const game = start();
    const owner = game.players[0].id;
    if (id !== "classic") {
      game.challenge = {
        id, settings: challengeDefaults(id), mirror: null, target: null,
        types: id === "monotype" ? { [owner]: "grass" } : {},
        generations: id === "regional" ? { [owner]: 1 } : {},
      };
    }
    for (const item of itemIds) {
      const blocked = ["mirror", "rival", "nuzlocke"].includes(id) ||
        (id === "regional" && item === "map") || (id === "monotype" && item === "flute");
      assert.equal(Boolean(postUnavailable(game, owner, item)), blocked, `${id} / ${item}`);
    }
  }
});
