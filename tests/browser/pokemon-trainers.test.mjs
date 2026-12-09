import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { mkdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import { chromium } from "playwright-core";
import { preview } from "vite";
import { recordBrowserEvidence } from "./evidence.mjs";
import { openMenuSection, closeMenu } from "./pokemon-menu.mjs";

const base = process.env.BASE_PATH || "/";
const pictures = process.env.SPIN_TRAINER_SCREENSHOTS;
const gameKey = "volta:pokemon:v1";
const historyKey = "volta:pokemon:trainer-history:v1";
let browser, server, url;
before(async () => {
  server = await preview({ base, preview: { host: "127.0.0.1", port: 0 } });
  url = `http://127.0.0.1:${server.httpServer.address().port}${base}#pokemon`;
  browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined });
  if (pictures) await mkdir(pictures, { recursive: true });
});
after(async () => {
  await browser?.close();
  if (server) await new Promise((resolve) => server.httpServer.close(resolve));
});

const button = (scope, name) => scope.getByRole("button", { name, exact: true });
const dialog = (page, name) => page.getByRole("dialog", { name, exact: true });
const state = (page, key = gameKey) => page.evaluate((key) => JSON.parse(localStorage.getItem(key)), key);
const edit = (page, name = "Jogador 1") => button(page, `Editar treinador: ${name}`);
const close = async (page, name) => {
  await page.keyboard.press("Escape");
  await dialog(page, name).waitFor({ state: "hidden" });
};

async function open(t, options = {}) {
  const page = await browser.newPage({ viewport: { width: 1200, height: 1000 }, reducedMotion: "reduce", ...options });
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (event) => {
    if (event.type() === "error" && !/Failed to load resource: net::ERR_|blocked by CORS policy/.test(event.text())) errors.push(event.text());
  });
  page.on("dialog", (event) => { void event.accept(); });
  await recordBrowserEvidence(t, page);
  t.after(async () => { await page.close(); assert.deepEqual(errors, []); });
  await page.goto(url);
  await page.getByRole("heading", { name: "Modo Pokémon" }).waitFor();
  return page;
}

async function manual(page, type) {
  const entry = page.locator(".pk-manual");
  if (await entry.getAttribute("open") === null) await entry.locator("summary").click();
  await entry.locator("select").nth(0).selectOption("1");
  await entry.locator("select").nth(1).selectOption(type);
}

async function saveHistory(page) {
  await openMenuSection(page, "Treinadores e equipes");
  await button(page, "Salvar dinâmica").click();
  const save = dialog(page, "Salvar dinâmica");
  await button(save, "Confirmar salvamento").click();
  await save.getByText("Dinâmica salva em Equipes anteriores.").waitFor();
}

async function readPNG(page, pane, expectedWidth, expectedHeight, filename) {
  const image = pane.locator("img.pk-card-preview");
  await image.waitFor();
  const downloaded = page.waitForEvent("download");
  await pane.getByRole("link", { name: "Baixar PNG" }).click();
  const download = await downloaded;
  const data = await readFile(await download.path());
  assert.equal(data.subarray(0, 8).toString("hex"), "89504e470d0a1a0a");
  assert.equal(data.readUInt32BE(16), expectedWidth);
  assert.equal(data.readUInt32BE(20), expectedHeight);
  assert.match(download.suggestedFilename(), /^volta-.+\.png$/);
  const pixels = await image.evaluate(async (element) => {
    await element.decode();
    const canvas = document.createElement("canvas");
    canvas.width = element.naturalWidth;
    canvas.height = element.naturalHeight;
    const ctx = canvas.getContext("2d");
    ctx.drawImage(element, 0, 0);
    return [Array.from(ctx.getImageData(5, 5, 1, 1).data), Array.from(ctx.getImageData(240, 570, 1, 1).data)];
  });
  assert.equal(pixels[0][3], 255);
  assert.equal(pixels[1][3], 255);
  assert.notDeepEqual(pixels[0], pixels[1]);
  if (pictures && filename) await download.saveAs(join(pictures, filename));
  return pixels;
}

