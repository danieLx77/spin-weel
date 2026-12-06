import assert from "node:assert/strict";
import { test } from "node:test";
import { byPokemonId } from "../src/pokemon/catalog.ts";
import { challengeDefaults, readPresets, savePreset } from "../src/pokemon/challenge-config.ts";
import {
  canDiscardTurn, challengePreview, confirmDraftChoice, confirmTurn, discardTurn, draftGroups, draftIdentity,
  draftSize, playableCombinations, rainbowTypes, recipient, recordWheelResult, resolveTurn, restoreChallengeGame,
  rivalTargets, sampleDraft, selectDraft, setChallengeTarget, startChallenge, turnMode, turnOptions,
  undoTurn, updateChallengeTeams,
} from "../src/pokemon/challenge-rules.ts";
import { newGame, newRound } from "../src/pokemon/rules.ts";

const first = () => 0;
const date = "2026-12-06T22:00:00Z";
const begin = (mode, settings = {}, base = newGame()) => startChallenge(base, mode, { ...challengeDefaults(mode), ...settings }, first);
const setup = (game, mode, generation, type) => resolveTurn({ ...game, round: { ...newRound(mode), generation, type } });
const withResult = (game, result) => recordWheelResult(game, { ...game.round, result });
const copy = (game) => restoreChallengeGame(JSON.stringify(game));
const put = (game, result, drawId = "draw") => confirmTurn(withResult(game, result), drawId, date);
const pick = (id) => byPokemonId.get(id);

test("Draft distribui uniformemente o primeiro candidato e amostra sem reposição", () => {
  const pool = ["bulbasaur", "ivysaur", "venusaur", "oddish"].map(pick);
  const firstPicks = pool.map((_, i) => {
    let calls = 0;
    const picked = sampleDraft(pool, 3, () => calls++ === 0 ? i : 0);
    assert.equal(new Set(picked).size, 3);
    return picked[0];
  });
  assert.deepEqual(firstPicks, pool.map(({ id }) => id));
  assert.deepEqual(sampleDraft([pool[0], pool[0], pool[1]], 5, first), ["bulbasaur", "ivysaur"]);
});

test("Draft segue a identidade de espécie quando os filtros de repetição estão ativos", () => {
  const pool = ["raichu", "raichu-alola", "pikachu"].map(pick);
  const game = begin("draft");
  const key = (pokemon) => draftIdentity(game, pokemon);
  assert.equal(draftGroups(pool, key).size, 2);
  assert.deepEqual(sampleDraft(pool, 3, first, key), ["raichu", "pikachu"]);
  const forms = { ...game, filters: { ...game.filters, uniqueTeam: false } };
  assert.equal(draftGroups(pool, (pokemon) => draftIdentity(forms, pokemon)).size, 3);
});

test("Draft mantém o inicial, salva candidatos e escolha e confirma somente um Pokémon", () => {
  let game = begin("draft", { draft: 4 });
  assert.equal(turnMode(game), "starter");
  assert.equal(draftSize(game), 0);
  game = setup(game, "normal", 1, "water");
  const candidates = turnOptions(game).candidates;
  const draft = sampleDraft(candidates, draftSize(game), first);
  assert.equal(draft.length, 4);
  game = copy(recordWheelResult(game, game.round, draft));
  assert.equal(game.currentId, "player-1");
  assert.deepEqual(game.round.draft, draft);
  assert.equal(selectDraft(game, "mew"), game);
  const selected = copy(selectDraft(game, draft[2]));
  assert.equal(selected.round.choice, draft[2]);
  assert.equal(selected.round.result, null);
  game = copy(confirmDraftChoice(selected));
  assert.equal(game.round.result, draft[2]);
  assert.equal(selectDraft(game, draft[0]), game);
  const confirmed = copy(confirmTurn(game, "draft-1", date));
  assert.equal(confirmed.currentId, "player-2");
  assert.deepEqual(confirmed.players[0].team.map((member) => member.pokemonId), [draft[2]]);
  assert.deepEqual(confirmed.history[0].challenge.draft, draft);
  assert.equal(confirmTurn(confirmed, "duplicate", date), confirmed);
  assert.deepEqual(undoTurn(confirmed).round, game.round);
  assert.deepEqual(discardTurn(selected).round, newRound("normal"));
  assert.throws(() => copy({ ...selected, round: { ...selected.round, draft: draft.map(() => draft[0]) } }));
});

test("Draft com poucos elegíveis mantém todos e aplica os filtros existentes", () => {
  let game = begin("draft", { draft: 5 });
  game = { ...game, filters: { ...game.filters, regional: false, legendary: false } };
  game = setup(game, "normal", 1, "ghost");
  const draft = sampleDraft(turnOptions(game).candidates, draftSize(game), first);
  assert.deepEqual(draft, ["gastly", "haunter", "gengar"]);
  assert.deepEqual(copy(recordWheelResult(game, game.round, draft)).round.draft, draft);
});

