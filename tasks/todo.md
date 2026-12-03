# Complete UI Translation Catalogs

This task list extends the existing web and desktop translation editors to cover all application-authored UI text. Existing catalog/editor foundations are already present; the remaining scope is catalog guarantees, missing UI text, and verification.

## Phase 1: Catalog Guarantees

### Task 1: Define web catalog completeness and safe message formatting

**Description:** Establish web catalog key and placeholder rules, preserve English fallback for missing locale values, and reject unknown keys on translation writes.

**Acceptance criteria:**
- [x] Catalog entries use stable keys; dynamic templates retain and safely substitute named placeholders.
- [x] Missing Dari/Pashto entries use the existing English text without changing existing translations.
- [x] Unknown keys are rejected on save while existing persisted catalogs remain structurally readable.
- [x] Tests detect catalog-key and placeholder mismatches.

**Verification:**
- [x] `node --test tests/runtime-translations.test.mjs tests/settings-store-translations.test.mjs`

**Dependencies:** None

**Files likely touched:** `runtime-translations.ts`, `settings-store.ts`, `settings-db.ts`, translation tests
**Estimated scope:** Medium

### Task 2: Complete desktop catalog controls and owner-only editing

**Description:** Align desktop translation editing with the web owner-only policy and verify fallback, placeholder formatting, import/reset, active updates, and offline persistence.

**Acceptance criteria:**
- [x] Only owners can edit/import/reset catalog values; other users can still select a language.
- [x] Missing locale values fall back to English, and dynamic values are inserted as text.
- [x] Import/reset and local persistence update the active localized strings.

**Verification:**
- [x] `dotnet test herat-salt-erp-win.tests/HeratSaltErp.Tests.csproj --configuration Release`

**Dependencies:** None

**Files likely touched:** `herat-salt-erp-win/Services/LocalizationService.cs`, `herat-salt-erp-win/ViewModels/MainViewModel.cs`, `herat-salt-erp-win/MainWindow.xaml`, desktop localization tests
**Estimated scope:** Medium

### Checkpoint: Catalog Guarantees
- [x] Tasks 1 and 2 focused tests pass.
- [x] Desktop edit controls are owner-gated; language selection remains available to other users.

## Phase 2: Web UI Migration

### Task 3: Migrate web shell and login text

**Description:** Move the app shell, navigation, login, and related accessibility and feedback text into the web catalogs.

**Acceptance criteria:**
- [x] All application-authored visible and accessibility text in the scoped shell/login components is catalog-backed.
- [x] Existing locale switching and owner overrides update these strings at runtime.
- [x] No business codes, user-entered values, or technical identifiers are added to the catalog.

**Verification:**
- [x] Run focused web translation and interface tests.

**Dependencies:** Task 1

**Files likely touched:** `ErpShell.tsx`, `LoginModal.tsx`, web catalog files, focused web tests
**Estimated scope:** Medium

### Task 4: Migrate web dashboard text

**Description:** Catalog dashboard UI text, dynamic status, chart tooltips, and accessibility labels. The service-worker registrar does not render an install prompt, so this task does not add one.

**Acceptance criteria:**
- [x] Dashboard UI text is editable through the existing web translation editor.
- [x] Dynamic messages use stable templates and preserve runtime values.
- [x] Service-worker registration behavior is unchanged; no new install prompt is introduced.

**Verification:**
- [x] Run focused web translation and interface tests.

**Dependencies:** Task 1

**Files likely touched:** `ExecutiveDashboard.tsx`, `SwRegistrar.tsx`, web catalog files, focused web tests
**Estimated scope:** Medium

### Task 5: Migrate web shared forms and dialogs

**Description:** Ensure shared async form messages use the active locale and editable UI_TEXT overrides. Dialog accessible labels remain supplied by their caller; no dialog call sites currently exist.

**Acceptance criteria:**
- [x] Shared async form status and fallback-error messages are editable through UI_TEXT.
- [x] Dialog accessible labels are caller-supplied; shared form submission/error behavior is unchanged.
- [x] Existing locale switching and owner overrides update shared form messages at runtime.

**Verification:**
- [x] `node --test tests/interface.test.mjs` and translation catalog tests.

**Dependencies:** Task 1

**Files likely touched:** `AsyncForm.tsx`, `Dialog.tsx`, web catalog files, focused web tests

**Estimated scope:** Medium

### Task 6: Verify editable shared data-table labels

**Description:** Verify the shared table's search, filter, pagination, empty-state, and accessibility text is catalog-backed and responds to owner overrides. Module-specific titles, headers, and status display are migrated with their owning module tasks.

**Acceptance criteria:**
- [x] Shared table labels and search/filter text are editable through the existing translation editor.
- [x] Search/filter behavior remains unchanged; controls follow the active locale and owner overrides.
- [x] Module-specific status labels remain in their owning module scope, with stored codes unchanged.

**Verification:**
- [x] `node --test tests/data-table.test.mjs tests/interface.test.mjs`

**Dependencies:** Task 1

**Files likely touched:** `DataTable.tsx`, data-table catalog, focused web tests

**Estimated scope:** Small

### Task 7: Migrate web operational modules

**Description:** Catalog user-facing text in weighbridge, extraction, and processing/inventory flows, including statuses and dynamic feedback.

**Acceptance criteria:**
- [x] All scoped labels, prompts, validation, status labels, errors, and accessibility text are catalog-backed.
- [x] Stored status codes and operational data remain unchanged.
- [x] Existing English fallback and runtime overrides work for new entries.

**Verification:**
- [x] Run focused web translation and interface tests.

**Dependencies:** Task 1

