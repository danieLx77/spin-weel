import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { mkdir } from "node:fs/promises";
import { join } from "node:path";
import { chromium } from "playwright-core";
import { preview } from "vite";
import { recordBrowserEvidence } from "./evidence.mjs";

const storageKey = "volta:pokemon:v1";
const base = process.env.BASE_PATH || "/";
const screenshotDir = process.env.SPIN_SCREENSHOTS;
let browser;
let server;
let url;

before(async () => {
  server = await preview({ base, preview: { host: "127.0.0.1", port: 0 } });
  url = `http://127.0.0.1:${server.httpServer.address().port}${base}#pokemon`;
  browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined });
  if (screenshotDir) await mkdir(screenshotDir, { recursive: true });
});

after(async () => {
  await browser?.close();
  if (server) await new Promise((resolve) => server.httpServer.close(resolve));
});

const dialog = (page) => page.getByRole("dialog", { name: "Pokédex" });
const search = (page) => dialog(page).getByRole("searchbox", { name: "Buscar Pokémon" });
const select = (page, name) => dialog(page).getByRole("combobox", { name, exact: true });
const card = (page, id) => dialog(page).locator(`[data-dex-card="${id}"]`);
const result = (page) => page.getByRole("button", { name: "Ver na Pokédex", exact: true });
const entry = (page) => page.locator(".pk-header").getByRole("button", { name: "Pokédex", exact: true });
const snapshot = (page) => page.evaluate((key) => localStorage.getItem(key), storageKey);
const record = async (page) => JSON.parse(await snapshot(page));
const heading = (page, name) => dialog(page).getByRole("heading", { name, exact: true });
const photo = (element, name) => screenshotDir && element.screenshot({ path: join(screenshotDir, name), animations: "disabled" });

async function preparePhoto(element) {
  if (!screenshotDir) return;
  await element.locator("img").evaluateAll((images) =>
    Promise.race([Promise.allSettled(images.map((image) => image.decode())), new Promise((resolve) => setTimeout(resolve, 2500))]));
}

async function open(page) {
  await page.goto(url);
  await page.getByRole("heading", { name: "Modo Pokémon", exact: true }).waitFor();
}

async function externalDraw(page, generation, type) {
  const manual = page.locator(".pk-manual");
  if (await manual.getAttribute("open") === null) await manual.locator("summary").click();
  const selects = manual.locator("select");
  await selects.nth(0).selectOption(String(generation));
  await selects.nth(1).selectOption(type);
}

