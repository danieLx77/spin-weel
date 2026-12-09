import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { mkdir } from "node:fs/promises";
import { join } from "node:path";
import { chromium } from "playwright-core";
import { preview } from "vite";
import { recordBrowserEvidence } from "./evidence.mjs";
import { openMenuSection, closeMenu } from "./pokemon-menu.mjs";

const base = process.env.BASE_PATH || "/";
const screenshots = process.env.SPIN_SCREENSHOTS;
const gameKey = "volta:pokemon:v1";
let browser, server, url;

before(async () => {
  server = await preview({ base, preview: { host: "127.0.0.1", port: 0 } });
  url = `http://127.0.0.1:${server.httpServer.address().port}${base}#pokemon`;
  browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined });
  if (screenshots) await mkdir(screenshots, { recursive: true });
});

after(async () => {
  await browser?.close();
  if (server) await new Promise((resolve) => server.httpServer.close(resolve));
});

const config = (page) => page.locator(".pk-challenge-config");
const field = (page, label) => page.getByRole("combobox", { name: label, exact: true });
const action = (page, name) => page.getByRole("button", { name, exact: true });
const modal = (page) => page.getByRole("dialog", { name: "Pokédex" });
const accept = (page) => action(page, "Adicionar à equipe");
const snapshot = (page) => page.evaluate((key) => JSON.parse(localStorage.getItem(key)), gameKey);
const photo = (element, name) => screenshots && element.screenshot({ path: join(screenshots, name), animations: "disabled" });

async function newPage(t, options = {}) {
  const page = await browser.newPage({ reducedMotion: "reduce", viewport: { width: 1280, height: 1080 }, ...options });
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.setDefaultTimeout(10000);
  await page.addInitScript(() => { crypto.getRandomValues = (array) => { array.fill(0); return array; }; });
  await recordBrowserEvidence(t, page);
  t.after(async () => { await page.close(); assert.deepEqual(errors, []); });
  await page.goto(url);
  await page.getByRole("heading", { name: "Modo Pokémon", exact: true }).waitFor();
  return page;
}

async function selectChallenge(page, name) {
  await openMenuSection(page, "Modos de desafio");
  await config(page).getByRole("radio", { name, exact: true }).focus();
  await page.keyboard.press("Space");
  assert.ok(await config(page).getByRole("radio", { name, exact: true }).isChecked());
}

async function manual(page, generation, type) {
  const section = page.locator(".pk-manual");
  if (await section.getAttribute("open") === null) await section.locator("summary").click();
  const selects = section.locator("select");
  if (generation) await selects.nth(0).selectOption(String(generation));
  if (type) await selects.nth(1).selectOption(type);
}

