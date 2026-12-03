# Editable Application Translations

- [x] **Task 1: Web catalog types and merge logic**
  - Description: Add catalog types, merge behavior, fallback rules, and unit tests.
  - Acceptance criteria:
    - [ ] Overrides merge over built-in values.
    - [ ] Missing keys fall back safely.
    - [ ] Invalid values are rejected.
  - Verification:
    - [ ] Focused web tests pass.
  - Dependencies: None
  - Estimated scope: Small

- [x] **Task 2: Web catalog persistence**
  - Description: Persist overrides in the settings store and PostgreSQL when available.
  - Acceptance criteria:
    - [ ] Catalog survives reload.
    - [ ] Local store and PostgreSQL paths preserve values.
  - Verification:
    - [ ] Web build and focused tests pass.
  - Dependencies: Task 1
  - Estimated scope: Medium

- [x] **Task 3: Owner-only settings API**
  - Description: Add validated read/write for the `translations` settings section.
  - Acceptance criteria:
    - [ ] Only mine owners can read or write.
    - [ ] Import size and keys are validated.
  - Verification:
    - [ ] API unit/integration tests pass.
  - Dependencies: Task 2
  - Estimated scope: Small

- [x] **Task 4: Web translation editor**
  - Description: Add language tabs, search, edit, save, reset, import, and export.
  - Acceptance criteria:
    - [ ] All built-in keys are editable.
    - [ ] Search filters key/value rows.
    - [ ] Save/reset/import/export behave correctly.
  - Verification:
    - [ ] Web build, lint, and tests pass.
  - Dependencies: Task 3
  - Estimated scope: Large

- [ ] **Task 5: Migrate web UI text**
  - Description: Replace primary shared and module hardcoded text with catalog keys.
  - Acceptance criteria:
    - [ ] Navigation, shared controls, tables, statuses, and settings text are catalog-driven.
    - [ ] Existing behavior remains unchanged.
  - Verification:
    - [ ] Web build, lint, and tests pass.
  - Dependencies: Task 4
  - Estimated scope: Large

- [x] **Task 6: Windows catalog foundation**
  - Description: Add catalog overrides to Windows snapshot/settings and merge into localization.
  - Acceptance criteria:
    - [ ] Overrides persist locally.
    - [ ] Missing keys fall back.
  - Verification:
    - [ ] Desktop build and tests pass.
  - Dependencies: Task 3
  - Estimated scope: Medium

- [ ] **Task 7: Windows editor and UI migration**
  - Description: Add the editor and migrate primary WPF text bindings to resolved keys.
  - Acceptance criteria:
    - [ ] Editor supports all languages and reset/import/export.
    - [ ] Primary WPF pages use catalog values.
  - Verification:
    - [ ] Desktop build and tests pass.
  - Dependencies: Task 6
  - Estimated scope: Large