test("catálogo paginado, busca, filtros, BST, detalhes e evoluções com retorno de foco", async (t) => {
  const page = await browser.newPage({ viewport: { width: 1280, height: 980 } });
  await recordBrowserEvidence(t, page);
  t.after(() => page.close());
  const failures = [];
  page.on("pageerror", (error) => failures.push(error.message));
  let requests = 0;
  page.on("request", (request) => { if (/\/dex-details-.*\.json$/.test(request.url())) requests++; });
  await open(page);
  assert.equal(requests, 0);
  await entry(page).focus();
  await page.keyboard.press("Enter");
  await card(page, "bulbasaur").waitFor();
  assert.equal(await dialog(page).locator(".dex-card").count(), 24);
  assert.equal(requests, 0);
  await preparePhoto(dialog(page).locator(".dex-grid"));
  await photo(dialog(page), "pokedex-catalogo.png");
  await dialog(page).getByRole("button", { name: "Próxima", exact: true }).click();
  assert.match(await dialog(page).locator(".dex-pagination").textContent(), /Página 2 de/);
  await search(page).fill("#0025");
  assert.ok((await dialog(page).locator(".dex-card").allTextContents()).every((text) => text.includes("#0025")));
  await search(page).fill("");
  await select(page, "Geração").selectOption("7");
  await select(page, "Tipo").selectOption("ice");
  await select(page, "Forma").selectOption("regional");
  await card(page, "vulpix-alola").waitFor();
  assert.equal(await card(page, "vulpix").count(), 0);
  await select(page, "Ordenação").selectOption("bst-desc");
  const bsts = (await dialog(page).locator(".dex-card").allTextContents()).map((text) => Number(/BST (\d+)/.exec(text)[1]));
  assert.deepEqual(bsts, [...bsts].sort((a, b) => b - a));
  await card(page, "vulpix-alola").click();
  await heading(page, "Linha evolutiva").waitFor();
  assert.equal(requests, 1);
  assert.ok(await dialog(page).getByText("Snow Cloak", { exact: true }).isVisible());
  assert.ok(await dialog(page).getByText("Ice Stone", { exact: true }).isVisible());
  await select(page, "Forma").selectOption("vulpix");
  await heading(page, "Vulpix").waitFor();
  assert.ok(await dialog(page).getByText("Flash Fire", { exact: true }).isVisible());
  await dialog(page).getByRole("button", { name: "Voltar à lista", exact: true }).click();
  assert.equal(await card(page, "vulpix-alola").evaluate((element) => element === document.activeElement), true);
  await dialog(page).getByRole("button", { name: "Limpar filtros", exact: true }).click();
  await search(page).fill("ÉeVeE");
  await card(page, "eevee").click();
  await heading(page, "Linha evolutiva").waitFor();
  assert.equal(await dialog(page).locator(".dex-evolution-path").count(), 8);
  assert.ok(await heading(page, "Atributos base").isVisible());
  await preparePhoto(dialog(page).locator(".dex-hero"));
  await photo(dialog(page), "pokedex-ficha.png");
  if (screenshotDir) {
    await page.setViewportSize({ width: 1280, height: 1250 });
    await dialog(page).locator(".dex-evolutions").evaluate((element) => {
      const modal = element.closest("dialog");
      modal.scrollTop += element.getBoundingClientRect().top - modal.getBoundingClientRect().top - 112;
    });
    await preparePhoto(dialog(page).locator(".dex-evolutions"));
    await photo(dialog(page), "pokedex-evolucao.png");
  }
  await dialog(page).getByRole("button", { name: /Jolteon/ }).first().click();
  await heading(page, "Jolteon").waitFor();
  await dialog(page).getByRole("button", { name: "Voltar à lista", exact: true }).click();
  await search(page).fill("Charizard");
  await card(page, "charizard").click();
  await heading(page, "Efetividade defensiva").waitFor();
  assert.match(await dialog(page).locator(".dex-effectiveness").textContent(), /Fraqueza ×4Pedra/);
  await dialog(page).getByRole("button", { name: "Voltar à lista", exact: true }).click();
  await search(page).fill("Mew");
  await select(page, "Categoria").selectOption("legendary");
  await card(page, "mewtwo").click();
  await heading(page, "Mewtwo").waitFor();
  await heading(page, "Linha evolutiva").waitFor();
  assert.ok(await dialog(page).getByText("Nenhuma evolução registrada para esta forma.").isVisible());
  assert.ok(await dialog(page).getByText("Lendário", { exact: true }).isVisible());
  await page.keyboard.press("Escape");
  await dialog(page).waitFor({ state: "hidden" });
  assert.equal(await entry(page).evaluate((element) => element === document.activeElement), true);
  assert.deepEqual(failures, []);
});

test("captura pendente, consulta do resultado, equipe e lista de candidatos preservam a dinâmica", async (t) => {
  const page = await browser.newPage({ viewport: { width: 1200, height: 1050 } });
  await recordBrowserEvidence(t, page);
  t.after(() => page.close());
  await open(page);
  await externalDraw(page, 1, "grass");
  await page.getByRole("button", { name: "Pular animação", exact: true }).waitFor();
  const pending = await snapshot(page);
  await entry(page).click();
  await card(page, "bulbasaur").click();
  await heading(page, "Bulbasaur").waitFor();
  assert.equal(await snapshot(page), pending);
  await dialog(page).getByRole("button", { name: "Fechar Pokédex" }).click();
  const skip = page.getByRole("button", { name: "Pular animação", exact: true });
  if (await skip.isVisible()) await skip.click();
  await result(page).waitFor();
  await preparePhoto(page.locator(".pk-reveal"));
  await photo(page.locator(".pk-reveal"), "pokedex-resultado.png");
  await result(page).click({ trial: true });
  const scrollBefore = await page.evaluate(() => window.scrollY);
  await result(page).click();
  await heading(page, "Bulbasaur").waitFor();
  assert.equal(await snapshot(page), pending);
  await page.keyboard.press("Escape");
  await dialog(page).waitFor({ state: "hidden" });
  assert.equal(await result(page).evaluate((element) => element === document.activeElement), true);
  assert.equal(await page.evaluate(() => window.scrollY), scrollBefore);
  await page.getByRole("button", { name: "Adicionar à equipe" }).click();
  assert.equal((await record(page)).currentId, "player-2");
  await page.getByRole("button", { name: "Ver Bulbasaur na Pokédex", exact: true }).click();
  await heading(page, "Bulbasaur").waitFor();
  await page.keyboard.press("Escape");
  await dialog(page).waitFor({ state: "hidden" });
  assert.equal((await record(page)).history.length, 1);

  await page.getByRole("button", { name: "Normal", exact: true }).click();
  assert.deepEqual(await page.locator(".pk-wheel-card").evaluateAll((wheels) => wheels.map(({ dataset }) => dataset.theme)),
    ["poke", "great", "ultra"]);
  await externalDraw(page, 1, "water");
  await page.locator(".pk-candidates summary").click();
  const normal = await snapshot(page);
  await page.getByRole("button", { name: "Ver candidatos na Pokédex", exact: true }).click();
  await heading(page, "Candidatos da rodada").waitFor();
  assert.match(await dialog(page).locator(".dex-list-status").textContent(), /32 resultados/);
  await search(page).fill("Pikachu");
  assert.ok(await dialog(page).getByText("Nenhum Pokémon encontrado.").isVisible());
  await search(page).fill("Squirtle");
  await card(page, "squirtle").click();
  await heading(page, "Squirtle").waitFor();
  await page.keyboard.press("Escape");
  await dialog(page).waitFor({ state: "hidden" });
  assert.equal(await snapshot(page), normal);
  assert.equal(await page.locator(".pk-candidates li").count(), 32);
  assert.ok(await page.getByRole("button", { name: "Girar roleta Pokémon", exact: true }).isEnabled());
});