test("perfis, avatares de itens, nove temas e reutilização preservam partida antiga e rodada pendente", async (t) => {
  const page = await open(t);
  await manual(page, "grass");
  const before = await state(page);
  await edit(page).focus();
  await page.keyboard.press("Enter");
  const editor = dialog(page, "Editar treinador");
  await button(editor, "Padrão").click();
  assert.equal(await editor.getByRole("radio", { name: "Poké Ball", exact: true }).isChecked(), true);
  await button(editor, "Itens").click();
  const great = editor.getByRole("radio", { name: "Great Ball", exact: true });
  await great.focus();
  await page.keyboard.press("Space");
  await page.keyboard.press("ArrowRight");
  assert.ok(await editor.getByRole("radio", { name: "Ultra Ball", exact: true }).isChecked());
  assert.equal(await editor.locator(".pk-trainer-preview svg").getAttribute("data-avatar-art"), "ultra-ball");
  assert.deepEqual(await state(page), before);
  if (pictures) await editor.screenshot({ path: join(pictures, "m731-seletor.png") });
  await editor.getByRole("radio", { name: "Great Ball", exact: true }).check();
  await editor.getByLabel("Nome do treinador").fill("Érica da Rota");
  await editor.getByLabel("Cor de destaque").selectOption("pine");
  await editor.getByLabel("Região favorita").selectOption("hoenn");
  await button(editor, "Salvar perfil").click();
  await editor.waitFor({ state: "hidden" });
  await page.waitForFunction(() => document.getElementById("trainer-edit-player-1") === document.activeElement);
  const after = await state(page);
  assert.deepEqual(after.round, before.round);
  assert.deepEqual(after.players[0].team, before.players[0].team);
  assert.equal(after.players[0].id, before.players[0].id);
  assert.equal(after.trainers[0].avatar, "great-ball");
  assert.equal(await page.locator("#pk-round-title .pk-trainer-avatar").getAttribute("data-avatar-art"), "great-ball");
  assert.equal(after.trainers[0].color, "pine");
  assert.equal(after.trainers[0].region, "hoenn");
  const wheelThemes = () => page.locator(".pk-wheel-card").evaluateAll((nodes) => nodes.map((node) => node.dataset.theme));
  assert.deepEqual(await wheelThemes(), ["poke", "great"]);
  await button(page, "Normal").click();
  assert.deepEqual(await wheelThemes(), ["poke", "great", "ultra"]);
  const region = page.locator(".pk-regional-themes");
  await openMenuSection(page, "Temas regionais");
  for (const theme of ["Kanto", "Johto", "Hoenn", "Sinnoh", "Unova", "Kalos", "Alola", "Galar", "Paldea"]) {
    await region.getByRole("radio", { name: theme, exact: true }).check();
    assert.equal(await page.locator(".pk-page").getAttribute("data-region"), theme.toLowerCase());
    assert.deepEqual(await wheelThemes(), ["poke", "great", "ultra"]);
  }
  if (pictures) await region.screenshot({ path: join(pictures, "m6-temas.png") });
  await page.reload();
  assert.equal(await page.locator(".pk-page").getAttribute("data-region"), "paldea");
  await openMenuSection(page, "Temas regionais");
  await region.getByRole("radio", { name: "Volta", exact: true }).check();
  assert.equal(await page.locator(".pk-page").getAttribute("data-region"), "volta");
  await closeMenu(page);
  await button(page, "Reiniciar dinâmica").click();
  assert.equal((await state(page)).players[0].name, "Érica da Rota");
  await edit(page, "Érica da Rota").click();
  await editor.getByLabel("Perfil reutilizável").selectOption("");
  await editor.getByLabel("Nome do treinador").fill("Novo treinador");
  await button(editor, "Salvar perfil").click();
  await edit(page, "Novo treinador").click();
  await editor.getByLabel("Perfil reutilizável").selectOption({ label: "Érica da Rota" });
  assert.equal(await editor.getByLabel("Nome do treinador").inputValue(), "Érica da Rota");
  await button(editor, "Salvar perfil").click();
  assert.equal((await state(page)).players[0].trainerId, after.players[0].trainerId);
});

