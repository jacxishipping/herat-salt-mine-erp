import { createServer } from "node:http";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import next from "next";
import { fixture, projectRoot } from "./source-loader.mjs";

export async function startTestServer(t, state = fixture()) {
  const directory = await mkdtemp(path.join(tmpdir(), "herat-erp-http-test-"));
  const previous = Object.fromEntries(["DATABASE_URL", "JWT_SECRET", "ERP_STORE_PATH"].map((key) => [key, process.env[key]]));
  process.env.DATABASE_URL = "";
  process.env.JWT_SECRET = "isolated-http-regression-secret-at-least-32-characters";
  process.env.ERP_STORE_PATH = path.join(directory, "erp-store.json");
  await writeFile(process.env.ERP_STORE_PATH, JSON.stringify(state));
  const app = next({ dev: false, dir: projectRoot, hostname: "127.0.0.1", quiet: true });
  const server = createServer(app.getRequestHandler());
  t.after(async () => {
    server.closeAllConnections();
    if (server.listening) await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
    await app.close();
    await rm(directory, { recursive: true, force: true });
    for (const [key, value] of Object.entries(previous)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  });
  await app.prepare();
  await new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", resolve);
  });
  return `http://127.0.0.1:${server.address().port}`;
}
