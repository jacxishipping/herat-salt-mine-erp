# Herat Salt Mine ERP — Ghoryan & Kuhsan Operations

Complete **Salt Mine Enterprise Resource Planning (ERP) & Operations Management System** tailored for commercial salt mining in **Herat, Afghanistan**, styled with the **AI Bridge UI SaaS Design System** (Dark/Light themes, EN/Dari/Pashto RTL/LTR, AFN/USD dual-currency, 6-role RBAC, offline-first sync, anti-fraud weighbridge).

## Repository Structure

| Folder | Stack | Purpose |
| :--- | :--- | :--- |
| `herat-salt-erp-win/` | **C# / WPF (.NET 8 Windows)** | Native Windows desktop app with COM-port RS-232 Kanta reader, DPAPI JWT vault, offline local persistence, 80mm thermal waybill printing, and one-click `run-windows.bat` / `build-exe.bat` |
| `herat-salt-erp/` | **Next.js 16 + TypeScript + PostgreSQL 16** | Full-stack PWA web app, 14 REST API routes, PostgreSQL ACID schema with anti-fraud triggers (`db/schema.sql`), multi-sheet Excel (`.xlsx`) audit export, and Docker Compose deployment |

## Quick Start — Windows Desktop App (C# WPF)
On Windows 10/11 (with [.NET 8 SDK](https://dotnet.microsoft.com/en-us/download/dotnet/8.0)):

```powershell
git clone https://github.com/jacxishipping/herat-salt-mine-erp.git
cd herat-salt-mine-erp\herat-salt-erp-win
.\run-windows.bat
```

To build a standalone `dist\HeratSaltErp.exe`:

```powershell
.\build-exe.bat
```

## Quick Start — Web App + PostgreSQL (Docker)
```bash
cd herat-salt-erp
docker compose up --build
```

## Validation

Run the web checks from the repository root after installing the web dependencies:

```powershell
npm --prefix herat-salt-erp run build
npm --prefix herat-salt-erp run lint
npm --prefix herat-salt-erp test
```

The tests exercise transaction rollback, payment retries, stock conservation, asynchronous route errors, and offline batch synchronization. HTTP integration starts the production build on an ephemeral loopback port with a temporary store and PostgreSQL disabled. No running application is required. Build before running the complete test suite. For store and route unit tests alone, run `node --test herat-salt-erp\tests\regressions.test.mjs`.

Compile and test the desktop app with the .NET 8 SDK:

```powershell
dotnet build herat-salt-erp-win\HeratSaltErp.csproj --configuration Release
dotnet test herat-salt-erp-win.tests\HeratSaltErp.Tests.csproj --configuration Release
```

Desktop regression tests cover hardware read failure, explicit simulation, and independent buyer/destination cache fields. Build outputs remain under the ignored `bin` and `obj` directories.

## Editable translations

Mine owners can open Settings and edit application text in English, Dari, or Pashto. The web editor supports search, save, reset, import, and export. The Windows editor supports search, live overrides, reset, import, export, and local snapshot persistence. Custom values override built-in dictionaries and missing/invalid values fall back safely.

## Advanced desktop tables

All 28 Windows WPF data grids share global search, per-column text filters, a visible **Reset** control, and English/Dari/Pashto labels. Search and column filters compose with existing weighbridge status and journal account filters. Each grid uses an independent collection view, so filtering does not mutate or cross-filter shared source collections.

## Advanced web tables

All 23 web tables share search, stable three-state sorting, per-column text/number/date filters, pagination, column visibility, row selection, and compact/comfortable density. Sticky headers and a contained scroll area keep wide tables usable. Table controls follow the selected English, Dari, or Pashto language and support keyboard navigation and RTL layouts.

CSV and Excel export include all matching records across pages, or the selected records when a selection exists. Hidden columns and action buttons are excluded. Numeric values retain their underlying precision, and CSV text is escaped to prevent spreadsheet formulas. The former 40- and 80-record display cutoffs have been removed; all loaded records remain searchable and available through pagination. Table controls operate on the data already authorized for the current operator.

## Web navigation and feedback

The web sidebar is searchable and becomes a compact modal drawer below 901px. Each module has a shareable fragment URL (for example `#processing` or `#hr_hse`); reload and browser Back/Forward retain the selected module. Navigation, shared form feedback, and connection labels support English, Dari, Pashto, and RTL. Theme preference is retained in the browser.

Forms preserve entered values after a rejected save, announce inline errors, focus invalid fields, and block duplicate submissions while saving. Sign-in and waybill dialogs use native modal focus containment, Escape handling, and focus restoration. Record-loading and synchronization failures remain visible with retry controls. The site indicator checks `/api/v1/health` every 30 seconds and distinguishes a connected database, local server storage, degraded synchronization, unreachable server, browser offline, and explicit offline simulation.

Dashboard daily totals and the seven-day series are derived from dated extraction logs, processing output, and active outbound tickets using **Asia/Kabul** calendar days. Voided, inbound, future, and out-of-period ticket records do not inflate daily dispatch or revenue. The 60-minute processing total is calculated from batch timestamps; no synthetic throughput curve is displayed. An empty period is labeled, and the chart includes an accessible data table. Hardware connection is reported as unmonitored rather than assumed online.

## Persistence and synchronization

Financial operations commit their related PostgreSQL records together before publishing local balances. Warehouse processing consumes industrial raw salt in the selected warehouse and credits only the actual output grade. Transfers update both stock balances and the transfer record in one transaction. Background mirroring does not overwrite existing database stock or customer receivable balances.

Offline sync stages all permitted records and commits them as one transaction. A failed batch stays queued for retry; unauthorized record categories remain queued until an operator with the required role signs in. Single-record ticket, extraction, attendance, and HSE routes use the same sync path. Mirror failures are returned to callers and exposed by the health endpoint; a failed push does not block later retries.

Invoice settlement defaults to cash, as labeled in the web app. `PATCH /api/v1/contracts` also accepts `paymentMethod` (`CASH`, `BANK_TRANSFER`, or `HAWALA`) and `paymentReference` (required for bank and hawala payments). Settlement records a payment ledger entry and a balanced journal and caps payment at the remaining invoice balance.

The web cache defaults to `herat-salt-erp\data\erp-store.json`; set `ERP_STORE_PATH` to use a separate runtime data file. Persisted business records are retained even when their numbers resemble demonstration data. Windows scale capture fails explicitly when hardware is unavailable; simulated weights require the explicit diagnostic `allowSimulation` argument.
