# Complete UI Translation Catalogs

## Intent

Make every application-authored, user-visible UI string editable in both the web ERP and the Windows desktop ERP. This extends the existing translation editors so owners can change labels and messages that are currently hardcoded in React, XAML, or view-model code.

The web and desktop catalogs remain separate. The web app continues to persist owner edits through its settings API and PostgreSQL/local server store; the Windows app continues to persist its catalog in its local settings snapshot. A change in one app does not automatically synchronize to the other.

## Goals

- Replace user-visible hardcoded text with stable catalog keys across both applications.
- Keep existing English, Dari, and Pashto wording wherever it is already defined.
- Add safe defaults for every new key in each app. Where a translation does not already exist, use the existing English text as the fallback so migrating a literal does not unexpectedly blank or change it.
- Make every catalog key searchable and editable in its app's existing translation editor.
- Preserve existing save, reset, import, export, owner authorization, and offline behavior.
- Keep translations as plain text; never interpret catalog content as HTML or markup.
- Preserve data and protocol values while translating their displayed labels.

## Out of Scope

- Sharing or synchronizing translation edits between the web and desktop apps.
- Adding user-created keys that are not referenced by application code.
- Translating customer-entered data, names, identifiers, ticket numbers, SQL/API values, logs not shown in the UI, or other domain data.
- Changing business rules, permissions unrelated to editing catalogs, layout, or navigation behavior.
- Automatically generating Dari or Pashto translations where none currently exist.

## User-Visible Text Boundary

Catalog all application-authored text rendered or announced to a user, including:

- Navigation, headings, labels, buttons, menus, tooltips, placeholders, column headers, and accessibility labels.
- Validation and confirmation prompts, dialogs, loading and empty states, toasts, errors, and status messages.
- Human-readable labels for domain enums and statuses. Keep the underlying enum/code values unchanged.
- Dynamic messages using a stable template key and explicit parameters, rather than concatenating translated fragments.

Exclude technical codes and values that must remain stable, and data originating from ERP records or users. When an existing domain value is displayed directly, add a localized presentation label without changing the stored value.

## Approaches

1. **Expand each app's existing catalog and persistence path (chosen).** Add keys to the web dictionaries and WPF localization dictionaries, migrate the corresponding UI strings to key-based lookups, and keep the existing independent editors and storage. This fits current architecture, preserves desktop offline use, and avoids adding a cross-app synchronization protocol. It does mean edits are made independently in each app.
2. **Create one shared catalog service for both apps.** This could make an edit propagate everywhere, but would require reconciling different key models, adding authenticated desktop synchronization and offline conflict handling, and changing the existing persistence boundaries. The user selected separate catalogs instead.
3. **Extract arbitrary literals automatically at runtime.** This avoids source edits but cannot reliably distinguish labels from codes, dynamic data, or non-UI text, and it provides unstable keys. It is not suitable for a complete, maintainable catalog.

## Design

### Web

- Keep the current web dictionaries and translation override utilities as the catalog source of defaults.
- Migrate React component literals to keys in the existing web dictionaries and use the existing runtime override flow.
- Represent dynamic content as format templates with values supplied separately; render all translation values as text.
- Ensure shared controls, including DataTable labels and form/dialog feedback, receive the active catalog overrides.
- Keep the current owner-only Settings API and web persistence behavior. Validate imports against known keys and existing size/value limits.

### Windows Desktop

- Expand `LocalizationService` dictionaries to include the user-visible XAML and view-model text.
- Replace literal XAML text properties with `Strings[key]` bindings and use a shared formatting helper for parameterized messages.
- Keep the existing local snapshot persistence and import/export format.
- Restrict translation editing to the mine owner, consistent with the web editor. Other roles may continue to change the application language but cannot edit or import catalog overrides.

### Catalog and Fallback Rules

- Each app owns its own keys and persisted catalog; key names need only be stable within that app.
- Catalog entries are overrides over built-in defaults. Clearing an override restores the built-in value.
- Every dictionary has the same supported languages (`en`, `fa`, `ps`) and a safe default for each referenced key.
- Unknown keys and invalid values are rejected during import/save. Empty overrides mean “use the built-in default.”
- Dynamic formatting uses named parameters or an equivalent explicit argument model. Missing parameters must not crash rendering; tests must verify that format placeholders are preserved across the defaults and overrides.

## Constraints

- Do not change the behavior or shape of existing API payloads, persisted domain records, or enum values.
- Preserve RTL direction for Dari and Pashto and the current language-selection behavior.
- Preserve the desktop app's offline-first operation; no network dependency is introduced for language selection or translation lookup.
- Keep translation catalogs out of business data exports unless they are already part of the settings export.
- Migration is broad: the WPF XAML currently contains hundreds of literal text attributes, and the web has user-visible literals across multiple modules. Implement and verify in small module-sized slices rather than one bulk rewrite.

## Verification

- Add coverage checks that every key referenced by each app exists in its built-in catalog and that supported locale dictionaries have safe defaults.
- Test override application, reset-to-default, import validation, dynamic-message formatting, and owner authorization.
- For the web app, run focused tests, the complete Node test suite, lint, and production build.
- For the desktop app, run Release build and tests; verify search/edit/reset/import/export and that non-owners cannot edit translations.
- Review rendered English, Dari, and Pashto text, including RTL presentation, before considering the migration complete.

## Remaining for the Implementation Plan

Break the migration into independently verifiable slices: catalog/formatting safeguards, shared application chrome, web module groups, desktop XAML/view-model groups, and final coverage review. Maintain a checked-in exception list only for intentional technical strings that must remain literal.