test("cartões reais, modelos, Pokédex em modal aninhado, paginação e histórico imutável", async (t) => {
  const page = await open(t);
  await manual(page, "grass");
  await button(page, "Adicionar à equipe").click();
  const previous = await state(page);
  await button(page, "Cartão de treinador: Jogador 1").click();
  const solo = dialog(page, "Cartão de treinador");
  await readPNG(page, solo, 1200, 1138, "m6-cartao-incompleto.png");
  const select = await solo.getByLabel("Modelo do cartão").boundingBox();
  const download = await solo.getByRole("link", { name: "Baixar PNG" }).boundingBox();
  assert.equal(download.height, select.height);
  assert.ok(Math.abs(download.y - select.y) <= 1);
  assert.match(await solo.locator(".pk-card-members").textContent(), /BST total 318/);
  for (const style of ["classic", "modern", "regional"]) {
    await solo.getByLabel("Modelo do cartão").selectOption(style);
    await readPNG(page, solo, 1200, 1138, `m6-cartao-${style}.png`);
  }
  const reveal = button(solo, "Ver Bulbasaur na Pokédex");
  await reveal.click();
  await dialog(page, "Pokédex").getByRole("heading", { name: "Bulbasaur", exact: true }).waitFor();
  await close(page, "Pokédex");
  assert.equal(await reveal.evaluate((el) => el === document.activeElement), true);
  assert.equal(await solo.getByLabel("Modelo do cartão").inputValue(), "regional");
  await close(page, "Cartão de treinador");

  await saveHistory(page);
  await button(dialog(page, "Salvar dinâmica"), "Confirmar salvamento").click();
  await dialog(page, "Salvar dinâmica").getByText(/já está salva/).waitFor();
  assert.equal((await state(page, historyKey)).length, 1);
  await close(page, "Salvar dinâmica");
  await closeMenu(page);
  assert.deepEqual(await state(page), previous);
  await button(page, "Reiniciar dinâmica").click();
  await page.reload();
  await openMenuSection(page, "Pokédex, análises e histórico");
  await button(page, "Equipes anteriores").click();
  const history = dialog(page, "Equipes anteriores");
  await button(history, "Cartão anterior de Jogador 1").click();
  await readPNG(page, history, 1200, 1138);
  assert.match(await history.locator(".pk-card-members").textContent(), /Bulbasaur/);
  await button(history, "Voltar aos registros").click();
  await button(history, "Cartão conjunto").click();
  await readPNG(page, history, 2400, 1138, "m6-cartao-conjunto.png");
  await button(history, "Voltar aos registros").click();
  await button(history, "Copiar resumo em texto").click();
  await history.getByText(/Resumo copiado|Selecione o resumo abaixo/).waitFor();
  await button(history, "Excluir registro").click();
  assert.deepEqual(await state(page, historyKey), []);
});

test("cartão completo respeita nome longo, formas, paginação e fallback em 320 px offline", async (t) => {
  const page = await open(t, { viewport: { width: 320, height: 740 } });
  await page.route("https://raw.githubusercontent.com/PokeAPI/sprites/**", (route) => route.abort());
  await button(page, "Normal").click();
  const name = "Treinadora com nome longo do Clube dos Pesquisadores de Hoenn";
  await page.evaluate(({ key, name }) => {
    const game = JSON.parse(localStorage.getItem(key));
    game.teamSize = 7;
    game.players[0].name = name;
    game.players[0].team = ["charizard", "vulpix-alola", "gyarados", "eevee", "pikachu", "jolteon", "bulbasaur"]
      .map((pokemonId, ix) => ({ drawId: String(ix), pokemonId }));
    game.players[1].team = game.players[0].team.map((member) => ({ ...member, drawId: "p2-" + member.drawId }));
    localStorage.setItem(key, JSON.stringify(game));
  }, { key: gameKey, name });
  await page.reload();
  await page.getByText("Todas as equipes estão completas.").waitFor();
  await button(page, `Cartão de treinador: ${name}`).click();
  const solo = dialog(page, "Cartão de treinador");
  await readPNG(page, solo, 1200, 1138, "m6-cartao-completo-fallback.png");
  assert.match(await solo.locator(".pk-card-members").textContent(), /Vulpix/);
  await button(solo, "Próxima").click();
  await readPNG(page, solo, 1200, 1138);
  assert.match(await solo.locator(".pk-card-members").textContent(), /Bulbasaur/);
  assert.equal(await solo.evaluate((el) => el.scrollWidth <= el.clientWidth + 1), true);
  await close(page, "Cartão de treinador");
  await saveHistory(page);
  await close(page, "Salvar dinâmica");
  await closeMenu(page);
  await page.waitForFunction(() => !!navigator.serviceWorker.controller);
  await page.waitForFunction(async () => {
    const entries = await caches.keys();
    return (await Promise.all(entries.map(async (id) => (await (await caches.open(id)).keys()).some((item) => item.url.includes("TrainerWorkspace-"))))).some(Boolean);
  });
  await page.context().setOffline(true);
  await page.reload({ waitUntil: "domcontentloaded" });
  await openMenuSection(page, "Pokédex, análises e histórico");
  await button(page, "Equipes anteriores").click();
  const history = dialog(page, "Equipes anteriores");
  await button(history, `Cartão anterior de ${name}`).click();
  await readPNG(page, history, 1200, 1138);
  await close(page, "Equipes anteriores");
  await closeMenu(page);
  await edit(page, name).click();
  await dialog(page, "Editar treinador").getByLabel("Nome do treinador").waitFor();
});