test("as três roletas temáticas continuam sorteando em sequência no modo Normal", async (t) => {
  const page = await browser.newPage({ reducedMotion: "reduce" });
  await recordBrowserEvidence(t, page);
  t.after(() => page.close());
  await page.addInitScript(() => {
    crypto.getRandomValues = (array) => { array.fill(0); return array; };
  });
  await open(page);
  await page.getByRole("button", { name: "Normal", exact: true }).click();
  await page.getByRole("button", { name: "Sortear automaticamente" }).click();
  await result(page).waitFor({ timeout: 15000 });
  const drawn = await record(page);
  assert.deepEqual(drawn.round, { mode: "normal", generation: 1, type: "normal", result: "pidgey" });
  assert.match(await page.locator(".pk-reveal").textContent(), /Pidgey.*BST 251/);
  await page.getByRole("button", { name: "Adicionar à equipe" }).click();
  assert.equal((await record(page)).players[0].team[0].pokemonId, "pidgey");
});

test("ficha e catálogo funcionam offline, com fallback de imagens e sem estouro horizontal em 320 px", async (t) => {
  const context = await browser.newContext({ viewport: { width: 320, height: 820 }, reducedMotion: "reduce" });
  const page = await context.newPage();
  await recordBrowserEvidence(t, page);
  t.after(() => context.close());
  // Remote images can be missing online and are not required by the offline mode.
  await page.route(/^https:\/\/raw\.githubusercontent\.com\//, (route) => route.abort());
  await open(page);
  await entry(page).click();
  await card(page, "bulbasaur").click();
  await heading(page, "Linha evolutiva").waitFor();
  await dialog(page).getByRole("img", { name: "Imagem indisponível", exact: true }).waitFor();
  assert.equal(await dialog(page).evaluate((element) => element.scrollWidth), 320);
  await page.waitForFunction(async () => {
    if (!navigator.serviceWorker.controller) return false;
    const cachesByKey = await Promise.all((await caches.keys()).map((key) => caches.open(key)));
    const urls = (await Promise.all(cachesByKey.map(async (cache) => (await cache.keys()).map(({ url }) => url)))).flat();
    return urls.some((url) => /PokemonDex-.+\.js$/.test(url))
      && urls.some((url) => /PokemonDex-.+\.css$/.test(url))
      && urls.some((url) => /dex-details-.+\.json$/.test(url));
  });
  await context.setOffline(true);
  await page.reload();
  await entry(page).click();
  await search(page).fill("Mewtwo");
  await card(page, "mewtwo").click();
  await heading(page, "Linha evolutiva").waitFor();
  assert.match(await dialog(page).locator(".dex-bst").textContent(), /680/);
  assert.ok(await dialog(page).getByText("Pressure", { exact: true }).isVisible());
  await page.keyboard.press("Escape");
  await dialog(page).waitFor({ state: "hidden" });
  assert.equal(await entry(page).evaluate((element) => element === document.activeElement), true);
});
