import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { readFile } from "node:fs/promises";
import { chromium } from "playwright-core";
import { preview } from "vite";
import { openMenuSection, closeMenu } from "./pokemon-menu.mjs";

const key = "volta:pokemon:v1";
const prefs = "volta:pokemon:appearance:v1";
const base = process.env.BASE_PATH || "/";
let server, browser, url;
before(async () => {
  server = await preview({ base, preview: { host: "127.0.0.1", port: 0 } });
  url = `http://127.0.0.1:${server.httpServer.address().port}${base}#pokemon`;
  browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
});
after(async () => {
  await browser?.close();
  server?.httpServer.closeAllConnections();
  if (server) await new Promise((resolve) => server.httpServer.close(resolve));
});
const button = (page, name) => page.getByRole("button", { name, exact: true });
const saved = (page) => page.evaluate((key) => JSON.parse(localStorage.getItem(key)), key);
async function setup(t, { reducedMotion = "reduce", completed = true, enabled = true } = {}) {
  const videoName = process.env.M75_VIDEO && (t.name.startsWith("four observed") ? "velocidades" :
    t.name.startsWith("Great Ball commits") ? "pos-equipe" : undefined);
  const context = await browser.newContext({
    viewport: { width: 1440, height: 900 }, reducedMotion,
    ...(videoName && { recordVideo: { dir: process.env.M75_VIDEO, size: { width: 1152, height: 720 } } }),
  });
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  t.after(async () => {
    const video = page.video();
    await context.close();
    if (videoName && video) await video.saveAs(`${process.env.M75_VIDEO}/${videoName}.webm`);
    assert.deepEqual(errors, []);
  });
  page.setDefaultTimeout(12000);
  await page.goto(url);
  await button(page, "Menu Pokémon").waitFor();
  await page.evaluate(({ key, prefs, completed, enabled }) => {
    const members = [
      { drawId: "original-1", pokemonId: "bulbasaur", drawnType: "grass" },
      { drawId: "original-2", pokemonId: "charmander", drawnType: "fire" },
    ];
    const players = members.map((member, i) => ({ id: `p${i}`, name: `Treinador ${i + 1}`, team: completed ? [member] : [] }));
    const items = ["great", "master", "repel", "flute", "map", "cable"];
    const allowances = Object.fromEntries(items.map((item) => [item, { enabled: true, quantity: item === "great" ? 2 : 1 }]));
    localStorage.setItem(key, JSON.stringify({
      version: 1, currentId: "p0", teamSize: 1, players, history: [],
      round: { mode: "normal", generation: null, type: null, result: null },
      powers: { config: { enabled, allowances }, uses: [] },
      filters: { generations: [1], types: ["fire", "grass", "water"], legendary: false, mythical: false,
        ultraBeast: false, paradox: false, regional: false, alternative: false, uniqueTeam: true,
        uniqueAcrossTeams: false, uniqueLine: false, uniqueDrawnType: true, stage: "all" },
    }));
    localStorage.setItem(prefs, '{"capture":"off"}');
  }, { key, prefs, completed, enabled });
  await page.reload();
  return page;
}

test("blocks formation items and transitions after genuine captures", async (t) => {
  const page = await setup(t, { completed: false });
  await openMenuSection(page, "Itens e poderes especiais");
  const inventory = page.locator(".pk-inventory").first();
  await inventory.locator("summary").click();
  assert.ok(await inventory.getByText("Disponível após a formação de todas as equipes.").count());
  await closeMenu(page);
  for (let player = 0; player < 2; player++) {
    await button(page, "Sortear automaticamente").click();
    await button(page, "Adicionar à equipe").click();
  }
  await button(page, "Finalizar sem usar itens").click();
  assert.equal((await saved(page)).postTeam.phase, "completed");
});

for (const [name, id] of [["Great Ball", "great"], ["Master Ball", "master"], ["Repel", "repel"], ["Poké Flute", "flute"], ["Town Map", "map"], ["Link Cable", "cable"]]) {
  test(`${name} commits one operation and restores after reload`, async (t) => {
    const page = await setup(t);
    await button(page, "Iniciar fase de itens").click();
    await button(page, `Usar ${name}`).first().click();
    const operation = page.locator(".pk-post-operation");
    await operation.getByLabel("Pokémon da equipe").selectOption("original-1");
    if (id === "cable") {
      await operation.getByLabel("Treinador destinatário").selectOption("p1");
      await operation.getByLabel("Pokémon de Treinador 2").selectOption("original-2");
      await button(page, "Propor troca").click();
      await page.reload();
      await button(page, "Aceitar troca").click();
      assert.equal((await saved(page)).players[0].team[0].drawId, "original-2");
    } else if (id === "master") {
      await operation.getByLabel("Buscar substituto").fill("Squirtle");
      await operation.getByLabel("Substituto", { exact: true }).selectOption("squirtle");
      await button(page, "Confirmar substituição").click();
    } else {
      if (id === "flute") await operation.getByLabel("Tipo", { exact: true }).selectOption("water");
      if (id === "map") await operation.getByLabel("Geração", { exact: true }).selectOption("1");
      await button(page, "Confirmar sorteio").click();
      await page.waitForFunction((key) => JSON.parse(localStorage.getItem(key)).postTeam.uses.length === 1, key);
      await page.reload();
      if (id === "great") await button(page, "Manter original").click();
    }
    await button(page, "Finalizar dinâmica").click();
    const final = await saved(page);
    assert.equal(final.postTeam.phase, "completed");
    assert.equal(final.postTeam.uses[0].item, id);
    assert.equal(final.postTeam.uses.length, 1);
    assert.equal(final.players[0].team[0].pokemonId === "bulbasaur", id === "great");
  });
}

