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

async function openPage(t, options = {}) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 1080 }, reducedMotion: "reduce", ...options });
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (event) => {
    if (event.type() === "error" && !/net::ERR_(?:INTERNET_DISCONNECTED|FAILED|ABORTED|CONNECTION_RESET|NAME_NOT_RESOLVED)/.test(event.text())) {
      errors.push(event.text());
    }
  });
  await recordBrowserEvidence(t, page);
  t.after(async () => { await page.close(); assert.deepEqual(errors, []); });
  await page.goto(url);
  await page.getByRole("heading", { name: "Modo Pokémon", exact: true }).waitFor();
  return page;
}

const button = (page, name) => page.getByRole("button", { name, exact: true });
const modal = (page) => page.getByRole("dialog", { name: /^Análise de equipe/ });
const tab = (page, name) => modal(page).getByRole("tab", { name, exact: true });
const panel = (page) => modal(page).getByRole("tabpanel");
const snapshot = (page) => page.evaluate((key) => localStorage.getItem(key), key);
const trigger = (page, player = 1) => button(page, `Analisar equipe de Jogador ${player}`);
const figures = (page) => panel(page).locator(".pk-analysis-figures");

async function openAnalysis(page, player = 1) {
  await trigger(page, player).click();
  await tab(page, "Resumo").waitFor();
}

async function closeAnalysis(page) {
  await page.keyboard.press("Escape");
  await modal(page).waitFor({ state: "hidden" });
}

async function manual(page, generation, type) {
  const details = page.locator(".pk-manual");
  if (await details.getAttribute("open") === null) await details.locator("summary").click();
  await details.locator("select").nth(0).selectOption(String(generation));
  await details.locator("select").nth(1).selectOption(type);
}

async function seed(page, teams, size) {
  await button(page, "Normal").click();
  await page.evaluate(({ key, teams, size }) => {
    const original = JSON.parse(localStorage.getItem(key));
    original.players = teams.map((team, index) => ({
      id: `player-${index + 1}`, name: `Jogador ${index + 1}`,
      team: team.map((pokemonId, slot) => ({ drawId: `draw-${index}-${slot}`, pokemonId })),
    }));
    original.teamSize = size;
    localStorage.setItem(key, JSON.stringify(original));
  }, { key, teams, size });
  await page.reload();
  await trigger(page).waitFor();
}

async function photo(locator, name) {
  if (!screenshots) return;
  await locator.locator("img").evaluateAll((images) =>
    Promise.race([Promise.allSettled(images.map((image) => image.decode())), new Promise((resolve) => setTimeout(resolve, 1800))]));
  await locator.screenshot({ path: join(screenshots, name), animations: "disabled" });
}

test("equipe vazia, captura pendente, adição, desfazer, remoção, limpeza e reinício da análise", async (t) => {
  const page = await openPage(t);
  await trigger(page).focus();
  await page.keyboard.press("Enter");
  await tab(page, "Resumo").waitFor();
  assert.match(await panel(page).textContent(), /Equipe vazia.*0 de 6/);
  assert.equal(await figures(page).count(), 0);
  await closeAnalysis(page);
  assert.equal(await trigger(page).evaluate((element) => element === document.activeElement), true);

  await manual(page, 1, "grass");
  const pending = await snapshot(page);
  await openAnalysis(page);
  assert.match(await panel(page).textContent(), /Equipe vazia/);
  await closeAnalysis(page);
  assert.equal(await snapshot(page), pending);
  await button(page, "Adicionar à equipe").click();
  await openAnalysis(page);
  assert.deepEqual((await figures(page).locator("dd").allTextContents()).slice(0, 3), ["1 / 6", "318", "318"]);
  await closeAnalysis(page);
  await button(page, "Desfazer última confirmação").click();
  await openAnalysis(page);
  assert.match(await panel(page).textContent(), /Equipe vazia/);
  await closeAnalysis(page);

  await manual(page, 1, "fire");
  await button(page, "Adicionar à equipe").click();
  await page.locator(".pk-team").first().getByText("Gerenciar equipe", { exact: true }).click();
  await page.getByRole("button", { name: "Remover Charmander da equipe de Jogador 1" }).click();
  await openAnalysis(page);
  assert.match(await panel(page).textContent(), /Equipe vazia/);
  await closeAnalysis(page);

  await manual(page, 2, "water");
  await button(page, "Adicionar à equipe").click();
  await openAnalysis(page, 2);
  assert.match(await panel(page).textContent(), /Totodile/);
  await closeAnalysis(page);
  page.once("dialog", (event) => void event.accept());
  await page.locator(".pk-team").nth(1).getByText("Gerenciar equipe", { exact: true }).click();
  await page.locator(".pk-team").nth(1).getByRole("button", { name: "Limpar equipe" }).click();
  await openAnalysis(page, 2);
  assert.match(await panel(page).textContent(), /Equipe vazia/);
  await closeAnalysis(page);
  page.once("dialog", (event) => void event.accept());
  await button(page, "Reiniciar dinâmica").click();
  await openAnalysis(page);
  assert.match(await panel(page).textContent(), /Equipe vazia/);
  assert.equal(JSON.parse(await snapshot(page)).history.length, 0);
});

