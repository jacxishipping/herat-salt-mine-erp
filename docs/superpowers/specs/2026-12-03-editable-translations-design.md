# Editable Application Translations

## Intent

Allow the mine owner to edit application text in both the web dashboard and Windows desktop app without editing source code or rebuilding. The editor will cover interface labels, navigation, table headers, filter controls, statuses, role names, notifications, settings copy, and other user-facing copy.

## Goals

- Add a mine-owner-only Translations section to Settings.
- Support English, Dari, and Pashto.
- Search translation keys and values.
- Add, edit, and delete custom values by key.
- Save and reset customizations.
- Export and import translation catalogs.
- Apply changes immediately in the web app.
- Persist and apply translations in the Windows app.
- Safely fall back to current built-in defaults for missing or invalid values.
- Keep database records and business values separate from display translations.

## Non-goals

- Do not translate arbitrary database-generated free-text fields automatically.
- Do not add unlimited languages in the first implementation.
- Do not translate third-party content or hardware-reported raw identifiers.
- Do not allow non-owner accounts to edit translations.

## Constraints

- Preserve existing RBAC and language preference behavior.
- Use existing web Settings persistence and Windows local snapshot persistence.
- Keep all existing defaults when no customization exists.
- Validate keys and reject unsafe or oversized imports.
- Use no additional runtime packages.

## Approaches

### Runtime translation catalog (chosen)

Store custom key/value overrides in both application persistence layers. Build the web and desktop text dictionaries from built-in defaults plus saved overrides. The Settings page provides search, editable rows, reset, and import/export.

This is the only approach that allows non-developer users to change all UI text and see it take effect.

### Editable locale source files

Move all text into JSON or source dictionaries and provide file export/import. This is less convenient for operators and requires file access.

### Export-only localization spreadsheet

Generate a spreadsheet of existing text for translators. Changes still require source-code or deployment updates, so it does not satisfy the editing requirement.

## Architecture

Define stable translation keys using dotted names, for example `nav.dashboard`, `table.search`, and `status.active`. Built-in dictionaries remain the source of truth and defaults. A runtime catalog contains only overrides:

```json
{
  "en": {
    "nav.dashboard": "Executive Dashboard",
    "table.search": "Search records"
  },
  "fa": {},
  "ps": {}
}
```

### Web app

- Add `translationCatalog` to the Settings snapshot.
- Extend the existing settings API with a `translations` section.
- Restrict read/write to mine owners.
- Persist overrides in the existing settings store and PostgreSQL when available.
- Merge overrides with existing web defaults at the localization boundary.
- Replace remaining hardcoded UI copy with stable keys in phased slices.

### Windows app

- Add `TranslationCatalog` to `AppSettings` and `ErpLocalSnapshot`.
- Persist overrides through the existing local snapshot Save Settings flow.
- Merge overrides with `LocalizationService` defaults.
- Replace hardcoded XAML text bindings and C# messages with keys where practical.
- Sync or import the web catalog when Windows sync is available; local edits remain available offline.

### Settings editor

The Translations section contains:

- Language tabs: English, Dari, Pashto.
- Search across keys and values.
- A scrollable key/value table.
- Save catalog.
- Reset selected language or all languages.
- Download JSON.
- Import JSON with validation.

## Full UI Scope

The catalog covers stable UI copy rather than record data:

- Navigation and page titles.
- Buttons, form labels, placeholders, tooltips, and validation messages.
- Table headers and table toolbar labels.
- Statuses, roles, grades, destinations, and enumerated display names.
- Success, warning, error, and connection notices.
- Settings labels and section descriptions.

Business records remain editable in their existing settings or module screens.

## Data and Security

- Only `MINE_OWNER` can read or change the translation catalog.
- API and desktop validation reject non-string values and null keys.
- Imports are capped at a reasonable size and unknown keys are reported rather than silently persisted.
- Missing values fall back to built-in defaults.
- Saving a catalog creates an audit record where the existing audit infrastructure supports it.

## Verification

- Mine owner can edit and save each language.
- Non-owners cannot open or update translations.
- Search filters keys and values.
- Reset restores built-in text.
- Invalid import is rejected with a visible error.
- Web changes appear after saving/reloading.
- Windows changes appear after saving/reloading.
- Missing keys fall back to English or built-in defaults.
- Existing Settings, web build, and desktop build/tests pass.
