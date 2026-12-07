import assert from "node:assert/strict";
import { test } from "node:test";
import { newGame, restoreGame, newRound } from "../src/pokemon/rules.ts";
import { defaultAppearance, readAppearance } from "../src/pokemon/appearance.ts";
import { avatarChoices, avatarFor } from "../src/pokemon/trainer-avatars.ts";
import { avatarSize, getAvatarArt } from "../src/pokemon/trainer-avatar-art.ts";
import { regionIds, regionalThemes, regionTheme } from "../src/pokemon/regions.ts";
import { editTrainer, readTrainers, trainerFor, reusableTrainers, trainerColors } from "../src/pokemon/trainers.ts";
import { addTrainerSnapshot, readTrainerHistory, snapshot, snapshotText, HISTORY_LIMIT } from "../src/pokemon/trainer-history.ts";
import { cardFilename, cardPages, cardSize } from "../src/pokemon/trainer-card.ts";

const date = "2026-12-07T13:00:00.000Z";
const profile = { id: "", name: "  Érica da Rota  ", avatar: "leaf", color: "pine", region: "kanto" };

test("perfil antigo usa avatar padrão e a edição preserva a rodada, o ID e os membros", () => {
  const game = restoreGame(JSON.stringify(newGame()));
  const player = game.players[0];
  assert.equal(trainerFor(game, player).avatar, "neutral");
  game.round = { ...newRound("starter"), generation: 1, type: "grass", result: "bulbasaur" };
  const next = editTrainer(game, player.id, profile, "trainer-1");
  assert.equal(next.round, game.round);
  assert.equal(next.history, game.history);
  assert.equal(next.players[0].id, player.id);
  assert.equal(next.players[0].team, player.team);
  assert.deepEqual(trainerFor(next, next.players[0]), { ...profile, id: "trainer-1", name: "Érica da Rota" });
  const restored = restoreGame(JSON.stringify(next));
  assert.equal(trainerFor(restored, restored.players[0]).avatar, "leaf");
});

test("perfis reutilizáveis são independentes da vaga e não podem ocupar duas vagas simultâneas", () => {
  const game = newGame();
  const next = editTrainer(game, "player-1", profile, "trainer-1");
  const saved = reusableTrainers(next, "player-1")[0];
  assert.deepEqual(reusableTrainers(next, "player-2"), []);
  assert.equal(editTrainer(next, "player-2", saved, "unused"), next);
  const unassigned = { ...next, players: game.players };
  const reused = editTrainer(unassigned, "player-2", saved, "unused");
  assert.equal(reused.players[1].trainerId, "trainer-1");
  assert.equal(reused.trainers.length, 1);
});

test("os avatares de itens têm desenhos distintos e cabem no mesmo quadro da interface e do Canvas", () => {
  assert.equal(avatarChoices.length, 11);
  assert.equal(new Set(avatarChoices.map(({ id }) => id)).size, avatarChoices.length);
  const drawings = avatarChoices.map(({ id }) => getAvatarArt(id));
  assert.equal(new Set(drawings.map(({ runs }) => JSON.stringify(runs))).size, drawings.length);
  for (const { runs } of drawings) {
    assert.ok(runs.length > 0);
    assert.ok(runs.every(({ x, y, width }) => x >= 0 && y >= 0 && x + width <= avatarSize && y < avatarSize));
  }
  assert.equal(getAvatarArt("constructor").id, "neutral");
});

test("os vinte avatares antigos preservam nome, jogo e ID com a arte padrão", () => {
  const names = [
    "Red", "Leaf", "Ethan", "Lyra", "Brendan", "May", "Lucas", "Dawn", "Hilbert", "Hilda",
    "Nate", "Rosa", "Calem", "Serena", "Elio", "Selene", "Victor", "Gloria", "Florian", "Juliana",
  ];
  for (const name of names) {
    const id = name.toLowerCase();
    const avatar = avatarFor(id);
    assert.equal(avatar.id, id);
    assert.equal(avatar.name, name);
    assert.ok(regionIds.includes(avatar.region) && avatar.game);
    assert.equal(getAvatarArt(id).id, "neutral");
  }
  assert.deepEqual(readTrainers([{ id: "bad", name: "N", avatar: "404", color: "invalid", region: "fake" }]),
    [{ id: "bad", name: "N", avatar: "neutral", color: "indigo", region: undefined }]);
});