test("equipe completa, gráficos, defesa, cobertura, destaques e Pokédex na seção de origem", async (t) => {
  const page = await openPage(t);
  await seed(page, [["charizard", "gyarados", "bulbasaur"], ["vulpix-alola", "pikachu", "lapras"]], 3);
  assert.equal(await page.getByRole("heading", { name: "Equipes completas", exact: true }).count(), 1);
  const state = await snapshot(page);
  await openAnalysis(page);
  assert.deepEqual((await figures(page).locator("dd").allTextContents()).slice(0, 3), ["3 / 3", "1.392", "464"]);
  await photo(modal(page), "m5-resumo.png");
  await tab(page, "Resumo").focus();
  await page.keyboard.press("ArrowRight");
  assert.equal(await tab(page, "Atributos").getAttribute("aria-selected"), "true");
  assert.equal(await panel(page).locator("summary").count(), 6);
  await panel(page).locator("summary").first().click();
  assert.match(await panel(page).locator("details[open]").textContent(), /Máximo/);
  await photo(modal(page), "m5-atributos.png");

  await tab(page, "Tipos e gerações").click();
  assert.match(await panel(page).locator("section").first().textContent(), /Voador2 · 66,7%/);
  assert.equal(await panel(page).locator("section").nth(1).getByText("IX — Paldea", { exact: true }).count(), 1);
  await panel(page).getByRole("checkbox", { name: "Mostrar tipos ausentes" }).check();
  assert.equal(await panel(page).locator("section").first().locator("summary").count(), 18);

  await tab(page, "Defesa").click();
  assert.match(await panel(page).textContent(), /Pedra — 2 vulneráveis/);
  const table = panel(page).getByRole("table");
  const byType = (type) => table.getByRole("row").filter({ has: page.getByRole("rowheader", { name: type, exact: true }) });
  assert.deepEqual(await byType("Pedra").getByRole("cell").allTextContents(), ["×4", "×2", "×1"]);
  assert.deepEqual(await byType("Terra").getByRole("cell").allTextContents(), ["×0", "×0", "×1"]);
  assert.deepEqual(await byType("Inseto").getByRole("cell").allTextContents(), ["×0,25", "×0,5", "×1"]);
  assert.equal(await table.locator("tbody tr").count(), 18);
  await photo(panel(page).locator(".pk-analysis-scroll"), "m5-matriz-defensiva.png");
  await panel(page).getByRole("combobox", { name: "Tipo atacante" }).selectOption("ground");
  const dexLink = table.getByRole("button", { name: "Ver Charizard na Pokédex", exact: true });
  await dexLink.click();
  const dex = page.getByRole("dialog", { name: "Pokédex", exact: true });
  await dex.getByRole("heading", { name: "Charizard", exact: true }).waitFor();
  await page.keyboard.press("Escape");
  await dex.waitFor({ state: "hidden" });
  assert.equal(await dexLink.evaluate((element) => element === document.activeElement), true);
  assert.equal(await tab(page, "Defesa").getAttribute("aria-selected"), "true");
  assert.equal(await panel(page).getByRole("combobox", { name: "Tipo atacante" }).inputValue(), "ground");

  await tab(page, "Cobertura teórica").click();
  await panel(page).getByRole("combobox", { name: "Tipo defensor" }).selectOption("rock");
  assert.equal(await button(panel(page), "Ver Gyarados na Pokédex").count(), 1);
  await panel(page).getByRole("combobox", { name: "Tipo defensor" }).selectOption("dragon");
  assert.match(await panel(page).textContent(), /Nenhum tipo da equipe tem vantagem/);
  await tab(page, "Destaques").click();
  assert.equal(await panel(page).getByRole("heading", { name: /^Maior BST/ }).count(), 1);
  assert.match(await panel(page).getByRole("heading", { name: /^Maior BST/ }).textContent(), /540/);
  await tab(page, "Comparação").click();
  assert.deepEqual(await panel(page).getByRole("combobox").evaluateAll((values) => values.map((value) => value.value)), ["player-1", "player-2"]);
  assert.equal(await panel(page).locator(".pk-analysis-note").count(), 0);
  assert.equal(await snapshot(page), state);
});