test("histórico reabre e exporta registro íntegro entre entradas inválidas", { timeout: 25000 }, async (t) => {
  const page = await open(t);
  await manual(page, "grass");
  await button(page, "Adicionar à equipe").click();
  await saveHistory(page);
  await close(page, "Salvar dinâmica");
  await closeMenu(page);
  const raw = await page.evaluate((key) => {
    const original = JSON.parse(localStorage.getItem(key));
    const corrupt = { ...original[0], id: "invalid", capacity: 999 };
    original[0].complete = true;
    original[0].teams[0].bst = { total: 999, average: 999 };
    const raw = JSON.stringify([corrupt, ...original]);
    localStorage.setItem(key, raw);
    return raw;
  }, historyKey);
  await page.reload();
  await openMenuSection(page, "Pokédex, análises e histórico");
  await button(page, "Equipes anteriores").click();
  const history = dialog(page, "Equipes anteriores");
  await history.getByText("Registros preservados para recuperação: 1.").waitFor();
  await button(history, "Cartão anterior de Jogador 1").click();
  await readPNG(page, history, 1200, 1138);
  assert.match(await history.locator(".pk-card-members").textContent(), /BST total 318/);
  assert.equal(await page.evaluate((key) => localStorage.getItem(key), historyKey), raw);
});

test("avatares aparecem no menu, no histórico e no PNG offline com o fallback de perfil antigo", async (t) => {
  const page = await open(t, { viewport: { width: 375, height: 840 } });
  await button(page, "Normal").click();
  await button(page, "Inicial").click();
  await page.evaluate((key) => {
    const game = JSON.parse(localStorage.getItem(key));
    game.players[0].trainerId = "old-leaf";
    game.trainers = [{ id: "old-leaf", name: "Jogador 1", color: "pine", region: "kanto", avatar: "leaf" }];
    localStorage.setItem(key, JSON.stringify(game));
  }, gameKey);
  await page.reload();
  const active = page.locator("#pk-round-title .pk-trainer-avatar");
  assert.equal(await active.getAttribute("data-avatar"), "leaf");
  assert.equal(await active.getAttribute("data-avatar-art"), "neutral");
  await edit(page).click();
  const editor = dialog(page, "Editar treinador");
  await editor.getByText(/avatar anterior de Leaf/).waitFor();
  await button(editor, "Salvar perfil").click();
  await editor.waitFor({ state: "hidden" });
  assert.equal((await state(page)).trainers[0].avatar, "leaf");

  await edit(page).click();
  await editor.getByRole("radio", { name: "Great Ball", exact: true }).check();
  await button(editor, "Salvar perfil").click();
  await editor.waitFor({ state: "hidden" });
  await openMenuSection(page, "Treinadores e equipes");
  const icon = button(page, "Editar perfil de Jogador 1").locator(".pk-trainer-avatar");
  assert.equal(await icon.getAttribute("data-avatar-art"), "great-ball");
  await closeMenu(page);

  await manual(page, "grass");
  await button(page, "Adicionar à equipe").click();
  await saveHistory(page);
  await close(page, "Salvar dinâmica");
  await closeMenu(page);
  await page.waitForFunction(async () => {
    if (!navigator.serviceWorker.controller) return false;
    const cached = await Promise.all((await caches.keys()).map(async (name) => (await caches.open(name)).keys()));
    return cached.flat().some(({ url }) => url.includes("TrainerWorkspace-"));
  });
  await page.context().setOffline(true);
  await page.reload({ waitUntil: "domcontentloaded" });
  await openMenuSection(page, "Pokédex, análises e histórico");
  await button(page, "Equipes anteriores").click();
  const history = dialog(page, "Equipes anteriores");
  await history.locator('.pk-snapshot-teams .pk-trainer-avatar[data-avatar-art="great-ball"]').waitFor();
  await button(history, "Cartão anterior de Jogador 1").click();
  await readPNG(page, history, 1200, 1138);
  const color = await history.locator("img.pk-card-preview").evaluate(async (image) => {
    await image.decode();
    const canvas = document.createElement("canvas");
    canvas.width = image.naturalWidth;
    canvas.height = image.naturalHeight;
    const ctx = canvas.getContext("2d");
    ctx.drawImage(image, 0, 0);
    return [...ctx.getImageData(156, 244, 1, 1).data];
  });
  assert.deepEqual(color, [40, 86, 155, 255]);
});
