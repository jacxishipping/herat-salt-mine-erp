# Desktop DataGrid Search and Filters

## Intent

Make records easier to find throughout the Windows ERP. The web app already provides search and column filters on its visible data tables; the Windows app's 28 data grids do not have consistent controls.

## Goals

- Add a visible global search box and a **Filters** button to every user-facing Windows data grid.
- The button opens per-column filters; search and filters combine and update results immediately.
- Keep filtering local to each grid instance without changing source records or making filters leak between grids that share a collection.
- Preserve the existing weighbridge status chips and journal account filter, composing them with the new controls.
- Follow the Windows app's existing English, Dari, and Pashto labels and RTL behavior.

## Non-goals

- No database, API, or record-model changes.
- No changes to the already-filterable web tables.
- No new sorting, pagination, export, or column-visibility features for the Windows app.

## Constraints

- Use the current .NET 8 WPF stack and existing grid styling; add no third-party dependencies.
- Preserve grid columns, actions, and current module behavior.
- Filters must not mutate or permanently trim the underlying observable collections.

## Approaches

- **Shared reusable toolbar and filtering behavior (chosen):** consistent controls on all grids, less duplicated logic, and easier to maintain across modules.
- **Dedicated view-model filters per grid:** supports bespoke domain logic but repeats controls and filtering code across many grids.
- **Search-only controls:** simpler, but does not meet the requirement for column filters.

## Design

Use one reusable WPF grid search/filter implementation across all 28 `DataGrid` instances. Keep search visible and place per-column filter controls behind the **Filters** button, matching the web app's interaction. Derive filters from the displayed, data-bound columns; exclude action-only columns. Each grid retains an independent filter view. Add the required labels to the existing localization service for English, Dari, and Pashto. Preserve and compose the weighbridge status and journal account filters.

## Validation

Build the Windows app and run its existing tests. Check that global search and column filters work together, that clearing filters restores all rows, that grids sharing a source collection remain independent, and that the existing weighbridge and journal filters still work.
