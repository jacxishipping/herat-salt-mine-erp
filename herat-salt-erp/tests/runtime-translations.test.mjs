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

test("unknown catalog keys are rejected when an allowlist is provided", () => {
  const { BUILT_IN_TRANSLATION_KEYS, validateTranslationCatalog } = loadSources().load("lib/runtime-translations.ts");
  assert.ok(BUILT_IN_TRANSLATION_KEYS.has("nav.dashboard"));
  assert.throws(
    () => validateTranslationCatalog({ en: { "unknown.key": "Value" }, fa: {}, ps: {} }, BUILT_IN_TRANSLATION_KEYS),
    /Unknown translation key/
  );
});

test("missing FA and PS overrides fall back to the English catalog", () => {
  const { mergeTranslationCatalog } = loadSources().load("lib/runtime-translations.ts");
  const defaults = { messages: { saved: "Saved {record}" } };
  const overrides = {
    en: {},
    fa: { "messages.saved": "ذخیره شد: {record}" },
    ps: {},
  };

  assert.equal(mergeTranslationCatalog(defaults, overrides, "fa")["messages.saved"], "ذخیره شد: {record}");
  assert.equal(mergeTranslationCatalog(defaults, overrides, "ps")["messages.saved"], "Saved {record}");
});

test("translation templates substitute named values and preserve missing placeholders", () => {
  const { formatTranslationTemplate } = loadSources().load("lib/runtime-translations.ts");

  assert.equal(
    formatTranslationTemplate("Saved {record} ({count}) {missing}", {
      record: "<batch-1>",
      count: 3,
    }),
    "Saved <batch-1> (3) {missing}"
  );
  assert.equal(formatTranslationTemplate("Value {toString}", {}), "Value {toString}");
});

test("built-in locale catalogs have matching keys and message placeholders", () => {
  const sources = loadSources();
  const catalogs = [
    ["TRANSLATIONS", sources.load("lib/i18n.ts").TRANSLATIONS],
    ["PHASE2_TRANSLATIONS", sources.load("lib/i18n-phase2.ts").PHASE2_TRANSLATIONS],
    ["UI_TEXT", sources.load("lib/ui-text.ts").UI_TEXT],
    ["DATA_TABLE_LABELS", sources.load("lib/data-table-labels.ts").DATA_TABLE_LABELS],
  ];
  const { flattenTranslations } = sources.load("lib/runtime-translations.ts");

  for (const [name, catalog] of catalogs) {
    const english = flattenTranslations(catalog.en);
    for (const lang of ["fa", "ps"]) {
      const localized = flattenTranslations(catalog[lang]);
      assert.deepEqual(
        Object.keys(localized).sort(),
        Object.keys(english).sort(),
        `${name} keys differ between en and ${lang}`
      );
      for (const key of Object.keys(english)) {
        const placeholders = (value) => [...value.matchAll(/\{([A-Za-z][A-Za-z0-9_]*)\}/g)]
          .map(([, placeholder]) => placeholder)
          .sort();
        assert.deepEqual(
          placeholders(localized[key]),
          placeholders(english[key]),
          `${name}.${key} placeholders differ between en and ${lang}`
        );
      }
    }
  }
});