test("Draft persiste o sorteio em andamento, consulta a Pokédex e confirma exatamente um candidato", async (t) => {
  const page = await newPage(t);
  await selectChallenge(page, "Draft");
  await photo(config(page).locator(".pk-challenge-grid"), "m3-seletor-desafios.png");
  await action(page, "Iniciar Draft").click();
  assert.ok(await action(page, "Inicial").getAttribute("aria-pressed") === "true");
  await action(page, "Normal").click();
  for (const [index, generation, type] of [[0, 1, "ghost"], [1, 2, "water"], [2, 1, "ghost"]]) {
    await manual(page, generation, type);
    await action(page, "Girar pokémon").click();
    await page.waitForFunction(([key, count]) => JSON.parse(localStorage.getItem(key))?.round?.draftProgress?.candidates.length === count,
      [gameKey, index + 1]);
    await page.reload();
  }
  const draft = page.locator(".pk-draft");
  await draft.waitFor();
  const candidates = (await snapshot(page)).round.draftProgress.candidates;
  assert.deepEqual(candidates.map(({ generation, type }) => [generation, type]), [[1, "ghost"], [2, "water"], [1, "ghost"]]);
  assert.equal(new Set(candidates.map(({ id }) => id)).size, 3);
  await draft.getByRole("button", { name: "Escolher Haunter" }).click();
  const pendingChoice = await snapshot(page);
  await action(page, "Editar treinador: Jogador 1").click();
  const editor = page.getByRole("dialog", { name: "Editar treinador" });
  await editor.getByRole("radio", { name: "Great Ball", exact: true }).check();
  await action(editor, "Salvar perfil").click();
  await editor.waitFor({ state: "hidden" });
  assert.deepEqual((await snapshot(page)).round, pendingChoice.round);
  assert.equal(await draft.locator(".pk-trainer-avatar").getAttribute("data-avatar"), "great-ball");
  const selected = await snapshot(page);
  await draft.getByRole("button", { name: "Ver Haunter na Pokédex" }).click();
  await modal(page).getByRole("heading", { name: "Haunter", exact: true }).waitFor();
  await page.keyboard.press("Escape");
  await modal(page).waitFor({ state: "hidden" });
  assert.deepEqual(await snapshot(page), selected);
  if (screenshots) await draft.locator("img").evaluateAll((images) =>
    Promise.race([Promise.allSettled(images.map((image) => image.decode())), new Promise((resolve) => setTimeout(resolve, 2000))]));
  await photo(draft, "m3-draft.png");
  await page.waitForFunction(async () => {
    if (!navigator.serviceWorker.controller) return false;
    const entries = (await Promise.all((await caches.keys()).map(async (key) => (await caches.open(key)).keys()))).flat();
    return entries.some(({ url }) => /PokemonMode-.+\.js$/.test(url)) &&
      entries.some(({ url }) => /PokemonCatalog-.+\.js$/.test(url));
  });
  await page.context().setOffline(true);
  await page.reload();
  assert.equal(await draft.getByRole("button", { name: "Selecionado: Haunter" }).getAttribute("aria-pressed"), "true");
  assert.ok(await action(page, "Normal").isDisabled());
  await action(page, "Confirmar escolha").click();
  assert.equal((await snapshot(page)).round.result, "haunter");
  await accept(page).click();
  assert.deepEqual((await snapshot(page)).players[0].team.map(({ pokemonId }) => pokemonId), ["haunter"]);
  assert.equal((await snapshot(page)).currentId, "player-2");
  assert.deepEqual((await snapshot(page)).history[0].challenge.draft, candidates.map(({ id }) => id));
  await action(page, "Desfazer última confirmação").click();
  assert.equal((await snapshot(page)).round.result, "haunter");
  assert.equal((await snapshot(page)).history.length, 0);
  await page.context().setOffline(false);
});

test("Monotype, Regional, Rainbow, Little Cup e Legendary usam os filtros que declaram", async (t) => {
  const page = await newPage(t, { viewport: { width: 390, height: 840 } });
  page.on("dialog", (prompt) => void prompt.accept());
  await selectChallenge(page, "Monotype");
  await field(page, "Definição do tipo principal").selectOption("manual");
  await page.getByRole("checkbox", { name: "Mesmo tipo para todos" }).check();
  await field(page, "Tipo de todas as equipes").selectOption("flying");
  await action(page, "Iniciar Monotype").click();
  assert.ok(await action(page, "Inicial").isDisabled());
  await manual(page, 1);
  assert.equal((await snapshot(page)).round.type, "flying");
  assert.ok(await page.locator('.pk-wheel-card[data-step="type"] > button').isDisabled());
  assert.match(await page.locator(".pk-challenge-round").textContent(), /Tipo fixo.*Voador/);
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 390);

  await selectChallenge(page, "Regional");
  await field(page, "Definição da geração fixa").selectOption("manual");
  await page.getByRole("checkbox", { name: "Mesma geração para todos" }).check();
  await field(page, "Geração de todas as equipes").selectOption("2");
  await action(page, "Iniciar Regional").click();
  assert.equal((await snapshot(page)).round.generation, 2);
  assert.ok(await page.locator('.pk-wheel-card[data-step="generation"] > button').isDisabled());

  await selectChallenge(page, "Rainbow");
  await action(page, "Iniciar Rainbow").click();
  await manual(page, 1, "grass");
  await accept(page).click();
  await manual(page, 1, "fire");
  await accept(page).click();
  assert.match(await page.locator(".pk-challenge-types").textContent(), /Usados.*Planta.*Venenoso/);
  await manual(page, 1);
  const types = await page.locator(".pk-manual select").nth(1).locator("option").evaluateAll((options) => options.map(({ value }) => value));
  assert.ok(!types.includes("grass") && !types.includes("poison"));

  await selectChallenge(page, "Little Cup");
  await action(page, "Iniciar Little Cup").click();
  await action(page, "Normal").click();
  await manual(page, 1, "water");
  const pool = await page.locator(".pk-candidates li").allTextContents();
  assert.ok(pool.includes("Squirtle") && !pool.includes("Lapras") && !pool.includes("Blastoise"));

  await selectChallenge(page, "Legendary");
  await field(page, "Categorias do desafio").selectOption("mythical");
  await action(page, "Iniciar Legendary").click();
  assert.ok(await action(page, "Inicial").isDisabled());
  assert.match(await page.locator(".pk-status").first().textContent(), /começa no modo Normal/);
  await manual(page, 1, "psychic");
  assert.deepEqual(await page.locator(".pk-candidates li").allTextContents(), ["Mew"]);
});

