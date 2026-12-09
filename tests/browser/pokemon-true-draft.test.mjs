import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { chromium } from "playwright-core";
import { preview } from "vite";
import { openMenuSection } from "./pokemon-menu.mjs";

const base = process.env.BASE_PATH || "/";
const key = "volta:pokemon:v1";
const button = (page, name) => page.getByRole("button", { name, exact: true });
const saved = page => page.evaluate(key => JSON.parse(localStorage.getItem(key)), key);
const choice = page => page.locator(".pk-draft");
let browser, server, url;
before(async () => {
  server = await preview({ base, preview: { host: "127.0.0.1", port: 0 } });
  url = `http://127.0.0.1:${server.httpServer.address().port}${base}#pokemon`;
  browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined });
});
after(async () => {
  await browser?.close();
  server?.httpServer.closeAllConnections();
  if (server) await new Promise(resolve => server.httpServer.close(resolve));
});

async function open(t, options = {}) {
  const page = await browser.newPage({ reducedMotion: "reduce", viewport: { width: 1440, height: 900 }, ...options });
  const errors = [];
  page.on("pageerror", error => errors.push(error.message));
  t.after(async () => {
    await page.close();
    assert.deepEqual(errors, []);
  });
  page.setDefaultTimeout(15000);
  await page.goto(url);
  await openMenuSection(page, "Modos de desafio");
  await page.locator(".pk-challenge-config").getByRole("radio", { name: "Draft", exact: true }).press("Space");
  await button(page, "Iniciar Draft").click();
  await button(page, "Normal").click();
  return page;
}

async function seed(page, generations, types) {
  await page.evaluate(({ key, generations, types }) => {
    const game = JSON.parse(localStorage.getItem(key));
    game.filters = { ...game.filters, generations, types };
    localStorage.setItem(key, JSON.stringify(game));
  }, { key, generations, types });
  await page.reload();
}

async function watchDraws(page, values = []) {
  await page.evaluate(({ key, values }) => {
    window.draftCommits = [];
    const original = Storage.prototype.setItem;
    Storage.prototype.setItem = function (name, value) {
      original.call(this, name, value);
      if (name === key) window.draftCommits.push(JSON.parse(value).round);
    };
    crypto.getRandomValues = array => { array.fill(values.shift() ?? 0); return array; };
  }, { key, values });
}

test("um clique registra nove giros reais, três gerações e um único Pokémon após a dupla confirmação", async t => {
  const page = await open(t, { reducedMotion: process.env.SPIN_DRAFT_VIDEO ? "no-preference" : "reduce",
    ...(process.env.SPIN_DRAFT_VIDEO ? { recordVideo: { dir: process.env.SPIN_DRAFT_VIDEO } } : {}) });
  await seed(page, [1, 2, 3], ["water"]);
  await watchDraws(page, [0, 0, 0, 1, 0, 0, 2, 0, 0]);
  const auto = button(page, "Sortear automaticamente");
  await auto.evaluate(element => { element.click(); element.click(); });
  await choice(page).waitFor();
  const commits = await page.evaluate(() => window.draftCommits);
  assert.equal(commits.length, 9);
  const draw = (await saved(page)).round.draftProgress;
  assert.deepEqual(draw.candidates.map(({ generation, type }) => [generation, type]),
    [[1, "water"], [2, "water"], [3, "water"]]);
  assert.deepEqual(commits.map(({ draftProgress }) => draftProgress.candidates.length), [0,0,1,1,1,2,2,2,3]);
  assert.equal((await saved(page)).currentId, "player-1");
  for (const width of [320, 375, 430, 768, 1024, 1366, 1440, 1920]) {
    await page.setViewportSize({ width, height: 900 });
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), `Overflow em ${width}px`);
  }
  await page.setViewportSize({ width: 1440, height: 900 });
  await choice(page).getByRole("button", { name: /^Escolher/ }).first().press("Enter");
  await button(page, "Confirmar escolha").press("Enter");
  const add = button(page, "Adicionar à equipe");
  await add.waitFor();
  await add.evaluate(element => { element.click(); element.click(); });
  assert.equal((await saved(page)).history.length, 1);
  assert.equal((await saved(page)).currentId, "player-2");
  const video = page.video();
  if (video) {
    await page.context().close();
    await video.saveAs(`${process.env.SPIN_DRAFT_VIDEO}/m74-draft-automatico.webm`);
  }
});

test("fluxo manual recupera Pokémon comprometido em movimento e continua automaticamente", async t => {
  const page = await open(t, { reducedMotion: "no-preference", viewport: { width: 375, height: 850 } });
  await seed(page, [1], ["ghost"]);
  await watchDraws(page);
  for (const name of ["geração", "tipo", "pokémon"]) {
    await button(page, "Girar " + name).click();
    await page.waitForFunction(() => document.querySelector(".wheel-frame.is-spinning"));
    const committed = (await saved(page)).round;
    await page.reload();
    assert.deepEqual((await saved(page)).round, committed);
  }
  const first = (await saved(page)).round.draftProgress.candidates[0];
  await button(page, "Sortear automaticamente").click();
  await page.waitForFunction(key => JSON.parse(localStorage.getItem(key)).round.draftProgress.candidates.length === 2, key);
  await page.reload();
  await choice(page).waitFor({ timeout: 30000 });
  const final = (await saved(page)).round.draftProgress;
  assert.deepEqual(final.candidates[0], first);
  assert.equal(new Set(final.candidates.map(({ id }) => id)).size, 3);
});

test("pool vazio bloqueia e pool com uma ou duas espécies exige escolha", async t => {
  for (const [owner, expected] of [["zero", 0], ["one", 1], ["two", 2]]) {
    const page = await open(t);
    await seed(page, [owner === "one" ? 2 : 1], [owner === "zero" ? "dark" : "ghost"]);
    if (owner === "two") {
      await page.evaluate(key => {
        const game = JSON.parse(localStorage.getItem(key));
        game.players[0].team = [{ drawId: "synthetic-1", pokemonId: "gastly" }];
        localStorage.setItem(key, JSON.stringify(game));
      }, key);
      await page.reload();
    }
    const auto = button(page, "Sortear automaticamente");
    if (expected === 0) {
      assert.ok(await auto.isDisabled());
      await page.getByText(/Nenhum Pokémon elegível para esta rodada/).waitFor();
    } else {
      await auto.click();
      assert.match(await choice(page).innerText(), new RegExp(`${expected} de 3 candidatos`));
      assert.ok(await button(page, "Confirmar escolha").isDisabled());
      assert.equal((await saved(page)).round.result, null);
    }
    await page.close();
  }
});
