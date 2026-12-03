import test from "node:test";
import assert from "node:assert/strict";
import { loadSources } from "./helpers/source-loader.mjs";

test("refreshing without PostgreSQL preserves locally persisted translations", async () => {
  const translationCatalog = {
    en: { "nav.dashboard": "Operations" },
    fa: {},
    ps: {},
  };
  const state = { translationCatalog, appSettings: null, operators: [] };
  const settingsDb = {
    readAppSettings: async () => null,
    readTranslationCatalog: async () => null,
    readOperators: async () => [],
  };
  const sources = loadSources({
    state,
    mocks: {
      "@/lib/db": {},
      "@/lib/settings-db": settingsDb,
      "@/lib/server-store": { erpStore: state, persistErpStore: () => {} },
    },
  });

  await sources.load("lib/settings-store.ts").refreshSettingsStore();

  assert.deepEqual(state.translationCatalog, translationCatalog);
});

test("reading translations without PostgreSQL reports no database catalog", async () => {
  const { readTranslationCatalog } = loadSources({
    mocks: { "@/lib/db": { getPgPool: () => null } },
  }).load("lib/settings-db.ts");

  assert.equal(await readTranslationCatalog(), null);
});

test("saving translations rejects keys that are not in the built-in catalog", async () => {
  const { saveTranslationSettings } = loadSources({
    mocks: {
      "@/lib/settings-db": {},
      "@/lib/server-store": { erpStore: {}, persistErpStore: () => {} },
    },
  }).load("lib/settings-store.ts");

  await assert.rejects(
    saveTranslationSettings(
      { id: "owner", role: "MINE_OWNER" },
      { en: { "unknown.key": "Value" }, fa: {}, ps: {} }
    ),
    /Unknown translation key/
  );
});
