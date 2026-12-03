import test from "node:test";
import assert from "node:assert/strict";
import { loadSources } from "./helpers/source-loader.mjs";

test("translation overrides merge over nested built-in defaults", () => {
  const { mergeTranslationCatalog } = loadSources().load("lib/runtime-translations.ts");
  const result = mergeTranslationCatalog(
    { nav: { dashboard: "Executive Dashboard" }, table: { search: "Search" } },
    { en: { "nav.dashboard": "Operations Dashboard" }, fa: {}, ps: {} },
    "en"
  );
  assert.equal(result["nav.dashboard"], "Operations Dashboard");
  assert.equal(result["table.search"], "Search");
});

test("missing keys return a safe fallback", () => {
  const { translate } = loadSources().load("lib/runtime-translations.ts");
  assert.equal(
    translate({ nav: { dashboard: "Dashboard" } }, { en: {}, fa: {}, ps: {} }, "en", "nav.missing", "Not available"),
    "Not available"
  );
});

test("nested runtime overrides update a built-in dictionary", () => {
  const { applyTranslationOverrides } = loadSources().load("lib/runtime-translations.ts");
  const result = applyTranslationOverrides(
    { nav: { dashboard: "Executive Dashboard" }, table: { search: "Search" } },
    { "nav.dashboard": "Operations Dashboard" }
  );
  assert.equal(result.nav.dashboard, "Operations Dashboard");
  assert.equal(result.table.search, "Search");
});

test("invalid catalog values are rejected", () => {
  const { validateTranslationCatalog } = loadSources().load("lib/runtime-translations.ts");
  assert.throws(
    () => validateTranslationCatalog({ en: { "nav.dashboard": 42 }, fa: {}, ps: {} }),
    /must be a string/
  );
  assert.throws(
    () => validateTranslationCatalog({ en: { "bad key": "Value" }, fa: {}, ps: {} }),
    /Invalid translation key/
  );
});