test("Link Cable atualiza as duas análises e a comparação permite escolher três jogadores", async (t) => {
  const page = await openPage(t);
  const settings = page.locator(".pk-power-settings");
  await openMenuSection(page, "Itens e poderes especiais");
  await settings.getByRole("checkbox", { name: "Ativar itens especiais" }).check();
  await button(settings, "Aplicar configuração de itens").click();
  await closeMenu(page);
  await button(page, "Adicionar jogador").click();
  await manual(page, 1, "grass");
  await button(page, "Adicionar à equipe").click();
  await manual(page, 1, "fire");
  await button(page, "Adicionar à equipe").click();
  await openAnalysis(page);
  await tab(page, "Comparação").click();
  const first = () => panel(page).getByRole("combobox", { name: "Primeira equipe" });
  const second = () => panel(page).getByRole("combobox", { name: "Segunda equipe" });
  await second().selectOption({ label: "Jogador 3" });
  const thirdId = await second().inputValue();
  assert.match(await panel(page).textContent(), /Equipes com tamanhos diferentes/);
  assert.match(await panel(page).textContent(), /Equipes vazias ficam sem barras/);
  await first().selectOption("player-2");
  await tab(page, "Resumo").click();
  await button(panel(page), "Ver Bulbasaur na Pokédex").click();
  await page.getByRole("dialog", { name: "Pokédex", exact: true }).getByRole("heading", { name: "Bulbasaur" }).waitFor();
  await page.keyboard.press("Escape");
  await tab(page, "Comparação").click();
  assert.equal(await first().inputValue(), "player-2");
  assert.equal(await second().inputValue(), thirdId);
  await photo(modal(page), "m5-comparacao.png");
  await closeAnalysis(page);

  await page.evaluate(() => {
    const key = "volta:pokemon:v1";
    const state = JSON.parse(localStorage.getItem(key));
    state.teamSize = 1;
    state.players[2].team = [{ drawId: "third-member", pokemonId: "squirtle", drawnType: "water" }];
    localStorage.setItem(key, JSON.stringify(state));
  });
  await page.reload();
  await button(page, "Iniciar fase de itens").click();
  await button(page, "Usar Link Cable").first().click();
  const link = page.locator(".pk-post-operation");
  await link.getByLabel("Pokémon da equipe").selectOption({ label: "Bulbasaur" });
  await link.getByLabel("Treinador destinatário").selectOption("player-2");
  await link.getByLabel("Pokémon de Jogador 2").selectOption({ label: "Charmander" });
  await button(link, "Propor troca").click();
  await button(link, "Aceitar troca").click();
  const firstCard = button(page, "Cartão de treinador: Jogador 1");
  await firstCard.click();
  const card = page.getByRole("dialog", { name: "Cartão de treinador" });
  await button(card, "Ver Charmander na Pokédex").waitFor();
  assert.match(await card.locator(".pk-card-members").textContent(), /BST total 309/);
  await page.keyboard.press("Escape");
  await card.waitFor({ state: "hidden" });
  await openAnalysis(page);
  assert.deepEqual((await figures(page).locator("dd").allTextContents()).slice(0, 3), ["1 / 1", "309", "309"]);
  await closeAnalysis(page);
  await openAnalysis(page, 2);
  assert.deepEqual((await figures(page).locator("dd").allTextContents()).slice(0, 3), ["1 / 1", "318", "318"]);
});