test("Monotype usa tipo fixo manual, aceita tipos secundários e pode sortear o tipo compartilhado", () => {
  let game = begin("monotype", { typeMethod: "manual", typeChoices: { "player-1": "flying", "player-2": "water" } });
  assert.equal(turnMode(game), "normal");
  game = resolveTurn({ ...game, round: { ...game.round, generation: 1 } });
  assert.equal(turnOptions(game).fixedType, "flying");
  assert.equal(game.round.type, "flying");
  assert.ok(turnOptions(game).candidates.some(({ id }) => id === "charizard"));
  assert.ok(turnOptions(game).candidates.every(({ types }) => types.includes("flying")));
  const confirmed = copy(put(game, "charizard"));
  assert.equal(turnOptions(confirmed).fixedType, "water");
  assert.equal(turnMode(confirmed), "starter");
  const shared = begin("monotype", { sameType: true });
  assert.equal(shared.challenge.types["player-1"], shared.challenge.types["player-2"]);
  assert.match(challengePreview(newGame(), "monotype", {
    ...challengeDefaults("monotype"), typeMethod: "manual", typeChoices: { "player-1": "dark" },
  }).error, /Escolha o tipo/);
});

test("Rainbow considera os dois tipos por equipe, aceita primário apenas e libera tipos ao remover ou desfazer", () => {
  let game = setup(begin("rainbow"), "normal", 1, "fire");
  game = put(game, "charizard", "fire");
  assert.deepEqual([...rainbowTypes(game.players[0], "all")], ["fire", "flying"]);
  assert.deepEqual([...rainbowTypes(game.players[0], "primary")], ["fire"]);
  assert.ok(turnOptions(setup(game, "normal", 1, "fire")).candidates.some(({ id }) => id === "charizard"));
  game = put(setup(game, "normal", 1, "water"), "squirtle", "water");
  assert.ok(!playableCombinations(game, "normal").some(({ type }) => type === "fire" || type === "flying"));
  assert.ok(!turnOptions(setup(game, "normal", 1, "bug")).candidates.some(({ id }) => id === "butterfree"));
  const restored = undoTurn(game);
  assert.equal(restored.round.result, "squirtle");
  assert.equal(restored.players[1].team.length, 0);
  const removed = updateChallengeTeams(game, game.players.map((player) => ({ ...player, team: [] })));
  assert.ok(playableCombinations(removed, "normal").some(({ type }) => type === "flying"));
  assert.match(challengePreview({ ...newGame(), teamSize: 19 }, "rainbow", challengeDefaults("rainbow")).error, /18 vagas/);
});

test("Regional fixa a geração de introdução, sorteia sem repetição e valida quantidade", () => {
  const base = newGame();
  base.filters.regional = true;
  let game = begin("regional", { generationMethod: "manual", generationChoices: { "player-1": 7, "player-2": 2 } }, base);
  assert.equal(game.round.generation, 7);
  game = setup(game, "normal", 7, "ice");
  assert.ok(turnOptions(game).candidates.some(({ id }) => id === "vulpix-alola"));
  assert.ok(turnOptions(game).candidates.every(({ generation }) => generation === 7));
  const unique = copy(begin("regional", { uniqueGenerations: true }));
  assert.equal(new Set(Object.values(unique.challenge.generations)).size, 2);
  assert.match(challengePreview({ ...base, filters: { ...base.filters, generations: [1] } }, "regional", {
    ...challengeDefaults("regional"), uniqueGenerations: true,
  }).error, /suficientes/);
});

test("Little Cup exclui espécies sem evolução, e Legendary respeita categorias e começa no Normal", () => {
  const little = begin("little");
  assert.equal(setup(little, "starter", 1, "water").round.result, "squirtle");
  const pool = turnOptions(setup(little, "normal", 1, "water")).candidates;
  assert.ok(pool.length && pool.every((p) => p.stage === 1 && !p.final));
  assert.ok(!pool.some(({ id }) => id === "lapras"));
  const legendary = begin("legendary", { category: "mythical" });
  assert.equal(turnMode(legendary), "normal");
  assert.deepEqual(turnOptions(setup(legendary, "normal", 1, "psychic")).candidates.map(({ id }) => id), ["mew"]);
  assert.equal(turnOptions(setup(legendary, "normal", 7, "rock")).candidates.length, 0);
  const base = newGame();
  base.filters.mythical = false;
  assert.match(challengePreview(base, "legendary", { ...challengeDefaults("legendary"), category: "mythical" }).error, /Nenhum Pokémon/);
});

