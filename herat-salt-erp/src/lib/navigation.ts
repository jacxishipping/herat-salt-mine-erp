export const TAB_IDS = ["dashboard", "weighbridge", "extraction", "processing", "finance", "sales", "customers", "qc", "stores", "exports", "accounting", "expenses", "suppliers", "obligations", "reports", "settings", "hr_hse", "audit"] as const;
export type ActiveTab = typeof TAB_IDS[number];

export function tabFromHash(hash: string): ActiveTab {
  const value = hash.replace(/^#\/?/, "");
  return TAB_IDS.find((tab) => tab === value) ?? "dashboard";
}
