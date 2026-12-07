import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";

export async function recordBrowserEvidence(t, page) {
  const root = process.env.SPIN_BROWSER_ARTIFACTS;
  if (!root) return;
  const dir = join(root, t.name.normalize("NFD").replace(/[^a-zA-Z0-9]+/g, "-").slice(0, 80));
  const entries = [];
  let pageFailed = false;
  page.on("console", (message) => entries.push(`${message.type()}: ${message.text()}`));
  page.on("pageerror", (error) => { pageFailed = true; entries.push(error.stack ?? error.message); });
  await page.context().tracing.start({ screenshots: true, snapshots: true });
  t.after(async () => {
    await mkdir(dir, { recursive: true });
    await writeFile(join(dir, "console.log"), entries.join("\n"));
    if (!t.passed || pageFailed) {
      try { await page.screenshot({ path: join(dir, "failure.png"), timeout: 5000 }); }
      catch (error) { t.diagnostic(`Captura indisponível: ${error.message}`); }
      try { await page.context().tracing.stop({ path: join(dir, "trace.zip") }); }
      catch (error) { t.diagnostic(`Trace indisponível: ${error.message}`); }
    } else await page.context().tracing.stop();
  });
}
