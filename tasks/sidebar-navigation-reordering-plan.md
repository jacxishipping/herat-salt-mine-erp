# Implementation Plan: Sidebar Navigation Reordering

Source spec: [2026-12-03-sidebar-navigation-reordering-design.md](../docs/superpowers/specs/2026-12-03-sidebar-navigation-reordering-design.md)

## Overview

Add within-section drag-and-drop and keyboard reordering to the web and Windows sidebars. Save preferences independently per browser and desktop installation; preserve current section groups, role visibility, localization, and navigation behavior.

## Architecture Decisions

- Use stable tab IDs and validate/normalize saved orders against each section's defaults.
- Keep web persistence in browser `localStorage`; keep desktop persistence in the local snapshot without syncing UI preferences or adding audit events.
- Use native drag/drop and keyboard moves; do not add a drag-and-drop dependency.
- Keep interaction labels editable through each app's existing translation catalog.

## Task List

### Phase 1: Web Sidebar
- [ ] Task 1: Add validated browser-local navigation ordering and accessible reorder controls.

### Checkpoint: Web Sidebar
- [ ] Web order restores after reload and remains confined to its existing sections.
- [ ] Role filtering and tab navigation remain unchanged.

### Phase 2: Windows Sidebar
- [ ] Task 2: Add validated local-only desktop navigation-order persistence.
- [ ] Task 3: Add WPF drag-and-keyboard reordering within each navigation section.

### Checkpoint: Windows Sidebar
- [ ] Desktop order restores after restart without server sync or audit entries.
- [ ] Role restrictions and tab navigation remain unchanged.

### Phase 3: Cross-App Verification
- [ ] Task 4: Verify both implementations, fallbacks, accessibility, and independent preferences.

### Checkpoint: Complete
- [ ] Web tests, lint, and build pass.
- [ ] Desktop Release tests and build pass.
- [ ] Dragging, keyboard moves, persistence, invalid-order recovery, and section boundaries are verified in both apps.

## Risks and Mitigations

| Risk | Impact | Mitigation |
|---|---|---|
| Old or malformed saved IDs break navigation rendering | Missing or duplicated menu items | Validate against known section IDs and append newly added defaults |
| Role-hidden items distort or expose navigation | Authorization regression | Keep authorization filtering independent from order and test restricted roles |
| Desktop persistence accidentally syncs operational data or creates audit entries | Unwanted network activity or records | Use an explicit local-only save path for UI preference changes |
| Drag-only operation excludes keyboard users | Accessibility regression | Add keyboard move controls and localized accessible labels |

## Open Questions

- None. Scope and behavior are approved in the source design.
