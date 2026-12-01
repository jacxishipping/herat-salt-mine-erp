export type TableValue = string | number | null;
export type TableKind = "text" | "number" | "date";

export interface TableColumn {
  id: string;
  label: string;
  kind: TableKind;
  action: boolean;
}

export interface TableCell {
  value: TableValue;
  text: string;
  exportValue: TableValue;
}

export interface TableRow {
  id: string;
  cells: TableCell[];
  searchText?: string;
}

export interface ColumnFilter {
  text?: string;
  exact?: boolean;
  min?: string;
  max?: string;
  from?: string;
  to?: string;
}

export interface TableView {
  search: string;
  filters: Record<string, ColumnFilter>;
  sort: { columnId: string; direction: "asc" | "desc" } | null;
}

export function normalizeTableText(value: string): string {
  return value.normalize("NFKD").replace(/[\u0300-\u036f\u064b-\u065f\u0670]/g, "")
    .replace(/\u064a/g, "\u06cc").replace(/\u0643/g, "\u06a9")
    .replace(/[\u0660-\u0669\u06f0-\u06f9]/g, (digit) => String(digit.charCodeAt(0) - (digit <= "\u0669" ? 0x660 : 0x6f0)))
    .toLocaleLowerCase().replace(/\s+/g, " ").trim();
}

export function tableNumber(value: TableValue): number | null {
  if (typeof value === "number") return Number.isFinite(value) ? value : null;
  if (value === null || !value.trim()) return null;
  const normalized = normalizeTableText(value).replace(/\u066c/g, "").replace(/\u066b/g, ".").replace(/\u2212/g, "-");
  const match = normalized.match(/[+-]?(?:\d[\d,]*(?:\.\d+)?|\.\d+)(?:e[+-]?\d+)?/);
  if (!match) return null;
  const number = Number(match[0].replace(/,/g, ""));
  return Number.isFinite(number) ? number : null;
}

function comparable(cell: TableCell, kind: TableKind): TableValue {
  if (kind === "number") return tableNumber(cell.value);
  if (kind === "date") {
    const timestamp = typeof cell.value === "number" ? cell.value : Date.parse(cell.value || "");
    return Number.isFinite(timestamp) ? timestamp : null;
  }
  return cell.value === null || cell.value === "" ? null : String(cell.value);
}

export function activeTableFilters(filters: Record<string, ColumnFilter>): number {
  return Object.values(filters).filter((filter) => [filter.text, filter.min, filter.max, filter.from, filter.to].some((value) => value !== undefined && value !== "")).length;
}

export function selectTableRows<T extends TableRow>(rows: readonly T[], columns: readonly TableColumn[], view: TableView, locale = "en"): T[] {
  const terms = normalizeTableText(view.search).split(" ").filter(Boolean);
  const dataColumns = columns.map((column, index) => ({ ...column, index })).filter((column) => !column.action);
  const filtered = rows.filter((row) => {
    const searchable = normalizeTableText(`${row.searchText || ""} ${dataColumns.map(({ index }) => `${row.cells[index].text} ${row.cells[index].value ?? ""}`).join(" ")}`);
    if (!terms.every((term) => searchable.includes(term))) return false;
    return dataColumns.every((column) => {
      const filter = view.filters[column.id];
      if (!filter) return true;
      const cell = row.cells[column.index];
      if (filter.text) {
        const value = normalizeTableText(cell.text);
        const needle = normalizeTableText(filter.text);
        if (filter.exact ? value !== needle : !value.includes(needle)) return false;
      }
      if (column.kind === "number" && (filter.min || filter.max)) {
        const value = tableNumber(cell.value);
        if (value === null) return false;
        if (filter.min && value < Number(filter.min)) return false;
        if (filter.max && value > Number(filter.max)) return false;
      }
      if (column.kind === "date" && (filter.from || filter.to)) {
        const value = comparable(cell, "date");
        if (typeof value !== "number") return false;
        const day = new Date(value).toISOString().slice(0, 10);
        if (filter.from && day < filter.from) return false;
        if (filter.to && day > filter.to) return false;
      }
      return true;
    });
  });
  const sort = view.sort;
  const columnIndex = sort ? columns.findIndex((column) => column.id === sort.columnId && !column.action) : -1;
  if (!sort || columnIndex < 0) return filtered;
  const collator = new Intl.Collator(locale, { numeric: true, sensitivity: "base" });
  const direction = sort.direction === "asc" ? 1 : -1;
  const kind = columns[columnIndex].kind;
  return filtered.map((row, index) => ({ row, index })).sort((a, b) => {
    const left = comparable(a.row.cells[columnIndex], kind);
    const right = comparable(b.row.cells[columnIndex], kind);
    if (left === null && right === null) return a.index - b.index;
    if (left === null) return 1;
    if (right === null) return -1;
    const comparison = typeof left === "number" && typeof right === "number" ? left - right : collator.compare(String(left), String(right));
    return comparison * direction || a.index - b.index;
  }).map(({ row }) => row);
}

export function paginateTableRows<T>(rows: readonly T[], requestedPage: number, requestedSize: number) {
  const pageSize = Math.max(1, Math.min(100, Math.floor(requestedSize) || 25));
  const pageCount = Math.max(1, Math.ceil(rows.length / pageSize));
  const page = Math.max(0, Math.min(pageCount - 1, Math.floor(requestedPage) || 0));
  const start = page * pageSize;
  return { rows: rows.slice(start, start + pageSize), page, pageSize, pageCount, start: rows.length ? start + 1 : 0, end: Math.min(rows.length, start + pageSize) };
}

export function tableExportData(rows: readonly TableRow[], columns: readonly TableColumn[], hidden: ReadonlySet<string>): TableValue[][] {
  const included = columns.map((column, index) => ({ ...column, index })).filter((column) => !column.action && !hidden.has(column.id));
  return [included.map((column) => column.label), ...rows.map((row) => included.map((column) => row.cells[column.index].exportValue))];
}

export function tableCsv(data: readonly (readonly TableValue[])[]): string {
  return "\uFEFF" + data.map((row) => row.map((value) => {
    let text = value === null ? "" : String(value);
    if (typeof value === "string" && /^[\s\uFEFF]*[=+\-@]/.test(text)) text = "'" + text;
    return `"${text.replace(/"/g, '""')}"`;
  }).join(",")).join("\r\n");
}
