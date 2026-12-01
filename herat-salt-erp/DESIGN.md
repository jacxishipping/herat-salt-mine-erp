---
name: Herat Salt Mine ERP
description: Offline-first salt mine operations ERP for Ghoryan and Kuhsan, Afghanistan
colors:
  primary: "#D4B35A"
  neutral-bg: "#0C0A08"
  neutral-card: "#121110"
  neutral-elevated: "#1A1714"
  text-primary: "#EDECE8"
  text-secondary: "#8C8880"
  text-muted: "#5E5A54"
  positive: "#22C55E"
  warning: "#F59E0B"
  negative: "#F43F5E"
  accent-subtle: "rgba(212,179,90,0.12)"
typography:
  display:
    fontFamily: "Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif"
    fontWeight: 600
    lineHeight: 1.1
  body:
    fontFamily: "Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif"
    fontSize: "12.5px"
    fontWeight: 400
    lineHeight: 1.4
  label:
    fontFamily: "Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif"
    fontSize: "11.5px"
    fontWeight: 500
  mono:
    fontFamily: "JetBrains Mono, monospace"
    fontVariantNumeric: "tabular-nums"
  rtl:
    fontFamily: "Vazirmatn, Inter, system-ui, sans-serif"
rounded:
  sm: "6px"
  md: "8px"
  lg: "12px"
spacing:
  xs: "4px"
  sm: "8px"
  md: "12px"
  lg: "16px"
  xl: "20px"
  xxl: "24px"
  section: "32px"
components:
  button-primary:
    backgroundColor: "{colors.primary}"
    textColor: "#1A1714"
    rounded: "{rounded.md}"
    padding: "7px 14px"
  button-ghost:
    backgroundColor: transparent
    textColor: "{colors.text-secondary}"
    rounded: "{rounded.md}"
  button-danger:
    backgroundColor: transparent
    textColor: "{colors.negative}"
    rounded: "{rounded.md}"
  card:
    backgroundColor: "{colors.neutral-card}"
    rounded: "{rounded.lg}"
  input:
    backgroundColor: "#0A0907"
    rounded: "{rounded.md}"
  chip:
    rounded: "{rounded.sm}"
---

# Design System: Herat Salt Mine ERP

## Overview

**Creative North Star: "The Mine Office"**

The interface belongs to a site foreman's office at the edge of the Ghoryan salt plain. Warm mineral surfaces, brass desk fixtures, and paper ledgers — not a SaaS dashboard. The palette takes its character from the earth: warm charcoal backgrounds (`#0C0A08`) instead of cool navy, a brass accent (`#D4B35A`) drawn from salt crystal and old weighing scales. In light mode, the ground shifts to warm cream paper (`#F6F3ED`), as though the ledger has moved from the mine to the Herat city office.

The system is **Operate** mode: task completion, scanability, and reliability outrank decoration. Color lives in the data — KPI numbers, status indicators, the brass accent on one or two elements per screen — while surfaces, borders, and text stay in a quiet neutral ramp. A single authored moment carries the personality: the dashboard KPI cards with their brass-accented figures.

**Key Characteristics:**
- Warm mineral neutrals, not cool grey or navy
- One brass accent, used sparingly on primary actions and key figures
- One UI family (Inter), one mono family (JetBrains Mono for data)
- Sentence-case labels, no uppercase tracking
- Named CSS transitions with `cubic-bezier(0.22, 1, 0.36, 1)` easing
- Depth from surface steps and hairlines, not shadows
- RTL support via Vazirmatn for Dari and Pashto

## Colors

The palette is a warm-neutral ramp tinted toward earth. Three text roles (primary, secondary, muted) from the same ramp. The brass accent covers at most 5% of any screen.

### Primary
- **Salt Crystal Brass** (`#D4B35A`): The one accent. Used for primary buttons, the brand mark, progress bar fills, active state indicators, and key KPI figures. Light mode: `#B8942E`. Text-on-accent contrast at 6.5:1.

