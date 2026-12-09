import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { readFile } from "node:fs/promises";
import { chromium } from "playwright-core";
import { preview } from "vite";
import { recordBrowserEvidence } from "./evidence.mjs";
import { openMenuSection, closeMenu } from "./pokemon-menu.mjs";

const base = process.env.BASE_PATH || "/";
const gameKey = "volta:pokemon:v1";
let server, browser, url;
before(async () => {
  server = await preview({ base, preview: { host: "127.0.0.1", port: 0 } });
  url = `http://127.0.0.1:${server.httpServer.address().port}${base}`;
  browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined });
});
after(async () => {
  await browser?.close();
  if (server) await new Promise((resolve) => server.httpServer.close(resolve));
});

const button = (page, name) => page.getByRole("button", { name, exact: true });
const game = (page) => page.evaluate((key) => JSON.parse(localStorage.getItem(key)), gameKey);
const closeDialog = async (page, title) => {
  await page.keyboard.press("Escape");
  await page.getByRole("dialog", { name: title }).waitFor({ state: "hidden" });
};

async function open(t, pokemon = true) {
  const context = await browser.newContext({ reducedMotion: "reduce", viewport: { width: 1280, height: 1000 } });
  const page = await context.newPage();
  await recordBrowserEvidence(t, page);
  t.after(() => context.close());
  page.setDefaultTimeout(10000);
  await page.goto(pokemon ? `${url}#pokemon` : url);
  return page;
}

async function awaitCache(page, parts = []) {
  await page.waitForFunction(async (names) => {
    if (!navigator.serviceWorker.controller) return false;
    const urls = (await Promise.all((await caches.keys()).map(async (key) =>
      (await (await caches.open(key)).keys()).map((item) => item.url)))).flat();
    return names.every((name) => urls.some((url) => url.includes(name)));
  }, parts);
}

test("cache frio carrega a roleta tradicional e informa o módulo Pokémon indisponível", { timeout: 20000 }, async (t) => {
  const page = await open(t, false);
  await button(page, "Modo Pokémon").waitFor();
  await awaitCache(page, [base]);
  await page.context().setOffline(true);
  await page.reload({ waitUntil: "domcontentloaded" });
  await button(page, "Uma roleta").waitFor();
  await button(page, "Modo Pokémon").click();
  await page.getByText("O Modo Pokémon não pôde ser carregado. Verifique a conexão e recarregue a página.", { exact: true }).waitFor();
});

test("PWA aquecida opera Draft, item, confirmação, desfazer, Pokédex, análise, histórico e PNG sem rede", { timeout: 55000 }, async (t) => {
  const page = await open(t);
  const settings = page.locator(".pk-power-settings");
  await openMenuSection(page, "Itens e poderes especiais");
  await settings.getByRole("checkbox", { name: "Ativar itens especiais" }).check();
  await button(settings, "Aplicar configuração de itens").click();
  const config = page.locator(".pk-challenge-config");
  await openMenuSection(page, "Modos de desafio");
  const selectDraft = config.getByRole("radio", { name: "Draft", exact: true });
  await selectDraft.focus();
  await selectDraft.press("Space");
  assert.ok(await selectDraft.isChecked());
  await button(page, "Iniciar Draft").click();
  await button(page, "Normal").click();
  await button(page, "Pokédex").click();
  const dex = page.getByRole("dialog", { name: "Pokédex", exact: true });
  await dex.locator('[data-dex-card="bulbasaur"]').click();
  await dex.getByRole("heading", { name: "Bulbasaur", exact: true }).waitFor();
  await closeDialog(page, "Pokédex");
  await button(page, "Analisar equipe de Jogador 1").click();
  await page.getByRole("tab", { name: "Resumo" }).waitFor();
  await closeDialog(page, /^Análise de equipe/);
  await button(page, "Editar treinador: Jogador 1").click();
  await page.getByRole("button", { name: "Salvar perfil" }).waitFor();
  await closeDialog(page, "Editar treinador");
  await awaitCache(page, ["PokemonMode-", "PokemonDex-", "dex-details-", "PokemonTeamAnalysis-", "TrainerWorkspace-"]);
  await page.context().setOffline(true);
  await page.reload({ waitUntil: "domcontentloaded" });

  const pack = page.locator(".pk-context-items");
  await button(pack, "Usar Town Map").click();
  const map = page.getByRole("dialog", { name: "Town Map" });
  await map.getByRole("combobox").selectOption("1");
  await button(map, "Confirmar uso").click();
  const manual = page.locator(".pk-manual");
  await manual.locator("summary").click();
  await manual.getByRole("combobox", { name: "Tipo" }).selectOption("ghost");
  await page.evaluate(() => {
    crypto.getRandomValues = (array) => { array.fill(0); return array; };
  });
  await button(page, "Sortear automaticamente").click();
  const draft = page.getByRole("region", { name: /^Draft de/ });
  await button(draft, "Escolher Gastly").click();
  await button(draft, "Confirmar escolha").click();
  await button(page, "Adicionar à equipe").click();
  assert.equal((await game(page)).players[0].team[0].pokemonId, "gastly");
  await button(page, "Desfazer última confirmação").click();
  assert.equal((await game(page)).players[0].team.length, 0);
  await button(page, "Adicionar à equipe").click();
  assert.equal((await game(page)).powers.uses.length, 1);
  await button(page, "Ver Gastly na Pokédex").click();
  await dex.getByRole("heading", { name: "Gastly", exact: true }).waitFor();
  await closeDialog(page, "Pokédex");
  await button(page, "Analisar equipe de Jogador 1").click();
  await page.getByRole("tab", { name: "Resumo" }).waitFor();
  await closeDialog(page, /^Análise de equipe/);

  await openMenuSection(page, "Treinadores e equipes");
  await button(page, "Salvar dinâmica").click();
  await button(page, "Confirmar salvamento").click();
  await page.getByText("Dinâmica salva em Equipes anteriores.", { exact: true }).waitFor();
  await closeDialog(page, "Salvar dinâmica");
  await openMenuSection(page, "Pokédex, análises e histórico");
  await button(page, "Equipes anteriores").click();
  const history = page.getByRole("dialog", { name: "Equipes anteriores" });
  await button(history, "Cartão conjunto").click();
  const link = history.getByRole("link", { name: "Baixar PNG" });
  await link.waitFor();
  const download = page.waitForEvent("download");
  await link.click();
  const bytes = await readFile(await (await download).path());
  assert.equal(bytes.subarray(0, 8).toString("hex"), "89504e470d0a1a0a");
  assert.equal(bytes.readUInt32BE(16), 2400);
  assert.equal(bytes.readUInt32BE(20), 1138);
});

