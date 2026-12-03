"use client";

import React, { Children, cloneElement, createContext, isValidElement, useContext, useDeferredValue, useId, useMemo, useRef, useState } from "react";
import { ArrowDown, ArrowUp, ArrowUpDown, ChevronsLeft, ChevronsRight, ChevronLeft, ChevronRight, Columns3, Download, ListFilter, Search, SlidersHorizontal, X, type LucideIcon } from "lucide-react";
import type { LangCode } from "@/types/erp";
import { activeTableFilters, paginateTableRows, selectTableRows, tableCsv, tableExportData, tableNumber, type ColumnFilter, type TableCell, type TableColumn, type TableRow, type TableValue, type TableView } from "@/lib/data-table";
import { DATA_TABLE_LABELS } from "@/lib/data-table-labels";
import { applyTranslationOverrides } from "@/lib/runtime-translations";

export const DataTableLocale = createContext<LangCode>("en");
export const DataTableTranslationOverrides = createContext<Record<string, string>>({});

type NativeElement = React.ReactElement<{
  children?: React.ReactNode;
  className?: string;
  colSpan?: number;
  "aria-hidden"?: boolean | "true" | "false";
  "aria-sort"?: React.AriaAttributes["aria-sort"];
  "data-value"?: TableValue;
  "data-search"?: string;
  "data-export"?: TableValue;
  "aria-label"?: string;
  scope?: string;
}>;

interface NativeRow extends TableRow {
  element: NativeElement;
  elements: NativeElement[];
}

interface DataTableProps {
  tableId: string;
  name: string;
  children: React.ReactNode;
  className?: string;
  numericColumns?: readonly number[];
  dateColumns?: readonly number[];
  actionColumns?: readonly number[];
  filterColumns?: readonly number[];
}

const NO_COLUMNS: readonly number[] = [];

function elements(children: React.ReactNode): NativeElement[] {
  return Children.toArray(children).flatMap((child): NativeElement[] => {
    if (!isValidElement<NativeElement["props"]>(child)) return [];
    if (child.type === React.Fragment) return elements(child.props.children);
    return [child];
  });
}

function cellText(children: React.ReactNode): string {
  return Children.toArray(children).map((child): string => {
    if (typeof child === "string" || typeof child === "number") return String(child);
    if (!isValidElement<NativeElement["props"]>(child)) return "";
    if (["button", "input", "select", "svg"].includes(String(child.type)) || child.props["aria-hidden"] === true || child.props["aria-hidden"] === "true") return "";
    return child.props["data-search"] ?? cellText(child.props.children);
  }).filter(Boolean).join(" ").replace(/\s+/g, " ").trim();
}

function readTable(children: React.ReactNode, tableId: string, actionsLabel: string, numericColumns: readonly number[], dateColumns: readonly number[], actionColumns: readonly number[]) {
  const sections = elements(children);
  const head = sections.find((child) => child.type === "thead");
  const body = sections.find((child) => child.type === "tbody");
  const headerRow = elements(head?.props.children)[0];
  const headers = elements(headerRow?.props.children);
  if (!head || !body || !headerRow || !headers.length) throw new Error(`DataTable ${tableId} requires a table head and body.`);
  const columns: TableColumn[] = headers.map((header, index) => ({
    id: String(index), label: cellText(header.props.children) || actionsLabel,
    kind: numericColumns.includes(index) ? "number" : dateColumns.includes(index) ? "date" : "text",
    action: actionColumns.includes(index) || !cellText(header.props.children),
  }));
  const rows: NativeRow[] = elements(body.props.children).map((element, index) => {
    const cells = elements(element.props.children);
    if (cells.length !== columns.length) throw new Error(`DataTable ${tableId} row ${index} has an unexpected column count.`);
    return {
      id: String(element.key ?? index), element, elements: cells, searchText: element.props["data-search"],
      cells: cells.map((cell, columnIndex): TableCell => {
        const text = cell.props["data-search"] ?? (cellText(cell.props.children) || String(cell.props["data-value"] ?? ""));
        const value = cell.props["data-value"] ?? text;
        const numeric = columns[columnIndex].kind === "number" ? tableNumber(value) : null;
        return { text, value, exportValue: cell.props["data-export"] ?? (columns[columnIndex].kind === "number" ? numeric ?? text : columns[columnIndex].kind === "date" ? value : text) };
      }),
    };
  });
  return { head, body, headerRow, headers, columns, rows };
}

function downloadFile(content: BlobPart, filename: string, type: string) {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(url), 0);
}

