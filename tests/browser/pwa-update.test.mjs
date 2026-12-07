import assert from "node:assert/strict";
import { test } from "node:test";
import { mkdtemp, readFile, readdir, rm } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { setTimeout as delay } from "node:timers/promises";
import { chromium } from "playwright-core";
import { build, preview } from "vite";
import { recordBrowserEvidence } from "./evidence.mjs";
import { securityHeaders } from "../../security-policy.mjs";
import { openMenuSection } from "./pokemon-menu.mjs";

const base = process.env.BASE_PATH || "/";
const gameKey = "volta:pokemon:v1";
const originalText = "Nenhuma dinâmica salva.";
const nextText = "Nenhuma dinâmica salva nesta versão de teste.";
const mime = {
  ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8",
  ".css": "text/css", ".json": "application/json", ".webmanifest": "application/manifest+json", ".png": "image/png",
};

async function hasCache(page, file) {
  return page.evaluate(async (name) => {
    if (!navigator.serviceWorker.controller) return false;
    const urls = (await Promise.all((await caches.keys()).map(async (key) =>
      (await (await caches.open(key)).keys()).map((entry) => entry.url)))).flat();
    return urls.some((url) => url.endsWith("/" + name));
  }, file);
}

async function eventually(check, message) {
  const deadline = Date.now() + 10000;
  do {
    if (await check()) return;
    await delay(100);
  } while (Date.now() < deadline);
  assert.fail(message);
}

test("atualização invalida o chunk opcional alterado e preserva a partida", { timeout: 55000 }, async (t) => {
  const outDir = await mkdtemp(join(tmpdir(), "spin-release-test-"));
  t.after(() => rm(outDir, { recursive: true, force: true }));
  await build({
    base, build: { outDir }, plugins: [{
      name: "second-release-fixture",
      enforce: "pre",
      transform(source, id) {
        if (id.endsWith("/TrainerWorkspace.tsx")) return source.replace(originalText, nextText);
      },
    }],
  });
  const chunk = (files) => files.find((name) => /^TrainerWorkspace-.+\.js$/.test(name));
  const before = chunk(await readdir("dist/assets"));
  const after = chunk(await readdir(join(outDir, "assets")));
  assert.ok(before && after && before !== after);
  let latest = false;
  const server = await preview({ base, preview: { host: "127.0.0.1", port: 0 }, plugins: [{
    name: "served-release-fixture",
    configurePreviewServer({ middlewares }) {
      middlewares.use((request, response, next) => {
        const url = new URL(request.url, "http://127.0.0.1");
        if (!latest || !url.pathname.startsWith(base)) return next();
        const file = url.pathname.slice(base.length) || "index.html";
        if (!/^(?:assets\/|icons\/)?[\w.-]+$/.test(file) || file.includes("..")) return next();
        const ext = /\.[^.]+$/.exec(file)?.[0];
        void readFile(join(outDir, file)).then((bytes) => {
          response.writeHead(200, { ...securityHeaders, "Content-Type": mime[ext] ?? "application/octet-stream", "Cache-Control": "no-store" });
          response.end(bytes);
        }, next);
      });
    },
  }] });
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined });
  const page = await browser.newPage({ reducedMotion: "reduce" });
  page.setDefaultTimeout(10000);
  await recordBrowserEvidence(t, page);
  t.after(async () => {
    await browser.close();
    server.httpServer.closeAllConnections();
    await new Promise((resolve) => server.httpServer.close(resolve));
  });
  await page.goto(`http://127.0.0.1:${server.httpServer.address().port}${base}#pokemon`);
  await page.getByRole("heading", { name: "Modo Pokémon" }).waitFor();
  const manual = page.locator(".pk-manual");
  await manual.locator("summary").click();
  await manual.getByRole("combobox", { name: "Geração" }).selectOption("1");
  await manual.getByRole("combobox", { name: "Tipo" }).selectOption("grass");
  const openHistory = page.getByRole("button", { name: "Equipes anteriores", exact: true });
  await openMenuSection(page, "Pokédex, análises e histórico");
  await openHistory.click();
  await page.getByText(originalText, { exact: true }).waitFor();
  await page.keyboard.press("Escape");
  await eventually(() => hasCache(page, before), "A primeira versão não armazenou o histórico no cache.");
  const saved = await page.evaluate((key) => localStorage.getItem(key), gameKey);

  latest = true;
  await page.evaluate(async () => { await (await navigator.serviceWorker.ready).update(); });
  await eventually(() => page.evaluate(async () => Boolean((await navigator.serviceWorker.getRegistration())?.waiting)),
    "A segunda versão não chegou ao estado de espera.");
  assert.ok(await page.evaluate(async () => {
    const worker = (await navigator.serviceWorker.getRegistration())?.waiting;
    if (!worker) return false;
    worker.postMessage("SKIP_WAITING");
    return true;
  }));
  await eventually(async () => {
    const activated = await page.evaluate(async () => {
      const registration = await navigator.serviceWorker.getRegistration();
      return registration?.active?.state === "activated" && !registration.waiting;
    });
    return activated && !await hasCache(page, before);
  }, "A primeira versão ainda está ativa ou o chunk antigo continua no cache.");
  await page.reload();
  assert.equal(await page.evaluate((key) => localStorage.getItem(key), gameKey), saved);
  assert.equal(await hasCache(page, before), false);
  await openMenuSection(page, "Pokédex, análises e histórico");
  await openHistory.click();
  await page.getByText(nextText, { exact: true }).waitFor();
});