test("outra aba salva perfil e a aba obsoleta não confirma um progresso incompatível", { timeout: 25000 }, async (t) => {
  const page = await open(t);
  const manual = page.locator(".pk-manual");
  await manual.locator("summary").click();
  await manual.getByRole("combobox", { name: "Geração" }).selectOption("1");
  await manual.getByRole("combobox", { name: "Tipo" }).selectOption("grass");
  const accept = button(page, "Adicionar à equipe");
  await accept.waitFor();
  const other = await page.context().newPage();
  await other.goto(`${url}#pokemon`);
  await button(other, "Editar treinador: Jogador 1").click();
  await other.getByLabel("Nome do treinador").fill("Perfil em outra aba");
  await button(other, "Salvar perfil").click();
  await other.getByRole("heading", { name: "Vez de Perfil em outra aba" }).waitFor();
  await accept.click();
  await page.getByText(/Outra aba alterou esta dinâmica/).waitFor();
  assert.equal((await game(other)).players[0].team.length, 0);
  assert.equal((await game(other)).round.result, "bulbasaur");
  await page.reload();
  await page.getByRole("heading", { name: "Vez de Perfil em outra aba" }).waitFor();
  await accept.click();
  assert.equal((await game(page)).players[0].team.length, 1);
});

test("roletas tradicionais preservam pesos, opções Unicode duplicadas e histórico ao alternar para Pokémon", { timeout: 45000 }, async (t) => {
  const page = await open(t, false);
  await page.evaluate(() => {
    const options = [
      { id: "a", label: "Ação", color: "#e11d48", weight: 1 },
      { id: "b", label: "Ação", color: "#1d4ed8", weight: 3 },
      { id: "c", label: "日本語", color: "#15803d", weight: 2 },
    ];
    localStorage.setItem("volta:settings", JSON.stringify({ duration: 4000, volume: 0 }));
    localStorage.setItem("volta:v1", JSON.stringify({ version: 1, wheels: [
      { id: "qa", name: "Roleta QA", options, history: [], noRepeat: false },
      { id: "qb", name: "Roleta QB", options: [{ id: "d", label: "Café", color: "#334155" }], history: [], noRepeat: false },
    ] }));
  });
  await page.reload();
  const spin = page.locator(".spin-controls .spin-button");
  await spin.click();
  let result = page.locator(".result-modal");
  await result.waitFor();
  await button(result, "Fechar").click();
  await button(page, "Roleta com pesos").click();
  const weights = page.getByRole("spinbutton", { name: "Peso de Ação", exact: true });
  assert.equal(await weights.count(), 2);
  assert.equal(await weights.nth(1).inputValue(), "3");
  await spin.click();
  await result.waitFor();
  await button(result, "Fechar").click();
  await button(page, "Roletas simultâneas").click();
  await button(page, "Girar todas").click();
  await button(page, "Girar todas").waitFor();
  await button(page, "Gerar equipes").click();
  await button(page.locator(".teams-workspace"), "Gerar equipes").click();
  await page.getByRole("region", { name: "Equipes geradas" }).waitFor();
  const saved = await page.evaluate(() => localStorage.getItem("volta:v1"));
  const first = JSON.parse(saved).wheels.find(({ name }) => name === "Roleta QA");
  assert.ok(first.history.length >= 2);
  assert.deepEqual(first.options.map(({ label }) => label), ["Ação", "Ação", "日本語"]);
  await button(page, "Modo Pokémon").click();
  await page.getByRole("heading", { name: "Modo Pokémon", exact: true }).waitFor();
  await button(page, "Voltar às roletas").click();
  assert.equal(await page.evaluate(() => localStorage.getItem("volta:v1")), saved);
});