### Neutral (Dark)
- **Mine Wall** (`#0C0A08`): Page background — warm charcoal, not black.
- **Card Surface** (`#121110`): Card and container backgrounds.
- **Raised Surface** (`#1A1714`): Elevated surfaces, hover backgrounds, active chip state.
- **Input Surface** (`#0A0907`): Input field backgrounds.
- **Terminal** (`#060504`): Telemetry and pricing breakdown blocks.

### Neutral (Light)
- **Warm Paper** (`#F6F3ED`): Page background in light mode.
- **Card White** (`#FFFFFF`): Card backgrounds in light mode.
- **Raised Light** (`#EDE9E2`): Elevated surfaces in light mode.

### Text
- **Primary** (`#EDECE8` / `#1C1914`): Body text, headings.
- **Secondary** (`#8C8880` / `#4D4841`): Supporting text, section headers.
- **Muted** (`#5E5A54` / `#7C7770`): Meta, timestamps, captions.
- **Placeholder** (`#413D38` / `#A09A92`): Input placeholders.

### Semantic
- **Positive** (`#22C55E`): Online status, synced state, active green badges.
- **Warning** (`#F59E0B`): Pending state, void-pending status, caution.
- **Negative** (`#F43F5E`): Errors, voided status, danger buttons.
- **Sky** (`#38BDF8`): Secondary chart series, secondary info.

**The One Accent Rule.** The brass accent is used on the primary action, the active navigation selection, KPI key figures, and progress bars. It never appears on decorative elements, borders, or secondary content.

## Typography

**Display Face:** Inter (500–600 weight, 22px for KPI values, sentence case)
**Body Face:** Inter (400–500 weight, 12.5px, 1.4 line height)
**Data Face:** JetBrains Mono (tabular-nums, for all numbers and code)
**RTL Face:** Vazirmatn (for Dari and Pashto, with Inter fallback)

**Character:** Industrial but not cold; functional but not clinical. One family carries the UI. Hierarchy comes from size and color, not weight.

### Hierarchy
- **KPI Value** (600 weight, 22px, mono, -0.02em letter-spacing): Dashboard key figures. The single authored moment — bold brass numbers on quiet cards.
- **Page Title** (600 weight, 20px): Tab page headings. Sentence case.
- **Body** (400–500 weight, 12.5px): Most UI text, table cells, nav items.
- **Label** (500 weight, 11.5px): Form field labels, section headers. Sentence case, never uppercase.
- **Meta** (400 weight, 10.5–11.5px, mono): Timestamps, muted descriptions, status chips.
- **Mono** (tabular-nums): All numbers, codes, financial figures, measurement values.

**The Sentence Case Rule.** All labels, headers, and buttons use sentence case. Never uppercase, never wide tracking.

## Layout

The shell uses a fixed sidebar (`256px`) + fluid content area grid. Content caps at `1280px` max-width, centered. Sidebar collapses to a slide-over drawer on screens under 900px.

- **Spacing scale**: 4, 8, 12, 16, 20, 24, 32, 40, 48, 64, 96
- **Sidebar rows**: 36px height, 10px gap, 14px horizontal padding
- **Page padding**: 20px small, 24px medium, 32px large breakpoints
- **Table cells**: 10px vertical, 16px horizontal
- **Section gap**: 20–24px between cards, 32–40px between major sections
- **Groups**: 4–8px inside groups, 12–24px between groups

## Elevation & Depth

Flat by default. Depth is communicated through surface lightness steps (page → card → elevated → input) and hairlines (primary text at 6–8% opacity). No drop shadows on dark theme. Light theme uses subtle neutral shadows for floating elements:
- Small: `0 1px 2px rgba(0,0,0,0.04)`
- Large: `0 8px 24px rgba(0,0,0,0.08)`

**The Flat-By-Default Rule.** Surfaces are flat at rest. Elevation comes from surface steps and hairlines, never from shadows on dark theme. Shadows exist only on light theme for floating panels.

## Shapes

