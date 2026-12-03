# Implementation Plan: Complete UI Translation Catalogs

Source spec: [2026-12-03-complete-ui-translation-catalogs-design.md](../docs/superpowers/specs/2026-12-03-complete-ui-translation-catalogs-design.md)

## Overview

Make all application-authored, user-visible text editable through the existing translation editors in both the web ERP and Windows desktop ERP. This extends the catalogs and persistence already in place; it does not introduce cross-app synchronization or automatically translate new entries.

## Existing Baseline

- The web app already has locale catalogs, an owner-only editor, and runtime overrides.
- The desktop app already has locale catalogs, an editor, and local persistence.
- Both apps still contain user-visible literals outside their catalogs. The desktop editor also needs the same owner-only editing restriction as the web editor.

## Architecture Decisions

- Keep web and desktop catalogs, storage, and editing flows separate.
- Use stable catalog keys for all app-authored labels, prompts, accessibility text, statuses, errors, and dynamic messages. Dynamic messages use explicit named placeholders; values are inserted as text, not markup.
- Reject unknown keys on web translation import and save while preserving structural validation of already-persisted catalogs.
- Preserve existing Dari/Pashto entries. Newly cataloged text falls back to the existing English wording; automatic translation is out of scope.
- Translate displayed status labels without changing stored business codes or identifiers.
- Preserve user-entered and business data as data, not translation entries.
- Migrate in small module slices and include coverage checks so new UI literals are not silently missed.

## Task List

### Phase 1: Catalog Guarantees
- [x] Task 1: Define web catalog completeness and safe message formatting
- [x] Task 2: Complete desktop catalog controls and owner-only editing

### Checkpoint: Catalog Guarantees
- [x] Focused web and desktop tests pass
- [x] Placeholder values are rendered safely and missing locale entries use English fallback
- [x] Desktop editor access is restricted to owners while language selection remains available

### Phase 2: Web UI Migration
- [x] Task 3: Migrate web shell and login text
- [x] Task 4: Migrate web dashboard text
- [x] Task 5: Migrate web shared forms and dialogs
- [x] Task 6: Verify editable shared data-table labels
- [x] Task 7: Migrate web operational modules
- [x] Task 8: Migrate web finance, sales, parity, and reports
- [x] Task 9: Migrate web HR/HSE, audit, and translation settings

### Checkpoint: Web UI
- [x] Web tests, lint, and production build pass
- [ ] Web migration coverage check reports no unreviewed app-authored UI literals
- [x] Existing translation overrides still update visible text at runtime

### Phase 3: Windows Desktop UI Migration
- [x] Task 10: Migrate desktop shell, navigation, login, and dashboard
- [ ] Task 11: Migrate desktop operational screens
- [ ] Task 12: Migrate desktop finance, governance, and administration screens

### Checkpoint: Desktop UI
- [x] Desktop Release tests and build pass
- [ ] Desktop migration coverage check reports no unreviewed app-authored UI literals
- [ ] Catalog reset/import and offline persistence continue to update active strings

### Phase 4: End-to-End Verification
- [ ] Task 13: Audit catalog coverage and verify both locale flows

### Checkpoint: Complete
- [ ] EN, FA, and PS retain correct fallback, directionality, and existing translations
- [ ] Owner-only edit behavior is confirmed in both apps
- [ ] Web and desktop acceptance criteria are met without changing business data or stored identifiers

## Task Details and Dependencies

| Task | Scope | Dependencies |
|---|---|---|
| 1 | Web catalog key coverage, fallback, placeholder-safe formatting, and write-time key allowlisting | None |
| 2 | Desktop catalog fallback/formatting, editor authorization, and import/reset behavior | None |
| 3 | Web shell and login | 1 |
| 4 | Web dashboard text; verify service-worker registration has no prompt UI | 1 |
| 5 | Web shared forms and dialogs | 1 |
| 6 | Shared data-table search/filter labels and runtime override coverage | 1 |
| 7 | Web weighbridge, extraction, and processing/inventory | 1 |
| 8 | Web finance/sales, parity, and reports | 1 |
| 9 | Web HR/HSE, audit, and settings | 1 |
| 10 | Desktop shell, navigation, login, and dashboard | 2 |
| 11 | Desktop operational screens | 2 |
| 12 | Desktop finance, governance, and administration screens | 2 |
| 13 | Cross-app literal audit and locale-flow verification | 1-12 |

## Risks and Mitigations

| Risk | Impact | Mitigation |
|---|---|---|
| Large UI surfaces hide text in accessibility attributes, tooltips, validation, and dynamic messages | Some text remains uneditable | Audit the full scoped surface, add catalog-coverage tests, and track intentional technical literals in a narrow exception list |
| Placeholder or catalog-key drift breaks dynamic messages | Incorrect or incomplete runtime text | Add tests for key parity and placeholder preservation/formatting |
| Desktop XAML and view-model strings use different localization paths | Inconsistent translations or updates | Reuse the desktop localization service and verify active updates, reset/import, and persistence |
| RTL behavior changes while labels are migrated | Layout or usability regressions | Verify FA/PS directionality and representative screens at the end of each app phase |
| Previously translated values are overwritten during migration | Loss of user edits | Preserve catalog values, use English fallback only for missing entries, and test import/reset/persistence paths |

## Open Questions

- None. Scope and platform boundaries are defined in the approved design.
