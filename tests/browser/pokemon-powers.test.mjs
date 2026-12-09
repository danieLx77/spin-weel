import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { mkdir } from "node:fs/promises";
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
const inventory = (page, number = 1) => page.locator(".pk-inventory").nth(number - 1);
const snapshot = (page) => page.evaluate((key) => JSON.parse(localStorage.getItem(key)), key);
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
async function challenge(page, name) {
  const config = page.locator(".pk-challenge-config");
  await openMenuSection(page, "Modos de desafio");
  const radio = config.getByRole("radio", { name, exact: true });
  await radio.focus();
  await page.keyboard.press("Space");
  assert.equal(await radio.isChecked(), true);
}

test("preset personalizado recupera quantidades e Nuzlocke bloqueia a ativação dos poderes", async (t) => {
  const page = await newPage(t);
  await enable(page);
  await challenge(page, "Nuzlocke");
  await button(page, "Iniciar Nuzlocke").click();
  await openMenuSection(page, "Itens e poderes especiais");
  if (await inventory(page).getAttribute("open") === null) await inventory(page).locator("summary").click();
  assert.equal(await inventory(page).getByRole("button", { name: /^Usar / }).count(), 0);
  assert.match(await inventory(page).textContent(), /formação de todas as equipes/);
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