- **Cards/Panels**: 12px radius
- **Buttons/Inputs**: 8px radius
- **Chips/Badges**: 6px radius
- **Small controls/Toggles**: 999px (pill)
- **Nested radius**: inner = outer − padding, never below 4px

## Components

### Buttons
- **Shape**: 8px radius, 7px 14px padding (compact), inline-flex with 6px gap
- **Primary**: Brass fill (`#D4B35A`), dark text (`#1A1714`), font-weight 600. Hover: lighter brass (`#E0C26E`) + 4px glow shadow.
- **Ghost**: Transparent, secondary text color. Hover: raised surface background.
- **Danger**: Rose tint (`rgba(244,63,94,0.12)`), rose text. Hover: stronger rose tint.
- **States**: 150ms hover (background, border-color), 100ms press (scale 0.96).
- **Disabled**: 0.4 opacity, cursor not-allowed.

### Cards
- **Shape**: 12px radius, 1px hairline border, 16–20px internal padding.
- **Hover lift**: Border visible, no shadow movement on dark; light theme gains `0 8px 24px rgba(0,0,0,0.08)`.

### Inputs / Fields
- **Shape**: 8px radius, 1px hairline border, input surface background.
- **Focus**: Brass border + 3px brass-subtle ring (`rgba(212,179,90,0.12)`).
- **Error**: Rose border + 3px rose-subtle ring (`rgba(244,63,94,0.1)`).
- **Select**: Custom chevron via inline SVG background-image, 28px right padding.

### Tables
- **Shape**: Collapsed border model, 12px card container, sticky headers.
- **Headers**: 11.5px font, 600 weight, muted text, single hairline bottom border.
- **Rows**: 400 weight, 12.5px, 10px/16px cell padding. Hover: subtle white 2% tint.
- **Scroll**: Custom 6px thin scrollbar matching border-hair color.

### Chips
- **Shape**: 6px radius, 4px 10px padding, 11.5px font, 500 weight.
- **Active**: Hairline border + hairline background. Hover: elevated background.

### Status Dot
- **Shape**: 7px circle + label, inline-flex with 5px gap.
- **Green**: Online, active, synced.
- **Amber**: Pending, service-due, void-pending.
- **Rose**: Voided, error, critical.

### Badges
- **Shape**: 6px radius, 3px 9px padding, 11px font, 600 weight.
- **Colored variants**: Tinted background + matching text (green, amber, rose, sky).

### Navigation
- **Shape**: 8px radius, 36px height, 10px inline padding.
- **Default**: Secondary text, transparent. Hover: elevated surface. Active: nav-active-tint with nav-active-text.
- **Mobile**: Collapses to slide-over drawer at 900px breakpoint, 84vw width max 300px.

### Progress Bar
- **Shape**: 6px height, 999px radius pill, elevated background track. Fill animates width at 400ms.

### Brand Mark
- **Shape**: 32×32px, 10px radius, brass fill, centered bold "HS" monogram.

## Do's and Don'ts

### Do:
- **Do** use the brass accent sparingly — primary actions, key figures, and selection states only.
- **Do** use JetBrains Mono for all numbers, codes, and measurements.
- **Do** use sentence case for all labels, buttons, and section headers.
- **Do** use logical properties (`margin-inline-start`, `inset-inline-end`) for RTL support.
- **Do** keep table cell padding consistent at 10px vertical / 16px horizontal.
- **Do** use the `--ease-out` curve (`cubic-bezier(0.22, 1, 0.36, 1)`) for all transitions.

### Don't:
- **Don't** use uppercase tracking on any label.
- **Don't** use gradient text, glows, or `transition: all`.
- **Don't** put color on icons — icons use text-muted or text-secondary.
- **Don't** use `font-weight: 700` or bold — the system max is 600.
- **Don't** use `var(--border)` — use `var(--border-hair)`.
- **Don't** add sparklines, mini charts, or icons to every stat card.
- **Don't** greet the user — title the page by its content.
