import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { chromium } from "playwright-core";
import { preview } from "vite";
import { closeMenu, menu, openMenuSection } from "./pokemon-menu.mjs";

const base = process.env.BASE_PATH || "/";
const key = "volta:pokemon:v1";
let browser, server, url;
before(async () => {
  server = await preview({ base, preview: { host: "127.0.0.1", port: 0 } });
  url = `http://127.0.0.1:${server.httpServer.address().port}${base}#pokemon`;
  browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined });
});
after(async () => {
  await browser?.close();
  server?.httpServer.closeAllConnections();
  if (server) await new Promise((resolve) => server.httpServer.close(resolve));
});

const button = (page, name) => page.getByRole("button", { name, exact: true });
const saved = (page) => page.evaluate((key) => localStorage.getItem(key), key);

async function open(t) {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, reducedMotion: "reduce" });
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.setDefaultTimeout(10000);
  t.after(async () => { await page.close(); assert.deepEqual(errors, []); });
  await page.addInitScript(() => { crypto.getRandomValues = (array) => { array.fill(0); return array; }; });
  await page.goto(url);
  await button(page, "Menu Pokémon").waitFor();
  return page;
}

test("menu agrupa os destinos, mantém o giro salvo e devolve o foco no teclado", async (t) => {
  const page = await open(t);
  await button(page, "Girar geração").click();
  const before = await saved(page);
  const opener = button(page, "Menu Pokémon");
  assert.equal(await opener.getAttribute("aria-expanded"), "false");
  await opener.focus();
  await page.keyboard.press("Enter");
  const drawer = menu(page);
  await drawer.waitFor();
  assert.equal(await page.locator(".pk-header-menu").getAttribute("aria-expanded"), "true");
  assert.equal(await button(drawer, "Fechar menu").evaluate((el) => el === document.activeElement), true);
  for (const group of ["Dinâmica", "Experiência", "Jogadores", "Biblioteca"]) {
    await drawer.getByRole("heading", { name: group, exact: true }).waitFor();
  }
  for (const section of ["Modos de desafio", "Filtros e configurações", "Aparência e experiência", "Temas regionais",
    "Treinadores e equipes", "Itens e poderes especiais", "Pokédex, análises e histórico"]) {
    await openMenuSection(page, section);
    assert.equal(await drawer.getByRole("heading", { name: "Menu Pokémon" }).evaluate((el) => el === document.activeElement), true);
  }
  const dex = button(drawer, "Abrir Pokédex");
  await dex.click();
  const dexPanel = page.getByRole("dialog", { name: "Pokédex", exact: true });
  await dexPanel.waitFor();
  await page.keyboard.press("Escape");
  await dexPanel.waitFor({ state: "hidden" });
  assert.equal(await dex.evaluate((el) => el === document.activeElement), true);
  await page.keyboard.press("Escape");
  await drawer.waitFor({ state: "hidden" });
  await page.waitForFunction(() => document.querySelector(".pk-header-menu").getAttribute("aria-expanded") === "false");
  assert.equal(await opener.evaluate((el) => el === document.activeElement), true);
  assert.equal(await saved(page), before);
});

