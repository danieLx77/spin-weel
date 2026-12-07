import assert from "node:assert/strict";
import { test } from "node:test";
import {
  APPEARANCE_KEY, defaultAppearance, readAppearance, themes, wheelColors, wheelSteps,
} from "../src/pokemon/appearance.ts";
import { pokemonAudio } from "../src/pokemon/audio.ts";
import { createCapture } from "../src/pokemon/capture.ts";
import { newGame, resolveRound, restoreGame, confirmResult, STORAGE_KEY } from "../src/pokemon/rules.ts";
import { allTypes, types } from "../src/pokemon/catalog.ts";

test("aparência aplica padrões, migra preferências parciais e salva cada roleta independentemente", () => {
  const defaults = defaultAppearance();
  assert.deepEqual(defaults.wheels, { generation: "poke", type: "great", result: "ultra" });
  for (const key of wheelSteps) {
    const storage = new Map([[STORAGE_KEY, JSON.stringify(newGame())]]);
    const changed = { ...defaults, wheels: { ...defaults.wheels, [key]: "classic" }, capture: "quick", volume: 0.2, sound: false };
    storage.set(APPEARANCE_KEY, JSON.stringify(changed));
    assert.deepEqual(readAppearance(storage.get(APPEARANCE_KEY)), changed);
    storage.set(APPEARANCE_KEY, JSON.stringify(defaultAppearance()));
    assert.deepEqual(readAppearance(storage.get(APPEARANCE_KEY)), defaults);
    assert.deepEqual(restoreGame(storage.get(STORAGE_KEY)), newGame());
  }
  assert.deepEqual(readAppearance(null), defaults);
  assert.deepEqual(readAppearance("{"), defaults);
  assert.deepEqual(readAppearance(JSON.stringify({ wheels: { type: "ultra", result: "invalid" }, volume: 9 })), {
    ...defaults, wheels: { ...defaults.wheels, type: "ultra" }, volume: 1,
  });
});

test("temas mantêm setores adjacentes distintos, incluindo a Super Ball escura e a paleta tradicional", () => {
  const base = allTypes.map((id) => types[id].color);
  assert.deepEqual(wheelColors("classic", base), base);
  assert.equal(themes.great.rim, "#10294F");
  assert.equal(wheelColors("great", base)[0], "#16366B");
  for (const theme of ["poke", "great", "ultra"]) {
    for (const length of [2, 8, 9, 17, 28, 40]) {
      const colors = wheelColors(theme, Array(length).fill("#ffffff"));
      assert.equal(colors.length, length);
      assert.ok(colors.every((color, index) => color !== colors[(index + 1) % length]));
    }
  }
});

function captureFixture(t, restored = false) {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const phases = [];
  const cues = [];
  let stopped = 0;
  const capture = createCapture({
    change: (phase) => phases.push(phase),
    cue: (cue) => cues.push(cue),
    stopSound: () => stopped++,
    restored,
  });
  return { capture, phases, cues, stopped: () => stopped, tick: (ms) => t.mock.timers.tick(ms) };
}

test("captura completa aguarda um resultado e toca exatamente três balanços antes de revelar", (t) => {
  const { capture, phases, cues, tick } = captureFixture(t);
  capture.start(null, "full", false);
  assert.deepEqual(phases, []);
  capture.start("squirtle", "full", false);
  capture.start("charmander", "full", false);
  tick(3399);
  assert.deepEqual(phases, ["capturing"]);
  assert.deepEqual(cues, ["drop", "shake", "shake", "shake", "caught"]);
  tick(1);
  capture.skip();
  assert.deepEqual(phases, ["capturing", "revealed"]);
  assert.equal(cues.at(-1), "reveal");
});