test("análise funciona offline após carregamento e a matriz rola dentro do diálogo em 320 px", async (t) => {
  const page = await openPage(t, { viewport: { width: 320, height: 820 } });
  await seed(page, [["charizard", "gyarados", "bulbasaur", "snorlax", "pikachu", "mewtwo"], []], 6);
  await openAnalysis(page);
  await tab(page, "Defesa").click();
  const matrix = panel(page).getByRole("region", { name: "Matriz defensiva" });
  assert.ok(await matrix.evaluate((element) => element.scrollWidth > element.clientWidth));
  assert.equal(await modal(page).evaluate((element) => element.scrollWidth), 320);
  await matrix.focus();
  await page.keyboard.press("ArrowRight");
  await page.waitForFunction(() => document.activeElement?.scrollLeft > 0);
  await page.waitForFunction(async () => {
    if (!navigator.serviceWorker.controller) return false;
    const entries = (await Promise.all((await caches.keys()).map(async (key) => (await caches.open(key)).keys()))).flat();
    return entries.some(({ url }) => /PokemonTeamAnalysis-.+\.js$/.test(url)) &&
      entries.some(({ url }) => /PokemonTeamAnalysis-.+\.css$/.test(url));
  });
  await page.context().setOffline(true);
  await page.reload();
  await openAnalysis(page);
  assert.equal(await panel(page).locator(".pk-analysis-roster li").count(), 6);
  await tab(page, "Destaques").click();
  assert.match(await panel(page).getByRole("heading", { name: /^Maior BST/ }).textContent(), /680/);
  await page.context().setOffline(false);
});

test("equipe manual reutiliza a Pokédex e a análise sem alterar a dinâmica", async (t) => {
  const page = await openPage(t, { viewport: { width: 390, height: 844 } });
  const saved = await snapshot(page);
  await button(page, "Menu Pokémon").click();
  await page.getByText("Modos de desafio", { exact: true }).click();
  const launcher = page.getByRole("button", { name: /Equipe manual/ });
  await launcher.click();
  const team = page.getByRole("dialog", { name: "Equipe manual" });
  const add = button(team, "Adicionar Pokémon");
  await add.click();
  const picker = page.getByRole("dialog", { name: "Adicionar Pokémon" });
  await picker.getByRole("searchbox", { name: "Buscar Pokémon" }).fill("Pikachu");
  await picker.getByRole("button", { name: /^Pikachu #0025/ }).first().click();
  await team.getByRole("status").filter({ hasText: "1 de 30" }).waitFor();
  await team.getByRole("tab", { name: "Atributos" }).click();
  assert.match(await team.getByRole("tabpanel").textContent(), /Velocidade/);
  await team.getByRole("tab", { name: "Defesa" }).click();
  assert.match(await team.getByRole("tabpanel").textContent(), /Terra/);
  await button(team, "Ver ficha de Pikachu").click();
  await page.getByRole("dialog", { name: "Pokédex" }).getByRole("heading", { name: "Pikachu", exact: true }).waitFor();
  await button(page, "Fechar Pokédex").click();
  await button(team, "Fechar equipe manual").click();
  await launcher.click();
  await button(team, "Remover Pikachu").click();
  await team.getByText("Adicione um Pokémon para ver a análise da equipe.").waitFor();
  assert.equal(await snapshot(page), saved);
});