test("four observed wheel durations, saved preferences and reduced motion", { timeout: 60000 }, async (t) => {
  const page = await setup(t, { completed: false, reducedMotion: "no-preference" });
  const expected = { fast: 1500, normal: 3000, immersive: 5000, slow: 8000 };
  const observed = {};
  for (const [speed, duration] of Object.entries(expected)) {
    await openMenuSection(page, "Aparência e experiência");
    await page.getByLabel("Velocidade das roletas").selectOption(speed);
    await closeMenu(page);
    await page.reload();
    const wheel = page.locator('.pk-wheel-card[data-step="generation"]');
    await wheel.evaluate((element) => {
      const frame = element.querySelector(".wheel-frame");
      window.measuredSpin = new Promise((resolve) => {
        let start;
        const observation = new MutationObserver(() => {
          if (frame.classList.contains("is-spinning")) start ??= performance.now();
          else if (start !== undefined) {
            observation.disconnect();
            resolve(Math.round(performance.now() - start));
          }
        });
        observation.observe(frame, { attributes: true, attributeFilter: ["class"] });
      });
    });
    await button(wheel, "Girar geração").click();
    await wheel.getByText("Definido", { exact: true }).waitFor({ timeout: duration + 4000 });
    observed[speed] = await page.evaluate(() => window.measuredSpin);
    assert.ok(observed[speed] > duration - 500 && observed[speed] < duration + 1500);
    await button(page, "Descartar rodada").click();
  }
  t.diagnostic(JSON.stringify(observed));
  await page.emulateMedia({ reducedMotion: "reduce" });
  const wheel = page.locator('.pk-wheel-card[data-step="generation"]');
  await button(wheel, "Girar geração").click();
  await wheel.getByText("Definido", { exact: true }).waitFor({ timeout: 1500 });
});

test("pending trade can be declined and item controls fit eight viewport widths", { timeout: 45000 }, async (t) => {
  const page = await setup(t);
  await button(page, "Iniciar fase de itens").click();
  await button(page, "Usar Link Cable").first().click();
  const operation = page.locator(".pk-post-operation");
  await operation.getByLabel("Pokémon da equipe").selectOption("original-1");
  await operation.getByLabel("Treinador destinatário").selectOption("p1");
  await operation.getByLabel("Pokémon de Treinador 2").selectOption("original-2");
  await button(page, "Propor troca").click();
  const screenshots = process.env.M75_EVIDENCE;
  for (const width of [320, 375, 430, 768, 1024, 1366, 1440, 1920]) {
    await page.setViewportSize({ width, height: 900 });
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `overflow at ${width}px`);
    if (screenshots) await page.locator(".pk-post-team").screenshot({ path: `${screenshots}/trade-${width}.png` });
  }
  await button(page, "Recusar troca").click();
  assert.equal((await saved(page)).postTeam.uses.length, 0);
});

test("Great Ball can choose the result offline after a committed draw", { timeout: 30000 }, async (t) => {
  const page = await setup(t);
  await page.waitForFunction(async () => {
    if (!navigator.serviceWorker.controller) return false;
    const names = await caches.keys();
    for (const name of names) {
      if ((await (await caches.open(name)).keys()).some((item) => item.url.includes("PokemonMode-"))) return true;
    }
    return false;
  });
  await page.context().setOffline(true);
  await page.reload();
  await button(page, "Iniciar fase de itens").click();
  await button(page, "Usar Great Ball").first().click();
  await page.getByLabel("Pokémon da equipe", { exact: true }).selectOption("original-1");
  await button(page, "Confirmar sorteio").click();
  await button(page, "Escolher alternativa").waitFor();
  await page.reload();
  await button(page, "Escolher alternativa").click();
  assert.notEqual((await saved(page)).players[0].team[0].pokemonId, "bulbasaur");
});

test("a saved legacy item can finish with its original effect", async (t) => {
  const page = await setup(t, { completed: false });
  await page.evaluate((key) => {
    const state = JSON.parse(localStorage.getItem(key));
    state.powers.operation = { id: "legacy", item: "map", owner: "p0", actor: "p0", authorized: true, selection: "1" };
    localStorage.setItem(key, JSON.stringify(state));
  }, key);
  await page.reload();
  const dialog = page.getByRole("dialog", { name: "Town Map" });
  await button(dialog, "Confirmar uso").click();
  const after = await saved(page);
  assert.equal(after.round.generation, 1);
  assert.equal(after.powers.uses[0].id, "legacy");
});