test("captura rápida dura 1,45 s e desativada ou movimento reduzido revelam imediatamente", (t) => {
  const { capture, phases, cues, tick } = captureFixture(t);
  capture.start("pikachu", "quick", false);
  tick(1449);
  assert.deepEqual(phases, ["capturing"]);
  tick(1);
  capture.reset();
  capture.start("pikachu", "off", false);
  capture.reset();
  capture.start("pikachu", "full", true);
  assert.deepEqual(phases, ["capturing", "revealed", "idle", "revealed", "idle", "revealed"]);
  assert.deepEqual(cues, ["drop", "shake", "shake", "shake", "caught", "reveal", "reveal", "reveal"]);
});

test("pular e reiniciar cancelam temporizadores e som, sem disparar uma revelação antiga", (t) => {
  const { capture, phases, cues, tick, stopped } = captureFixture(t);
  capture.start("squirtle", "full", false);
  tick(550);
  capture.skip();
  tick(4000);
  assert.deepEqual(cues, ["drop", "reveal"]);
  assert.equal(stopped(), 1);
  capture.reset();
  capture.start("bulbasaur", "quick", false);
  capture.reset();
  tick(4000);
  assert.deepEqual(phases, ["capturing", "revealed", "idle", "capturing", "idle"]);
  assert.deepEqual(cues, ["drop", "reveal"]);
});

test("recuperar um inicial já sorteado permite confirmar uma única vez e passa a vez", (t) => {
  const original = resolveRound({
    ...newGame(), round: { mode: "starter", generation: 1, type: "water", result: null },
  });
  const saved = JSON.stringify(original);
  const { capture, cues, phases, tick } = captureFixture(t, true);
  const restored = restoreGame(saved);
  capture.start(restored.round.result, "full", false);
  capture.skip();
  tick(4000);
  assert.deepEqual(cues, []);
  assert.deepEqual(phases, []);
  assert.equal(restored.round.result, "squirtle");
  assert.equal(restored.currentId, original.currentId);
  const confirmed = confirmResult(restored, "draw", "2026-12-06T21:00:00Z");
  assert.equal(confirmed.players[0].team[0].pokemonId, "squirtle");
  assert.equal(confirmed.currentId, "player-2");
  assert.equal(confirmResult(confirmed, "duplicate", "2026-12-06T21:00:01Z"), confirmed);
  assert.deepEqual(restoreGame(JSON.stringify(confirmed)).history, confirmed.history);
});

test("áudio depende de interação, respeita mute e volume, deduplica e cancela a voz ativa", () => {
  let prefs = { sound: true, volume: 0.25 };
  let time = 0, prepared = 0, stopped = 0;
  const volumes = [];
  const audio = pokemonAudio({
    settings: () => prefs,
    prepare: () => prepared++,
    emit: (_, volume) => {
      volumes.push(volume);
      return () => stopped++;
    },
    now: () => time,
  });
  audio.play("tick");
  assert.deepEqual(volumes, []);
  audio.unlock();
  assert.equal(prepared, 1);
  audio.play("tick");
  time += 20;
  audio.play("tick");
  assert.deepEqual(volumes, [0.25]);
  audio.stop();
  assert.equal(stopped, 1);
  prefs = { sound: false, volume: 1 };
  audio.unlock();
  audio.play("reveal");
  assert.equal(prepared, 1);
  prefs = { sound: true, volume: 0 };
  audio.play("reveal");
  assert.deepEqual(volumes, [0.25]);
  prefs.volume = 0.8;
  audio.play("confirm");
  assert.deepEqual(volumes, [0.25, 0.8]);
});

test("falhas ao preparar ou reproduzir som não interrompem o sorteio", () => {
  let attempt = 0;
  const audio = pokemonAudio({
    settings: () => ({ sound: true, volume: 1 }),
    prepare: () => { if (++attempt === 1) throw new Error("Bloqueado"); },
    emit: () => { throw new Error("Sem dispositivo"); },
  });
  assert.doesNotThrow(() => {
    audio.unlock();
    audio.play("start");
    audio.unlock();
    audio.play("start");
    audio.stop();
  });
});