function luminance(value) {
  const components = value.slice(1).match(/../g).map((part) => parseInt(part, 16) / 255)
    .map((channel) => channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4);
  return components[0] * 0.2126 + components[1] * 0.7152 + components[2] * 0.0722;
}

test("tema regional persiste de forma independente das rodas e mantém contraste AA", () => {
  assert.equal(regionIds.length, 9);
  for (const region of regionalThemes) {
    const { accent, ink, tint } = regionTheme(region);
    assert.ok(1.05 / (luminance(accent) + 0.05) >= 4.5, region);
    assert.ok((luminance(tint) + 0.05) / (luminance(ink) + 0.05) >= 4.5, region);
    const config = readAppearance(JSON.stringify({ region, wheels: { generation: "classic" } }));
    assert.equal(config.region ?? "volta", region);
    assert.deepEqual(config.wheels, { generation: "classic", type: "great", result: "ultra" });
  }
  assert.equal(readAppearance('{"region":"invalid"}').region, defaultAppearance().region);
  assert.ok(trainerColors.every(({ value }) => 1.05 / (luminance(value) + 0.05) >= 4.5));
});

test("snapshot usa a forma confirmada, calcula o BST do M5 e permanece independente da equipe", () => {
  const game = editTrainer(newGame(), "player-1", profile, "trainer-1");
  game.players[0].team.push({ drawId: "draw", pokemonId: "vulpix-alola" });
  game.round.result = "bulbasaur";
  const record = snapshot(game, "hoenn", "1", date);
  game.players[0].team.length = 0;
  assert.deepEqual(record.teams[0].pokemon, ["vulpix-alola"]);
  assert.equal(record.teams[0].bst.total, 299);
  assert.equal(record.teams[1].bst.average, null);
  assert.equal(record.complete, false);
  assert.match(snapshotText(record), /Vulpix.*Gelo/);
  const records = readTrainerHistory(JSON.stringify([record]));
  assert.throws(() => addTrainerSnapshot(records, { ...record, id: "2", date: "2026-12-08" }), /já está salva/);
});

test("histórico recusa duplicata e limite sem alterar registros preexistentes", () => {
  const record = snapshot(newGame(), "volta", "1", date);
  const stored = readTrainerHistory(JSON.stringify(addTrainerSnapshot([], record)));
  assert.throws(() => addTrainerSnapshot(stored, { ...record, id: "2" }), /já está salva/);
  const full = Array.from({ length: HISTORY_LIMIT }, (_, index) => ({ ...record, id: String(index), challenge: String(index) }));
  assert.throws(() => addTrainerSnapshot(full, record), /Limite de 50/);
  assert.equal(full.length, 50);
  assert.throws(() => readTrainerHistory('[{"id":"bad"}]'), /inválido/);
});

test("cartões dividem equipes grandes em seis vagas por página e grupos de até dois treinadores", () => {
  const game = editTrainer(newGame(), "player-1", profile, "trainer-1");
  game.teamSize = 7;
  game.players.push({ id: "player-3", name: "Terceiro", team: [] });
  game.players[0].team = Array.from({ length: 7 }, (_, index) => ({ drawId: String(index), pokemonId: "charizard" }));
  const record = snapshot(game, "hoenn", "1", date);
  const solo = cardPages(record, "player-1");
  assert.deepEqual(solo.map(({ sections }) => sections[0].slots), [6, 1]);
  assert.equal(solo[1].sections[0].start, 6);
  const joint = cardPages(record);
  assert.deepEqual(joint.map(({ sections }) => sections.length), [2, 2, 1, 1]);
  assert.deepEqual(cardSize(joint[0]), { width: 1200, height: 569 });
  assert.equal(cardFilename(record, "player-1", 1, 2), "volta-treinador-erica-da-rota-hoenn-pagina-2.png");
});
