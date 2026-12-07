import assert from "node:assert/strict";
import { test } from "node:test";
import { mkdtemp, readFile, readdir, rm } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { chromium } from "playwright-core";
import { build, preview } from "vite";
import { recordBrowserEvidence } from "./evidence.mjs";
import { securityHeaders } from "../../security-policy.mjs";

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
  t.after(async () => { await new Promise((resolve) => server.httpServer.close(resolve)); });
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined });
  const page = await browser.newPage({ reducedMotion: "reduce" });
  await recordBrowserEvidence(t, page);
  t.after(() => browser.close());
  await page.goto(`http://127.0.0.1:${server.httpServer.address().port}${base}#pokemon`);
  await page.getByRole("heading", { name: "Modo Pokémon" }).waitFor();
  const manual = page.locator(".pk-manual");
  await manual.locator("summary").click();
  await manual.getByRole("combobox", { name: "Geração" }).selectOption("1");
  await manual.getByRole("combobox", { name: "Tipo" }).selectOption("grass");
  const openHistory = page.getByRole("button", { name: "Equipes anteriores", exact: true });
  await openHistory.click();
  await page.getByText(originalText, { exact: true }).waitFor();
  await page.keyboard.press("Escape");
  await page.waitForFunction(async (name) => {
    if (!navigator.serviceWorker.controller) return false;
    return (await Promise.all((await caches.keys()).map(async (key) =>
      (await (await caches.open(key)).keys()).some((entry) => entry.url.endsWith("/" + name))))).some(Boolean);
  }, before);
  const saved = await page.evaluate((key) => localStorage.getItem(key), gameKey);

  latest = true;
  await page.evaluate(async () => { await (await navigator.serviceWorker.ready).update(); });
  await page.waitForFunction(async () => Boolean((await navigator.serviceWorker.getRegistration())?.waiting));
  await page.evaluate(() => new Promise((resolve) => {
    navigator.serviceWorker.addEventListener("controllerchange", resolve, { once: true });
    void navigator.serviceWorker.getRegistration().then((registration) => registration.waiting.postMessage("SKIP_WAITING"));
  }));
  await page.reload();
  assert.equal(await page.evaluate((key) => localStorage.getItem(key), gameKey), saved);
  assert.equal(await hasCache(page, before), false);
  await openHistory.click();
  await page.getByText(nextText, { exact: true }).waitFor();
});
