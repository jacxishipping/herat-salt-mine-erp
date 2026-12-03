# Sidebar Navigation Reordering

## Task 1: Adding web navigation ordering

**Description:** Add validated per-section ordering in the web sidebar, with browser-local persistence, drag-and-drop, keyboard moves, and localized accessible labels.

**Acceptance criteria:**
- [x] Items reorder only within the existing Operations or Finance/Governance section.
- [x] The order persists per browser and is restored safely when stored data is malformed or outdated.
- [x] Role-based visibility, active-tab behavior, and translation switching remain unchanged.

**Verification:**
- [x] Focused navigation-order tests pass.
- [x] `node --test tests/*.test.mjs`, `npm run lint`, and `npm run build` pass.
- [x] Manually verify pointer and keyboard reordering in the web sidebar.

**Dependencies:** None

**Files likely touched:** `ErpShell.tsx`, `globals.css`, web shell catalog, navigation-order helper, focused web tests

**Estimated scope:** Medium

## Task 2: Persisting desktop navigation order locally

**Description:** Add stable, validated per-section navigation IDs to desktop settings and a local-only persistence path for preference changes.

**Acceptance criteria:**
- [x] Saved desktop order is stored in the local snapshot and defaults safely for older snapshots.
- [x] Saving navigation preferences does not send server updates or create audit entries.
- [x] Unknown and duplicate IDs are discarded and missing default IDs are restored.

**Verification:**
- [x] Focused desktop navigation-order tests pass.
- [x] Verify save/load and malformed-order recovery without affecting other snapshot data.

**Dependencies:** None

**Files likely touched:** `ErpModels.cs`, `ErpDataService.cs`, desktop navigation-order helper, focused desktop tests

**Estimated scope:** Medium

## Task 3: Adding WPF sidebar reordering

**Description:** Render desktop navigation from the validated section orders and support within-section drag/drop and keyboard reordering.

**Acceptance criteria:**
- [x] Items reorder only within Operations, Commercial/Exports, or Finance/Governance.
- [x] Pointer and keyboard actions update the saved local preference immediately.
- [x] Labels, tooltips, and accessible names use the existing translation catalog; navigation and permissions remain unchanged.

**Verification:**
- [x] Focused desktop navigation preference tests pass.
- [x] Release build succeeds.
- [ ] Manually verify pointer and keyboard reordering, language switching, and restricted-role behavior.

**Verification blocker:** The desktop app exits during startup in the existing `DataGridSearchFilterBehavior.InstallToolbar` path with an `InvalidOperationException` about an element already having a logical parent, before its window is available for interactive checks.

**Dependencies:** Task 2

**Files likely touched:** `MainWindow.xaml`, `MainViewModel.cs`, `LocalizationService.cs`, desktop localization/navigation tests

**Estimated scope:** Medium

## Task 4: Verifying cross-app reorder behavior

**Description:** Verify both sidebars meet the approved design, use independent local preferences, and recover correctly from invalid stored orders.

**Acceptance criteria:**
- [x] The web and desktop saved orders remain independent.
- [x] No item can be moved across its section boundary.
- [x] Role visibility, localized labels, keyboard access, and active navigation remain intact.

**Verification:**
- [x] `node --test tests/*.test.mjs`, `npm run lint`, and `npm run build` pass.
- [x] `dotnet test herat-salt-erp-win.tests/HeratSaltErp.Tests.csproj --configuration Release` and the desktop Release build pass.
- [ ] Manually verify drag/drop and keyboard reordering in both applications.

**Dependencies:** Tasks 1 and 3

**Files likely touched:** Focused web and desktop tests, implementation files if verification finds defects

**Estimated scope:** Medium