test("estação é responsiva, mantém a etapa ativa e permite trocar o tema sem mexer no sorteio", async (t) => {
  const page = await open(t);
  await button(page, "Normal").click();
  const wheels = page.locator(".pk-wheel-card:visible");
  for (const width of [320, 375, 430, 768, 1024, 1280, 1366, 1440, 1920]) {
    await page.setViewportSize({ width, height: 900 });
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), `Overflow em ${width}px`);
    assert.equal(await wheels.count(), width <= 800 ? 1 : 3);
    if (width >= 1280) assert.ok(await wheels.first().locator(".wheel-frame").evaluate((el) => el.offsetWidth >= 300));
  }
  await page.setViewportSize({ width: 320, height: 900 });
  const headerFitsWithWideFont = await page.evaluate(() => {
    const root = document.documentElement;
    root.style.fontFamily = '"DejaVu Sans", sans-serif';
    const fits = root.scrollWidth <= innerWidth + 1;
    root.style.removeProperty("font-family");
    return fits;
  });
  assert.ok(headerFitsWithWideFont, "Cabeçalho de 320px ultrapassa a viewport com DejaVu Sans");
  const theme = () => page.evaluate(() => ({
    canvas: getComputedStyle(document.documentElement).backgroundColor,
    accent: getComputedStyle(document.querySelector(".pk-page")).getPropertyValue("--pk-region-accent"),
  }));
  const volta = await theme();
  await openMenuSection(page, "Temas regionais");
  await menu(page).getByRole("radio", { name: "Kanto", exact: true }).press("Space");
  const kanto = await theme();
  assert.equal(kanto.canvas, volta.canvas);
  assert.notEqual(kanto.accent, volta.accent);
  await closeMenu(page);
  const before = await saved(page);
  const typeWheel = page.locator('.pk-wheel-card[data-step="type"]');
  assert.equal(await typeWheel.getAttribute("data-theme"), "great");
  await openMenuSection(page, "Aparência e experiência");
  const options = menu(page).getByRole("group", { name: "Roleta de Tipo" });
  await options.getByRole("radio", { name: "Tradicional", exact: true }).press("Space");
  assert.equal(await typeWheel.getAttribute("data-theme"), "classic");
  await options.getByRole("radio", { name: "Great Ball", exact: true }).press("Space");
  await closeMenu(page);
  assert.equal(await typeWheel.getAttribute("data-theme"), "great");
  assert.equal(await saved(page), before);
  await page.setViewportSize({ width: 375, height: 900 });
  await button(page, "Girar geração").click();
  await button(page, "Girar tipo").waitFor();
  assert.equal(await wheels.first().getAttribute("data-step"), "type");
  assert.match(await page.getByRole("list", { name: "Etapas do sorteio" }).textContent(), /Kanto/);
});

test("captura ocupa a estação, permite pular e mantém o resultado depois de recarregar", async (t) => {
  const page = await open(t);
  await page.setViewportSize({ width: 430, height: 900 });
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.getByText("Usar geração e tipo de outra roleta", { exact: true }).click();
  const manual = page.locator(".pk-manual");
  await manual.getByRole("combobox", { name: "Geração" }).selectOption("1");
  await manual.getByRole("combobox", { name: "Tipo" }).selectOption("grass");
  const skip = button(page, "Pular animação");
  await skip.waitFor();
  const led = page.locator(".pk-capture-ball .pk-ball > span");
  assert.equal(await led.evaluate((element) => getComputedStyle(element, "::after").animationName), "pk-capture-led");
  assert.equal(await page.locator(".pk-wheel-card:visible").count(), 0);
  await skip.focus();
  await page.keyboard.press("Enter");
  const confirm = button(page, "Adicionar à equipe");
  assert.equal(await confirm.evaluate((el) => el === document.activeElement), true);
  assert.equal(await led.count(), 0);
  const result = JSON.parse(await saved(page)).round.result;
  await page.reload({ waitUntil: "domcontentloaded" });
  await confirm.click();
  assert.equal(JSON.parse(await saved(page)).players[0].team[0].pokemonId, result);
  await page.getByRole("heading", { name: "Vez de Jogador 2" }).waitFor();
});

test("Clássico alterna jogadores e explica como recuperar uma combinação sem candidatos", async (t) => {
  const page = await open(t);
  await page.setViewportSize({ width: 430, height: 900 });
  await button(page, "Sortear automaticamente").click();
  const initial = button(page, "Adicionar à equipe");
  await initial.click();
  await page.getByRole("heading", { name: "Vez de Jogador 2" }).waitFor();
  await button(page, "Normal").click();
  await page.getByText("Usar geração e tipo de outra roleta", { exact: true }).click();
  const manual = page.locator(".pk-manual");
  await manual.getByRole("combobox", { name: "Geração" }).selectOption("1");
  await manual.getByRole("combobox", { name: "Tipo" }).selectOption("dark");
  await page.getByText(/Nenhum Pokémon elegível para esta combinação/).waitFor();
  assert.ok(await button(page, "Girar pokémon").isDisabled());
  await button(page, "Reiniciar rodada").click();
  await button(page, "Girar geração").waitFor();
  await button(page, "Sortear automaticamente").click();
  await initial.waitFor();
  await page.getByRole("region", { name: "Resultado do sorteio" }).getByRole("button", { name: "Ver na Pokédex" }).click();
  await page.getByRole("dialog", { name: "Pokédex", exact: true }).waitFor();
  await page.keyboard.press("Escape");
  await initial.click();
  assert.deepEqual(JSON.parse(await saved(page)).players.map(({ team }) => team.length), [1, 1]);
});