test("Mirror repete a combinação, Rival separa autor e destinatário e Nuzlocke impede refazer", async (t) => {
  const page = await newPage(t);
  page.on("dialog", (prompt) => void prompt.accept());
  await selectChallenge(page, "Mirror");
  await action(page, "Iniciar Mirror").click();
  await manual(page, 1, "grass");
  await accept(page).click();
  await page.reload();
  assert.equal((await snapshot(page)).challenge.mirror.generation, 1);
  assert.equal((await snapshot(page)).challenge.mirror.type, "grass");
  assert.ok(await action(page, "Girar geração").isDisabled());
  await action(page, "Revelar inicial").click();
  await accept(page).click();
  assert.deepEqual((await snapshot(page)).history.map(({ challenge }) => challenge.roundId), [1, 1]);

  await selectChallenge(page, "Rival");
  await action(page, "Iniciar Rival").click();
  assert.match(await page.locator(".pk-challenge-round").textContent(), /Destinatário · Jogador 2/);
  await manual(page, 1, "fire");
  await accept(page).click();
  assert.equal((await snapshot(page)).players[1].team[0].pokemonId, "charmander");
  assert.equal((await snapshot(page)).history[0].challenge.actorId, "player-1");

  await selectChallenge(page, "Nuzlocke");
  await action(page, "Iniciar Nuzlocke").click();
  await manual(page, 1);
  await action(page, "Girar tipo").click();
  await accept(page).waitFor();
  await page.reload();
  await accept(page).waitFor();
  assert.equal(await action(page, "Descartar rodada").count(), 0);
  assert.ok(await action(page, "Normal").isDisabled());
  const result = (await snapshot(page)).round.result;
  await accept(page).click();
  await action(page, "Desfazer última confirmação").click();
  assert.equal((await snapshot(page)).round.result, result);
  assert.equal(await action(page, "Descartar rodada").count(), 0);
});

