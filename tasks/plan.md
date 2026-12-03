# Implementation Plan: Desktop DataGrid Search and Filters

Source spec: `docs/superpowers/specs/2026-12-03-desktop-datagrid-search-filter-design.md`

## Overview

Add shared search and per-column filtering to every WPF `DataGrid` in the Windows ERP while preserving the existing weighbridge status and journal account filters.

## Architecture Decisions

- Implement an attached WPF behavior activated by the existing `SaaSDataGridStyle`.
- Use independent `ListCollectionView` instances so filtering one grid never mutates or filters the underlying collection for another grid.
- Exclude template/action columns from column filters.
- Keep global search and existing module-specific filters as separate composed conditions.
- Reuse the existing language dictionary and theme resource styles.

## Task List

### Phase 1: Foundation
- [x] Add a pure filtering engine with global-search and per-column matching.
- [x] Add unit tests for global search, exact combination, numeric values, and clearing filters.
- [x] Add the attached WPF behavior and activate it in `SaaSDataGridStyle`.

### Checkpoint: Foundation
- [x] Focused tests pass.
- [x] Windows project builds.
- [x] Core behavior is independent between grids.

### Phase 2: Grid Rollout
- [x] Verify all 28 grids automatically receive the shared toolbar through the existing style.
- [x] Preserve weighbridge status and journal account filters.
- [x] Add localized labels for Search and Filters.

### Checkpoint: Grid Rollout
- [x] Every `SaaSDataGridStyle` grid has the toolbar.
- [x] Search and filters combine with existing module filters.
- [x] No grid mutates its source collection.

### Phase 3: Verification
- [x] Build the Windows app in Release.
- [x] Run desktop tests.
- [x] Review the diff for unintended changes.

### Checkpoint: Complete
- [x] All acceptance criteria met.

## Risks and Mitigations

| Risk | Impact | Mitigation |
|---|---|---|
| Replacing `ItemsSource` can break binding updates | Medium | Retain the source collection and create a separate independent view. |
| Wrapping grids can alter layout | Medium | Add a thin wrapper only and preserve grid margin/alignment. |
| Action/template columns have no binding | Low | Exclude template columns from the filter panel. |
| Existing module filters overlap global search | Medium | Compose predicates rather than replacing underlying collections. |
