import assert from "node:assert/strict";
import { test } from "node:test";
import { allTypes, byPokemonId, pokedex } from "../src/pokemon/catalog.ts";
import {
  availableTypes, complete, confirmResult, drawMode, eligiblePokemon, newGame, newRound,
  nextPlayerId, resolveRound, restoreGame, STORAGE_KEY, teamsText, undoResult, updateTeams,
} from "../src/pokemon/rules.ts";
import { randomIndex } from "../src/logic.mjs";
import { sectorLayout, weightedRotation } from "../src/weighted.mjs";
import { writeSnapshot } from "../src/persistence.mjs";

function round(game, generation, type, mode = "normal", result = null) {
  return { ...game, round: { generation, type, mode, result } };
}
const ids = (game) => eligiblePokemon(game).map(({ id }) => id);
const setFilters = (game, filters) => ({ ...game, filters: { ...game.filters, ...filters } });
const date = "2026-12-05T21:30:00.000Z";

test("o catálogo contém 1.025 formas padrão, nove gerações e os 18 tipos", () => {
  const defaults = pokedex.filter((pokemon) => pokemon.form === "default");
  assert.equal(defaults.length, 1025);
  assert.equal(new Set(defaults.map((p) => p.dex)).size, defaults.length);
  assert.equal(new Set(pokedex.map((p) => p.id)).size, pokedex.length);
  assert.deepEqual([...new Set(defaults.map((p) => p.generation))], [1, 2, 3, 4, 5, 6, 7, 8, 9]);
  assert.equal(allTypes.length, 18);
  assert.ok(pokedex.every((p) => p.types.every((type) => allTypes.includes(type))));
  assert.ok(defaults.every((p) => p.sprite));
  assert.equal(pokedex.filter((p) => p.ultraBeast && p.form === "default").length, 11);
  assert.equal(pokedex.filter((p) => p.paradox && p.form === "default").length, 22);
});

test("Água de Johto inclui duplo tipo apenas uma vez e exclui novas evoluções", () => {
  const game = round(newGame(), 2, "water");
  const pool = eligiblePokemon(game);
  assert.ok(pool.every((p) => p.generation === 2 && p.types.includes("water")));
  assert.ok(ids(game).includes("totodile"));
  assert.ok(ids(game).includes("quagsire"));
  assert.equal(ids(game).filter((id) => id === "lanturn").length, 1);
  assert.ok(ids(round(game, 2, "electric")).includes("lanturn"));
  assert.ok(!ids(game).includes("azurill"));
  assert.ok(!ids(game).includes("basculegion-male"));
  assert.ok(!ids(game).includes("squirtle"));
});

test("iniciais tradicionais correspondem aos 27 pares de geração e tipo", () => {
  const expected = [
    ["bulbasaur", "charmander", "squirtle"], ["chikorita", "cyndaquil", "totodile"],
    ["treecko", "torchic", "mudkip"], ["turtwig", "chimchar", "piplup"],
    ["snivy", "tepig", "oshawott"], ["chespin", "fennekin", "froakie"],
    ["rowlet", "litten", "popplio"], ["grookey", "scorbunny", "sobble"],
    ["sprigatito", "fuecoco", "quaxly"],
  ];
  for (const [index, trio] of expected.entries()) {
    for (const [position, type] of ["grass", "fire", "water"].entries()) {
      const game = setFilters(round(newGame(), index + 1, type, "starter"), { stage: "last" });
      const pool = eligiblePokemon(game);
      assert.deepEqual(pool.map((p) => p.id), [trio[position]]);
      assert.equal(pool[0].stage, 1);
    }
  }
  assert.deepEqual(availableTypes(setFilters(newGame(), { types: ["fire", "electric"] })), ["fire"]);
});

