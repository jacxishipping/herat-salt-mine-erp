# Desktop DataGrid Search and Filters

- [x] **Task 1: Shared filtering foundation**
  - Description: Add a pure matching engine and independent WPF collection-view behavior.
  - Acceptance criteria:
    - [x] Global search matches text across public item properties.
    - [x] Column filters combine with AND semantics.
    - [x] Clearing filters restores every source row.
  - Verification:
    - [x] Focused .NET tests pass.
    - [x] Windows app builds.
  - Dependencies: None
  - Files likely touched: `herat-salt-erp-win/Services/GridFilterEngine.cs`, `herat-salt-erp-win/Behaviors/DataGridSearchFilterBehavior.cs`, desktop tests
  - Estimated scope: Medium

- [x] **Task 2: Shared toolbar activation**
  - Description: Attach the behavior through `SaaSDataGridStyle` so all 28 grids receive the same search and Filters control.
  - Acceptance criteria:
    - [x] Search remains visible.
    - [x] Filters button toggles a per-column filter panel.
    - [x] Template/action columns are excluded.
  - Verification:
    - [x] Release build succeeds.
    - [x] XAML scan confirms all 28 grids use the shared style.
  - Dependencies: Task 1
  - Files likely touched: `herat-salt-erp-win/Styles/Controls.xaml`
  - Estimated scope: Small

- [x] **Task 3: Composition and localization**
  - Description: Preserve weighbridge status and journal account filters and localize shared labels.
  - Acceptance criteria:
    - [x] Existing weighbridge and journal filters remain functional.
    - [x] Shared labels exist in EN, FA, and PS.
  - Verification:
    - [x] Desktop tests pass.
    - [x] Review language and existing filter code.
  - Dependencies: Task 2
  - Files likely touched: `herat-salt-erp-win/Services/LocalizationService.cs`, maybe `MainViewModel.cs`
  - Estimated scope: Small
