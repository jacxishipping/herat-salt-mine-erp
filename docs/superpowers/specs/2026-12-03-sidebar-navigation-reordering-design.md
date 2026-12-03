# Sidebar Navigation Reordering

## Intent

Let users arrange frequently used navigation items in both the web ERP and Windows desktop ERP using drag and drop.

## Goals

- Reorder items only within their existing sidebar section.
- Persist order independently on each app/device: browser `localStorage` for web and the desktop's local snapshot for Windows.
- Store stable tab identifiers, not translated labels.
- Keep navigation, role-based visibility, authorization, section headings, and localized labels unchanged.
- Provide keyboard-accessible reorder controls alongside pointer dragging.
- Recover safely from invalid or outdated saved orders by retaining valid identifiers and appending missing defaults.

## Non-goals

- Moving items between sections or reordering section headings.
- Sharing or synchronizing order between web and desktop.
- Adding server-side or per-account preference synchronization.
- Changing which tabs a role can access.

## Approaches

1. **Keep section boundaries and save locally per app/device (chosen).** Users reorder within each existing section. This preserves current navigation structure and offline behavior without introducing a shared preference service.
2. **Allow free ordering across sections.** More flexible, but weakens the meaning of the existing Operations, Commercial, and Finance section headings.
3. **Synchronize a per-user order across both apps.** Follows users across devices, but requires account identity changes, server persistence, and offline conflict handling.

## Design

- Keep the current section groups fixed: three in desktop and two in web.
- Give each item a subtle drag handle and an insertion indicator while dragging. Dropping reorders only items within that item's section; clicking the item continues to navigate as before.
- Provide keyboard-accessible move-up/move-down behavior, with localized accessible labels.
- Apply existing authorization and role visibility independently of order. Hidden items remain in their saved position and are not made accessible by reordering.
- Persist web order in a versioned browser-local preference. Persist desktop order in its local settings snapshot, with no server sync or audit event for a UI preference change.
- Validate loaded preferences against the known section item identifiers. Ignore unknown or duplicate identifiers and append any newly introduced items in their default positions.
- Keep each app's order independent. On Windows, the local order is shared by operators using the same installation; on web, it is scoped to the browser.

## Constraints

- Reordering must not change active-tab routing, permissions, business records, or translation catalog content.
- Existing locale changes must continue to update labels without resetting the saved order.
- Malformed or unavailable local storage must fall back to the default order without blocking navigation.

## Verification

- Test drag/keyboard reorder, section-boundary constraints, saved-order restoration, and fallback for malformed or outdated preferences in each app.
- Confirm role-based visibility and tab navigation remain unchanged.
- Run the web tests/lint/build and desktop Release tests/build.