**Files likely touched:** `WeighbridgeModule.tsx`, `ExtractionModule.tsx`, `ProcessingInventoryModule.tsx`, web catalog files, focused web tests

**Estimated scope:** Medium

### Task 8: Migrate web finance, sales, parity, and reports

**Description:** Catalog user-facing text in finance/sales, parity modules, and reporting flows without translating financial data or stored identifiers.

**Acceptance criteria:**
- [x] Scoped headings, controls, status labels, prompts, errors, and accessibility text are catalog-backed.
- [x] Monetary values, user-entered data, and stored codes retain their existing formatting and meaning.
- [x] Runtime locale changes and owner overrides update the catalog-backed text.

**Verification:**
- [x] Run focused web translation and interface tests.

**Dependencies:** Task 1

**Files likely touched:** `FinanceSalesModule.tsx`, `ParityModules.tsx`, `ReportsModule.tsx`, web catalog files, focused web tests

**Estimated scope:** Medium

### Task 9: Migrate web HR/HSE, audit, and translation settings

**Description:** Catalog user-facing text in HR/HSE, audit, and the translation-settings experience.

**Acceptance criteria:**
- [x] Scoped labels, actions, confirmations, empty states, errors, and accessibility text are catalog-backed.
- [x] Role restrictions and audit behavior remain intact.
- [x] Existing translation import, reset, and persistence behavior is preserved.

**Verification:**
- [x] Run focused web translation and settings-store tests.

**Dependencies:** Task 1

**Files likely touched:** `HrHseModule.tsx`, `AuditLogModule.tsx`, `SettingsModule.tsx`, web catalog files, focused web tests

**Estimated scope:** Medium

### Checkpoint: Web UI
- [x] `node --test tests/*.test.mjs` passes.
- [x] `npm run lint` and `npm run build` pass from `herat-salt-erp`.
- [ ] Catalog-coverage check has no unreviewed web UI literals.

## Phase 3: Windows Desktop UI Migration

### Task 10: Migrate desktop shell, navigation, login, and dashboard

**Description:** Replace scoped WPF literals and view-model messages with catalog-backed strings.

**Acceptance criteria:**
- [x] Shell, navigation, login, dashboard, tooltips, and accessibility text are editable from the desktop translation editor.
- [x] Locale switching updates active strings without changing authorization or navigation behavior.
- [x] Existing translations and English fallback are preserved.

**Verification:**
- [x] `dotnet test herat-salt-erp-win.tests/HeratSaltErp.Tests.csproj --configuration Release` (11 passed).
- [x] `dotnet build herat-salt-erp-win/HeratSaltErp.csproj --configuration Release --no-restore`.

**Dependencies:** Task 2

**Files likely touched:** `herat-salt-erp-win/MainWindow.xaml`, `herat-salt-erp-win/ViewModels/MainViewModel.cs`, `herat-salt-erp-win/Services/LocalizationService.cs`, desktop tests

**Estimated scope:** Medium

### Task 11: Migrate desktop operational screens

**Description:** Catalog text across desktop weighbridge, extraction, processing, quality, inventory, and related operational flows.

**Acceptance criteria:**
- [ ] Scoped labels, prompts, status labels, errors, dynamic messages, and accessibility text are catalog-backed.
- [ ] Business codes, records, and workflow behavior remain unchanged.
- [ ] Locale switching and active overrides update the operational screens.

**Verification:**
- [ ] Run focused desktop localization tests and build.

**Dependencies:** Task 2

**Files likely touched:** `MainWindow.xaml`, `MainViewModel.cs`, `LocalizationService.cs`, desktop localization tests

**Estimated scope:** Medium

### Task 12: Migrate desktop finance, governance, and administration screens

**Description:** Catalog remaining finance, sales, reporting, HR/HSE, audit, settings, and administration text.

**Acceptance criteria:**
- [ ] All scoped app-authored text is editable; entered/business data and stored identifiers remain data.
- [ ] Owner-only translation editing, import/reset, audit behavior, and offline persistence remain intact.
- [ ] English fallback and existing FA/PS translations are preserved.

**Verification:**
- [ ] Run focused desktop localization tests and build.

**Dependencies:** Task 2

**Files likely touched:** `MainWindow.xaml`, `MainViewModel.cs`, `LocalizationService.cs`, desktop localization tests

**Estimated scope:** Medium

### Checkpoint: Desktop UI
- [x] `dotnet test herat-salt-erp-win.tests/HeratSaltErp.Tests.csproj --configuration Release` passes.
- [x] Desktop Release build succeeds.
- [ ] Catalog-coverage check has no unreviewed desktop UI literals.

## Phase 4: End-to-End Verification

### Task 13: Audit catalog coverage and verify both locale flows

**Description:** Review the full scoped UI surface for missed literals, keep any technical-string exceptions explicit and narrow, and verify locale, authorization, fallback, and RTL behavior on representative screens in both apps.

**Acceptance criteria:**
- [ ] Coverage checks account for labels, tooltips, accessibility text, validation, errors, statuses, and dynamic messages.
- [ ] EN, FA, and PS retain expected text fallback and directionality in representative web and desktop screens.
- [ ] Owners can edit translations in both apps; non-owners cannot edit, and each app retains its separate persistence.

**Verification:**
- [ ] Run all web tests, lint, and production build.
- [ ] Run desktop Release tests and build.
- [ ] Manually verify representative web and desktop screens in EN, FA, and PS.

**Dependencies:** Tasks 1-12

**Files likely touched:** focused coverage tests, any scoped catalogs/components found incomplete, `tasks/plan.md`, `tasks/todo.md`

**Estimated scope:** Medium
