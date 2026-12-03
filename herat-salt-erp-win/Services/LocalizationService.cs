using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Text.RegularExpressions;
using System.Windows;
using HeratSaltErp.Models;

namespace HeratSaltErp.Services;

public static class LocalizationService
{
    private static readonly Regex PlaceholderPattern = new(@"\{([A-Za-z][A-Za-z0-9_]*)\}", RegexOptions.Compiled);

    public static FlowDirection GetFlowDirection(LangCode lang) =>
        lang == LangCode.EN ? FlowDirection.LeftToRight : FlowDirection.RightToLeft;

    public static bool CanEditTranslationCatalog(UserRole role, bool isAuthenticated) =>
        isAuthenticated && role == UserRole.MINE_OWNER;

    public static string FormatTemplate(string template, IReadOnlyDictionary<string, string> values)
    {
        ArgumentNullException.ThrowIfNull(template);
        ArgumentNullException.ThrowIfNull(values);
        return PlaceholderPattern.Replace(template, match =>
            values.TryGetValue(match.Groups[1].Value, out var value) ? value : match.Value);
    }

    public static TranslationCatalog ValidateCatalog(TranslationCatalog? catalog)
    {
        if (catalog is null) throw new InvalidDataException("Translation catalog is empty.");

        var validated = new TranslationCatalog();
        ValidateLanguage(catalog.En, LangCode.EN, validated.En);
        ValidateLanguage(catalog.Fa, LangCode.FA, validated.Fa);
        ValidateLanguage(catalog.Ps, LangCode.PS, validated.Ps);
        return validated;
    }

    private static void ValidateLanguage(
        Dictionary<string, string>? overrides,
        LangCode lang,
        Dictionary<string, string> destination)
    {
        if (overrides is null) throw new InvalidDataException($"{lang} translations must be an object.");
        var defaults = GetStrings(lang);
        foreach (var (key, value) in overrides)
        {
            if (!defaults.TryGetValue(key, out var defaultValue))
                throw new InvalidDataException($"Unknown {lang} translation key: {key}");
            if (value is null || value.Length > 2000)
                throw new InvalidDataException($"Translation value for {key} is invalid or too long.");
            if (!string.IsNullOrWhiteSpace(value) &&
                !GetPlaceholders(defaultValue).SetEquals(GetPlaceholders(value)))
                throw new InvalidDataException($"Translation value for {key} must preserve its placeholders.");
            destination.Add(key, value);
        }
    }

    private static HashSet<string> GetPlaceholders(string value) =>
        PlaceholderPattern.Matches(value)
            .Select(match => match.Groups[1].Value)
            .ToHashSet(StringComparer.Ordinal);

    public static Dictionary<string, string> ApplyOverrides(
        Dictionary<string, string> defaults,
        Dictionary<string, string>? overrides)
    {
        var result = new Dictionary<string, string>(defaults);
        if (overrides is null) return result;
        foreach (var (key, value) in overrides)
        {
            if (!string.IsNullOrWhiteSpace(value) && result.ContainsKey(key))
                result[key] = value;
        }
        return result;
    }

