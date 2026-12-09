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
const key = "volta:pokemon:v1";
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

async function newPage(t, options = {}) {
  const page = await browser.newPage({ reducedMotion: "reduce", viewport: { width: 1250, height: 1080 }, ...options });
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

const button = (page, name) => page.getByRole("button", { name, exact: true });
const panel = (page, name) => page.getByRole("dialog", { name, exact: true });
const inventory = (page, number = 1) => page.locator(".pk-inventory").nth(number - 1);
const snapshot = (page) => page.evaluate((key) => JSON.parse(localStorage.getItem(key)), key);
const use = async (page, item, number = 1) => {
  await closeMenu(page);
  if (number === 1) await button(page, `Usar ${item}`).click();
  else {
    await openMenuSection(page, "Itens e poderes especiais");
    const target = inventory(page, number);
    if (await target.getAttribute("open") === null) await target.locator("summary").click();
    await button(target, `Usar ${item}`).click();
  }
  await panel(page, item).waitFor();
};
async function photo(locator, name) {
  if (!screenshots) return;
  await locator.locator("img").evaluateAll((images) =>
    Promise.race([Promise.allSettled(images.map((image) => image.decode())), new Promise((resolve) => setTimeout(resolve, 1600))]));
  await locator.screenshot({ path: join(screenshots, name), animations: "disabled" });
}
async function enable(page, count) {
  const settings = page.locator(".pk-power-settings");
  await openMenuSection(page, "Itens e poderes especiais");
  await settings.getByRole("checkbox", { name: "Ativar itens especiais" }).check();
  if (count) {
    const input = settings.getByRole("spinbutton", { name: "Usos iniciais de Great Ball" });
    await input.fill(String(count));
    await input.press("Tab");
  }
  await button(settings, "Aplicar configuração de itens").click();
  await closeMenu(page);
}
async function manual(page, generation, type) {
  const section = page.locator(".pk-manual");
  if (await section.getAttribute("open") === null) await section.locator("summary").click();
  const fields = section.locator("select");
  await fields.nth(0).selectOption(String(generation));
  await fields.nth(1).selectOption(type);
}
async function challenge(page, name) {
  const config = page.locator(".pk-challenge-config");
  await openMenuSection(page, "Modos de desafio");
  const radio = config.getByRole("radio", { name, exact: true });
  await radio.focus();
  await page.keyboard.press("Space");
  assert.equal(await radio.isChecked(), true);
}

test("Town Map, Poké Flute, Repel e Great Ball mantêm escolhas após recarga e permitem captura", async (t) => {
  const page = await newPage(t);
  await enable(page, 3);
  await openMenuSection(page, "Itens e poderes especiais");
  if (await inventory(page).getAttribute("open") === null) await inventory(page).locator("summary").click();
  await photo(inventory(page), "m4-inventario.png");
  await closeMenu(page);
  await button(page, "Normal").click();
  await use(page, "Town Map");
  await panel(page, "Town Map").getByRole("combobox", { name: "Geração permitida" }).selectOption("1");
  await button(panel(page, "Town Map"), "Confirmar uso").click();
  assert.equal((await snapshot(page)).round.generation, 1);
  await use(page, "Poké Flute");
  await panel(page, "Poké Flute").getByRole("combobox", { name: "Tipo permitido" }).selectOption("ghost");
  await button(panel(page, "Poké Flute"), "Confirmar uso").click();
  assert.equal((await snapshot(page)).round.type, "ghost");
  await use(page, "Repel");
  await button(panel(page, "Repel"), "Selecionar Gastly").click();
  await button(panel(page, "Repel"), "Confirmar uso").click();
  assert.match(await page.locator(".pk-draw").textContent(), /Gastly vetado/);
  await button(page, "Girar pokémon").click();
  await button(page, "Adicionar à equipe").waitFor();
  assert.equal((await snapshot(page)).round.result, "haunter");
  await use(page, "Great Ball");
  await button(panel(page, "Great Ball"), "Sortear alternativa").click();
  const before = await snapshot(page);
  assert.equal(before.powers.operation.alternative, "gengar");
  assert.equal(before.powers.uses.length, 3);
  await button(panel(page, "Great Ball"), "Ver Gengar na Pokédex").click();
  await panel(page, "Pokédex").getByRole("heading", { name: "Gengar", exact: true }).waitFor();
  await page.keyboard.press("Escape");
  assert.equal((await snapshot(page)).powers.operation.alternative, "gengar");
  await photo(panel(page, "Great Ball"), "m4-great-ball.png");
  await page.reload();
  await panel(page, "Great Ball").waitFor();
  assert.equal((await snapshot(page)).round.result, "haunter");
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await button(panel(page, "Great Ball"), "Selecionar Gengar").click();
  await button(panel(page, "Great Ball"), "Confirmar uso").click();
  await button(page, "Pular animação").waitFor();
  await button(page, "Pular animação").click();
  await button(page, "Adicionar à equipe").click();
  const confirmed = await snapshot(page);
  assert.equal(confirmed.players[0].team[0].pokemonId, "gengar");
  assert.equal(confirmed.round.powers, undefined);
  assert.deepEqual(confirmed.powers.uses.map(({ item }) => item), ["map", "flute", "repel", "great"]);
  await button(page, "Desfazer última confirmação").click();
  assert.equal((await snapshot(page)).round.result, "gengar");
  assert.equal((await snapshot(page)).powers.uses.length, 4);
});

test("Great Ball no Draft e Master Ball com pesquisa, Pokédex e confirmação offline", async (t) => {
  const page = await newPage(t);
  await enable(page);
  await challenge(page, "Draft");
  await button(page, "Iniciar Draft").click();
  await button(page, "Normal").click();
  for (const [generation, type] of [[1, "ghost"], [2, "water"], [1, "ghost"]]) {
    await manual(page, generation, type);
    await button(page, "Girar pokémon").click();
  }
  await page.locator(".pk-draft").waitFor();
  await use(page, "Great Ball");
  await button(panel(page, "Great Ball"), "Selecionar Gastly").click();
  await button(panel(page, "Great Ball"), "Confirmar uso").click();
  const replacement = (await snapshot(page)).round.draft;
  assert.equal(replacement[0], "gengar");
  assert.equal(replacement[2], "haunter");
  await use(page, "Master Ball");
  await page.keyboard.press("Escape");
  await panel(page, "Master Ball").waitFor({ state: "hidden" });
  assert.equal((await snapshot(page)).powers.uses.length, 1);
  await use(page, "Master Ball");
  await panel(page, "Master Ball").getByRole("searchbox", { name: "Pesquisar Pokémon" }).fill("#0092");
  await button(panel(page, "Master Ball"), "Selecionar Gastly").click();
  await photo(panel(page, "Master Ball"), "m4-master-ball.png");
  await button(panel(page, "Master Ball"), "Ver Gastly na Pokédex").click();
  await panel(page, "Pokédex").getByRole("heading", { name: "Gastly", exact: true }).waitFor();
  await page.keyboard.press("Escape");
  await page.waitForFunction(async () => {
    if (!navigator.serviceWorker.controller) return false;
    const entries = (await Promise.all((await caches.keys()).map(async (key) => (await caches.open(key)).keys()))).flat();
    return entries.some(({ url }) => /PokemonMode-.+\.js$/.test(url)) && entries.some(({ url }) => /PokemonCatalog-.+\.js$/.test(url));
  });
  await page.context().setOffline(true);
  await page.reload();
  assert.equal((await snapshot(page)).powers.operation.selection, "gastly");
  await button(panel(page, "Master Ball"), "Confirmar uso").click();
  await button(page, "Adicionar à equipe").click();
  const history = (await snapshot(page)).history[0];
  assert.equal(history.pokemonId, "gastly");
  assert.deepEqual(history.challenge.draft, replacement);
  await page.context().setOffline(false);
});

test("Link Cable retoma a proposta em tela móvel, recusa sem custo e aceita com barreira de desfazer", async (t) => {
  const page = await newPage(t, { viewport: { width: 390, height: 840 } });
  await enable(page);
  await manual(page, 1, "grass");
  await button(page, "Adicionar à equipe").click();
  await manual(page, 1, "fire");
  await button(page, "Adicionar à equipe").click();
  async function proposal() {
    await use(page, "Link Cable");
    const trade = panel(page, "Link Cable");
    await trade.getByRole("combobox", { name: "Pokémon oferecido" }).selectOption({ label: "Bulbasaur" });
    await trade.getByRole("combobox", { name: "Equipe destinatária" }).selectOption("player-2");
    await trade.getByRole("combobox", { name: "Pokémon solicitado" }).selectOption({ label: "Charmander" });
    await button(trade, "Propor troca").click();
  }
  await proposal();
  await page.reload();
  const modal = panel(page, "Link Cable");
  await button(modal, "Recusar troca").click();
  assert.equal((await snapshot(page)).powers.uses.length, 0);
  assert.equal((await snapshot(page)).players[0].team[0].pokemonId, "bulbasaur");
  await proposal();
  const overflow = await modal.evaluate((element) => element.scrollWidth - element.clientWidth);
  assert.ok(overflow <= 1);
  await photo(modal, "m4-troca.png");
  await button(modal, "Ver Charmander na Pokédex").click();
  await panel(page, "Pokédex").getByRole("heading", { name: "Charmander", exact: true }).waitFor();
  await page.keyboard.press("Escape");
  await button(modal, "Aceitar troca").click();
  assert.equal((await snapshot(page)).players[0].team[0].pokemonId, "charmander");
  assert.equal((await snapshot(page)).players[1].team[0].pokemonId, "bulbasaur");
  assert.ok(await button(page, "Desfazer última confirmação").isDisabled());
  await openMenuSection(page, "Pokédex, análises e histórico");
  await page.locator(".pk-power-history summary").click();
  assert.match(await page.locator(".pk-power-history").textContent(), /Link Cable.*1 uso/);
});

test("preset personalizado recupera quantidades e Nuzlocke bloqueia a ativação dos poderes", async (t) => {
  const page = await newPage(t);
  await enable(page);
  await challenge(page, "Nuzlocke");
  await button(page, "Iniciar Nuzlocke").click();
  await openMenuSection(page, "Itens e poderes especiais");
  if (await inventory(page).getAttribute("open") === null) await inventory(page).locator("summary").click();
  assert.ok(await button(inventory(page), "Usar Town Map").isDisabled());
  assert.match(await inventory(page).textContent(), /aceitação obrigatória/);
  await challenge(page, "Personalizado");
  const settings = page.locator(".pk-challenge-config");
  await settings.getByText("Itens e poderes do preset", { exact: true }).click();
  const input = settings.getByRole("spinbutton", { name: "Usos iniciais de Master Ball" });
  await input.fill("4");
  await input.press("Tab");
  await settings.getByLabel("Nome do preset").fill("Poderes personalizados");
  await button(settings, "Salvar preset").click();
  await page.reload();
  await challenge(page, "Personalizado");
  await settings.getByRole("combobox", { name: "Preset salvo" }).selectOption({ label: "Poderes personalizados" });
  await button(settings, "Iniciar Personalizado").click();
  assert.equal((await snapshot(page)).powers.config.allowances.master.quantity, 4);
});

test("falha de gravação preserva tanto o inventário quanto a operação para nova tentativa", async (t) => {
  const page = await newPage(t);
  await enable(page);
  await button(page, "Normal").click();
  await use(page, "Town Map");
  const dialog = panel(page, "Town Map");
  await dialog.getByRole("combobox", { name: "Geração permitida" }).selectOption("1");
  const before = await snapshot(page);
  await page.evaluate((key) => {
    const original = Storage.prototype.setItem;
    Storage.prototype.setItem = function (name, value) {
      if (name === key) throw new DOMException("Sem espaço", "QuotaExceededError");
      original.call(this, name, value);
    };
    window.restoreStorage = () => { Storage.prototype.setItem = original; };
  }, key);
  await button(dialog, "Confirmar uso").click();
  assert.match(await dialog.getByRole("alert").textContent(), /não conseguiu salvar/);
  assert.deepEqual(await snapshot(page), before);
  await page.evaluate(() => window.restoreStorage());
  await button(dialog, "Confirmar uso").click();
  await dialog.waitFor({ state: "hidden" });
  const after = await snapshot(page);
  assert.equal(after.round.generation, 1);
  assert.equal(after.powers.uses.length, 1);
});

test("Repel e Great Ball não ficam disponíveis com um único elegível e Master rejeita candidato fora do filtro", { timeout: 25000 }, async (t) => {
  const page = await newPage(t);
  await enable(page);
  await button(page, "Normal").click();
  await openMenuSection(page, "Filtros e configurações");
  await page.getByRole("combobox", { name: "Estágio no modo Normal" }).selectOption("last");
  await closeMenu(page);
  await manual(page, 1, "ghost");
  await openMenuSection(page, "Itens e poderes especiais");
  if (await inventory(page).getAttribute("open") === null) await inventory(page).locator("summary").click();
  assert.ok(await button(inventory(page), "Usar Repel").isDisabled());
  await use(page, "Master Ball");
  const master = panel(page, "Master Ball");
  await master.getByRole("searchbox").fill("Bulbasaur");
  assert.equal(await button(master, "Selecionar Bulbasaur").count(), 0);
  assert.ok(await button(master, "Confirmar uso").isDisabled());
  await master.getByRole("searchbox").fill("Gengar");
  await button(master, "Selecionar Gengar").click();
  const dexOpener = button(master, "Ver Gengar na Pokédex");
  await dexOpener.click();
  const dex = panel(page, "Pokédex");
  await dex.getByRole("heading", { name: "Gengar", exact: true }).waitFor();
  await page.keyboard.press("Escape");
  await dex.waitFor({ state: "hidden" });
  assert.equal(await dexOpener.evaluate((element) => element === document.activeElement), true);
  assert.equal((await snapshot(page)).powers.operation.selection, "gengar");
  await button(master, "Cancelar operação").click();
  await button(page, "Girar pokémon").click();
  await button(page, "Adicionar à equipe").waitFor();
  await openMenuSection(page, "Itens e poderes especiais");
  assert.ok(await button(inventory(page), "Usar Great Ball").isDisabled());
  assert.equal((await snapshot(page)).powers.uses.length, 0);
});