test("filtros de categorias especiais combinam com geração, tipo e forma", () => {
  const johto = round(newGame(), 2, "psychic");
  assert.ok(ids(johto).includes("lugia"));
  assert.ok(ids(johto).includes("celebi"));
  assert.ok(!ids(setFilters(johto, { legendary: false })).includes("lugia"));
  assert.ok(!ids(setFilters(johto, { mythical: false })).includes("celebi"));
  const both = ids(setFilters(johto, { legendary: false, mythical: false }));
  assert.ok(both.includes("espeon") && !both.includes("lugia") && !both.includes("celebi"));
  const alola = round(newGame(), 7, "rock");
  assert.ok(ids(alola).includes("nihilego"));
  assert.ok(!ids(setFilters(alola, { ultraBeast: false })).includes("nihilego"));
  const paldea = round(newGame(), 9, "fighting");
  assert.ok(ids(paldea).includes("great-tusk") && ids(paldea).includes("koraidon-apex-build"));
  assert.ok(!ids(setFilters(paldea, { paradox: false })).includes("great-tusk"));
  assert.ok(!ids(setFilters(paldea, { legendary: false, paradox: false })).includes("koraidon-apex-build"));
});

test("as formas entram pela sua estreia e respeitam filtros independentes", () => {
  const game = newGame();
  const alolan = round(game, 7, "electric");
  assert.ok(!ids(alolan).includes("raichu-alola"));
  assert.ok(ids(setFilters(alolan, { regional: true })).includes("raichu-alola"));
  assert.ok(!ids(setFilters(round(game, 1, "electric"), { regional: true })).includes("raichu-alola"));
  assert.equal(byPokemonId.get("raichu-alola").speciesGeneration, 1);
  assert.equal(byPokemonId.get("raichu-alola").final, true);
  assert.equal(byPokemonId.get("corsola").final, true);
  assert.equal(byPokemonId.get("corsola-galar").final, false);
  assert.equal(byPokemonId.get("cursola").stage, 2);
  const kalos = round(game, 6, "dragon");
  assert.ok(!ids(kalos).includes("charizard-mega-x"));
  assert.ok(ids(setFilters(kalos, { alternative: true })).includes("charizard-mega-x"));
});

test("os critérios de estágio incluem espécies sem evolução nos dois extremos", () => {
  const johto = round(newGame(), 2, "water");
  const first = ids(setFilters(johto, { stage: "first" }));
  const last = ids(setFilters(johto, { stage: "last" }));
  assert.ok(first.includes("totodile") && !first.includes("croconaw") && !first.includes("marill"));
  assert.ok(last.includes("feraligatr") && !last.includes("totodile") && !last.includes("croconaw"));
  assert.ok(first.includes("qwilfish") && last.includes("qwilfish"));
});

test("repetição usa número nacional e pode bloquear toda a linha da equipe", () => {
  let game = setFilters(round(newGame(), 1, "electric", "normal", "raichu"), { regional: true });
  game = confirmResult(game, "draw-1", date);
  let again = round(game, 7, "electric");
  assert.ok(ids(again).includes("raichu-alola"));
  assert.ok(!ids(setFilters(again, { uniqueAcrossTeams: true })).includes("raichu-alola"));
  again = { ...again, currentId: "player-1" };
  assert.ok(!ids(again).includes("raichu-alola"));
  assert.ok(ids(setFilters(again, { uniqueTeam: false })).includes("raichu-alola"));
  assert.ok(!ids(setFilters(round(again, 1, "electric"), { uniqueLine: true, uniqueTeam: false })).includes("pikachu"));
});

test("combinações vazias ou desativadas ficam vazias", () => {
  for (const game of [
    round(newGame(), 1, "dark"),
    setFilters(round(newGame(), 2, "water"), { generations: [1] }),
    setFilters(round(newGame(), 2, "water"), { types: ["fire"] }),
    round(newGame(), 2, "electric", "starter"),
  ]) assert.deepEqual(eligiblePokemon(game), []);
});

test("alterar filtros preserva a combinação e remove resultados que deixaram de ser elegíveis", () => {
  const game = round(newGame(), 2, "psychic", "normal", "lugia");
  const filtered = resolveRound(setFilters(game, { legendary: false }));
  assert.deepEqual(filtered.round, { ...game.round, result: null });
  assert.deepEqual(resolveRound(setFilters(filtered, { types: ["fire"] })).round,
    { ...filtered.round, type: null });
  assert.deepEqual(resolveRound(setFilters(filtered, { generations: [1] })).round, newRound("normal"));
  const starter = resolveRound(round(newGame(), 9, "grass", "starter"));
  assert.equal(starter.round.result, "sprigatito");
});