test("Mirror salva a combinação e o histórico comum e sorteia individualmente sem repetir se configurado", () => {
  let game = begin("mirror", { mirrorUnique: true });
  assert.equal(turnMode(game), "normal");
  assert.ok(!playableCombinations(game, "normal").some(({ generation, type }) => generation === 2 && type === "ghost"));
  game = setup(game, "normal", 1, "water");
  assert.equal(canDiscardTurn(game), false);
  const shared = game.challenge.mirror;
  const firstTurn = copy(put(game, "squirtle", "1"));
  assert.equal(firstTurn.currentId, "player-2");
  assert.deepEqual(firstTurn.challenge.mirror.confirmed, ["player-1"]);
  assert.equal(firstTurn.round.type, "water");
  assert.ok(!turnOptions(firstTurn).candidates.some(({ id }) => id === "squirtle"));
  const secondTurn = copy(put(firstTurn, "wartortle", "2"));
  assert.equal(secondTurn.challenge.mirror, null);
  assert.deepEqual(secondTurn.history.map((entry) => entry.challenge.roundId), [shared.id, shared.id]);
  assert.equal(undoTurn(secondTurn).challenge.mirror.id, shared.id);
});

test("Mirror permite iniciais idênticos mas requer uma nova ação antes de confirmar outro jogador", () => {
  const game = setup(begin("mirror"), "starter", 1, "grass");
  assert.equal(game.round.result, "bulbasaur");
  const confirmed = copy(confirmTurn(game, "a", date));
  assert.equal(confirmed.round.result, null);
  assert.equal(confirmTurn(confirmed, "duplicado", date), confirmed);
  assert.equal(resolveTurn(confirmed).round.result, "bulbasaur");
  assert.equal(resolveTurn(confirmed).currentId, "player-2");
});

test("Rival alterna atores com dois jogadores e suporta ordem circular e destinatário manual com três", () => {
  let game = begin("rival");
  assert.equal(recipient(game).id, "player-2");
  game = copy(confirmTurn(setup(game, "starter", 1, "fire"), "a", date));
  assert.equal(game.currentId, "player-2");
  assert.equal(recipient(game).id, "player-1");
  assert.equal(game.history[0].challenge.actorId, "player-1");
  assert.equal(game.history[0].playerId, "player-2");
  const base = newGame();
  base.players.push({ id: "player-3", name: "Jogador 3", team: [] });
  game = begin("rival", { rival: "manual" }, base);
  assert.deepEqual(rivalTargets(game).map(({ id }) => id), ["player-2", "player-3"]);
  assert.equal(recipient(game), undefined);
  assert.equal(setChallengeTarget(game, "player-1"), game);
  game = copy(setChallengeTarget(game, "player-3"));
  assert.equal(recipient(game).id, "player-3");
  game = copy(confirmTurn(setup(game, "starter", 1, "fire"), "b", date));
  assert.equal(game.players[2].team[0].pokemonId, "charmander");
  assert.equal(game.currentId, "player-2");
  assert.equal(game.challenge.target, null);
});

test("Nuzlocke trava o resultado, persiste as restrições e desfaz sem permitir novo sorteio", () => {
  const game = copy(setup(begin("nuzlocke", { useRepeatFilters: false }), "starter", 1, "grass"));
  assert.equal(game.round.result, "bulbasaur");
  assert.equal(game.challenge.settings.useRepeatFilters, false);
  assert.equal(canDiscardTurn(game), false);
  assert.equal(discardTurn(game), game);
  const confirmed = copy(confirmTurn(game, "forced", date));
  const undone = copy(undoTurn(confirmed));
  assert.equal(undone.round.result, game.round.result);
  assert.equal(canDiscardTurn(undone), false);
  assert.equal(undone.history.length, 0);
});

test("Personalizado valida conflitos, permite composição e salva presets separados do jogo legado", () => {
  const base = newGame();
  const settings = challengeDefaults("custom");
  assert.match(challengePreview(base, "custom", { ...settings, draft: 3, forced: true }).error, /Draft/);
  assert.match(challengePreview(base, "custom", { ...settings, mirror: true, rival: "circle" }).error, /Mirror e Rival/);
  assert.match(challengePreview(base, "custom", { ...settings, monotype: true, rainbow: "all" }).error, /Monotype e Rainbow/);
  const combined = begin("custom", { ...settings, draft: 3, little: true, rainbow: "primary" });
  assert.ok(combined.challenge);
  assert.equal(draftSize(setup(combined, "normal", 1, "grass")), 3);
  let presets = savePreset([], { id: "a", name: " Meu Draft ", settings: combined.challenge.settings });
  assert.equal(presets[0].name, "Meu Draft");
  presets = savePreset(presets, { ...presets[0], name: "Draft editado" });
  presets = savePreset(presets, { ...presets[0], id: "b", name: "Draft duplicado" });
  assert.deepEqual(readPresets(JSON.stringify(presets.filter(({ id }) => id !== "a"))).map(({ name }) => name), ["Draft duplicado"]);
  assert.throws(() => readPresets('[{"id":"x","name":"inválido"}]'));
  assert.deepEqual(copy(base), base);
  const started = begin("classic", {}, combined);
  assert.equal(started.challenge, undefined);
  assert.deepEqual(started.filters, base.filters);
});
