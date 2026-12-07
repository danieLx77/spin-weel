import assert from "node:assert/strict";
import { test } from "node:test";
import { byPokemonId } from "../src/pokemon/catalog.ts";
import { newGame } from "../src/pokemon/rules.ts";
import { snapshot } from "../src/pokemon/trainer-history.ts";
import { cardPages, cardStyles, renderTrainerCard } from "../src/pokemon/trainer-card.ts";

test("Canvas mantém tema e páginas com 30 membros, nome longo e sprites lentos ou indisponíveis", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const original = { document: globalThis.document, Image: globalThis.Image };
  const forms = ["vulpix-alola", "bulbasaur", "charmander"];
  const imageByPath = new Map();
  let crossOriginSets = 0;
  const frames = [];
  globalThis.Image = class {
    set crossOrigin(value) { if (value === "anonymous") crossOriginSets++; }
    set src(path) {
      imageByPath.set(path, this);
      if (path.endsWith(byPokemonId.get("bulbasaur").sprite)) queueMicrotask(() => this.onerror?.());
      if (path.endsWith(byPokemonId.get("vulpix-alola").sprite)) {
        this.naturalWidth = this.naturalHeight = 96;
        queueMicrotask(() => this.onload?.());
      }
    }
  };
  globalThis.document = { createElement() {
    const frame = { text: [], fills: [], sprites: 0 };
    frames.push(frame);
    const ctx = {
      scale(x, y) { assert.deepEqual([x, y], [2, 2]); },
      measureText(value) { return { width: value.length * 13 }; },
      fillText(value, x, y, width) { frame.text.push(value); assert.ok(x + width <= frame.w / 2 && y <= frame.h / 2); },
      fillRect(x, y, w, h) { frame.fills.push(this.fillStyle); assert.ok(x + w <= frame.w / 2 && y + h <= frame.h / 2); },
      drawImage() { frame.sprites++; },
    };
    return {
      set width(value) { frame.w = value; },
      set height(value) { frame.h = value; },
      getContext: () => ctx,
      toBlob(callback, mime) { callback(new Blob([String(frame.w)], { type: mime })); },
    };
  } };
  t.after(() => { Object.assign(globalThis, original); });
  const state = newGame();
  state.teamSize = 30;
  state.players[0].name = "Treinadora com nome longo e acentuação em várias palavras";
  state.players[0].team = Array.from({ length: 30 }, (_, i) => ({ drawId: String(i), pokemonId: forms[i % forms.length] }));
  const mixed = snapshot(state, "hoenn", "card", "2026-12-07T11:22:33Z");
  const pages = cardPages(mixed);
  assert.equal(pages.length, 5);
  assert.deepEqual(pages.map((page) => page.sections[0].start), [0, 6, 12, 18, 24]);
  for (const style of Object.keys(cardStyles)) {
    const pending = renderTrainerCard(mixed, pages[4], style, 4, 5);
    await Promise.resolve();
    t.mock.timers.tick(1600);
    const png = await pending;
    const frame = frames.at(-1);
    assert.equal(png.type, "image/png");
    assert.deepEqual([frame.w, frame.h], [2400, 1138]);
    assert.equal(frame.sprites, 2);
    assert.equal(frame.text.filter((label) => label === "◇").length, 4);
    assert.ok(frame.text.some((label) => label.includes("5 de 5")));
    assert.ok(frame.text.some((label) => label.includes("BST total")));
    assert.ok(frame.text.some((label) => label.includes("Treinadora")));
  }
  assert.equal(frames.length, 3);
  assert.equal(imageByPath.size, 3);
  assert.equal(crossOriginSets, 9);
});