    public static Dictionary<string, string> GetStrings(LangCode lang) => lang switch
    {
        LangCode.FA => new()
        {
            ["WindowTitle"] = "Herat Salt Mine ERP — Ghoryan & Kuhsan Operations (Windows C#)",
            ["BrandTitle"] = "سیستم جامع معدن نمک هرات",
            ["BrandSub"] = "عملیات غوریان و کهسان",
            ["NavSectionOperations"] = "OPERATIONS",
            ["NavSectionCommercial"] = "COMMERCIAL & EXPORTS",
            ["NavSectionFinanceGovernance"] = "FINANCE & GOVERNANCE",
            ["NavDashboard"] = "داشبورد مدیریتی",
            ["NavWeighbridge"] = "کانته و بارنامه QR",
            ["NavExtraction"] = "استخراج و ماشین‌آلات",
            ["NavProcessing"] = "پروسس و گدام‌داری",
            ["NavQcLab"] = "لابراتوار کیفیت (QC / CoA)",
            ["NavStores"] = "انبار پرزه‌جات و مواد مصرفی",
            ["NavSales"] = "فروش و سفارشات",
            ["NavCustomers"] = "مشتریان و قراردادها",
            ["NavExports"] = "صادرات و گمرک اسلام‌قلعه",
            ["NavFinance"] = "مالی، حواله و وزارت معادن",
            ["NavGovObligations"] = "تعهدات دولتی و پروژه‌های عام‌المنفعه",
            ["NavAccounting"] = "حسابداری دوطرفه (دفتر کل)",
            ["NavExpenses"] = "مصارف روزانه و تنخواه معدن",
            ["NavSuppliers"] = "تمویل‌کنندگان و خریداری",
            ["NavReports"] = "گزارش‌ها و تحلیل بدهی‌ها",
            ["NavHrHse"] = "کارگران، معاشات و ایمنی (HSE)",
            ["NavAudit"] = "دفتر ممیزی غیرقابل تغییر",
            ["NavSettings"] = "تنظیمات و سخت‌افزار کانته",
            ["NavReorderHelp"] = "برای جابه‌جایی این مورد در بخش خود، Alt+بالا یا Alt+پایین را فشار دهید.",
            ["NavReorderSaveFailed"] = "ترتیب منو در این دستگاه ذخیره نشد.",
            ["TranslationOwnerOnly"] = "Only the mine owner can edit translation catalogs.",
            ["TranslationCatalogInvalid"] = "Translation catalog is invalid: {reason}",
            ["Online"] = "متصل به سرور مرکزی",
            ["Offline"] = "حالت آفلاین معدن",
            ["OfflineToggle"] = "حالت آفلاین",
            ["SyncNow"] = "همگام‌سازی صف",
            ["PendingSyncLabelTemplate"] = "{label} ({count})",
            ["PostgresConfigured"] = "PostgreSQL configured",
            ["PostgresUnavailable"] = "PostgreSQL unavailable",
            ["PostgresConnectedDetails"] = "Connected to PostgreSQL {details}",
            ["PostgresConnectedWriteSkipped"] = "Connected to PostgreSQL. Last write skipped: {error}",
            ["SiteSyncLink"] = "Site Sync Link",
            ["FxLabel"] = "FX",
            ["FxRateToolTip"] = "USD to AFN Exchange Rate",
            ["ThemeToggleToolTip"] = "Toggle Dark / Light Theme",
            ["ThemeSwitchedDark"] = "Switched to Dark Mode",
            ["ThemeSwitchedLight"] = "Switched to Light Mode",
            ["OfflineModeActivated"] = "Offline Mine Mode active — queuing locally",
            ["ActiveRoleToast"] = "Active Role: {role}",
            ["RoleMineOwner"] = "MINE_OWNER",
            ["RoleSiteOpsManager"] = "SITE_OPS_MANAGER",
            ["RoleWeighbridgeClerk"] = "WEIGHBRIDGE_CLERK",
            ["RoleWarehouseOfficer"] = "WAREHOUSE_OFFICER",
            ["RoleFinanceOfficer"] = "FINANCE_OFFICER",
            ["RoleHseComplianceOfficer"] = "HSE_COMPLIANCE_OFFICER",
            ["NotSignedIn"] = "Not signed in",
            ["SignedOut"] = "Signed out",
            ["OfflineOperatorBadge"] = "Offline: {email}",
            ["LoginTitle"] = "Windows DPAPI Operator Sign-In",
            ["Close"] = "Close",
            ["LoginEmailHint"] = "Operator Email (owner / ops / kanta / warehouse / finance / hse @heratsalt.af)",
            ["LoginPassword"] = "Password",
            ["LoginSubmit"] = "Sign In & Seal DPAPI Token",
            ["EmailAndPasswordRequired"] = "Email and password are required.",
            ["LoginServerRejected"] = "The server rejected that email or password.",
            ["LoginInvalidCredentials"] = "Invalid operator email or password.",
            ["LoginSignedIn"] = "Signed in as {name}",
            ["LoginSignedInOfflineApi"] = "Signed in as {name}. The API is unreachable, so sync stays queued.",
            ["LoginOfflineUnavailable"] = "API unreachable. This device has no valid offline sign-in for that account.",
            ["LoginOfflineSuccess"] = "Signed in using this device's expiring offline credential. Sync remains queued.",
            ["SignInRequired"] = "Sign in before recording mine operations.",
            ["DashboardSubtitle"] = "Ghoryan & Kuhsan Salt Operations · MoMP Royalty & Islam Qala / Torghundi Customs",
            ["KpiFuelTemplate"] = "{efficiency} L/MT ({total} L)",
            ["KpiFuelEmpty"] = "0 L/MT",
            ["KpiProcessedQuality"] = "86.8% Yield (35–42 ppm I2)",
            ["KpiDispatchVerification"] = "Digital Kanta Verified",
            ["DashboardRoyaltyTemplate"] = "{label}: {amount}",
            ["KpiRevenueRestricted"] = "RBAC Restricted",
            ["DashboardTargetsHeader"] = "ACTIVE QUARRY & BRINE PAN TARGETS",
            ["DashboardKantaStatus"] = "Windows COM3 RS-232 Weighbridge Bridge ready · SHA-256 QR sealing active.",
            ["DashboardOfflineStoreStatus"] = "Offline store persisted in %LocalAppData%\\HeratSaltErp\\herat_salt_erp.db (ACID SQLite WAL).",
            ["GridSearch"] = "جستجو",
            ["GridFilters"] = "فیلترها",
            ["GridReset"] = "بازنشانی",
            ["IssueTicket"] = "ثبت تکت و کد QR",
            ["CaptureScale"] = "خوانش کانته RS-232",
            ["ExportCsv"] = "خروجی اکسل / CSV",
            ["PrintWaybill"] = "چاپ بارنامه ۸۰ میلی‌متر",
            ["KpiExtracted"] = "استخراج امروز",
            ["KpiProcessed"] = "پروسس و آیودین‌دار",
            ["KpiDispatched"] = "ارسال شده (کانته)",
            ["KpiRevenue"] = "ارزش ناخالص فروش",
            ["KpiRoyalty"] = "حق‌الامتیاز وزارت معادن"
        },
        LangCode.PS => new()
        {
            ["WindowTitle"] = "Herat Salt Mine ERP — Ghoryan & Kuhsan Operations (Windows C#)",
            ["BrandTitle"] = "د هرات د مالګې کان ERP",
            ["BrandSub"] = "د غوریان او کهسان عملیات",
            ["NavSectionOperations"] = "OPERATIONS",
            ["NavSectionCommercial"] = "COMMERCIAL & EXPORTS",
            ["NavSectionFinanceGovernance"] = "FINANCE & GOVERNANCE",
            ["NavDashboard"] = "اجرائیوي ډشبورډ",
            ["NavWeighbridge"] = "کانته او QR بارنامه",
            ["NavExtraction"] = "استخراج او ماشینري",
            ["NavProcessing"] = "پروسس او ګودام",
            ["NavQcLab"] = "د کیفیت لابراتوار (QC)",
            ["NavStores"] = "پرزه‌جات او مصرفي توکي",
            ["NavSales"] = "پلور او فرمایشونه",
            ["NavCustomers"] = "پیرودونکي او قراردادونه",
            ["NavExports"] = "صادرات او د اسلام‌قلعه ګمرک",
            ["NavFinance"] = "مالي، حواله او کانونو وزارت",
            ["NavGovObligations"] = "دولتي مکلفیتونه او پروژې",
            ["NavAccounting"] = "دوه اړخیزه محاسبه (دفتر کل)",
            ["NavExpenses"] = "ورځني لګښتونه او مصارف",
            ["NavSuppliers"] = "اکمالوونکي او پیرودل",
            ["NavReports"] = "راپورونه او تحلیل",
            ["NavHrHse"] = "کارګران، معاشونه او HSE",
            ["NavAudit"] = "نه بدلیدونکی تفتیش",
            ["NavSettings"] = "تنظیمات او کانته COM",
            ["NavReorderHelp"] = "د دې توکي د خپلې برخې دننه د لېږد لپاره Alt+پورته یا Alt+ښکته کېکاږئ.",
            ["NavReorderSaveFailed"] = "د مېنو ترتیب په دې وسیله کې خوندي نه شو.",
            ["TranslationOwnerOnly"] = "Only the mine owner can edit translation catalogs.",
            ["TranslationCatalogInvalid"] = "Translation catalog is invalid: {reason}",
            ["Online"] = "له مرکزي سرور سره وصل",
            ["Offline"] = "د کان آفلاین حالت",
            ["OfflineToggle"] = "آفلاین حالت",
            ["SyncNow"] = "صف همغږی کړئ",
            ["PendingSyncLabelTemplate"] = "{label} ({count})",
            ["PostgresConfigured"] = "PostgreSQL configured",
            ["PostgresUnavailable"] = "PostgreSQL unavailable",
            ["PostgresConnectedDetails"] = "Connected to PostgreSQL {details}",
            ["PostgresConnectedWriteSkipped"] = "Connected to PostgreSQL. Last write skipped: {error}",
            ["SiteSyncLink"] = "Site Sync Link",
            ["FxLabel"] = "FX",
            ["FxRateToolTip"] = "USD to AFN Exchange Rate",
            ["ThemeToggleToolTip"] = "Toggle Dark / Light Theme",
            ["ThemeSwitchedDark"] = "Switched to Dark Mode",
            ["ThemeSwitchedLight"] = "Switched to Light Mode",
            ["OfflineModeActivated"] = "Offline Mine Mode active — queuing locally",
            ["ActiveRoleToast"] = "Active Role: {role}",
            ["RoleMineOwner"] = "MINE_OWNER",
            ["RoleSiteOpsManager"] = "SITE_OPS_MANAGER",
            ["RoleWeighbridgeClerk"] = "WEIGHBRIDGE_CLERK",
            ["RoleWarehouseOfficer"] = "WAREHOUSE_OFFICER",
            ["RoleFinanceOfficer"] = "FINANCE_OFFICER",
            ["RoleHseComplianceOfficer"] = "HSE_COMPLIANCE_OFFICER",
            ["NotSignedIn"] = "Not signed in",
            ["SignedOut"] = "Signed out",
            ["OfflineOperatorBadge"] = "Offline: {email}",
            ["LoginTitle"] = "Windows DPAPI Operator Sign-In",
            ["Close"] = "Close",
            ["LoginEmailHint"] = "Operator Email (owner / ops / kanta / warehouse / finance / hse @heratsalt.af)",
            ["LoginPassword"] = "Password",
            ["LoginSubmit"] = "Sign In & Seal DPAPI Token",
            ["EmailAndPasswordRequired"] = "Email and password are required.",
            ["LoginServerRejected"] = "The server rejected that email or password.",
            ["LoginInvalidCredentials"] = "Invalid operator email or password.",
            ["LoginSignedIn"] = "Signed in as {name}",
            ["LoginSignedInOfflineApi"] = "Signed in as {name}. The API is unreachable, so sync stays queued.",
            ["LoginOfflineUnavailable"] = "API unreachable. This device has no valid offline sign-in for that account.",
            ["LoginOfflineSuccess"] = "Signed in using this device's expiring offline credential. Sync remains queued.",
            ["SignInRequired"] = "Sign in before recording mine operations.",
            ["DashboardSubtitle"] = "Ghoryan & Kuhsan Salt Operations · MoMP Royalty & Islam Qala / Torghundi Customs",
            ["KpiFuelTemplate"] = "{efficiency} L/MT ({total} L)",
            ["KpiFuelEmpty"] = "0 L/MT",
            ["KpiProcessedQuality"] = "86.8% Yield (35–42 ppm I2)",
            ["KpiDispatchVerification"] = "Digital Kanta Verified",
            ["DashboardRoyaltyTemplate"] = "{label}: {amount}",
            ["KpiRevenueRestricted"] = "RBAC Restricted",
            ["DashboardTargetsHeader"] = "ACTIVE QUARRY & BRINE PAN TARGETS",
            ["DashboardKantaStatus"] = "Windows COM3 RS-232 Weighbridge Bridge ready · SHA-256 QR sealing active.",
            ["DashboardOfflineStoreStatus"] = "Offline store persisted in %LocalAppData%\\HeratSaltErp\\herat_salt_erp.db (ACID SQLite WAL).",
            ["GridSearch"] = "لټون",
            ["GridFilters"] = "چاڼونه",
            ["GridReset"] = "بیا برابرول",
            ["IssueTicket"] = "ټکټ او QR ثبت کړئ",
            ["CaptureScale"] = "د RS-232 کانتې وزن",
            ["ExportCsv"] = "اکسل / CSV راپور",
            ["PrintWaybill"] = "۸۰mm بارنامه چاپ کړئ",
            ["KpiExtracted"] = "نننی استخراج",
            ["KpiProcessed"] = "پروسس او ایوډین شوې",
            ["KpiDispatched"] = "لېږل شوې (کانته)",
            ["KpiRevenue"] = "د پلور ناخالص ارزښت",
            ["KpiRoyalty"] = "د کانونو وزارت حق‌الامتیاز"
        },
        _ => new()
        {
            ["WindowTitle"] = "Herat Salt Mine ERP — Ghoryan & Kuhsan Operations (Windows C#)",
            ["BrandTitle"] = "Herat Salt ERP",
            ["BrandSub"] = "Ghoryan & Kuhsan Operations",
            ["NavSectionOperations"] = "OPERATIONS",
            ["NavSectionCommercial"] = "COMMERCIAL & EXPORTS",
            ["NavSectionFinanceGovernance"] = "FINANCE & GOVERNANCE",
            ["NavDashboard"] = "Executive Dashboard",
            ["NavWeighbridge"] = "Weighbridge (Kanta)",
            ["NavExtraction"] = "Extraction & Fleet",
            ["NavProcessing"] = "Processing & Stock",
            ["NavQcLab"] = "QC Lab & Certificates",
            ["NavStores"] = "Consumables & Spare Parts",
            ["NavSales"] = "Sales & Spot Orders",
            ["NavCustomers"] = "Customers & Contracts",
            ["NavExports"] = "Export Customs & Logistics",
            ["NavFinance"] = "Finance, Hawala & MoMP",
            ["NavGovObligations"] = "Gov Obligations & CSR Builds",
            ["NavAccounting"] = "Accounting & General Ledger",
            ["NavExpenses"] = "Mine Expenses & Petty Cash",
            ["NavSuppliers"] = "Suppliers & AP Bills",
            ["NavReports"] = "Reports & Aging Analytics",
            ["NavHrHse"] = "Labors, Salaries & HSE",
            ["NavAudit"] = "Immutable Audit Log",
            ["NavSettings"] = "Settings & Scale COM",
            ["NavReorderHelp"] = "Press Alt+Up or Alt+Down to move this item within its section.",
            ["NavReorderSaveFailed"] = "Your navigation order could not be saved on this device.",
            ["TranslationOwnerOnly"] = "Only the mine owner can edit translation catalogs.",
            ["TranslationCatalogInvalid"] = "Translation catalog is invalid: {reason}",
            ["Online"] = "Cloud Connected",
            ["Offline"] = "Offline Site Mode",
            ["OfflineToggle"] = "Offline Mode",
            ["SyncNow"] = "Sync Queue",
            ["PendingSyncLabelTemplate"] = "{label} ({count})",
            ["PostgresConfigured"] = "PostgreSQL configured",
            ["PostgresUnavailable"] = "PostgreSQL unavailable",
            ["PostgresConnectedDetails"] = "Connected to PostgreSQL {details}",
            ["PostgresConnectedWriteSkipped"] = "Connected to PostgreSQL. Last write skipped: {error}",
            ["SiteSyncLink"] = "Site Sync Link",
            ["FxLabel"] = "FX",
            ["FxRateToolTip"] = "USD to AFN Exchange Rate",
            ["ThemeToggleToolTip"] = "Toggle Dark / Light Theme",
            ["ThemeSwitchedDark"] = "Switched to Dark Mode",
            ["ThemeSwitchedLight"] = "Switched to Light Mode",
            ["OfflineModeActivated"] = "Offline Mine Mode active — queuing locally",
            ["ActiveRoleToast"] = "Active Role: {role}",
            ["RoleMineOwner"] = "MINE_OWNER",
            ["RoleSiteOpsManager"] = "SITE_OPS_MANAGER",
            ["RoleWeighbridgeClerk"] = "WEIGHBRIDGE_CLERK",
            ["RoleWarehouseOfficer"] = "WAREHOUSE_OFFICER",
            ["RoleFinanceOfficer"] = "FINANCE_OFFICER",
            ["RoleHseComplianceOfficer"] = "HSE_COMPLIANCE_OFFICER",
            ["NotSignedIn"] = "Not signed in",
            ["SignedOut"] = "Signed out",
            ["OfflineOperatorBadge"] = "Offline: {email}",
            ["LoginTitle"] = "Windows DPAPI Operator Sign-In",
            ["Close"] = "Close",
            ["LoginEmailHint"] = "Operator Email (owner / ops / kanta / warehouse / finance / hse @heratsalt.af)",
            ["LoginPassword"] = "Password",
            ["LoginSubmit"] = "Sign In & Seal DPAPI Token",
            ["EmailAndPasswordRequired"] = "Email and password are required.",
            ["LoginServerRejected"] = "The server rejected that email or password.",
            ["LoginInvalidCredentials"] = "Invalid operator email or password.",
            ["LoginSignedIn"] = "Signed in as {name}",
            ["LoginSignedInOfflineApi"] = "Signed in as {name}. The API is unreachable, so sync stays queued.",
            ["LoginOfflineUnavailable"] = "API unreachable. This device has no valid offline sign-in for that account.",
            ["LoginOfflineSuccess"] = "Signed in using this device's expiring offline credential. Sync remains queued.",
            ["SignInRequired"] = "Sign in before recording mine operations.",
            ["DashboardSubtitle"] = "Ghoryan & Kuhsan Salt Operations · MoMP Royalty & Islam Qala / Torghundi Customs",
            ["KpiFuelTemplate"] = "{efficiency} L/MT ({total} L)",
            ["KpiFuelEmpty"] = "0 L/MT",
            ["KpiProcessedQuality"] = "86.8% Yield (35–42 ppm I2)",
            ["KpiDispatchVerification"] = "Digital Kanta Verified",
            ["DashboardRoyaltyTemplate"] = "{label}: {amount}",
            ["KpiRevenueRestricted"] = "RBAC Restricted",
            ["DashboardTargetsHeader"] = "ACTIVE QUARRY & BRINE PAN TARGETS",
            ["DashboardKantaStatus"] = "Windows COM3 RS-232 Weighbridge Bridge ready · SHA-256 QR sealing active.",
            ["DashboardOfflineStoreStatus"] = "Offline store persisted in %LocalAppData%\\HeratSaltErp\\herat_salt_erp.db (ACID SQLite WAL).",
            ["GridSearch"] = "Search",
            ["GridFilters"] = "Filters",
            ["GridReset"] = "Reset",
            ["IssueTicket"] = "Issue QR Ticket",
            ["CaptureScale"] = "Capture RS-232 Scale",
            ["ExportCsv"] = "Export CSV / Excel",
            ["PrintWaybill"] = "Print 80mm Waybill",
            ["KpiExtracted"] = "Extracted Today",
            ["KpiProcessed"] = "Processed & Iodized",
            ["KpiDispatched"] = "Dispatched (Kanta)",
            ["KpiRevenue"] = "Gross Dispatch Value",
            ["KpiRoyalty"] = "Pending MoMP Royalty"
        }
    };
}