test("a entrada tradicional reutiliza a Poké Ball e os controles têm ícones e área de toque", async (t) => {
  const page = await open(t);
  const canvas = () => page.evaluate(() => getComputedStyle(document.documentElement).backgroundColor);
  const pokemonCanvas = await canvas();
  await button(page, "Voltar às roletas").click();
  assert.notEqual(await canvas(), pokemonCanvas);
  const entrance = button(page, "Modo Pokémon");
  await entrance.locator('.pk-ball[data-ball="poke"]').waitFor();
  await entrance.click();
  await page.getByRole("heading", { name: "Modo Pokémon", exact: true }).locator('.pk-ball[data-ball="poke"]').waitFor();
  await page.setViewportSize({ width: 320, height: 800 });
  const actions = page.locator(".pk-header-actions button");
  assert.ok(await actions.evaluateAll((buttons) => {
    const color = getComputedStyle(document.querySelector(".pk-header h1")).color;
    return buttons.every((control) =>
      getComputedStyle(control).color === color && getComputedStyle(control.querySelector("svg")).color === color);
  }));
  assert.deepEqual(await actions.evaluateAll((buttons) => buttons.map((control) => [
    control.getBoundingClientRect().height,
    control.querySelector("svg")?.getAttribute("aria-hidden"),
  ])), [[44, "true"], [44, "true"], [44, "true"]]);
});

test("rótulos radiais preservam o setor e só se reorientam após o giro ou ao restaurar o resultado", async (t) => {
  const page = await open(t);
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.addInitScript(() => {
    const paints = new WeakMap();
    window.wheelPaints = paints;
    const clear = CanvasRenderingContext2D.prototype.clearRect;
    const fill = CanvasRenderingContext2D.prototype.fillText;
    CanvasRenderingContext2D.prototype.clearRect = function (...args) {
      paints.set(this.canvas, []);
      return clear.apply(this, args);
    };
    CanvasRenderingContext2D.prototype.fillText = function (text, x, y, maxWidth) {
      const labels = paints.get(this.canvas);
      if (labels) {
        const { a, b } = this.getTransform();
        labels.push({ text, x, a, b });
      }
      return fill.call(this, text, x, y, maxWidth);
    };
  });
  await page.reload();
  const wheel = page.locator('[data-step="generation"] canvas');
  const read = () => wheel.evaluate((canvas) => {
    const labels = window.wheelPaints.get(canvas);
    const rotation = new DOMMatrix(getComputedStyle(canvas).transform);
    return {
      labels,
      baselines: labels.map(({ a, b }) => rotation.a * a + rotation.c * b),
      anchors: labels.map(({ a, b, x }) => [Math.round(a * x), Math.round(b * x)]),
      pointer: labels.map(({ a, b, x }) => [
        Math.round((rotation.a * a + rotation.c * b) * x),
        Math.round((rotation.b * a + rotation.d * b) * x),
      ]),
    };
  });
  const initial = await read();
  assert.equal(initial.labels.length, 9);
  assert.ok(initial.baselines.every((cosine) => cosine >= -0.00001));
  await button(page, "Girar geração").click();
  await page.waitForFunction(() => {
    const canvas = document.querySelector('[data-step="generation"] .is-spinning canvas');
    return canvas?.style.transform !== "rotate(0deg)" && canvas;
  });
  assert.deepEqual((await read()).labels, initial.labels);
  await page.locator('[data-step="generation"][data-state="complete"]').waitFor();
  const settled = await read();
  assert.ok(settled.baselines.every((cosine) => cosine >= -0.00001));
  assert.deepEqual(settled.anchors, initial.anchors);
  const result = await page.locator('[data-step="generation"] .pk-wheel-result').textContent();
  const picked = settled.labels.findIndex(({ text }) => text === result);
  assert.ok(picked >= 0);
  assert.deepEqual(settled.pointer[picked], [0, -427]);
  await page.reload();
  assert.deepEqual(await read(), settled);
});
