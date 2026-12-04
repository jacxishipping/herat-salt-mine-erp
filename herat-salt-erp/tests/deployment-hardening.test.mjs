import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import ts from "typescript";
import { loadSources, projectRoot } from "./helpers/source-loader.mjs";

// Regression coverage for the deployment hardening work: an honest health
// check, security headers, a non-root container, and a fail-loud Kanta bridge.

const nextServer = {
  NextResponse: {
    json: (body, init) => ({ body, status: init?.status ?? 200 }),
  },
};

function healthRoute(db) {
  return loadSources({
    mocks: { "next/server": nextServer, "@/lib/db": { checkPostgresHealth: async () => db } },
  }).load("app/api/v1/health/route.ts");
}

test("the health check reports degraded and 503 when the database is unreachable", async () => {
  const route = healthRoute({ connected: false, mode: "IN_MEMORY_FALLBACK", error: "database unreachable" });
  const response = await route.GET();

  assert.equal(response.status, 503);
  assert.equal(response.body.status, "DEGRADED");
  assert.equal(response.body.database.connected, false);
});

test("the health check reports OK and 200 when the database answers", async () => {
  const route = healthRoute({ connected: true, mode: "POSTGRESQL" });
  const response = await route.GET();

  assert.equal(response.status, 200);
  assert.equal(response.body.status, "OK");
});

test("security headers are configured for every route", async () => {
  const file = path.join(projectRoot, "next.config.ts");
  const { outputText } = ts.transpileModule(fs.readFileSync(file, "utf8"), {
    fileName: file,
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  });
  const loaded = { exports: {} };
  vm.runInNewContext(`(function(exports, module) {${outputText}\n})`, { exports: loaded.exports, module: loaded, process })(loaded.exports, loaded);
  const config = loaded.exports.default;

  assert.equal(config.poweredByHeader, false);

  const rules = await config.headers();
  const rule = rules.find((entry) => entry.source === "/:path*");
  assert.ok(rule, "a catch-all header rule must exist");

  const headers = Object.fromEntries(rule.headers.map((header) => [header.key.toLowerCase(), header.value]));
  assert.equal(headers["x-content-type-options"], "nosniff");
  assert.equal(headers["x-frame-options"], "DENY");
  assert.equal(headers["referrer-policy"], "no-referrer");
  assert.match(headers["content-security-policy"], /default-src 'self'/);
  assert.match(headers["content-security-policy"], /frame-ancestors 'none'/);
  assert.match(headers["content-security-policy"], /object-src 'none'/);
  // The weighbridge screen fetches live weights from the local Kanta bridge,
  // which is a different origin. A bare connect-src 'self' silently breaks it.
  assert.match(
    headers["content-security-policy"],
    /connect-src 'self' http:\/\/127\.0\.0\.1:4100/,
    "the Kanta bridge origin must be reachable from the weighbridge screen"
  );
});

test("the container runs as a non-root user and health-checks itself", () => {
  const dockerfile = fs.readFileSync(path.join(projectRoot, "Dockerfile"), "utf8");

  assert.match(dockerfile, /^USER node$/m, "the runtime stage must drop to the node user");
  assert.match(dockerfile, /^HEALTHCHECK /m, "the container must declare a health check");
  assert.match(dockerfile, /\/api\/v1\/health/, "the health check must hit the real health endpoint");
  assert.match(dockerfile, /chown -R node:node \/app\/data/, "the data volume must be writable by node");
});

test("the Kanta bridge refuses to invent weights when the scale is absent", () => {
  const script = path.join(projectRoot, "scripts", "kanta-serial-bridge.mjs");
  const result = spawnSync(process.execPath, [script], {
    env: { ...process.env, KANTA_SERIAL_PORT: path.join(projectRoot, "no-such-scale-device"), KANTA_SIMULATE: "" },
    encoding: "utf8",
    timeout: 20_000,
  });

  assert.equal(result.status, 1, "a missing device must be a hard failure");
  assert.match(result.stderr, /not found/);
});

test("the Kanta bridge only allows configured origins", () => {
  const source = fs.readFileSync(path.join(projectRoot, "scripts", "kanta-serial-bridge.mjs"), "utf8");

  assert.doesNotMatch(source, /Access-Control-Allow-Origin", "\*"/, "wildcard CORS must not come back");
  assert.match(source, /KANTA_ALLOWED_ORIGINS/);
  assert.match(source, /Vary", "Origin"/);
});