test("Personalizado detecta conflitos e cria, edita, duplica e exclui presets que sobrevivem à recarga", async (t) => {
  const page = await newPage(t, { viewport: { width: 1280, height: 1300 } });
  await selectChallenge(page, "Personalizado");
  await page.getByRole("checkbox", { name: "Usar Draft" }).check();
  await page.getByRole("checkbox", { name: "Obrigar aceitação do resultado" }).check();
  assert.match(await config(page).locator(".pk-challenge-error").textContent(), /Draft exige escolha/);
  assert.ok(await action(page, "Iniciar Personalizado").isDisabled());
  await page.getByRole("checkbox", { name: "Obrigar aceitação do resultado" }).uncheck();
  await field(page, "Bloqueio de tipos").selectOption("primary");
  await page.getByLabel("Nome do preset").fill("Draft de tipos");
  await action(page, "Salvar preset").click();
  await photo(config(page).locator(".pk-challenge-body"), "m3-personalizado.png");
  await page.reload();
  await selectChallenge(page, "Personalizado");
  await field(page, "Preset salvo").selectOption({ label: "Draft de tipos" });
  assert.equal(await field(page, "Bloqueio de tipos").inputValue(), "primary");
  assert.ok(await page.getByRole("checkbox", { name: "Usar Draft" }).isChecked());
  await page.getByLabel("Nome do preset").fill("Draft editado");
  await action(page, "Salvar preset").click();
  await action(page, "Duplicar preset").click();
  assert.equal(await page.getByLabel("Nome do preset").inputValue(), "Draft editado (cópia)");
  await action(page, "Excluir preset").click();
  assert.deepEqual(await field(page, "Preset salvo").locator("option").allTextContents(), ["Novo preset", "Draft editado"]);
  await field(page, "Preset salvo").selectOption({ label: "Draft editado" });
  await action(page, "Iniciar Personalizado").click();
  assert.equal((await snapshot(page)).challenge.id, "custom");
});

test("perfil durante giro Draft é bloqueado e geração persistida aparece após recarga", { timeout: 20000 }, async (t) => {
  const page = await newPage(t, { reducedMotion: "no-preference" });
  await selectChallenge(page, "Draft");
  await action(page, "Iniciar Draft").click();
  await action(page, "Girar geração").click();
  await page.getByText("Sorteio em andamento…", { exact: true }).waitFor();
  const edit = action(page, "Editar treinador: Jogador 1");
  assert.ok(await edit.isDisabled());
  assert.equal((await snapshot(page)).round.generation, 1);
  await page.reload();
  await page.getByText("Gire a roleta de tipo.", { exact: true }).waitFor();
  await edit.click();
  const editor = page.getByRole("dialog", { name: "Editar treinador" });
  await editor.getByLabel("Nome do treinador").fill("Treinadora QA");
  await action(editor, "Salvar perfil").click();
  await page.reload();
  await page.getByRole("heading", { name: "Vez de Treinadora QA" }).waitFor();
  assert.equal((await snapshot(page)).round.generation, 1);
  await page.getByText("Gire a roleta de tipo.", { exact: true }).waitFor();
});

test("Nuzlocke aceita geração e primeiro tipo manual, retém resultado e bloqueia poderes", { timeout: 20000 }, async (t) => {
  const page = await newPage(t);
  const powers = page.locator(".pk-power-settings");
  await openMenuSection(page, "Itens e poderes especiais");
  await powers.getByRole("checkbox", { name: "Ativar itens especiais" }).check();
  await action(powers, "Aplicar configuração de itens").click();
  await selectChallenge(page, "Nuzlocke");
  await action(page, "Iniciar Nuzlocke").click();
  await openMenuSection(page, "Itens e poderes especiais");
  const inventory = page.locator(".pk-inventory").first();
  await inventory.locator("summary").click();
  assert.equal(await inventory.getByText("Disponível após a formação de todas as equipes.").count(), 6);
  assert.equal(await inventory.getByRole("button", { name: /^Usar / }).count(), 0);
  await closeMenu(page);
  await manual(page, 1);
  assert.ok(await page.locator(".pk-manual select").nth(0).isDisabled());
  assert.ok(await page.locator(".pk-manual select").nth(1).isEnabled());
  await manual(page, null, "grass");
  assert.ok(await page.locator(".pk-manual select").nth(1).isDisabled());
  assert.equal((await snapshot(page)).round.result, "bulbasaur");
  await page.reload();
  await accept(page).waitFor();
  assert.equal((await snapshot(page)).round.result, "bulbasaur");
  assert.equal(await action(page, "Descartar rodada").count(), 0);
});
