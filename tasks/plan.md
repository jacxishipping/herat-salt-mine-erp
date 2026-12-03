# Implementation Plan: Editable Application Translations

Source spec: `docs/superpowers/specs/2026-12-03-editable-translations-design.md`

## Overview

Add a mine-owner-only runtime translation catalog that covers the web and Windows UI, with English, Dari, and Pashto overrides, search, reset, import/export, and safe built-in fallbacks.

## Architecture Decisions

- Keep built-in dictionaries as defaults and persist only overrides.
- Use stable dotted keys so translations are searchable and independent of layout.
- Merge overrides at localization boundaries rather than editing UI modules directly.
- Reuse web Settings RBAC and persistence patterns.
- Reuse Windows local snapshot persistence and localization dictionaries.
- Migrate remaining hardcoded web text and XAML text incrementally.

## Task List

### Phase 1: Catalog Foundation
- [x] Task 1: Define shared web catalog types and merge/fallback logic.
- [x] Task 2: Persist web overrides in the settings store and PostgreSQL.
- [x] Task 3: Add Settings API read/write validation for the `translations` section.

### Checkpoint: Catalog Foundation
- [x] Web catalog tests pass.
- [x] Missing keys fall back safely.
- [x] Non-owner API requests are denied.

### Phase 2: Web Editor and Runtime
- [x] Task 4: Add a searchable Translations editor to web Settings.
- [x] Task 5: Add save/reset/import/export and inline validation.
- [ ] Task 6: Migrate primary navigation, shared controls, table labels, and status names to catalog keys.
- [ ] Task 7: Continue migrating remaining web module text in small verified slices.

### Checkpoint: Web Runtime
- [x] Mine owner can edit and restore all three languages.
- [x] Web build, lint, and tests pass.
- [x] Custom text appears after save/reload.

### Phase 3: Windows Catalog and Editor
- [x] Task 8: Add translation overrides to Windows app settings and local snapshot.
- [x] Task 9: Merge overrides in `LocalizationService`.
- [x] Task 10: Add a searchable Windows Translations editor with reset/import/export.
- [ ] Task 11: Replace primary WPF bindings and remaining localized hardcoded text in verified slices.

### Checkpoint: Windows Runtime
- [x] Windows build and tests pass.
- [x] Custom text appears after Save All Settings/reload.
- [x] Existing offline snapshot behavior remains intact.

### Phase 4: Full Verification
- [x] Task 12: Verify no non-owner can edit translations.
- [x] Task 13: Verify import validation, fallback, and audit behavior.
- [x] Task 14: Review the final diff and update documentation.

### Checkpoint: Complete
- [x] Web build, lint, and tests pass.
- [x] Windows build and tests pass.

## Risks and Mitigations

| Risk | Impact | Mitigation |
|---|---|---|
| Migrating every hardcoded string is a large diff | High | Use catalog keys in shared and high-traffic surfaces first, then module slices. |
| PostgreSQL and local store can diverge | Medium | Use the existing settings snapshot model and refresh/save transaction patterns. |
| Unknown import keys could hide mistakes | Medium | Reject unknown keys or report them clearly without changing the catalog. |
| Windows cannot bind dynamic dictionary values everywhere | Medium | Centralize text resolution and bind keys to resolved values. |
| Translation editing can alter security labels | Medium | Restrict edits to mine owner; allow reset and audit changes. |