test("confirmação alterna jogadores, respeita limites e permite desfazer", () => {
  let game = { ...newGame(), teamSize: 1 };
  assert.equal(drawMode(game), "starter");
  game = confirmResult(round(game, 2, "water", "starter", "totodile"), "draw-1", date);
  assert.equal(game.currentId, "player-2");
  assert.equal(drawMode(game), "starter");
  assert.equal(game.players[0].team.length, 1);
  assert.deepEqual(game.round, newRound());
  assert.equal(nextPlayerId(game.players, "player-2", 1), "player-2");
  game = confirmResult(round(game, 1, "fire", "starter", "charmander"), "draw-2", date);
  assert.ok(complete(game));
  const full = round(game, 2, "grass", "starter", "chikorita");
  assert.equal(confirmResult(full, "draw-3", date), full);
  assert.match(teamsText(game), /Jogador 1\n- #0158 Totodile/);
  assert.match(teamsText(game), /Jogador 2\n- #0004 Charmander/);
  game = undoResult(game);
  assert.equal(game.currentId, "player-2");
  assert.deepEqual(game.players[1].team, []);
  assert.equal(game.history.length, 1);
  assert.ok(!complete(game));
  const resized = updateTeams(game, game.players, 2);
  assert.equal(drawMode({ ...resized, currentId: "player-1" }), "normal");
});

test("progresso parcial, resultado pendente e histórico sobrevivem a uma nova sessão", () => {
  let game = confirmResult(round(newGame(), 2, "water", "starter", "totodile"), "draw-1", date);
  game = setFilters(game, { uniqueAcrossTeams: true });
  const storage = new Map([["volta:v1", "roletas tradicionais"]]);
  storage.getItem = (key) => storage.get(key) ?? null;
  storage.setItem = (key, value) => storage.set(key, value);
  let saved = null;
  for (const state of [
    round(game, 3, null),
    round(game, 3, "fire", "starter", "torchic"),
  ]) {
    saved = writeSnapshot(storage, STORAGE_KEY, saved, JSON.stringify(state));
    assert.deepEqual(restoreGame(storage.getItem(STORAGE_KEY)), state);
  }
  assert.equal(storage.getItem("volta:v1"), "roletas tradicionais");
  assert.throws(() => restoreGame(JSON.stringify({ ...game, currentId: "inexistente" })));
  assert.throws(() => restoreGame("{"));
  assert.throws(() => writeSnapshot(storage, STORAGE_KEY, null, "{}"));
});

test("cada candidato tem um bilhete e o ponteiro termina no setor correspondente", () => {
  const options = eligiblePokemon(round(newGame(), 2, "water"));
  const sectors = sectorLayout(options);
  for (const [index, sector] of sectors.entries()) {
    const ticket = randomIndex(options.length, (array) => { array[0] = index; });
    const rotation = weightedRotation(527.4, ticket, options) % 360;
    const underPointer = ((360 - rotation) % 360) / 360;
    assert.equal(ticket, index);
    assert.ok(underPointer > sector.start && underPointer < sector.end);
    assert.ok(Math.abs(sector.end - sector.start - 1 / options.length) < 1e-12);
  }
});

test("modo Normal retira só o tipo sorteado da equipe atual após confirmar", () => {
  const initial = setFilters(round(newGame(), 2, "water", "normal", "quagsire"), { uniqueDrawnType: true });
  assert.ok(availableTypes(initial).includes("water"));
  const confirmed = confirmResult(initial, "draw-type", date);
  assert.ok(availableTypes(round(confirmed, 2, null)).includes("water"));
  const ownTurn = restoreGame(JSON.stringify({ ...confirmed, currentId: "player-1" }));
  assert.ok(!availableTypes(ownTurn).includes("water"));
  assert.ok(availableTypes(ownTurn).includes("ground"));
  assert.ok(availableTypes(round(ownTurn, null, null, "starter")).includes("water"));
  assert.ok(availableTypes(round(undoResult(ownTurn), null, null)).includes("water"));
  const legacy = JSON.parse(JSON.stringify(ownTurn));
  delete legacy.filters.uniqueDrawnType;
  delete legacy.players[0].team[0].drawnType;
  assert.equal(restoreGame(JSON.stringify(legacy)).filters.uniqueDrawnType, false);
});
