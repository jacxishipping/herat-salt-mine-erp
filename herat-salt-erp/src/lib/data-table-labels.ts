import type { LangCode } from "@/types/erp";

const en = {
  search: "Search", searchHint: "Search all columns...", filters: "Filters", columns: "Columns",
  compact: "Compact rows", comfortable: "Comfortable rows", csv: "CSV", excel: "Excel", exporting: "Exporting...",
  reset: "Reset view", clearSelection: "Clear selection", selectPage: "Select this page", selectRow: "Select row",
  selectFiltered: "Select all matching rows", selected: "selected", noRecords: "No records yet.",
  noMatches: "No matching records. Try changing the search or filters.", rows: "rows", of: "of", matching: "matching",
  page: "Page", pageSize: "Rows per page", first: "First page", previous: "Previous page", next: "Next page", last: "Last page",
  minimum: "Minimum", maximum: "Maximum", from: "From", to: "To", all: "All values", actions: "Actions",
  ascending: "Sort ascending", descending: "Sort descending", unsorted: "Restore original order",
  exportError: "Export failed. Please try again.", scroll: "Scrollable data table", exportSelection: "Export selection",
};

export const DATA_TABLE_LABELS: Record<LangCode, typeof en> = {
  en,
  fa: {
    search: "جستجو", searchHint: "جستجو در همه ستون‌ها...", filters: "فیلترها", columns: "ستون‌ها",
    compact: "ردیف‌های فشرده", comfortable: "ردیف‌های باز", csv: "CSV", excel: "اکسل", exporting: "در حال دریافت...",
    reset: "بازنشانی نمایش", clearSelection: "لغو انتخاب", selectPage: "انتخاب این صفحه", selectRow: "انتخاب ردیف",
    selectFiltered: "انتخاب همه نتایج", selected: "انتخاب شده", noRecords: "هنوز رکوردی ثبت نشده است.",
    noMatches: "رکوردی یافت نشد. جستجو یا فیلترها را تغییر دهید.", rows: "ردیف", of: "از", matching: "مطابق",
    page: "صفحه", pageSize: "ردیف در هر صفحه", first: "صفحه اول", previous: "صفحه قبلی", next: "صفحه بعدی", last: "صفحه آخر",
    minimum: "حداقل", maximum: "حداکثر", from: "از", to: "تا", all: "همه مقادیر", actions: "عملیات",
    ascending: "مرتب‌سازی صعودی", descending: "مرتب‌سازی نزولی", unsorted: "ترتیب اولیه",
    exportError: "دریافت فایل ناموفق بود. دوباره تلاش کنید.", scroll: "جدول قابل پیمایش", exportSelection: "دریافت انتخاب‌ها",
  },
  ps: {
    search: "لټون", searchHint: "په ټولو ستونونو کې لټون...", filters: "چاڼونه", columns: "ستونونه",
    compact: "لنډ قطارونه", comfortable: "پراخ قطارونه", csv: "CSV", excel: "اکسل", exporting: "د کښته کولو په حال کې...",
    reset: "لید بېرته برابرول", clearSelection: "ټاکنه پاکول", selectPage: "دا پاڼه ټاکل", selectRow: "قطار ټاکل",
    selectFiltered: "ټولې پایلې ټاکل", selected: "ټاکل شوي", noRecords: "تر اوسه ریکارډ نشته.",
    noMatches: "ریکارډ ونه موندل شو. لټون یا چاڼونه بدل کړئ.", rows: "قطارونه", of: "له", matching: "برابر",
    page: "پاڼه", pageSize: "په هره پاڼه قطارونه", first: "لومړۍ پاڼه", previous: "مخکینۍ پاڼه", next: "راتلونکې پاڼه", last: "وروستۍ پاڼه",
    minimum: "لږ تر لږه", maximum: "ډېر تر ډېره", from: "له", to: "تر", all: "ټول ارزښتونه", actions: "کړنې",
    ascending: "له کوچني څخه لوی ته", descending: "له لوی څخه کوچني ته", unsorted: "اصلي ترتیب",
    exportError: "د فایل کښته کول ناکام شول. بیا هڅه وکړئ.", scroll: "د سکرول وړ جدول", exportSelection: "ټاکل شوي کښته کول",
  },
};