export function DataTable({ tableId, name, children, className = "", numericColumns = NO_COLUMNS, dateColumns = NO_COLUMNS, actionColumns = NO_COLUMNS, filterColumns }: DataTableProps) {
  const lang = useContext(DataTableLocale);
  const overrides = useContext(DataTableTranslationOverrides);
  const labels = applyTranslationOverrides(DATA_TABLE_LABELS[lang], overrides);
  const instance = useId();
  const id = `${tableId}-${instance}`;
  const [search, setSearch] = useState("");
  const deferredSearch = useDeferredValue(search);
  const [filters, setFilters] = useState<Record<string, ColumnFilter>>({});
  const [sort, setSort] = useState<TableView["sort"]>(null);
  const [page, setPage] = useState(0);
  const [pageSize, setPageSize] = useState(25);
  const [hidden, setHidden] = useState<Set<string>>(() => new Set());
  const [selected, setSelected] = useState<Set<string>>(() => new Set());
  const [compact, setCompact] = useState(false);
  const [panel, setPanel] = useState<"filters" | "columns" | null>(null);
  const [exporting, setExporting] = useState(false);
  const [exportError, setExportError] = useState<string | null>(null);
  const filterButton = useRef<HTMLButtonElement>(null);
  const columnButton = useRef<HTMLButtonElement>(null);

  const { head, body, headerRow, headers, columns, rows } = useMemo(() => readTable(children, tableId, labels.actions, numericColumns, dateColumns, actionColumns), [children, tableId, labels.actions, numericColumns, dateColumns, actionColumns]);
  const filtered = useMemo(() => selectTableRows(rows, columns, { search: deferredSearch, filters, sort }, lang), [rows, columns, deferredSearch, filters, sort, lang]);
  const paginated = paginateTableRows(filtered, page, pageSize);
  if (page !== paginated.page) setPage(paginated.page);
  const visibleColumns = columns.map((column, index) => ({ ...column, index })).filter((column) => !hidden.has(column.id) || column.action);
  const dataColumns = columns.filter((column) => !column.action);
  const selectedRows = rows.filter((row) => selected.has(row.id));
  const pageSelected = paginated.rows.filter((row) => selected.has(row.id)).length;
  const filterCount = activeTableFilters(filters);
  const hasView = Boolean(search || sort || filterCount || hidden.size || selectedRows.length || compact || pageSize !== 25);
  const filterable = useMemo(() => columns.map((column, index) => ({ ...column, index })).filter((column) => !column.action && (!filterColumns || filterColumns.includes(column.index))), [columns, filterColumns]);
  const choices = useMemo(() => filterable.map((column) => [...new Set(rows.map((row) => row.cells[column.index].text).filter(Boolean))].sort(new Intl.Collator(lang, { numeric: true }).compare)), [filterable, rows, lang]);
  const pageButtons: Array<{ label: string; Icon: LucideIcon; target: number; disabled: boolean }> = [
    { label: labels.first, Icon: ChevronsLeft, target: 0, disabled: paginated.page === 0 },
    { label: labels.previous, Icon: ChevronLeft, target: paginated.page - 1, disabled: paginated.page === 0 },
    { label: labels.next, Icon: ChevronRight, target: paginated.page + 1, disabled: paginated.page === paginated.pageCount - 1 },
    { label: labels.last, Icon: ChevronsRight, target: paginated.pageCount - 1, disabled: paginated.page === paginated.pageCount - 1 },
  ];

  function changeFilter(columnId: string, value: ColumnFilter) {
    setFilters((current) => ({ ...current, [columnId]: value }));
    setPage(0);
    setSelected(new Set());
  }

  function reset() {
    setSearch(""); setFilters({}); setSort(null); setPage(0); setPageSize(25);
    setHidden(new Set()); setSelected(new Set()); setCompact(false); setExportError(null);
  }

  async function exportRows(format: "csv" | "xlsx") {
    setExporting(true);
    setExportError(null);
    try {
      const exportData = tableExportData(selectedRows.length ? selectedRows : filtered, columns, hidden);
      const filename = `${tableId}-${new Date().toISOString().slice(0, 10)}.${format}`;
      if (format === "csv") downloadFile(tableCsv(exportData), filename, "text/csv;charset=utf-8");
      else {
        const xlsx = await import("xlsx");
        const workbook = xlsx.utils.book_new();
        const sheet = xlsx.utils.aoa_to_sheet(exportData);
        sheet["!cols"] = exportData[0].map((header) => ({ wch: Math.max(14, Math.min(36, String(header).length + 4)) }));
        if (exportData.length > 1) sheet["!autofilter"] = { ref: xlsx.utils.encode_range({ s: { r: 0, c: 0 }, e: { r: exportData.length - 1, c: exportData[0].length - 1 } }) };
        xlsx.utils.book_append_sheet(workbook, sheet, "Data");
        downloadFile(xlsx.write(workbook, { bookType: "xlsx", type: "array" }), filename, "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
      }
    } catch (error) {
      console.error("Data table export failed", error);
      setExportError(labels.exportError);
    } finally {
      setExporting(false);
    }
  }

  return (
    <section className={`dt-root ${compact ? "dt-compact" : ""}`} data-table={tableId} aria-label={name}>
      <div className="dt-toolbar">
        <label className="dt-search">
          <span className="sr-only">{labels.search}: {name}</span>
          <Search aria-hidden="true" size={15} />
          <input className="field" type="search" placeholder={labels.searchHint} value={search} onChange={(event) => { setSearch(event.target.value); setPage(0); setSelected(new Set()); }} aria-controls={`${id}-table`} />
        </label>
        <div className="dt-tools">
          <button ref={filterButton} type="button" className="btn" aria-expanded={panel === "filters"} aria-controls={`${id}-filters`} onClick={() => setPanel(panel === "filters" ? null : "filters")}><ListFilter aria-hidden="true" size={14} />{labels.filters}{filterCount ? ` (${filterCount})` : ""}</button>
          <button ref={columnButton} type="button" className="btn" aria-expanded={panel === "columns"} aria-controls={`${id}-columns`} onClick={() => setPanel(panel === "columns" ? null : "columns")}><Columns3 aria-hidden="true" size={14} />{labels.columns}</button>
          <button type="button" className="btn dt-density" aria-pressed={compact} aria-label={compact ? labels.comfortable : labels.compact} title={compact ? labels.comfortable : labels.compact} onClick={() => setCompact(!compact)}><SlidersHorizontal aria-hidden="true" size={14} /></button>
          <span className="dt-tool-divider" aria-hidden="true" />
          <button type="button" className="btn" disabled={exporting || !filtered.length} onClick={() => exportRows("csv")} title={selectedRows.length ? labels.exportSelection : labels.csv}><Download aria-hidden="true" size={14} />{exporting ? labels.exporting : labels.csv}</button>
          <button type="button" className="btn" disabled={exporting || !filtered.length} onClick={() => exportRows("xlsx")}>{labels.excel}</button>
          {hasView && <button type="button" className="btn btn-ghost" onClick={reset}><X aria-hidden="true" size={14} />{labels.reset}</button>}
        </div>
      </div>
      {panel === "filters" && <div className="dt-panel dt-filters" id={`${id}-filters`} onKeyDown={(event) => { if (event.key === "Escape") { setPanel(null); filterButton.current?.focus(); } }}>
        {filterable.map((column, index) => <fieldset key={column.id}>
          <legend>{column.label}</legend>
          {column.kind === "number" ? <div className="dt-range">
            <input className="field" type="number" step="any" value={filters[column.id]?.min ?? ""} aria-label={`${column.label}: ${labels.minimum}`} placeholder={labels.minimum} onChange={(event) => changeFilter(column.id, { ...filters[column.id], min: event.target.value })} />
            <input className="field" type="number" step="any" value={filters[column.id]?.max ?? ""} aria-label={`${column.label}: ${labels.maximum}`} placeholder={labels.maximum} onChange={(event) => changeFilter(column.id, { ...filters[column.id], max: event.target.value })} />
          </div> : column.kind === "date" ? <div className="dt-range">
            <input className="field" type="date" value={filters[column.id]?.from ?? ""} aria-label={`${column.label}: ${labels.from}`} onChange={(event) => changeFilter(column.id, { ...filters[column.id], from: event.target.value })} />
            <input className="field" type="date" value={filters[column.id]?.to ?? ""} aria-label={`${column.label}: ${labels.to}`} onChange={(event) => changeFilter(column.id, { ...filters[column.id], to: event.target.value })} />
          </div> : choices[index].length > 0 && choices[index].length <= 20 ? <select className="field" value={filters[column.id]?.text ?? ""} aria-label={`${labels.filters}: ${column.label}`} onChange={(event) => changeFilter(column.id, { text: event.target.value, exact: true })}>
            <option value="">{labels.all}</option>{choices[index].map((choice) => <option key={choice} value={choice}>{choice}</option>)}
          </select> : <input className="field" value={filters[column.id]?.text ?? ""} aria-label={`${labels.filters}: ${column.label}`} placeholder={labels.search} onChange={(event) => changeFilter(column.id, { text: event.target.value })} />}
        </fieldset>)}
      </div>}
      {panel === "columns" && <div className="dt-panel dt-column-options" id={`${id}-columns`} onKeyDown={(event) => { if (event.key === "Escape") { setPanel(null); columnButton.current?.focus(); } }}>
        {dataColumns.map((column) => <label key={column.id}><input type="checkbox" checked={!hidden.has(column.id)} disabled={!hidden.has(column.id) && dataColumns.length - hidden.size === 1} onChange={() => setHidden((current) => { const next = new Set(current); if (next.has(column.id)) next.delete(column.id); else next.add(column.id); return next; })} />{column.label}</label>)}
      </div>}
      {selectedRows.length > 0 && <div className="dt-selection"><strong>{selectedRows.length} {labels.selected}</strong><button type="button" className="btn btn-ghost" onClick={() => setSelected(new Set(filtered.map((row) => row.id)))}>{labels.selectFiltered} ({filtered.length})</button><button type="button" className="btn btn-ghost" onClick={() => setSelected(new Set())}>{labels.clearSelection}</button></div>}
      {exportError && <p role="alert" className="dt-error">{exportError}</p>}
      <div className="dt-scroll" role="region" aria-label={`${name}: ${labels.scroll}`} tabIndex={0} aria-busy={search !== deferredSearch}>
        <table className={`dt-table ${className}`} id={`${id}-table`}>
          <caption className="sr-only">{name}</caption>
          {cloneElement(head, {}, cloneElement(headerRow, {}, [
            <th key="selection" scope="col" className="dt-select"><input type="checkbox" aria-label={`${labels.selectPage}: ${name}`} disabled={!paginated.rows.length} checked={pageSelected > 0 && pageSelected === paginated.rows.length} ref={(node) => { if (node) node.indeterminate = pageSelected > 0 && pageSelected < paginated.rows.length; }} onChange={(event) => setSelected((current) => { const next = new Set(current); for (const row of paginated.rows) { if (event.target.checked) next.add(row.id); else next.delete(row.id); } return next; })} /></th>,
            ...visibleColumns.map((column) => {
              const sorted = sort?.columnId === column.id ? sort.direction : null;
              const Icon = sorted === "asc" ? ArrowUp : sorted === "desc" ? ArrowDown : ArrowUpDown;
              return cloneElement(headers[column.index], { key: column.id, scope: "col", "aria-sort": column.action ? undefined : sorted === "asc" ? "ascending" : sorted === "desc" ? "descending" : "none" }, column.action ? headers[column.index].props.children || labels.actions : <button type="button" className="dt-sort" aria-label={`${column.label}: ${!sorted ? labels.ascending : sorted === "asc" ? labels.descending : labels.unsorted}`} onClick={() => { setSort(!sorted ? { columnId: column.id, direction: "asc" } : sorted === "asc" ? { columnId: column.id, direction: "desc" } : null); setPage(0); }}><span>{headers[column.index].props.children}</span><Icon size={13} aria-hidden="true" /></button>);
            }),
          ]))}
          {cloneElement(body, {}, paginated.rows.length ? paginated.rows.map((row) => cloneElement(row.element, { key: row.id, className: `${row.element.props.className || ""} ${selected.has(row.id) ? "dt-row-selected" : ""}` }, [
            <td key="selection" className="dt-select"><input type="checkbox" aria-label={`${labels.selectRow}: ${row.cells[0].text}`} checked={selected.has(row.id)} onChange={() => setSelected((current) => { const next = new Set(current); if (next.has(row.id)) next.delete(row.id); else next.add(row.id); return next; })} /></td>,
            ...visibleColumns.map((column) => cloneElement(row.elements[column.index], { key: column.id })),
          ])) : <tr><td className="dt-empty" colSpan={visibleColumns.length + 1}>{rows.length ? labels.noMatches : labels.noRecords}</td></tr>)}
        </table>
      </div>
      <div className="dt-footer">
        <p role="status" aria-live="polite" aria-atomic="true">{paginated.start}-{paginated.end} {labels.of} {filtered.length} {labels.rows}{filtered.length !== rows.length ? ` (${rows.length} ${labels.rows}, ${filtered.length} ${labels.matching})` : ""}</p>
        <div className="dt-pagination">
          <label>{labels.pageSize}<select className="field" value={pageSize} onChange={(event) => { setPageSize(Number(event.target.value)); setPage(0); }}>{[10, 25, 50, 100].map((size) => <option key={size} value={size}>{size}</option>)}</select></label>
          <div className="dt-page-buttons">
            {pageButtons.map(({ label, Icon, target, disabled }, index) => <React.Fragment key={label}>{index === 2 && <span>{labels.page} {paginated.page + 1} {labels.of} {paginated.pageCount}</span>}<button type="button" className="btn" aria-label={label} disabled={disabled} onClick={() => setPage(target)}><Icon aria-hidden="true" size={15} className={lang !== "en" ? "dt-rtl-icon" : ""} /></button></React.Fragment>)}
          </div>
        </div>
      </div>
    </section>
  );
}