test("write failure preserves the pending operation and inventory", async (t) => {
  const page = await setup(t);
  await button(page, "Iniciar fase de itens").click();
  await button(page, "Usar Repel").first().click();
  await page.getByLabel("Pokémon da equipe", { exact: true }).selectOption("original-1");
  const before = await saved(page);
  await page.evaluate((key) => {
    const write = Storage.prototype.setItem;
    Storage.prototype.setItem = function (name, value) {
      if (name === key) throw new DOMException("Sem espaço", "QuotaExceededError");
      write.call(this, name, value);
    };
    window.restoreStorage = () => { Storage.prototype.setItem = write; };
  }, key);
  await button(page, "Confirmar sorteio").click();
  await page.getByRole("alert").getByText(/não conseguiu salvar/).waitFor();
  assert.deepEqual(await saved(page), before);
  await page.evaluate(() => window.restoreStorage());
  await button(page, "Confirmar sorteio").click();
  await page.waitForFunction((key) => JSON.parse(localStorage.getItem(key)).postTeam.uses.length === 1, key);
});

test("normal automatic flow uses each configured speed and changes only future spins", { timeout: 35000 }, async (t) => {
  const speeds = ["fast", "normal", "immersive", "slow", "slow-switch"];
  const pages = await Promise.all(speeds.map(() => setup(t, { completed: false, reducedMotion: "no-preference" })));
  await Promise.all(pages.map(async (page, index) => {
    const speed = speeds[index];
    const changing = speed === "slow-switch";
    await openMenuSection(page, "Aparência e experiência");
    await page.getByLabel("Velocidade das roletas").selectOption(changing ? "slow" : speed);
    await closeMenu(page);
    await page.evaluate(() => {
      const samples = [];
      window.automaticSpins = samples;
      for (const frame of document.querySelectorAll(".pk-draw .wheel-frame")) {
        let start;
        new MutationObserver(() => {
          if (frame.classList.contains("is-spinning")) start ??= performance.now();
          else if (start !== undefined) {
            samples.push(Math.round(performance.now() - start));
            start = undefined;
          }
        }).observe(frame, { attributes: true, attributeFilter: ["class"] });
      }
    });
    await button(page, "Sortear automaticamente").click();
    if (changing) {
      await openMenuSection(page, "Aparência e experiência");
      await page.getByLabel("Velocidade das roletas").selectOption("fast");
      await closeMenu(page);
    }
    await button(page, "Adicionar à equipe").waitFor({ timeout: 28000 });
    const durations = { fast: 1500, normal: 3000, immersive: 5000, slow: 8000 };
    const expected = changing ? [8000, 1500, 1500] : Array(3).fill(durations[speed]);
    const actual = await page.evaluate(() => window.automaticSpins);
    t.diagnostic(`${speed}: ${JSON.stringify(actual)}`);
    assert.equal(actual.length, 3);
    for (const [step, duration] of expected.entries()) {
      assert.ok(Math.abs(actual[step] - duration) < 450, `${speed} stage ${step}: ${actual[step]}ms`);
    }
  }));
});

test("final history and PNG export include a replacement and retain the original roster", async (t) => {
  const page = await setup(t);
  await button(page, "Iniciar fase de itens").click();
  await button(page, "Usar Master Ball").first().click();
  await page.getByLabel("Pokémon da equipe", { exact: true }).selectOption("original-1");
  await page.getByLabel("Buscar substituto").fill("Squirtle");
  await page.getByLabel("Substituto", { exact: true }).selectOption("squirtle");
  await button(page, "Ver Squirtle na Pokédex").click();
  await page.getByRole("heading", { name: "Squirtle", exact: true }).waitFor();
  await page.keyboard.press("Escape");
  await button(page, "Confirmar substituição").click();
  await button(page, "Finalizar dinâmica").click();
  await openMenuSection(page, "Treinadores e equipes");
  await button(page, "Salvar dinâmica").click();
  await button(page, "Confirmar salvamento").click();
  await page.getByText("Dinâmica salva em Equipes anteriores.", { exact: true }).waitFor();
  const history = await page.evaluate(() => JSON.parse(localStorage.getItem("volta:pokemon:trainer-history:v1")));
  const [record] = Array.isArray(history) ? history : history.records;
  assert.deepEqual(record.postTeam.original.p0, ["bulbasaur"]);
  assert.deepEqual(record.teams[0].pokemon, ["squirtle"]);
  await page.keyboard.press("Escape");
  await openMenuSection(page, "Pokédex, análises e histórico");
  await button(page, "Equipes anteriores").click();
  const dialog = page.getByRole("dialog", { name: "Equipes anteriores" });
  await button(dialog, "Cartão conjunto").click();
  const download = page.waitForEvent("download");
  await dialog.getByRole("link", { name: "Baixar PNG" }).click();
  const image = await readFile(await (await download).path());
  assert.equal(image.subarray(0, 8).toString("hex"), "89504e470d0a1a0a");
  assert.equal(image.readUInt32BE(16), 2400);
});
