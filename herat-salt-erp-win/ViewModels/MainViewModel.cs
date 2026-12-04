using System;
using System.Collections.Generic;
using System.Collections.ObjectModel;
using System.ComponentModel;
using System.Linq;
using System.Runtime.CompilerServices;
using System.Text.Json;
using System.IO;
using System.Threading.Tasks;
using System.Windows;
using System.Windows.Controls;
using System.Windows.Documents;
using System.Windows.Input;
using System.Windows.Media;
using System.Windows.Media.Imaging;
using Microsoft.Data.Sqlite;
using Microsoft.Win32;
using HeratSaltErp.Models;
using HeratSaltErp.Services;

namespace HeratSaltErp.ViewModels;

public sealed class RelayCommand : ICommand
{
    private readonly Action<object?> _execute;
    private readonly Func<object?, bool>? _canExecute;

    public RelayCommand(Action<object?> execute, Func<object?, bool>? canExecute = null)
    {
        _execute = execute;
        _canExecute = canExecute;
    }

    public bool CanExecute(object? parameter) => _canExecute?.Invoke(parameter) ?? true;
    public void Execute(object? parameter) => _execute(parameter);
    public event EventHandler? CanExecuteChanged
    {
        add => CommandManager.RequerySuggested += value;
        remove => CommandManager.RequerySuggested -= value;
    }
}

public sealed class TranslationEditorRow : INotifyPropertyChanged
{
    private string _override;

    public TranslationEditorRow(string key, string defaultValue, string overrideValue)
    {
        Key = key;
        DefaultValue = defaultValue;
        _override = overrideValue;
    }

    public event PropertyChangedEventHandler? PropertyChanged;
    public string Key { get; }
    public string DefaultValue { get; }
    public string Override
    {
        get => _override;
        set
        {
            if (_override == value) return;
            _override = value;
            PropertyChanged?.Invoke(this, new PropertyChangedEventArgs(nameof(Override)));
            OverrideChanged?.Invoke(this, value);
        }
    }
    public event Action<TranslationEditorRow, string>? OverrideChanged;
}

public sealed class MainViewModel : INotifyPropertyChanged
{
    private readonly ErpDataService _dataService = new();
    private readonly KantaSerialService _kantaService = new();
    private readonly ErpLocalSnapshot _snapshot;

    public event PropertyChangedEventHandler? PropertyChanged;
    private void OnPropertyChanged([CallerMemberName] string? name = null) =>
        PropertyChanged?.Invoke(this, new PropertyChangedEventArgs(name));

    // Collections
    public ObservableCollection<MineZone> Zones { get; }
    public ObservableCollection<FleetAsset> FleetAssets { get; }
    public ObservableCollection<ExtractionLog> ExtractionLogs { get; }
    public ObservableCollection<WeighbridgeTicket> WeighbridgeTickets { get; }
    public ObservableCollection<WeighbridgeTicket> FilteredTickets { get; } = new();
    public ObservableCollection<WarehouseStock> WarehouseStocks { get; }
    public ObservableCollection<InventoryTransfer> InventoryTransfers { get; }
    public ObservableCollection<ProcessingBatch> ProcessingBatches { get; }
    public ObservableCollection<CustomerAccount> Customers { get; }
    public ObservableCollection<TonnageContract> Contracts { get; }
    public ObservableCollection<InvoiceRecord> Invoices { get; }
    public ObservableCollection<SupplierBill> SupplierBills { get; }
    public ObservableCollection<FinancialEntry> FinancialLedger { get; }
    public ObservableCollection<MompRoyalty> MompRoyalties { get; }
    public ObservableCollection<EmployeePayroll> PayrollRecords { get; }
    public ObservableCollection<AttendanceRecord> AttendanceRecords { get; }
    public ObservableCollection<PpeIssuance> PpeIssuances { get; }
    public ObservableCollection<HseIncident> HseIncidents { get; }
    public ObservableCollection<OperatorAccount> Operators { get; }
    public ObservableCollection<GlAccount> ChartOfAccounts { get; }
    public ObservableCollection<JournalEntry> JournalEntries { get; }
    public ObservableCollection<JournalEntry> FilteredJournals { get; } = new();
    public ObservableCollection<QcLabTest> QcLabTests { get; }
    public ObservableCollection<ExportShipment> ExportShipments { get; }
    public ObservableCollection<ConsumableItem> ConsumableItems { get; }
    public ObservableCollection<MineExpense> MineExpenses { get; }
    public ObservableCollection<GovernmentObligation> GovernmentObligations { get; }
    public ObservableCollection<AuditLogEntry> AuditLogs { get; }
    public ObservableCollection<TranslationEditorRow> TranslationRows { get; } = new();
    public IReadOnlyList<LangCode> AllLanguages { get; } = Enum.GetValues<LangCode>();

    // Reference Lists
    public IReadOnlyList<UserRole> AllRoles { get; } = Enum.GetValues<UserRole>();
    public IReadOnlyList<string> SaltGrades { get; } = new[]
    {
        "INDUSTRIAL_RAW_ROCK", "REFINED_IODIZED_25KG", "REFINED_IODIZED_50KG",
        "REFINED_IODIZED_1KG", "LIVESTOCK_SALT_BLOCK", "DEICING_CHEMICAL"
    };
    public IReadOnlyList<string> Destinations { get; } = new[]
    {
        "HERAT_LOCAL", "DOMESTIC_PROVINCE", "ISLAM_QALA_EXPORT", "TORGHUNDI_EXPORT"
    };
    public IReadOnlyList<string> PaymentMethods { get; } = new[] { "HAWALA", "CASH", "BANK_TRANSFER" };
    public IReadOnlyList<string> WarehouseCodes { get; } = new[] { "WH-GHR-SITE", "WH-HRT-CITY", "WH-ISQ-STG" };
    public IReadOnlyList<string> ExtractionMethods { get; } = new[] { "ROCK_BLASTING_CUTTING", "SOLAR_EVAPORATION" };
    public IReadOnlyList<string> Shifts { get; } = new[] { "SHIFT_A_DAY", "SHIFT_B_NIGHT" };
    public IReadOnlyList<string> HseCategories { get; } = new[] { "DUST_EXCEEDANCE", "NEAR_MISS", "EQUIPMENT_HAZARD", "INJURY" };
    public IReadOnlyList<string> HseSeverities { get; } = new[] { "LOW", "MEDIUM", "HIGH", "CRITICAL" };
    public IReadOnlyList<string> SupplierCategories { get; } = new[] { "DIESEL_FUEL", "EXPLOSIVES", "PACKAGING_BAGS", "POTASSIUM_IODATE", "SPARE_PARTS" };
    public IReadOnlyList<string> AvailableComPorts { get; }
    public IReadOnlyList<int> BaudRates { get; } = new[] { 9600, 19200, 38400, 57600, 115200 };

    // Navigation & Theme
    private string _activeTab = "Dashboard";
    public DesktopNavigationOrder NavigationOrder => DesktopNavigationOrder.Normalize(_snapshot.Settings.NavigationOrder);

    public string ActiveTab
    {
        get => _activeTab;
        set { _activeTab = value; OnPropertyChanged(); OnPropertyChanged(nameof(ActiveBreadcrumb)); }
    }

    private bool _isDarkTheme = true;
    public bool IsDarkTheme
    {
        get => _isDarkTheme;
        set
        {
            _isDarkTheme = value;
            App.ApplyTheme(value);
            OnPropertyChanged();
            ShowToast(value ? Strings["ThemeSwitchedDark"] : Strings["ThemeSwitchedLight"]);
        }
    }

    private LangCode _lang = LangCode.EN;
    public LangCode CurrentLang
    {
        get => _lang;
        set
        {
            _lang = value;
            RefreshCurrentStrings();
            OnPropertyChanged();
            OnPropertyChanged(nameof(WindowFlowDirection));
        }
    }

    public FlowDirection WindowFlowDirection => LocalizationService.GetFlowDirection(CurrentLang);
    public Dictionary<string, string> Strings { get; private set; } = LocalizationService.GetStrings(LangCode.EN);
    private LangCode _translationEditLang = LangCode.EN;
    public LangCode TranslationEditLang
    {
        get => _translationEditLang;
        set { _translationEditLang = value; OnPropertyChanged(); RefreshTranslationRows(); }
    }
    private string _translationSearch = "";
    public string TranslationSearch
    {
        get => _translationSearch;
        set { _translationSearch = value; OnPropertyChanged(); RefreshTranslationRows(); }
    }

    private CurrencyCode _currency = CurrencyCode.AFN;
    public CurrencyCode CurrentCurrency
    {
        get => _currency;
        set { _currency = value; OnPropertyChanged(); RefreshKpis(); }
    }

    private double _usdToAfn = 71.50;
    public double UsdToAfn
    {
        get => _usdToAfn;
        set
        {
            if (value > 0)
            {
                _usdToAfn = value;
                _snapshot.UsdToAfn = value;
                OnPropertyChanged();
                RefreshKpis();
            }
        }
    }

    private UserRole _activeRole = UserRole.MINE_OWNER;
    public UserRole ActiveRole
    {
        get => _activeRole;
        set
        {
            _activeRole = value;
            OnPropertyChanged();
            OnPropertyChanged(nameof(OperatorRoleLabel));
            OnPropertyChanged(nameof(CanViewFinancials));
            OnPropertyChanged(nameof(CannotViewFinancials));
            OnPropertyChanged(nameof(CanApproveVoid));
            OnPropertyChanged(nameof(CanViewAuditLogs));
            OnPropertyChanged(nameof(CannotViewAuditLogs));
            OnPropertyChanged(nameof(CanEditTranslations));
            OnPropertyChanged(nameof(CannotEditTranslations));
            OnPropertyChanged(nameof(IsTranslationEditorReadOnly));
            CommandManager.InvalidateRequerySuggested();
            RefreshKpis();
            ShowToast(LocalizationService.FormatTemplate(
                Strings["ActiveRoleToast"],
                new Dictionary<string, string> { ["role"] = GetRoleLabel(value) }));
        }
    }

    // Operator DPAPI Login Modal
    private bool _isLoginOpen = true;
    public bool IsLoginOpen { get => _isLoginOpen; set { _isLoginOpen = value; OnPropertyChanged(); } }
    private string _loginEmail = "";
    public string LoginEmail { get => _loginEmail; set { _loginEmail = value; OnPropertyChanged(); } }
    private string _loginPassword = "";
    public string LoginPassword { get => _loginPassword; set { _loginPassword = value; OnPropertyChanged(); } }
    private bool _isAuthenticated;
    public bool IsAuthenticated
    {
        get => _isAuthenticated;
        private set
        {
            _isAuthenticated = value;
            OnPropertyChanged();
            OnPropertyChanged(nameof(OperatorButtonLabel));
            OnPropertyChanged(nameof(OperatorRoleLabel));
            OnPropertyChanged(nameof(CanViewFinancials));
            OnPropertyChanged(nameof(CannotViewFinancials));
            OnPropertyChanged(nameof(CanApproveVoid));
            OnPropertyChanged(nameof(CanViewAuditLogs));
            OnPropertyChanged(nameof(CannotViewAuditLogs));
            OnPropertyChanged(nameof(CanEditTranslations));
            OnPropertyChanged(nameof(CannotEditTranslations));
            OnPropertyChanged(nameof(IsTranslationEditorReadOnly));
            CommandManager.InvalidateRequerySuggested();
        }
    }
    public string OperatorRoleLabel => IsAuthenticated ? GetRoleLabel(ActiveRole) : Strings["SignedOut"];
    private string _operatorBadge = "Not signed in";
    private string _offlineOperatorEmail = "";
    public string OperatorBadge { get => _operatorBadge; set { _operatorBadge = value; OnPropertyChanged(); OnPropertyChanged(nameof(OperatorButtonLabel)); } }
    public string OperatorButtonLabel => !IsAuthenticated
        ? Strings["NotSignedIn"]
        : !string.IsNullOrEmpty(_offlineOperatorEmail)
            ? LocalizationService.FormatTemplate(
                Strings["OfflineOperatorBadge"],
                new Dictionary<string, string> { ["email"] = _offlineOperatorEmail })
            : OperatorBadge;

    private bool _isOfflineMode;
    public bool IsOfflineMode
    {
        get => _isOfflineMode;
        set
        {
            _isOfflineMode = value;
            OnPropertyChanged();
            OnPropertyChanged(nameof(ConnectionStatusText));
            if (!value) _ = SyncOfflineQueueAsync();
            else ShowToast(Strings["OfflineModeActivated"]);
        }
    }

    public string ConnectionStatusText => IsOfflineMode ? Strings["Offline"] : Strings["Online"];
    public string ActiveBreadcrumb => ActiveTab switch
    {
        "Weighbridge" => Strings["NavWeighbridge"],
        "Extraction" => Strings["NavExtraction"],
        "Processing" => Strings["NavProcessing"],
        "QcLab" => Strings["NavQcLab"],
        "Stores" => Strings["NavStores"],
        "Sales" => Strings["NavSales"],
        "Customers" => Strings["NavCustomers"],
        "Exports" => Strings["NavExports"],
        "Finance" => Strings["NavFinance"],
        "GovObligations" => Strings["NavGovObligations"],
        "Accounting" => Strings["NavAccounting"],
        "Expenses" => Strings["NavExpenses"],
        "Suppliers" => Strings["NavSuppliers"],
        "Reports" => Strings["NavReports"],
        "HrHse" => Strings["NavHrHse"],
        "Audit" => Strings["NavAudit"],
        "Settings" => Strings["NavSettings"],
        _ => Strings["NavDashboard"]
    };

    private string GetRoleLabel(UserRole role) => Strings[role switch
    {
        UserRole.MINE_OWNER => "RoleMineOwner",
        UserRole.SITE_OPS_MANAGER => "RoleSiteOpsManager",
        UserRole.WEIGHBRIDGE_CLERK => "RoleWeighbridgeClerk",
        UserRole.WAREHOUSE_OFFICER => "RoleWarehouseOfficer",
        UserRole.FINANCE_OFFICER => "RoleFinanceOfficer",
        UserRole.HSE_COMPLIANCE_OFFICER => "RoleHseComplianceOfficer",
        _ => throw new ArgumentOutOfRangeException(nameof(role), role, null)
    }];

    // RBAC
    public bool CanViewFinancials => IsAuthenticated && ActiveRole is UserRole.MINE_OWNER or UserRole.FINANCE_OFFICER;
    public bool CannotViewFinancials => !CanViewFinancials;
    public bool CanApproveVoid => IsAuthenticated && ActiveRole is UserRole.MINE_OWNER or UserRole.SITE_OPS_MANAGER;
    public bool CanViewAuditLogs => IsAuthenticated && ActiveRole is UserRole.MINE_OWNER or UserRole.SITE_OPS_MANAGER or UserRole.FINANCE_OFFICER;
    public bool CannotViewAuditLogs => !CanViewAuditLogs;
    public bool CanEditTranslations => LocalizationService.CanEditTranslationCatalog(ActiveRole, IsAuthenticated);
    public bool CannotEditTranslations => !CanEditTranslations;
    public bool IsTranslationEditorReadOnly => !CanEditTranslations;

    // KPIs
    public string KpiExtractedText => $"{ExtractionLogs.Sum(x => x.RawTonnageMt):F1} MT";
    public string KpiProcessedText => $"{ExtractionLogs.Sum(x => x.RawTonnageMt) * 0.868:F1} MT";
    public string KpiDispatchedText => $"{WeighbridgeTickets.Where(t => t.Status == "ACTIVE").Sum(t => t.NetWeightKg) / 1000.0:F2} MT";
    public string KpiRevenueText => CanViewFinancials
        ? FormatMoney(WeighbridgeTickets.Where(t => t.Status == "ACTIVE").Sum(t => (t.NetWeightKg / 1000.0) * t.UnitPriceAfnPerMt))
        : Strings["KpiRevenueRestricted"];
    public string KpiRoyaltyText => LocalizationService.FormatTemplate(
        Strings["DashboardRoyaltyTemplate"],
        new Dictionary<string, string>
        {
            ["label"] = Strings["KpiRoyalty"],
            ["amount"] = FormatMoney(ExtractionLogs.Sum(x => x.RawTonnageMt) * SettingsMompRoyaltyRate)
        });
    public string KpiFuelText
    {
        get
        {
            var tons = ExtractionLogs.Sum(x => x.RawTonnageMt);
            var fuel = ExtractionLogs.Sum(x => x.FuelUsedL);
            return tons > 0
                ? LocalizationService.FormatTemplate(
                    Strings["KpiFuelTemplate"],
                    new Dictionary<string, string>
                    {
                        ["efficiency"] = $"{fuel / tons:F2}",
                        ["total"] = $"{fuel:N0}"
                    })
                : Strings["KpiFuelEmpty"];
        }
    }
    public string PendingSyncLabel => LocalizationService.FormatTemplate(
        Strings["PendingSyncLabelTemplate"],
        new Dictionary<string, string>
        {
            ["label"] = Strings["SyncNow"],
            ["count"] = PendingSyncCount.ToString()
        });
    public int PendingSyncCount =>
        WeighbridgeTickets.Count(t => t.SyncState == "PENDING_SYNC") +
        ExtractionLogs.Count(e => e.SyncState == "PENDING_SYNC") +
        AttendanceRecords.Count(a => a.SyncState == "PENDING_SYNC") +
        HseIncidents.Count(h => h.SyncState == "PENDING_SYNC");
    public bool HasPendingSync => PendingSyncCount > 0;

    // Weighbridge Search & Filter
    private string _ticketSearch = "";
    public string TicketSearch { get => _ticketSearch; set { _ticketSearch = value; OnPropertyChanged(); ApplyTicketFilter(); } }
    private string _ticketStatusFilter = "ALL";
    public string TicketStatusFilter { get => _ticketStatusFilter; set { _ticketStatusFilter = value; OnPropertyChanged(); ApplyTicketFilter(); } }

    // Weighbridge Form Fields
    public string TicketDirection { get; set; } = "OUTBOUND_DISPATCH";
    public string TicketSaltGrade { get; set; } = "REFINED_IODIZED_25KG";
    public string TicketDestination { get; set; } = "ISLAM_QALA_EXPORT";
    public string TicketPaymentMethod { get; set; } = "HAWALA";
    public string TicketHawalaRef { get; set; } = "Saraf Aria #HW-2026";
    private string _ticketPlate = "HRT-62910";
    public string TicketPlate { get => _ticketPlate; set { _ticketPlate = value; OnPropertyChanged(); } }
    private string _ticketDriver = "Bismillah Khan";
    public string TicketDriver { get => _ticketDriver; set { _ticketDriver = value; OnPropertyChanged(); } }
    private string _ticketTazkira = "1399-0211-54820";
    public string TicketTazkira { get => _ticketTazkira; set { _ticketTazkira = value; OnPropertyChanged(); } }
    private string _ticketBuyer = "Khorasan Food Industries";
    public string TicketBuyer { get => _ticketBuyer; set { _ticketBuyer = value; OnPropertyChanged(); } }
    private double _ticketGrossKg = 38500;
    public double TicketGrossKg { get => _ticketGrossKg; set { _ticketGrossKg = value; OnPropertyChanged(); OnPropertyChanged(nameof(TicketNetKgPreview)); } }
    private double _ticketTareKg = 13500;
    public double TicketTareKg { get => _ticketTareKg; set { _ticketTareKg = value; OnPropertyChanged(); OnPropertyChanged(nameof(TicketNetKgPreview)); } }
    private double _ticketPriceAfn = 6800;
    public double TicketPriceAfn { get => _ticketPriceAfn; set { _ticketPriceAfn = value; OnPropertyChanged(); } }
    public string TicketNetKgPreview => $"{Math.Max(0, TicketGrossKg - TicketTareKg):N0} kg ({Math.Max(0, TicketGrossKg - TicketTareKg) / 1000.0:F2} MT)";

    // Extraction Form Fields
    public string ExtZone { get; set; } = "GHR-PIT-01";
    public string ExtShift { get; set; } = "SHIFT_A_DAY";
    public string ExtMethod { get; set; } = "ROCK_BLASTING_CUTTING";
    public string ExtEquipment { get; set; } = "EXC-CAT336-02";
    public string ExtLead { get; set; } = "Eng. Ahmadullah Noori";
    public double ExtTons { get; set; } = 42.5;
    public double ExtFuel { get; set; } = 115;

    // Processing & Transfer Form Fields
    public string ProcGrade { get; set; } = "REFINED_IODIZED_25KG";
    public string ProcWarehouse { get; set; } = "WH-HRT-CITY";
    public double ProcIntakeMt { get; set; } = 100;
    public double ProcOutputMt { get; set; } = 88;
    public double ProcIodinePpm { get; set; } = 40;

    public string TrfType { get; set; } = "TRANSFER";
    public string TrfFrom { get; set; } = "WH-GHR-SITE";
    public string TrfTo { get; set; } = "WH-HRT-CITY";
    public string TrfGrade { get; set; } = "REFINED_IODIZED_25KG";
    public double TrfQtyMt { get; set; } = 25;
    public string TrfReason { get; set; } = "Herat depot staging transfer";

    // Finance / Hawala Settlement Form Fields
    public string FinType { get; set; } = "RECEIVABLE_PAYMENT";
    public string FinCounterparty { get; set; } = "Khorasan Food Industries (Mashhad)";
    public string FinCurrency { get; set; } = "USD";
    public double FinAmount { get; set; } = 2500;
    public string FinMethod { get; set; } = "HAWALA";
    public string FinReference { get; set; } = "Saraf Aria #HW-2026-441";

    // HSE & PPE Form Fields
    public string HseZone { get; set; } = "GHR-PIT-01";
    public string HseCategory { get; set; } = "DUST_EXCEEDANCE";
    public string HseSeverity { get; set; } = "LOW";
    public bool HsePpeCompliant { get; set; } = true;
    private string _hseDesc = "Routine PM10 dust inspection completed";
    public string HseDesc { get => _hseDesc; set { _hseDesc = value; OnPropertyChanged(); } }

    // QR Waybill Slide-Over Drawer (with Scannable 2D QR Bitmap)
    private WeighbridgeTicket? _selectedWaybill;
    private BitmapImage? _selectedWaybillQrImage;
    public WeighbridgeTicket? SelectedWaybill
    {
        get => _selectedWaybill;
        set
        {
            _selectedWaybill = value;
            _selectedWaybillQrImage = value is null
                ? null
                : QrCodeService.GenerateQrBitmap($"HERAT-SALT|{value.TicketNumber}|{value.TruckPlate}|{value.NetWeightKg}kg|{value.QrPayloadHash}");
            OnPropertyChanged();
            OnPropertyChanged(nameof(SelectedWaybillQrImage));
            OnPropertyChanged(nameof(IsWaybillDrawerOpen));
        }
    }
    public BitmapImage? SelectedWaybillQrImage => _selectedWaybillQrImage;
    public bool IsWaybillDrawerOpen => SelectedWaybill is not null;

    // Toast
    private string _toastMessage = "";
    public string ToastMessage { get => _toastMessage; set { _toastMessage = value; OnPropertyChanged(); OnPropertyChanged(nameof(IsToastVisible)); } }
    public bool IsToastVisible => !string.IsNullOrWhiteSpace(ToastMessage);

    // Sales & Spot Order Form Fields (Auto-Calculated via PricingEngineService)
    public IReadOnlyList<string> CustomerTypes { get; } = new[] { "WHOLESALER", "FOOD_PROCESSOR", "GOV_TENDER", "EXPORT_BUYER" };
    private string _saleCustomer = "Khorasan Food Industries (Mashhad)";
    public string SaleCustomer { get => _saleCustomer; set { _saleCustomer = value; OnPropertyChanged(); RecalculateSaleQuote(); } }
    private string _saleSaltGrade = "REFINED_IODIZED_25KG";
    public string SaleSaltGrade { get => _saleSaltGrade; set { _saleSaltGrade = value; OnPropertyChanged(); RecalculateSaleQuote(); } }
    private string _saleDestination = "ISLAM_QALA_EXPORT";
    public string SaleDestination { get => _saleDestination; set { _saleDestination = value; OnPropertyChanged(); RecalculateSaleQuote(); } }
    private double _saleQtyMt = 60;
    public double SaleQtyMt { get => _saleQtyMt; set { _saleQtyMt = value; OnPropertyChanged(); RecalculateSaleQuote(); } }
    private double _saleTargetMarginPct = 25;
    public double SaleTargetMarginPct { get => _saleTargetMarginPct; set { _saleTargetMarginPct = value; OnPropertyChanged(); RecalculateSaleQuote(); } }
    private double _salePriceAfn = 6630;
    public double SalePriceAfn { get => _salePriceAfn; set { _salePriceAfn = value; OnPropertyChanged(); OnPropertyChanged(nameof(SaleTotalPreview)); } }
    public string SalePaymentMethod { get; set; } = "HAWALA";
    public string SaleHawalaRef { get; set; } = "Saraf Aria #HW-2026-NEW";
    public string SaleTotalPreview => FormatMoney(SaleQtyMt * SalePriceAfn);

    private PriceQuote _currentSaleQuote = new();
    public PriceQuote CurrentSaleQuote { get => _currentSaleQuote; private set { _currentSaleQuote = value; OnPropertyChanged(); OnPropertyChanged(nameof(SaleBreakdownSummary)); OnPropertyChanged(nameof(SaleProfitPreview)); } }
    public string SaleBreakdownSummary =>
        $"Extraction {CurrentSaleQuote.ExtractionCostAfn:N0} + Processing/I2 {CurrentSaleQuote.ProcessingCostAfn:N0} + Bags {CurrentSaleQuote.PackagingCostAfn:N0} + MoMP {CurrentSaleQuote.MompRoyaltyAfn:N0} + Freight {CurrentSaleQuote.TransportCostAfn:N0} = Landed {CurrentSaleQuote.LandedCostPerMtAfn:N0} AFN/MT · Rule: {CurrentSaleQuote.PricingSource}";
    public string SaleProfitPreview => $"Est. Net Profit: {FormatMoney(CurrentSaleQuote.EstimatedProfitAfn)} (${CurrentSaleQuote.FinalUnitPriceUsd:N2}/MT)";

    private void RecalculateSaleQuote()
    {
        if (Contracts is null) return;
        CurrentSaleQuote = PricingEngineService.CalculateQuote(
            SaleCustomer, SaleSaltGrade, SaleDestination, SaleQtyMt, SaleTargetMarginPct, UsdToAfn, Contracts, SettingsMompRoyaltyRate);
        SalePriceAfn = CurrentSaleQuote.FinalUnitPriceAfn;
    }

    // Customer CRM & Contract Form Fields
    public string NewCustName { get; set; } = "";
    public string NewCustType { get; set; } = "WHOLESALER";
    public double NewCustCreditAfn { get; set; } = 1500000;
    public string NewCtrCustomer { get; set; } = "Herat Central Salt Wholesalers";
    public string NewCtrGrade { get; set; } = "REFINED_IODIZED_25KG";
    public double NewCtrMt { get; set; } = 1000;
    public double NewCtrPriceAfn { get; set; } = 6400;

    // Supplier AP Bill Form Fields
    public string NewBillSupplier { get; set; } = "Herat Industrial Fuel & Diesel Co.";
    public string NewBillCategory { get; set; } = "DIESEL_FUEL";
    public double NewBillAmountAfn { get; set; } = 125000;
    public string NewBillDueDate { get; set; } = DateTime.Now.AddDays(10).ToString("yyyy-MM-dd");

    // Settings, Company Profile, Royalty Parameters & Hardware COM Port Fields
    public string SettingsCompanyName { get; set; } = "Herat Salt Mine Co. (Ghoryan & Kuhsan)";
    public string SettingsMompLicense { get; set; } = "MOMP-HRT-2026-0419";
    public string SettingsTaxIdTin { get; set; } = "AFG-TIN-9048211";
    public string SettingsScaleDeviceId { get; set; } = "KANTA-GHR-01";
    public double SettingsMompRoyaltyRate { get; set; } = 350.0;
    public double SettingsDefaultMarginPct { get; set; } = 25.0;
    public string SettingsComPort { get; set; } = "COM3";
    public int SettingsBaudRate { get; set; } = 9600;
    public string SettingsSyncUrl { get; set; } = "http://localhost:3000";
    public string DatabasePathText => _dataService.DatabasePath;
    private string _kantaDiagnosticStatus = "Ready — click Test RS-232 Scale to verify port";
    public string KantaDiagnosticStatus { get => _kantaDiagnosticStatus; set { _kantaDiagnosticStatus = value; OnPropertyChanged(); } }

    // Operator Admin Form Fields
    public string NewOpEmail { get; set; } = "";
    public string NewOpName { get; set; } = "";
    public UserRole NewOpRole { get; set; } = UserRole.WEIGHBRIDGE_CLERK;

    // Double-Entry Accounting & General Ledger Fields
    public string JeDebitCode { get; set; } = "1000";
    public string JeCreditCode { get; set; } = "4000";
    public double JeAmountAfn { get; set; } = 50000;
    public string JeMemo { get; set; } = "Manual accounting adjustment / entry";
    public IReadOnlyList<string> GlFilterOptions { get; } = new[]
    {
        "ALL", "1000", "1010", "1020", "1200", "1300", "2000", "2100", "2200", "3000", "4000", "5000", "5100", "5200"
    };
    private string _glFilterAccount = "ALL";
    public string GlFilterAccount { get => _glFilterAccount; set { _glFilterAccount = value; OnPropertyChanged(); ApplyJournalFilter(); } }

    public List<GlAccount> BalanceSheetAssets => ChartOfAccounts.Where(a => a.AccountType == "ASSET").ToList();
    public List<GlAccount> BalanceSheetLiabilities => ChartOfAccounts.Where(a => a.AccountType == "LIABILITY").ToList();
    public List<GlAccount> BalanceSheetEquity => ChartOfAccounts.Where(a => a.AccountType == "EQUITY").ToList();

    public string GlTotalAssetsText => FormatMoney(ChartOfAccounts.Where(a => a.AccountType == "ASSET").Sum(a => a.BalanceAfn));
    public string GlTotalLiabilitiesText => FormatMoney(ChartOfAccounts.Where(a => a.AccountType == "LIABILITY").Sum(a => a.BalanceAfn));
    public string GlTotalEquityWithProfitText => FormatMoney(
        ChartOfAccounts.Where(a => a.AccountType == "EQUITY").Sum(a => a.BalanceAfn) +
        (ChartOfAccounts.Where(a => a.AccountType == "REVENUE").Sum(a => a.BalanceAfn) -
         ChartOfAccounts.Where(a => a.AccountType == "EXPENSE").Sum(a => a.BalanceAfn)));
    public string GlTotalLiabEquityText => FormatMoney(
        ChartOfAccounts.Where(a => a.AccountType is "LIABILITY" or "EQUITY").Sum(a => a.BalanceAfn) +
        (ChartOfAccounts.Where(a => a.AccountType == "REVENUE").Sum(a => a.BalanceAfn) -
         ChartOfAccounts.Where(a => a.AccountType == "EXPENSE").Sum(a => a.BalanceAfn)));
    public string GlRevenueText => FormatMoney(ChartOfAccounts.Where(a => a.AccountType == "REVENUE").Sum(a => a.BalanceAfn));
    public string GlExpensesText => FormatMoney(ChartOfAccounts.Where(a => a.AccountType == "EXPENSE").Sum(a => a.BalanceAfn));
    public string GlNetProfitText => FormatMoney(
        ChartOfAccounts.Where(a => a.AccountType == "REVENUE").Sum(a => a.BalanceAfn) -
        ChartOfAccounts.Where(a => a.AccountType == "EXPENSE").Sum(a => a.BalanceAfn));
    public string BalanceSheetEquationText
    {
        get
        {
            double assets = ChartOfAccounts.Where(a => a.AccountType == "ASSET").Sum(a => a.BalanceAfn);
            double liabEq = ChartOfAccounts.Where(a => a.AccountType is "LIABILITY" or "EQUITY").Sum(a => a.BalanceAfn)
                          + ChartOfAccounts.Where(a => a.AccountType == "REVENUE").Sum(a => a.BalanceAfn)
                          - ChartOfAccounts.Where(a => a.AccountType == "EXPENSE").Sum(a => a.BalanceAfn);
            var ok = Math.Abs(assets - liabEq) < 0.01;
            return $"Balance Sheet Equation: Assets ({FormatMoney(assets)}) = Liabilities + Equity ({FormatMoney(liabEq)}) · {(ok ? "BALANCED" : "UNBALANCED")}";
        }
    }
    public string TrialBalanceCheckText
    {
        get
        {
            double dr = ChartOfAccounts.Sum(a => a.TotalDebitAfn);
            double cr = ChartOfAccounts.Sum(a => a.TotalCreditAfn);
            var ok = Math.Abs(dr - cr) < 0.01;
            return $"Trial Balance: DR {dr:N0} AFN = CR {cr:N0} AFN ({(ok ? "BALANCED" : "OUT OF BALANCE")})";
        }
    }

    // QC Lab & CoA Form Fields
    public string QcBatchCode { get; set; } = "";
    public string QcSaltGrade { get; set; } = "REFINED_IODIZED_25KG";
    public double QcNaClPct { get; set; } = 98.7;
    public double QcMoisturePct { get; set; } = 1.3;
    public double QcIodinePpm { get; set; } = 41.0;
    public double QcInsolublePct { get; set; } = 0.20;

    // Export Customs & Logistics Form Fields
    public IReadOnlyList<string> BorderPosts { get; } = new[] { "ISLAM_QALA_EXPORT", "TORGHUNDI_EXPORT" };
    public string ExpCustomsDecl { get; set; } = "ISQ-ASY-2026-8890";
    public string ExpBorderPost { get; set; } = "ISLAM_QALA_EXPORT";
    public string ExpBuyer { get; set; } = "Khorasan Food Industries (Mashhad)";
    public string ExpTruckPlate { get; set; } = "HRT-55412";
    public double ExpTonnageMt { get; set; } = 26.0;
    public double ExpFreightAfn { get; set; } = 21000;

    // Consumables & Spare Parts Store Form Fields
    public string NewStoreItemName { get; set; } = "";
    public string NewStoreCategory { get; set; } = "SPARE_PARTS";
    public string NewStoreUnit { get; set; } = "Units";
    public double NewStoreQty { get; set; } = 10;
    public double NewStoreReorder { get; set; } = 5;
    public double NewStoreUnitCost { get; set; } = 4500;
    public string LowStockAlertText => $"{ConsumableItems.Count(c => c.StockQty <= c.ReorderLevel)} item(s) below reorder threshold";

    // Reports & Aging Analytics
    public string TotalArOutstandingText => FormatMoney(Customers.Sum(c => c.OutstandingAfn));
    public string TotalApUnpaidText => FormatMoney(SupplierBills.Where(b => b.Status != "PAID").Sum(b => b.AmountAfn));
    public string TotalExportTonnageText => $"{ExportShipments.Sum(s => s.TonnageMt):F1} MT ({ExportShipments.Count(s => s.Status is "BORDER_CLEARED" or "DELIVERED")} Cleared)";
    public List<GradeProfitRow> GradeProfitability =>
        WeighbridgeTickets.Where(t => t.Status == "ACTIVE")
            .GroupBy(t => t.SaltGrade)
            .Select(g =>
            {
                var mt = Math.Round(g.Sum(t => t.NetWeightKg) / 1000.0, 2);
                var rev = Math.Round(g.Sum(t => (t.NetWeightKg / 1000.0) * t.UnitPriceAfnPerMt), 0);
                var q = PricingEngineService.CalculateQuote("", g.Key, "HERAT_LOCAL", Math.Max(1, mt), 0, UsdToAfn, Array.Empty<TonnageContract>());
                var estCost = Math.Round(mt * q.LandedCostPerMtAfn, 0);
                return new GradeProfitRow { SaltGrade = g.Key, DispatchedMt = mt, RevenueAfn = rev, EstCostAfn = estCost };
            })
            .OrderByDescending(r => r.RevenueAfn)
            .ToList();

    // Daily Mine Expenses & Petty Cash Fields
    public IReadOnlyList<string> ExpenseCategories { get; } = new[]
    {
        "CREW_FOOD_CAMP", "DIESEL_GENERATOR", "EQUIPMENT_REPAIR", "ROAD_TOLL_CUSTOMS", "SITE_SECURITY", "OFFICE_UTILITIES", "OTHER_OPEX"
    };
    public IReadOnlyList<string> ExpensePayAccounts { get; } = new[] { "1000", "1010", "1020" };
    public string NewExpCategory { get; set; } = "CREW_FOOD_CAMP";
    public string NewExpDescription { get; set; } = "Daily pit crew rations & camp supplies";
    public string NewExpPayee { get; set; } = "Ghoryan Site Market";
    public double NewExpAmountAfn { get; set; } = 12500;
    public string NewExpPayAccount { get; set; } = "1000";
    public string NewExpReceiptRef { get; set; } = "RCP-2026-NEW";
    public string TotalMineExpensesText => FormatMoney(MineExpenses.Sum(e => e.AmountAfn));
    public string CashDeskExpensesText => FormatMoney(MineExpenses.Where(e => e.PaymentAccountCode == "1000").Sum(e => e.AmountAfn));
    public string RepairFuelExpensesText => FormatMoney(MineExpenses.Where(e => e.Category is "DIESEL_GENERATOR" or "EQUIPMENT_REPAIR").Sum(e => e.AmountAfn));

    // Labors & Salaries (Payroll) Management Fields
    public IReadOnlyList<string> LaborSiteZones { get; } = new[] { "GHR-PIT-01", "GHR-TUN-02", "KHS-PAN-03", "PROCESSING-PLANT", "KANTA-GATE" };
    public string NewLaborName { get; set; } = "";
    public string NewLaborTazkira { get; set; } = "1401-0412-55810";
    public string NewLaborRole { get; set; } = "Salt Pit Laborer";
    public string NewLaborZone { get; set; } = "GHR-PIT-01";
    public double NewLaborDailyWage { get; set; } = 600;
    public int NewLaborDays { get; set; } = 26;
    public double NewLaborBonus { get; set; } = 1500;
    public string TotalLaborsCountText => $"{PayrollRecords.Count} Active Workers";
    public string TotalPayrollDueText => FormatMoney(PayrollRecords.Sum(p => p.NetPayableAfn));
    public string TotalPayrollPaidText => FormatMoney(PayrollRecords.Where(p => p.SalaryStatus == "PAID").Sum(p => p.NetPayableAfn));
    public string TotalPayrollUnpaidText => FormatMoney(PayrollRecords.Where(p => p.SalaryStatus != "PAID").Sum(p => p.NetPayableAfn));

    // Government Obligations, Taxes & Public Build Projects (MoMP / CSR)
    public IReadOnlyList<string> GovObligationTypes { get; } = new[] { "CASH_PAYMENT", "BUILD_PROJECT" };
    public IReadOnlyList<string> GovCategories { get; } = new[]
    {
        "SURFACE_RENT", "COMMUNITY_BUILD", "ROAD_INFRASTRUCTURE", "ENV_RECLAMATION", "BRT_TAX", "SITE_SECURITY_GOV", "TRAINING_FUND", "OTHER_GOV"
    };
    public string NewGovTitle { get; set; } = "";
    public string NewGovType { get; set; } = "BUILD_PROJECT";
    public string NewGovCategory { get; set; } = "COMMUNITY_BUILD";
    public string NewGovMinistry { get; set; } = "MoMP / Provincial Gov";
    public double NewGovBudgetAfn { get; set; } = 500000;
    public string NewGovDueDate { get; set; } = DateTime.Now.AddMonths(3).ToString("yyyy-MM-dd");
    public double GovInstallmentAfn { get; set; } = 100000;
    public string GovTotalCommittedText => FormatMoney(GovernmentObligations.Sum(g => g.BudgetOrDueAfn));
    public string GovTotalPaidText => FormatMoney(GovernmentObligations.Sum(g => g.PaidOrSpentAfn));
    public string GovTotalRemainingText => FormatMoney(GovernmentObligations.Sum(g => g.RemainingAfn));
    public string GovCompletedCountText => $"{GovernmentObligations.Count(g => g.Status == "COMPLETED")} / {GovernmentObligations.Count} Fulfilled";

    // Commands
    public ICommand SelectTabCommand { get; }
    public ICommand ToggleThemeCommand { get; }
    public ICommand SetLangCommand { get; }
    public ICommand SetCurrencyCommand { get; }
    public ICommand OpenLoginCommand { get; }
    public ICommand CloseLoginCommand { get; }
    public ICommand SignInOperatorCommand { get; }
    public ICommand SetTicketFilterCommand { get; }
    public ICommand CaptureScaleCommand { get; }
    public ICommand IssueTicketCommand { get; }
    public ICommand RequestVoidCommand { get; }
    public ICommand ApproveVoidCommand { get; }
    public ICommand OpenWaybillCommand { get; }
    public ICommand CloseWaybillCommand { get; }
    public ICommand PrintWaybillCommand { get; }
    public ICommand LogExtractionCommand { get; }
    public ICommand CompleteFleetServiceCommand { get; }
    public ICommand LogFleetBreakdownCommand { get; }
    public ICommand LogProcessingBatchCommand { get; }
    public ICommand RecordTransferCommand { get; }
    public ICommand CreateSaleOrderCommand { get; }
    public ICommand AddCustomerCommand { get; }
    public ICommand AddContractCommand { get; }
    public ICommand AddSupplierBillCommand { get; }
    public ICommand PaySupplierBillCommand { get; }
    public ICommand PostFinancialEntryCommand { get; }
    public ICommand PostManualJournalCommand { get; }
    public ICommand PrintBalanceSheetCommand { get; }
    public ICommand RecordMineExpenseCommand { get; }
    public ICommand AddGovObligationCommand { get; }
    public ICommand AddEmptyGovObligationCommand { get; }
    public ICommand RemoveGovObligationCommand { get; }
    public ICommand SaveGovObligationsConfigCommand { get; }
    public ICommand PayGovObligationCommand { get; }
    public ICommand CompleteGovObligationCommand { get; }
    public ICommand PrintGovObligationsCommand { get; }
    public ICommand SettleInvoiceCommand { get; }
    public ICommand MarkRoyaltyFiledCommand { get; }
    public ICommand MarkRoyaltyPaidCommand { get; }
    public ICommand LogAttendanceCommand { get; }
    public ICommand AddLaborerCommand { get; }
    public ICommand GiveLaborAdvanceCommand { get; }
    public ICommand PayWorkerSalaryCommand { get; }
    public ICommand PayAllSalariesCommand { get; }
    public ICommand PrintPayslipCommand { get; }
    public ICommand LogHseIncidentCommand { get; }
    public ICommand IssuePpeKitCommand { get; }
    public ICommand LogQcTestCommand { get; }
    public ICommand PrintCoaCommand { get; }
    public ICommand CreateExportShipmentCommand { get; }
    public ICommand AdvanceShipmentStatusCommand { get; }
    public ICommand AddConsumableCommand { get; }
    public ICommand RestockConsumableCommand { get; }
    public ICommand IssueConsumableCommand { get; }
    public ICommand PrintExecutiveReportCommand { get; }
    public ICommand SaveSettingsCommand { get; }
    public ICommand TestKantaPortCommand { get; }
    public ICommand BackupDatabaseCommand { get; }
    public ICommand AddOperatorCommand { get; }
    public ICommand ToggleOperatorCommand { get; }
    public ICommand SyncQueueCommand { get; }
    public ICommand ExportCsvCommand { get; }
    public ICommand ResetTranslationsCommand { get; }
    public ICommand ImportTranslationsCommand { get; }
    public ICommand ExportTranslationsCommand { get; }

    public MainViewModel()
    {
        AvailableComPorts = _kantaService.GetAvailablePorts();
        _snapshot = _dataService.LoadOrSeed();
        _snapshot.Settings.TranslationCatalog ??= new TranslationCatalog();
        _usdToAfn = _snapshot.UsdToAfn;
        SettingsCompanyName = _snapshot.Settings.CompanyName;
        SettingsMompLicense = _snapshot.Settings.MompLicenseNo;
        SettingsTaxIdTin = _snapshot.Settings.TaxIdTin;
        SettingsScaleDeviceId = _snapshot.Settings.ScaleDeviceId;
        SettingsMompRoyaltyRate = _snapshot.Settings.MompRoyaltyRateAfnPerMt;
        SettingsDefaultMarginPct = _snapshot.Settings.DefaultMarginPct;
        SettingsComPort = _snapshot.Settings.ComPort;
        SettingsBaudRate = _snapshot.Settings.BaudRate;
        SettingsSyncUrl = _snapshot.Settings.SyncApiBaseUrl;
        RefreshTranslationRows();
        RefreshCurrentStrings();

        Zones = new(_snapshot.Zones);
        FleetAssets = new(_snapshot.FleetAssets);
        ExtractionLogs = new(_snapshot.ExtractionLogs);
        WeighbridgeTickets = new(_snapshot.WeighbridgeTickets);
        WarehouseStocks = new(_snapshot.WarehouseStocks);
        InventoryTransfers = new(_snapshot.InventoryTransfers);
        ProcessingBatches = new(_snapshot.ProcessingBatches);
        Customers = new(_snapshot.Customers);
        Contracts = new(_snapshot.Contracts);
        Invoices = new(_snapshot.Invoices);
        SupplierBills = new(_snapshot.SupplierBills);
        FinancialLedger = new(_snapshot.FinancialLedger);
        MompRoyalties = new(_snapshot.MompRoyalties);
        PayrollRecords = new(_snapshot.PayrollRecords);
        AttendanceRecords = new(_snapshot.AttendanceRecords);
        PpeIssuances = new(_snapshot.PpeIssuances);
        HseIncidents = new(_snapshot.HseIncidents);
        Operators = new(_snapshot.Operators);
        ChartOfAccounts = new(_snapshot.ChartOfAccounts);
        JournalEntries = new(_snapshot.JournalEntries);
        QcLabTests = new(_snapshot.QcLabTests);
        ExportShipments = new(_snapshot.ExportShipments);
        ConsumableItems = new(_snapshot.ConsumableItems);
        MineExpenses = new(_snapshot.MineExpenses);
        GovernmentObligations = new(_snapshot.GovernmentObligations);
        AuditLogs = new(_snapshot.AuditLogs);
        ApplyTicketFilter();
        ApplyJournalFilter();

        SelectTabCommand = new RelayCommand(p => ActiveTab = p?.ToString() ?? "Dashboard");
        ToggleThemeCommand = new RelayCommand(_ => IsDarkTheme = !IsDarkTheme);
        SetLangCommand = new RelayCommand(p => { if (Enum.TryParse<LangCode>(p?.ToString(), out var l)) CurrentLang = l; });
        SetCurrencyCommand = new RelayCommand(p => { if (Enum.TryParse<CurrencyCode>(p?.ToString(), out var c)) CurrentCurrency = c; });
        OpenLoginCommand = new RelayCommand(_ => IsLoginOpen = true);
        CloseLoginCommand = new RelayCommand(_ => IsLoginOpen = false);
        SignInOperatorCommand = new RelayCommand(async _ => await SignInOperatorAsync());
        SetTicketFilterCommand = new RelayCommand(p => TicketStatusFilter = p?.ToString() ?? "ALL");
        CaptureScaleCommand = new RelayCommand(_ => CaptureRs232Scale());
        IssueTicketCommand = new RelayCommand(_ => IssueWeighbridgeTicket());
        RequestVoidCommand = new RelayCommand(p => RequestTicketVoid(p as WeighbridgeTicket));
        ApproveVoidCommand = new RelayCommand(p => ApproveTicketVoid(p as WeighbridgeTicket));
        OpenWaybillCommand = new RelayCommand(p => SelectedWaybill = p as WeighbridgeTicket);
        CloseWaybillCommand = new RelayCommand(_ => SelectedWaybill = null);
        PrintWaybillCommand = new RelayCommand(_ => PrintThermalWaybill());
        LogExtractionCommand = new RelayCommand(_ => LogExtraction());
        CompleteFleetServiceCommand = new RelayCommand(p => UpdateFleet(p as FleetAsset, false));
        LogFleetBreakdownCommand = new RelayCommand(p => UpdateFleet(p as FleetAsset, true));
        LogProcessingBatchCommand = new RelayCommand(_ => LogProcessingBatch());
        RecordTransferCommand = new RelayCommand(_ => RecordTransfer());
        CreateSaleOrderCommand = new RelayCommand(_ => CreateSaleOrder());
        AddCustomerCommand = new RelayCommand(_ => AddCustomer());
        AddContractCommand = new RelayCommand(_ => AddContract());
        AddSupplierBillCommand = new RelayCommand(_ => AddSupplierBill());
        PaySupplierBillCommand = new RelayCommand(p => PaySupplierBill(p as SupplierBill));
        PostFinancialEntryCommand = new RelayCommand(_ => PostFinancialEntry());
        PostManualJournalCommand = new RelayCommand(_ => PostManualJournal());
        PrintBalanceSheetCommand = new RelayCommand(_ => PrintBalanceSheet());
        RecordMineExpenseCommand = new RelayCommand(_ => RecordMineExpense());
        AddGovObligationCommand = new RelayCommand(_ => AddGovObligation());
        AddEmptyGovObligationCommand = new RelayCommand(_ => AddEmptyGovObligation());
        RemoveGovObligationCommand = new RelayCommand(p => RemoveGovObligation(p as GovernmentObligation));
        SaveGovObligationsConfigCommand = new RelayCommand(_ => SaveGovObligationsConfig());
        PayGovObligationCommand = new RelayCommand(p => PayGovObligation(p as GovernmentObligation));
        CompleteGovObligationCommand = new RelayCommand(p => CompleteGovObligation(p as GovernmentObligation));
        PrintGovObligationsCommand = new RelayCommand(_ => PrintGovObligations());
        SettleInvoiceCommand = new RelayCommand(p => SettleInvoice(p as InvoiceRecord));
        MarkRoyaltyFiledCommand = new RelayCommand(p => UpdateRoyalty(p as MompRoyalty, "FILED"));
        MarkRoyaltyPaidCommand = new RelayCommand(p => UpdateRoyalty(p as MompRoyalty, "PAID"));
        LogAttendanceCommand = new RelayCommand(_ => LogBiometricAttendance());
        AddLaborerCommand = new RelayCommand(_ => AddLaborer());
        GiveLaborAdvanceCommand = new RelayCommand(p => GiveLaborAdvance(p as EmployeePayroll));
        PayWorkerSalaryCommand = new RelayCommand(p => PayWorkerSalary(p as EmployeePayroll));
        PayAllSalariesCommand = new RelayCommand(_ => PayAllSalaries());
        PrintPayslipCommand = new RelayCommand(p => PrintWorkerPayslip(p as EmployeePayroll));
        LogHseIncidentCommand = new RelayCommand(_ => LogHseIncident());
        IssuePpeKitCommand = new RelayCommand(_ => IssuePpeKit());
        LogQcTestCommand = new RelayCommand(_ => LogQcTest());
        PrintCoaCommand = new RelayCommand(p => PrintCoa(p as QcLabTest));
        CreateExportShipmentCommand = new RelayCommand(_ => CreateExportShipment());
        AdvanceShipmentStatusCommand = new RelayCommand(p => AdvanceShipmentStatus(p as ExportShipment));
        AddConsumableCommand = new RelayCommand(_ => AddConsumable());
        RestockConsumableCommand = new RelayCommand(p => AdjustConsumable(p as ConsumableItem, true));
        IssueConsumableCommand = new RelayCommand(p => AdjustConsumable(p as ConsumableItem, false));
        PrintExecutiveReportCommand = new RelayCommand(_ => PrintExecutiveReport());
        SaveSettingsCommand = new RelayCommand(_ => SaveSettings());
        ResetTranslationsCommand = new RelayCommand(_ => ResetTranslations(), _ => CanEditTranslations);
        ImportTranslationsCommand = new RelayCommand(_ => ImportTranslations(), _ => CanEditTranslations);
        ExportTranslationsCommand = new RelayCommand(_ => ExportTranslations(), _ => CanEditTranslations);
        TestKantaPortCommand = new RelayCommand(_ => TestKantaPort());
        BackupDatabaseCommand = new RelayCommand(_ => BackupDatabase());
        AddOperatorCommand = new RelayCommand(_ => AddOperator());
        ToggleOperatorCommand = new RelayCommand(p => ToggleOperator(p as OperatorAccount));
        SyncQueueCommand = new RelayCommand(async _ => await SyncOfflineQueueAsync());
        ExportCsvCommand = new RelayCommand(_ => ExportCsv());
        RecalculateSaleQuote();
        if (_dataService.PostgresStatus != "PostgreSQL not configured")
            ShowToast(LocalizePostgresStatus(_dataService.PostgresStatus));
    }

    public string FormatMoney(double amountAfn) =>
        CurrentCurrency == CurrencyCode.USD ? $"${amountAfn / UsdToAfn:N2}" : $"{Math.Round(amountAfn):N0} ؋";

    private string LocalizePostgresStatus(string status)
    {
        const string connectedPrefix = "Connected to PostgreSQL ";
        const string writeSkippedPrefix = "Connected to PostgreSQL. Last write skipped: ";

        if (status == "PostgreSQL configured") return Strings["PostgresConfigured"];
        if (status == "PostgreSQL unavailable") return Strings["PostgresUnavailable"];
        if (status.StartsWith(writeSkippedPrefix, StringComparison.Ordinal))
            return LocalizationService.FormatTemplate(
                Strings["PostgresConnectedWriteSkipped"],
                new Dictionary<string, string> { ["error"] = status[writeSkippedPrefix.Length..] });
        if (status.StartsWith(connectedPrefix, StringComparison.Ordinal))
            return LocalizationService.FormatTemplate(
                Strings["PostgresConnectedDetails"],
                new Dictionary<string, string> { ["details"] = status[connectedPrefix.Length..] });

        return status;
    }

    private async Task SignInOperatorAsync()
    {
        var email = LoginEmail.Trim().ToLowerInvariant();
        var password = LoginPassword;
        if (string.IsNullOrWhiteSpace(email) || string.IsNullOrWhiteSpace(password))
        {
            ShowToast(Strings["EmailAndPasswordRequired"]);
            return;
        }

        try
        {
            var session = await _dataService.LoginAsync(SettingsSyncUrl, email, password);
            if (session is null)
            {
                ShowToast(Strings["LoginServerRejected"]);
                return;
            }
            _dataService.CacheOfflineCredential(email, password, session.FullName, session.Role);
            _dataService.SignedInEmail = email;
            _dataService.SignedInRole = session.Role;
            _dataService.SealJwtTokenDpapi(session.Token);
            _offlineOperatorEmail = "";
            ActiveRole = session.Role;
            IsAuthenticated = true;
            OperatorBadge = session.FullName;
            IsLoginOpen = false;
            ShowToast(LocalizationService.FormatTemplate(
                Strings["LoginSignedIn"],
                new Dictionary<string, string> { ["name"] = session.FullName }));
            return;
        }
        catch
        {
            // The mine PC can keep working when the API is unreachable.
        }

        var postgres = _dataService.AuthenticatePostgres(email, password);
        if (postgres.Available)
        {
            if (!postgres.Accepted)
            {
                ShowToast(Strings["LoginInvalidCredentials"]);
                return;
            }
            _dataService.CacheOfflineCredential(email, password, postgres.FullName, postgres.Role);
            _dataService.ClearJwtToken();
            _dataService.SignedInEmail = email;
            _dataService.SignedInRole = postgres.Role;
            _offlineOperatorEmail = "";
            ActiveRole = postgres.Role;
            IsAuthenticated = true;
            OperatorBadge = postgres.FullName;
            IsLoginOpen = false;
            ShowToast(LocalizationService.FormatTemplate(
                Strings["LoginSignedInOfflineApi"],
                new Dictionary<string, string> { ["name"] = postgres.FullName }));
            return;
        }

        var offlineSession = _dataService.VerifyOfflineCredential(email, password);
        if (offlineSession is null)
        {
            ShowToast(Strings["LoginOfflineUnavailable"]);
            return;
        }
        _dataService.SignedInEmail = email;
        _dataService.SignedInRole = offlineSession.Role;
        _dataService.ClearJwtToken();
        _offlineOperatorEmail = email;
        ActiveRole = offlineSession.Role;
        IsAuthenticated = true;
        OperatorBadge = $"Offline: {email}";
        IsLoginOpen = false;
        ShowToast(Strings["LoginOfflineSuccess"]);
    }

    private bool RequireSignIn()
    {
        if (IsAuthenticated) return true;
        IsLoginOpen = true;
        ShowToast(Strings["SignInRequired"]);
        return false;
    }

    private void ApplyTicketFilter()
    {
        FilteredTickets.Clear();
        var q = TicketSearch.Trim().ToLowerInvariant();
        foreach (var t in WeighbridgeTickets)
        {
            if (TicketStatusFilter != "ALL" && t.Status != TicketStatusFilter) continue;
            if (!string.IsNullOrEmpty(q) &&
                !t.TicketNumber.ToLowerInvariant().Contains(q) &&
                !t.TruckPlate.ToLowerInvariant().Contains(q) &&
                !t.CounterpartyName.ToLowerInvariant().Contains(q))
                continue;
            FilteredTickets.Add(t);
        }
    }

    private void CaptureRs232Scale()
    {
        var (weightKg, mode, scaleId) = _kantaService.CaptureWeight(SettingsComPort, SettingsBaudRate);
        TicketGrossKg = weightKg;
        ShowToast($"Locked {weightKg:N0} kg from {scaleId} ({mode})");
    }

    private void IssueWeighbridgeTicket()
    {
        if (!RequireSignIn()) return;
        if (TicketGrossKg <= TicketTareKg) { ShowToast("Error: Gross must exceed Tare."); return; }
        var seq = _dataService.NextTicketNumber(WeighbridgeTickets.Select(t => t.TicketNumber));
        var ticketNo = $"KNT-{DateTime.UtcNow.Year}-{seq:D6}";
        var now = DateTime.UtcNow;
        var netKg = TicketGrossKg - TicketTareKg;

        var ticket = new WeighbridgeTicket
        {
            TicketNumber = ticketNo,
            Direction = TicketDirection,
            TruckPlate = TicketPlate.Trim(),
            DriverName = TicketDriver.Trim(),
            DriverTazkira = TicketTazkira.Trim(),
            CounterpartyName = TicketBuyer.Trim(),
            SaltGrade = TicketSaltGrade,
            DestinationType = TicketDestination,
            GrossWeightKg = TicketGrossKg,
            TareWeightKg = TicketTareKg,
            UnitPriceAfnPerMt = TicketPriceAfn,
            LockedUsdToAfn = UsdToAfn,
            PaymentMethod = TicketPaymentMethod,
            HawalaRef = TicketHawalaRef,
            QrPayloadHash = ErpDataService.GenerateSha256QrSeal(ticketNo, TicketPlate, netKg, now),
            SyncState = IsOfflineMode ? "PENDING_SYNC" : "SYNCED",
            OperatorName = string.IsNullOrWhiteSpace(OperatorBadge) ? ActiveRole.ToString() : OperatorBadge,
            WeighOutAt = now
        };

        WeighbridgeTickets.Insert(0, ticket);
        _snapshot.WeighbridgeTickets.Insert(0, ticket);

        // Auto-generate linked Invoice for outbound dispatches
        if (TicketDirection == "OUTBOUND_DISPATCH")
        {
            var inv = new InvoiceRecord
            {
                InvoiceNumber = NextDocumentCode($"INV-{DateTime.UtcNow.Year}", Invoices.Select(i => i.InvoiceNumber)),
                TicketNumber = ticketNo,
                CustomerName = ticket.CounterpartyName,
                QuantityMt = Math.Round(netKg / 1000.0, 2),
                TotalAfn = Math.Round((netKg / 1000.0) * TicketPriceAfn, 0),
                PaidAfn = 0,
                Status = "ISSUED"
            };
            Invoices.Insert(0, inv);
            _snapshot.Invoices.Insert(0, inv);
            PostDoubleEntry("1200", "4000", inv.TotalAfn, $"Kanta Dispatch {ticketNo} ({inv.QuantityMt:F2} MT {TicketSaltGrade})");
        }

        AddAudit("weighbridge_tickets", ticketNo, "INSERT", $"Issued {netKg / 1000.0:F2} MT ({TicketSaltGrade}) for {ticket.TruckPlate}");
        ApplyTicketFilter();
        PersistAndRefresh();
        ShowToast(IsOfflineMode ? $"Queued {ticketNo} offline" : $"Issued {ticketNo} + Invoice");
    }

    private void RequestTicketVoid(WeighbridgeTicket? ticket)
    {
        if (!RequireSignIn()) return;
        if (ticket is null || ticket.Status != "ACTIVE") return;
        ticket.Status = "VOID_PENDING";
        ticket.VoidReason = "Operator requested void pending supervisor review";
        AddAudit("weighbridge_tickets", ticket.TicketNumber, "VOID_REQUEST", ticket.VoidReason);
        ApplyTicketFilter();
        PersistAndRefresh();
        ShowToast($"Void requested for {ticket.TicketNumber}");
    }

    private void ApproveTicketVoid(WeighbridgeTicket? ticket)
    {
        if (ticket is null) return;
        if (!CanApproveVoid) { ShowToast("SECURITY VIOLATION: Supervisor role required."); return; }
        if (ticket.Status != "VOID_PENDING") { ShowToast("A void must be requested before it can be approved."); return; }
        ticket.Status = "VOIDED";
        ticket.VoidApprovedBy = string.IsNullOrWhiteSpace(OperatorBadge) ? ActiveRole.ToString() : OperatorBadge;
        ticket.VoidApprovedByEmail = _dataService.SignedInEmail ?? "";
        AddAudit("weighbridge_tickets", ticket.TicketNumber, "VOID_APPROVE", $"Supervisor approved void on {ticket.TicketNumber}");
        ApplyTicketFilter();
        PersistAndRefresh();
        ShowToast($"Void approved for {ticket.TicketNumber}");
    }

    private void LogExtraction()
    {
        if (!RequireSignIn()) return;
        if (ExtTons <= 0) return;
        var log = new ExtractionLog
        {
            ZoneCode = ExtZone, ShiftCode = ExtShift, Method = ExtMethod,
            EquipmentCode = ExtEquipment, RawTonnageMt = ExtTons, CrewLeadName = ExtLead,
            FuelUsedL = ExtFuel, EngineHoursDelta = 4.5, SyncState = IsOfflineMode ? "PENDING_SYNC" : "SYNCED"
        };
        ExtractionLogs.Insert(0, log);
        _snapshot.ExtractionLogs.Insert(0, log);
        RecomputeZoneDailyTotals();
        AddAudit("extraction_logs", ExtZone, "INSERT", $"Logged {ExtTons:F1} MT ({ExtMethod})");
        PersistAndRefresh();
        ShowToast($"Logged {ExtTons:F1} MT in {ExtZone}");
    }

    /// <summary>
    /// Recomputes each zone's "today" tonnage from today's extraction logs instead of
    /// accumulating it forever, so the figure resets at midnight.
    /// </summary>
    private void RecomputeZoneDailyTotals()
    {
        var today = DateTime.UtcNow.Date;
        foreach (var zone in Zones)
        {
            var total = ExtractionLogs
                .Where(l => l.ZoneCode == zone.Code && l.CreatedAt.ToUniversalTime().Date == today)
                .Sum(l => l.RawTonnageMt);
            zone.TodayExtractedMt = Math.Round(total, 1);
        }
    }

    private void UpdateFleet(FleetAsset? asset, bool isBreakdown)
    {
        if (asset is null) return;
        if (isBreakdown)
        {
            asset.Status = "MAINTENANCE";
            asset.DowntimeHoursMonth = Math.Round(asset.DowntimeHoursMonth + 2.5, 1);
            AddAudit("fleet_maintenance", asset.AssetCode, "STATUS_UPDATE", "Logged +2.5h breakdown downtime");
            ShowToast($"{asset.AssetCode}: +2.5h breakdown logged");
        }
        else
        {
            asset.Status = "OPERATIONAL";
            asset.NextServiceHours = Math.Round(asset.EngineHours + 500);
            asset.LastServiceDate = DateTime.Now.ToString("yyyy-MM-dd");
            AddAudit("fleet_maintenance", asset.AssetCode, "STATUS_UPDATE", "Completed 500-hr preventive service");
            ShowToast($"{asset.AssetCode} marked OPERATIONAL");
        }
        PersistAndRefresh();
    }

    private void LogProcessingBatch()
    {
        if (ProcOutputMt > ProcIntakeMt || ProcOutputMt <= 0) { ShowToast("Output MT must be <= Intake MT"); return; }
        if (ProcIntakeMt <= 0) { ShowToast("Intake MT must be greater than 0"); return; }

        var raw = WarehouseStocks.FirstOrDefault(s => s.WarehouseCode == ProcWarehouse && s.SaltGrade == "INDUSTRIAL_RAW_ROCK");
        if (raw is null) { ShowToast($"No raw rock stock at {ProcWarehouse}"); return; }
        if (raw.QuantityMt < ProcIntakeMt)
        {
            ShowToast($"Only {raw.QuantityMt:F1} MT raw rock at {ProcWarehouse}; cannot intake {ProcIntakeMt:F1} MT");
            return;
        }

        var batch = new ProcessingBatch
        {
            BatchCode = NextDocumentCode($"PRC-{DateTime.UtcNow.Year}", ProcessingBatches.Select(b => b.BatchCode)),
            SaltGrade = ProcGrade, WarehouseCode = ProcWarehouse,
            IntakeMt = ProcIntakeMt, OutputMt = ProcOutputMt, IodinePpm = ProcIodinePpm
        };
        ProcessingBatches.Insert(0, batch);
        _snapshot.ProcessingBatches.Insert(0, batch);

        raw.QuantityMt = Math.Round(raw.QuantityMt - ProcIntakeMt, 1);
        var stock = WarehouseStocks.FirstOrDefault(s => s.WarehouseCode == ProcWarehouse && s.SaltGrade == ProcGrade);
        if (stock is not null) stock.QuantityMt = Math.Round(stock.QuantityMt + ProcOutputMt, 1);
        AddAudit("processing_batches", batch.BatchCode, "INSERT", $"Processed {ProcOutputMt} MT ({ProcIodinePpm} ppm I2) into {ProcWarehouse}");
        PersistAndRefresh();
        ShowToast($"Recorded batch {batch.BatchCode}");
    }

    private void RecordTransfer()
    {
        if (TrfQtyMt <= 0) return;
        var from = WarehouseStocks.FirstOrDefault(s => s.WarehouseCode == TrfFrom);
        if (from is not null) from.QuantityMt = Math.Max(0, Math.Round(from.QuantityMt - TrfQtyMt, 1));
        if (TrfType == "TRANSFER")
        {
            var to = WarehouseStocks.FirstOrDefault(s => s.WarehouseCode == TrfTo);
            if (to is not null) to.QuantityMt = Math.Round(to.QuantityMt + TrfQtyMt, 1);
        }
        var prefix = TrfType == "TRANSFER" ? "TRF" : "ADJ";
        var rec = new InventoryTransfer
        {
            TransferCode = NextDocumentCode($"{prefix}-{DateTime.UtcNow.Year}", InventoryTransfers.Select(t => t.TransferCode)),
            TransferType = TrfType, FromWarehouse = TrfFrom, ToWarehouse = TrfType == "TRANSFER" ? TrfTo : "-",
            SaltGrade = TrfGrade, QuantityMt = TrfQtyMt, Reason = TrfReason
        };
        InventoryTransfers.Insert(0, rec);
        _snapshot.InventoryTransfers.Insert(0, rec);
        AddAudit("inventory_transfers", rec.TransferCode, "TRANSFER", $"{TrfType}: {TrfQtyMt} MT ({TrfFrom} -> {rec.ToWarehouse})");
        PersistAndRefresh();
        ShowToast($"Recorded {rec.TransferCode}");
    }

    /// <summary>
    /// Derives the next document code from the highest serial already issued under
    /// <paramref name="prefix"/>, so deleting a row can never hand the same code to a
    /// second document.
    /// </summary>
    private static string NextDocumentCode(string prefix, IEnumerable<string> existing, string format = "D4")
    {
        var pattern = new System.Text.RegularExpressions.Regex($@"^{System.Text.RegularExpressions.Regex.Escape(prefix)}-(\d+)$");
        var max = 0;
        foreach (var code in existing)
        {
            if (string.IsNullOrEmpty(code)) continue;
            var match = pattern.Match(code);
            if (match.Success && int.TryParse(match.Groups[1].Value, out var serial))
                max = Math.Max(max, serial);
        }
        return $"{prefix}-{(max + 1).ToString(format)}";
    }

    private void PostFinancialEntry()
    {
        if (!CanViewFinancials || FinAmount <= 0) return;
        var entry = new FinancialEntry
        {
            EntryType = FinType, Counterparty = FinCounterparty, Currency = FinCurrency,
            Amount = FinAmount, LockedUsdToAfn = UsdToAfn, Method = FinMethod, Reference = FinReference
        };
        FinancialLedger.Insert(0, entry);
        _snapshot.FinancialLedger.Insert(0, entry);
        AddAudit("financial_ledger", FinReference, "INSERT", $"{FinType}: {FinAmount} {FinCurrency} via {FinMethod}");
        PersistAndRefresh();
        ShowToast($"Posted {FinAmount} {FinCurrency} to ledger");
    }

    private void SettleInvoice(InvoiceRecord? inv)
    {
        if (inv is null || !CanViewFinancials || inv.Status == "PAID") return;
        var remaining = inv.BalanceAfn;
        inv.PaidAfn = inv.TotalAfn;
        inv.Status = "PAID";
        if (remaining > 0)
            PostDoubleEntry("1020", "1200", remaining, $"Invoice settlement {inv.InvoiceNumber} ({inv.CustomerName})");
        AddAudit("invoices", inv.InvoiceNumber, "STATUS_UPDATE", $"Settled full balance on {inv.InvoiceNumber}");
        PersistAndRefresh();
        ShowToast($"Invoice {inv.InvoiceNumber} marked PAID");
    }

    private void UpdateRoyalty(MompRoyalty? royalty, string status)
    {
        if (royalty is null || !CanViewFinancials) return;
        var wasPaid = royalty.Status == "PAID";
        royalty.Status = status;
        if (status == "PAID" && !wasPaid && royalty.TotalRoyaltyAfn > 0)
            PostDoubleEntry("2100", "1010", royalty.TotalRoyaltyAfn, $"MoMP Royalty paid — {royalty.PeriodLabel} ({royalty.CustomsBorderRef})");
        AddAudit("momp_royalties", royalty.CustomsBorderRef, "STATUS_UPDATE", $"Marked {royalty.PeriodLabel} {status}");
        PersistAndRefresh();
        ShowToast($"MoMP Royalty marked {status}");
    }

    private void LogBiometricAttendance()
    {
        var emp = PayrollRecords.FirstOrDefault();
        if (emp is null) return;
        var rec = new AttendanceRecord
        {
            EmployeeCode = emp.EmployeeCode, FullName = emp.FullName,
            ShiftCode = "SHIFT_A_DAY", Method = "BIOMETRIC_FINGERPRINT",
            CheckInTime = DateTime.Now.ToString("HH:mm:ss"), Status = "PRESENT",
            SyncState = IsOfflineMode ? "PENDING_SYNC" : "SYNCED"
        };
        AttendanceRecords.Insert(0, rec);
        _snapshot.AttendanceRecords.Insert(0, rec);
        AddAudit("attendance", rec.EmployeeCode, "INSERT", $"Biometric check-in for {rec.FullName}");
        PersistAndRefresh();
        ShowToast(IsOfflineMode ? "Biometric check-in queued offline" : $"Checked in {rec.FullName}");
    }

    private void LogHseIncident()
    {
        var inc = new HseIncident
        {
            ZoneCode = HseZone, IncidentType = HseCategory, Severity = HseSeverity,
            Description = HseDesc, PpeCompliant = HsePpeCompliant,
            SyncState = IsOfflineMode ? "PENDING_SYNC" : "SYNCED"
        };
        HseIncidents.Insert(0, inc);
        _snapshot.HseIncidents.Insert(0, inc);
        AddAudit("hse_incidents", HseZone, "INSERT", $"HSE {HseSeverity} {HseCategory}: {HseDesc}");
        PersistAndRefresh();
        ShowToast("HSE safety report logged");
    }

    private void IssuePpeKit()
    {
        var emp = PayrollRecords.Skip(1).FirstOrDefault() ?? PayrollRecords.FirstOrDefault();
        if (emp is null) return;
        var ppe = new PpeIssuance
        {
            EmployeeCode = emp.EmployeeCode, FullName = emp.FullName,
            Items = "N95 Dust Respirator Kit, Safety Helmet, Reflective Vest",
            IssuedDate = DateTime.Now.ToString("yyyy-MM-dd"), Inspector = ActiveRole.ToString()
        };
        PpeIssuances.Insert(0, ppe);
        _snapshot.PpeIssuances.Insert(0, ppe);
        PersistAndRefresh();
        ShowToast($"Issued PPE kit to {emp.FullName}");
    }

    private async Task SyncOfflineQueueAsync()
    {
        var (count, error) = await _dataService.SyncPendingRecordsAsync(_snapshot, SettingsSyncUrl);
        if (error is not null)
        {
            ShowToast(error);
            return;
        }
        if (count > 0)
        {
            ApplyTicketFilter();
            RefreshKpis();
            ShowToast($"Reconciled {count} offline record(s)");
        }
    }

    private void ExportCsv()
    {
        var path = _dataService.ExportAuditCsv(_snapshot);
        ShowToast($"Exported CSV to Desktop: {System.IO.Path.GetFileName(path)}");
    }

    private void PrintThermalWaybill()
    {
        if (SelectedWaybill is null) return;
        var dlg = new PrintDialog();
        if (dlg.ShowDialog() != true) return;
        var doc = new FlowDocument
        {
            PageWidth = 300, PagePadding = new Thickness(12), FlowDirection = WindowFlowDirection,
            FontFamily = new FontFamily("Segoe UI"), FontSize = 11
        };
        doc.Blocks.Add(new Paragraph(new Bold(new Run("HERAT SALT MINE — KANTA WAYBILL"))) { TextAlignment = TextAlignment.Center });
        doc.Blocks.Add(new Paragraph(new Run($"Ticket: {SelectedWaybill.TicketNumber}\nPlate: {SelectedWaybill.TruckPlate}\nDriver: {SelectedWaybill.DriverName}\nTazkira: {SelectedWaybill.DriverTazkira}\nBuyer: {SelectedWaybill.CounterpartyName}\nGrade: {SelectedWaybill.SaltGrade}\nDest: {SelectedWaybill.DestinationType}\nGross: {SelectedWaybill.GrossWeightKg:N0} kg\nTare: {SelectedWaybill.TareWeightKg:N0} kg\nNET: {SelectedWaybill.NetWeightKg:N0} kg ({SelectedWaybill.NetWeightKg / 1000.0:F2} MT)\nFX: 1 USD = {SelectedWaybill.LockedUsdToAfn} AFN\nSHA256: {SelectedWaybill.QrPayloadHash}")));

        if (SelectedWaybillQrImage is not null)
        {
            var qrImg = new System.Windows.Controls.Image { Source = SelectedWaybillQrImage, Width = 128, Height = 128 };
            doc.Blocks.Add(new BlockUIContainer(qrImg) { TextAlignment = TextAlignment.Center });
        }

        dlg.PrintDocument(((IDocumentPaginatorSource)doc).DocumentPaginator, SelectedWaybill.TicketNumber);
        ShowToast($"Printed {SelectedWaybill.TicketNumber} with scannable QR");
    }

    private void PrintWorkerPayslip(EmployeePayroll? emp)
    {
        if (emp is null) return;
        var dlg = new PrintDialog();
        if (dlg.ShowDialog() != true) return;
        var doc = new FlowDocument
        {
            PageWidth = 340, PagePadding = new Thickness(16), FlowDirection = WindowFlowDirection,
            FontFamily = new FontFamily("Segoe UI"), FontSize = 11.5
        };
        doc.Blocks.Add(new Paragraph(new Bold(new Run("HERAT SALT MINE — WORKER PAYSLIP (AFN)"))) { TextAlignment = TextAlignment.Center });
        doc.Blocks.Add(new Paragraph(new Run(
            $"Date: {DateTime.Now:yyyy-MM-dd}\nEmployee: {emp.FullName} ({emp.EmployeeCode})\nTazkira: {emp.TazkiraNo}\nPosition: {emp.RoleTitle}\n" +
            $"Days Worked: {emp.DaysWorked} x {emp.DailyWageAfn:N0} AFN = {emp.DaysWorked * emp.DailyWageAfn:N0} AFN\n" +
            $"Extraction Bonus: +{emp.TonBonusAfn:N0} AFN\nAdvances / Deductions: -{emp.AdvancesDeductionAfn:N0} AFN\n" +
            $"--------------------------------------\nNET PAYABLE: {emp.NetPayableAfn:N0} AFN")));
        dlg.PrintDocument(((IDocumentPaginatorSource)doc).DocumentPaginator, $"Payslip-{emp.EmployeeCode}");
        ShowToast($"Printed AFN payslip for {emp.FullName}");
    }

    private void AddSupplierBill()
    {
        if (!CanViewFinancials || NewBillAmountAfn <= 0) { ShowToast("Owner/Finance role & valid amount required."); return; }
        var bill = new SupplierBill
        {
            BillNumber = $"AP-2026-{304 + SupplierBills.Count}",
            SupplierName = NewBillSupplier.Trim(),
            Category = NewBillCategory,
            AmountAfn = NewBillAmountAfn,
            DueDate = NewBillDueDate,
            Status = "UNPAID"
        };
        SupplierBills.Insert(0, bill);
        _snapshot.SupplierBills.Insert(0, bill);
        var expCode = bill.Category is "PACKAGING_BAGS" or "POTASSIUM_IODATE" ? "5100" : "5000";
        PostDoubleEntry(expCode, "2000", bill.AmountAfn, $"Vendor AP Bill {bill.BillNumber} — {bill.SupplierName} ({bill.Category})");
        AddAudit("supplier_bills", bill.BillNumber, "INSERT", $"Recorded AP bill {bill.AmountAfn:N0} AFN ({bill.SupplierName})");
        PersistAndRefresh();
        ShowToast($"Recorded vendor bill {bill.BillNumber}");
    }

    private void PaySupplierBill(SupplierBill? bill)
    {
        if (bill is null || !CanViewFinancials || bill.Status == "PAID") return;
        bill.Status = "PAID";
        bill.PaymentRef = $"HW-AP-{DateTime.Now:HHmm}";
        var fin = new FinancialEntry
        {
            EntryType = "SUPPLIER_BILL",
            Counterparty = bill.SupplierName,
            Currency = "AFN",
            Amount = bill.AmountAfn,
            LockedUsdToAfn = UsdToAfn,
            Method = "HAWALA",
            Reference = bill.PaymentRef
        };
        FinancialLedger.Insert(0, fin);
        _snapshot.FinancialLedger.Insert(0, fin);
        PostDoubleEntry("2000", "1020", bill.AmountAfn, $"Paid AP Bill {bill.BillNumber} via Hawala ({bill.PaymentRef})");
        AddAudit("supplier_bills", bill.BillNumber, "STATUS_UPDATE", $"Paid vendor bill {bill.BillNumber} ({bill.AmountAfn:N0} AFN)");
        PersistAndRefresh();
        ShowToast($"Paid {bill.BillNumber} via Hawala");
    }

    private Dictionary<string, string> TranslationOverridesForEdit =>
        TranslationEditLang switch
        {
            LangCode.FA => _snapshot.Settings.TranslationCatalog.Fa,
            LangCode.PS => _snapshot.Settings.TranslationCatalog.Ps,
            _ => _snapshot.Settings.TranslationCatalog.En
        };

    private void RefreshCurrentStrings()
    {
        var overrides = CurrentLang switch
        {
            LangCode.FA => _snapshot.Settings.TranslationCatalog.Fa,
            LangCode.PS => _snapshot.Settings.TranslationCatalog.Ps,
            _ => _snapshot.Settings.TranslationCatalog.En
        };
        Strings = LocalizationService.ApplyOverrides(LocalizationService.GetStrings(CurrentLang), overrides);
        OnPropertyChanged(nameof(Strings));
        OnPropertyChanged(nameof(ActiveBreadcrumb));
        OnPropertyChanged(nameof(OperatorRoleLabel));
        OnPropertyChanged(nameof(OperatorButtonLabel));
        OnPropertyChanged(nameof(ConnectionStatusText));
        OnPropertyChanged(nameof(PendingSyncLabel));
        OnPropertyChanged(nameof(KpiRevenueText));
        OnPropertyChanged(nameof(KpiRoyaltyText));
        OnPropertyChanged(nameof(KpiFuelText));
    }

    private void RefreshTranslationRows()
    {
        TranslationRows.Clear();
        var defaults = LocalizationService.GetStrings(TranslationEditLang);
        var overrides = TranslationOverridesForEdit;
        foreach (var pair in defaults.OrderBy(item => item.Key))
        {
            overrides.TryGetValue(pair.Key, out var overrideValue);
            if (!string.IsNullOrWhiteSpace(TranslationSearch))
            {
                var needle = TranslationSearch.Trim();
                if (!pair.Key.Contains(needle, StringComparison.OrdinalIgnoreCase) &&
                    !pair.Value.Contains(needle, StringComparison.OrdinalIgnoreCase) &&
                    !(overrideValue?.Contains(needle, StringComparison.OrdinalIgnoreCase) ?? false))
                    continue;
            }
            var row = new TranslationEditorRow(pair.Key, pair.Value, overrideValue ?? "");
            row.OverrideChanged += OnTranslationOverrideChanged;
            TranslationRows.Add(row);
        }
    }

    private void ImportTranslations()
    {
        if (!CanEditTranslations) return;
        var dialog = new OpenFileDialog
        {
            Filter = "JSON translation catalog (*.json)|*.json",
            Title = "Import Translation Catalog"
        };
        if (dialog.ShowDialog() != true) return;
        try
        {
            var catalog = LocalizationService.ValidateCatalog(JsonSerializer.Deserialize<TranslationCatalog>(
                File.ReadAllText(dialog.FileName),
                new JsonSerializerOptions { PropertyNameCaseInsensitive = true }));
            _snapshot.Settings.TranslationCatalog = catalog;
            RefreshTranslationRows();
            RefreshCurrentStrings();
            ShowToast("Translation catalog imported.");
        }
        catch (Exception exception)
        {
            ShowToast($"Import failed: {exception.Message}");
        }
    }

    private void ExportTranslations()
    {
        if (!CanEditTranslations) return;
        var dialog = new SaveFileDialog
        {
            Filter = "JSON translation catalog (*.json)|*.json",
            FileName = "herat-salt-erp-translations.json",
            Title = "Export Translation Catalog"
        };
        if (dialog.ShowDialog() != true) return;
        var json = JsonSerializer.Serialize(
            _snapshot.Settings.TranslationCatalog,
            new JsonSerializerOptions { WriteIndented = true });
        File.WriteAllText(dialog.FileName, json);
        ShowToast("Translation catalog exported.");
    }

    private void OnTranslationOverrideChanged(TranslationEditorRow row, string value)
    {
        if (!CanEditTranslations)
        {
            RefreshTranslationRows();
            return;
        }
        var overrides = TranslationOverridesForEdit;
        if (string.IsNullOrWhiteSpace(value))
            overrides.Remove(row.Key);
        else
            overrides[row.Key] = value.Trim();
        RefreshCurrentStrings();
    }

    private void ResetTranslations()
    {
        if (!CanEditTranslations) return;
        TranslationOverridesForEdit.Clear();
        RefreshTranslationRows();
        RefreshCurrentStrings();
        ShowToast("Translation overrides reset.");
    }

    private void SaveSettings()
    {
        try
        {
            _snapshot.Settings.TranslationCatalog =
                LocalizationService.ValidateCatalog(_snapshot.Settings.TranslationCatalog);
        }
        catch (InvalidDataException exception)
        {
            ShowToast(LocalizationService.FormatTemplate(
                Strings["TranslationCatalogInvalid"],
                new Dictionary<string, string> { ["reason"] = exception.Message }));
            return;
        }

        _snapshot.Settings.CompanyName = SettingsCompanyName.Trim();
        _snapshot.Settings.MompLicenseNo = SettingsMompLicense.Trim();
        _snapshot.Settings.TaxIdTin = SettingsTaxIdTin.Trim();
        _snapshot.Settings.ScaleDeviceId = SettingsScaleDeviceId.Trim();
        _snapshot.Settings.MompRoyaltyRateAfnPerMt = SettingsMompRoyaltyRate > 0 ? SettingsMompRoyaltyRate : 350.0;
        _snapshot.Settings.DefaultMarginPct = SettingsDefaultMarginPct >= 0 ? SettingsDefaultMarginPct : 25.0;
        _snapshot.Settings.ComPort = SettingsComPort;
        _snapshot.Settings.BaudRate = SettingsBaudRate;
        _snapshot.Settings.SyncApiBaseUrl = SettingsSyncUrl.Trim();
        SaleTargetMarginPct = _snapshot.Settings.DefaultMarginPct;
        RecalculateSaleQuote();
        AddAudit("settings", "APP_CONFIG", "UPDATE", $"Updated mine profile, royalty ({_snapshot.Settings.MompRoyaltyRateAfnPerMt} AFN/MT) & {SettingsComPort}@{SettingsBaudRate}");
        PersistAndRefresh();
        ShowToast($"Saved all settings ({SettingsComPort} @ {SettingsBaudRate})");
    }

    private void TestKantaPort()
    {
        var (weightKg, mode, scaleId) = _kantaService.CaptureWeight(SettingsComPort, SettingsBaudRate);
        KantaDiagnosticStatus = $"[{DateTime.Now:HH:mm:ss}] OK — {scaleId} ({SettingsComPort} @ {SettingsBaudRate} baud) read {weightKg:N0} kg via {mode}";
        ShowToast($"Kanta test passed: {weightKg:N0} kg ({mode})");
    }

    private void BackupDatabase()
    {
        var path = _dataService.BackupDatabaseToDesktop();
        AddAudit("sqlite_backup", System.IO.Path.GetFileName(path), "BACKUP", $"Created ACID SQLite backup on Desktop");
        PersistAndRefresh();
        ShowToast($"SQLite backup saved to Desktop: {System.IO.Path.GetFileName(path)}");
    }

    private void AddOperator()
    {
        if (ActiveRole != UserRole.MINE_OWNER) { ShowToast("Only Mine Owner can add operators."); return; }
        if (string.IsNullOrWhiteSpace(NewOpEmail) || string.IsNullOrWhiteSpace(NewOpName)) return;
        var op = new OperatorAccount { Email = NewOpEmail.Trim().ToLowerInvariant(), FullName = NewOpName.Trim(), Role = NewOpRole, IsActive = true };
        Operators.Insert(0, op);
        _snapshot.Operators.Insert(0, op);
        AddAudit("users", op.Email, "INSERT", $"Added operator {op.FullName} ({op.Role})");
        NewOpEmail = "";
        NewOpName = "";
        OnPropertyChanged(nameof(NewOpEmail));
        OnPropertyChanged(nameof(NewOpName));
        PersistAndRefresh();
        ShowToast($"Added operator {op.FullName}");
    }

    private void ToggleOperator(OperatorAccount? op)
    {
        if (op is null || ActiveRole != UserRole.MINE_OWNER) { ShowToast("Only Mine Owner can manage operators."); return; }
        op.IsActive = !op.IsActive;
        AddAudit("users", op.Email, "STATUS_UPDATE", $"Set {op.Email} Active={op.IsActive}");
        PersistAndRefresh();
        ShowToast($"{op.Email} {(op.IsActive ? "Activated" : "Deactivated")}");
    }

    private void AddAudit(string table, string recordRef, string action, string summary)
    {
        var entry = new AuditLogEntry { Timestamp = DateTime.Now.ToString("HH:mm:ss"), TableName = table, RecordRef = recordRef, Action = action, Summary = summary, Actor = ActiveRole.ToString() };
        AuditLogs.Insert(0, entry);
        _snapshot.AuditLogs.Insert(0, entry);
        _dataService.AppendAuditRowSqlite(entry);
    }

    private void PersistAndRefresh() { _dataService.Save(_snapshot); RefreshKpis(); }

    public bool SaveNavigationOrder(DesktopNavigationOrder order)
    {
        _snapshot.Settings.NavigationOrder = DesktopNavigationOrder.Normalize(order);
        try
        {
            _dataService.SaveLocalPreferences(_snapshot);
            return true;
        }
        catch (Exception exception) when (
            exception is SqliteException or IOException or UnauthorizedAccessException)
        {
            ShowToast(Strings["NavReorderSaveFailed"]);
            return false;
        }
    }

    private void CreateSaleOrder()
    {
        if (SaleQtyMt <= 0 || SalePriceAfn <= 0) { ShowToast("Enter valid tonnage & rate."); return; }
        var totalAfn = Math.Round(SaleQtyMt * SalePriceAfn, 0);
        var invNo = NextDocumentCode($"INV-{DateTime.UtcNow.Year}", Invoices.Select(i => i.InvoiceNumber));
        var inv = new InvoiceRecord
        {
            InvoiceNumber = invNo,
            TicketNumber = "SPOT-SALE",
            CustomerName = SaleCustomer.Trim(),
            QuantityMt = SaleQtyMt,
            TotalAfn = totalAfn,
            PaidAfn = SalePaymentMethod == "CASH" ? totalAfn : 0,
            Status = SalePaymentMethod == "CASH" ? "PAID" : "ISSUED"
        };
        Invoices.Insert(0, inv);
        _snapshot.Invoices.Insert(0, inv);

        var cust = Customers.FirstOrDefault(c => c.CompanyName.Equals(SaleCustomer.Trim(), StringComparison.OrdinalIgnoreCase));
        if (cust is not null && inv.Status != "PAID")
        {
            cust.OutstandingAfn += totalAfn;
        }

        var ctr = Contracts.FirstOrDefault(c => c.CustomerName.Equals(SaleCustomer.Trim(), StringComparison.OrdinalIgnoreCase) && c.SaltGrade == SaleSaltGrade);
        if (ctr is not null)
        {
            ctr.DeliveredMt = Math.Round(ctr.DeliveredMt + SaleQtyMt, 1);
        }

        if (SalePaymentMethod == "CASH")
        {
            var fin = new FinancialEntry
            {
                EntryType = "RECEIVABLE_PAYMENT",
                Counterparty = SaleCustomer.Trim(),
                Currency = "AFN",
                Amount = totalAfn,
                LockedUsdToAfn = UsdToAfn,
                Method = "CASH",
                Reference = invNo
            };
            FinancialLedger.Insert(0, fin);
            _snapshot.FinancialLedger.Insert(0, fin);
        }

        var debitAcc = SalePaymentMethod == "CASH" ? "1000" : "1200";
        PostDoubleEntry(debitAcc, "4000", totalAfn, $"Salt Sale {invNo} — {SaleQtyMt} MT {SaleSaltGrade} to {SaleCustomer}");
        AddAudit("sales_orders", invNo, "INSERT", $"Sold {SaleQtyMt} MT ({SaleSaltGrade}) to {SaleCustomer} — {FormatMoney(totalAfn)} ({SalePaymentMethod})");
        PersistAndRefresh();
        ShowToast($"Sale {invNo} created ({FormatMoney(totalAfn)})");
    }

    private void ApplyJournalFilter()
    {
        FilteredJournals.Clear();
        foreach (var j in JournalEntries)
        {
            if (GlFilterAccount != "ALL" && j.DebitAccountCode != GlFilterAccount && j.CreditAccountCode != GlFilterAccount)
                continue;
            FilteredJournals.Add(j);
        }
    }

    private void PostDoubleEntry(string debitCode, string creditCode, double amountAfn, string memo)
    {
        if (amountAfn <= 0 || debitCode == creditCode) return;
        var dr = ChartOfAccounts.FirstOrDefault(a => a.Code == debitCode);
        var cr = ChartOfAccounts.FirstOrDefault(a => a.Code == creditCode);
        if (dr is null || cr is null) return;

        dr.TotalDebitAfn = Math.Round(dr.TotalDebitAfn + amountAfn, 2);
        cr.TotalCreditAfn = Math.Round(cr.TotalCreditAfn + amountAfn, 2);

        var je = new JournalEntry
        {
            EntryNumber = NextDocumentCode($"JE-{DateTime.UtcNow.Year}", JournalEntries.Select(j => j.EntryNumber)),
            Date = DateTime.Now.ToString("yyyy-MM-dd HH:mm"),
            DebitAccountCode = dr.Code,
            DebitAccountName = dr.Name,
            CreditAccountCode = cr.Code,
            CreditAccountName = cr.Name,
            AmountAfn = Math.Round(amountAfn, 2),
            Memo = memo,
            PostedBy = ActiveRole.ToString()
        };

        JournalEntries.Insert(0, je);
        _snapshot.JournalEntries.Insert(0, je);
        ApplyJournalFilter();
        System.Windows.Data.CollectionViewSource.GetDefaultView(ChartOfAccounts)?.Refresh();
    }

    private void PostManualJournal()
    {
        if (!CanViewFinancials) { ShowToast("Owner or Finance Officer role required."); return; }
        if (JeAmountAfn <= 0) { ShowToast("Amount must be greater than 0 AFN."); return; }
        if (JeDebitCode == JeCreditCode) { ShowToast("Debit and Credit accounts must be different."); return; }

        PostDoubleEntry(JeDebitCode, JeCreditCode, JeAmountAfn, string.IsNullOrWhiteSpace(JeMemo) ? "Manual GL Journal" : JeMemo.Trim());
        AddAudit("journal_entries", JournalEntries[0].EntryNumber, "INSERT", $"DR {JeDebitCode} / CR {JeCreditCode}: {JeAmountAfn:N0} AFN — {JeMemo}");
        PersistAndRefresh();
        ShowToast($"Posted balanced journal {JournalEntries[0].EntryNumber} ({JeAmountAfn:N0} AFN)");
    }

    private void PrintBalanceSheet()
    {
        if (!CanViewFinancials) { ShowToast("Owner or Finance Officer role required."); return; }
        var dlg = new PrintDialog();
        if (dlg.ShowDialog() != true) return;
        var sb = new System.Text.StringBuilder();
        sb.AppendLine($"As of: {DateTime.Now:yyyy-MM-dd HH:mm}  |  FX: 1 USD = {UsdToAfn:F2} AFN");
        sb.AppendLine("------------------------------------------------------");
        sb.AppendLine("ASSETS");
        foreach (var a in BalanceSheetAssets)
            sb.AppendLine($"  {a.Code}  {a.Name,-34} {a.BalanceAfn,14:N0} AFN");
        sb.AppendLine($"  TOTAL ASSETS: {GlTotalAssetsText}");
        sb.AppendLine();
        sb.AppendLine("LIABILITIES");
        foreach (var l in BalanceSheetLiabilities)
            sb.AppendLine($"  {l.Code}  {l.Name,-34} {l.BalanceAfn,14:N0} AFN");
        sb.AppendLine($"  TOTAL LIABILITIES: {GlTotalLiabilitiesText}");
        sb.AppendLine();
        sb.AppendLine("OWNER'S EQUITY");
        foreach (var eq in BalanceSheetEquity)
            sb.AppendLine($"  {eq.Code}  {eq.Name,-34} {eq.BalanceAfn,14:N0} AFN");
        sb.AppendLine($"  NET   Current Period Net Profit/(Loss)     {GlNetProfitText,14}");
        sb.AppendLine($"  TOTAL EQUITY: {GlTotalEquityWithProfitText}");
        sb.AppendLine("------------------------------------------------------");
        sb.AppendLine($"TOTAL LIABILITIES + EQUITY: {GlTotalLiabEquityText}");
        sb.AppendLine(TrialBalanceCheckText);

        var doc = new FlowDocument
        {
            PageWidth = 540, PagePadding = new Thickness(24), FlowDirection = WindowFlowDirection,
            FontFamily = new FontFamily("Consolas, Segoe UI"), FontSize = 11
        };
        doc.Blocks.Add(new Paragraph(new Bold(new Run("HERAT SALT MINE — BALANCE SHEET (STATEMENT OF FINANCIAL POSITION)"))) { TextAlignment = TextAlignment.Center });
        doc.Blocks.Add(new Paragraph(new Run(sb.ToString())));
        dlg.PrintDocument(((IDocumentPaginatorSource)doc).DocumentPaginator, $"BalanceSheet-{DateTime.Now:yyyy-MM-dd}");
        ShowToast("Printed Balance Sheet");
    }

    private void AddCustomer()
    {
        if (string.IsNullOrWhiteSpace(NewCustName)) { ShowToast("Enter customer company name."); return; }
        var cust = new CustomerAccount
        {
            Code = NextDocumentCode("CUS-HRT", Customers.Select(c => c.Code), "D3"),
            CompanyName = NewCustName.Trim(),
            CustomerType = NewCustType,
            CreditLimitAfn = NewCustCreditAfn,
            OutstandingAfn = 0
        };
        Customers.Insert(0, cust);
        _snapshot.Customers.Insert(0, cust);
        AddAudit("customers", cust.Code, "INSERT", $"Added customer {cust.CompanyName} ({cust.CustomerType})");
        NewCustName = "";
        OnPropertyChanged(nameof(NewCustName));
        PersistAndRefresh();
        ShowToast($"Added customer {cust.CompanyName}");
    }

    private void AddContract()
    {
        if (NewCtrMt <= 0 || NewCtrPriceAfn <= 0) return;
        var ctr = new TonnageContract
        {
            ContractCode = NextDocumentCode($"CTR-{DateTime.UtcNow.Year}", Contracts.Select(c => c.ContractCode), "D2"),
            CustomerName = NewCtrCustomer.Trim(),
            SaltGrade = NewCtrGrade,
            ContractedMt = NewCtrMt,
            DeliveredMt = 0,
            TierPriceAfnPerMt = NewCtrPriceAfn
        };
        Contracts.Insert(0, ctr);
        _snapshot.Contracts.Insert(0, ctr);
        AddAudit("contracts", ctr.ContractCode, "INSERT", $"Signed {ctr.ContractedMt} MT contract with {ctr.CustomerName}");
        PersistAndRefresh();
        ShowToast($"Created contract {ctr.ContractCode}");
    }

    private void LogQcTest()
    {
        if (string.IsNullOrWhiteSpace(QcBatchCode)) return;
        bool isIodized = QcSaltGrade.Contains("IODIZED", StringComparison.OrdinalIgnoreCase);
        string status = isIodized
            ? (QcNaClPct >= 97.0 && QcMoisturePct <= 3.0 && QcIodinePpm >= 30.0 && QcIodinePpm <= 60.0 ? "PASS_FOOD_GRADE" : "FAIL_REPROCESS")
            : (QcNaClPct >= 92.0 ? "PASS_INDUSTRIAL" : "FAIL_REPROCESS");

        var test = new QcLabTest
        {
            TestCode = NextDocumentCode($"COA-{DateTime.UtcNow.Year}", QcLabTests.Select(q => q.TestCode)),
            BatchCode = QcBatchCode.Trim(),
            SaltGrade = QcSaltGrade,
            NaClPurityPct = QcNaClPct,
            MoisturePct = QcMoisturePct,
            IodinePpm = QcIodinePpm,
            InsolublePct = QcInsolublePct,
            Status = status,
            TestedBy = ActiveRole.ToString(),
            TestedAt = DateTime.Now.ToString("yyyy-MM-dd HH:mm")
        };
        QcLabTests.Insert(0, test);
        _snapshot.QcLabTests.Insert(0, test);
        AddAudit("qc_lab_tests", test.TestCode, "INSERT", $"QC {test.BatchCode}: NaCl {test.NaClPurityPct}%, I2 {test.IodinePpm} ppm -> {test.Status}");
        PersistAndRefresh();
        ShowToast($"Logged QC Lab {test.TestCode} ({test.Status})");
    }

    private void PrintCoa(QcLabTest? test)
    {
        if (test is null) return;
        var dlg = new PrintDialog();
        if (dlg.ShowDialog() != true) return;
        var doc = new FlowDocument
        {
            PageWidth = 520, PagePadding = new Thickness(24), FlowDirection = WindowFlowDirection,
            FontFamily = new FontFamily("Segoe UI"), FontSize = 11.5
        };
        doc.Blocks.Add(new Paragraph(new Bold(new Run($"{SettingsCompanyName}\nCERTIFICATE OF ANALYSIS (CoA)"))) { TextAlignment = TextAlignment.Center });
        doc.Blocks.Add(new Paragraph(new Run(
            $"Certificate #: {test.TestCode}\n" +
            $"MoMP License: {SettingsMompLicense}   |   TIN: {SettingsTaxIdTin}\n" +
            $"Batch Code: {test.BatchCode}   |   Salt Grade: {test.SaltGrade}\n" +
            $"Tested At: {test.TestedAt}   |   Chemist: {test.TestedBy}\n" +
            $"--------------------------------------------------------------\n" +
            $"NaCl Purity:          {test.NaClPurityPct:F2} %   (Food-Grade Spec >= 97.0%)\n" +
            $"Moisture Content:     {test.MoisturePct:F2} %   (Spec <= 3.0%)\n" +
            $"Iodine (KIO3):        {test.IodinePpm:F1} ppm (WHO/MoPH Spec 30-60 ppm)\n" +
            $"Insoluble Matter:     {test.InsolublePct:F2} %\n" +
            $"--------------------------------------------------------------\n" +
            $"COMPLIANCE VERDICT:   {test.Status}")));
        dlg.PrintDocument(((IDocumentPaginatorSource)doc).DocumentPaginator, test.TestCode);
        ShowToast($"Printed Certificate of Analysis {test.TestCode}");
    }

    private void CreateExportShipment()
    {
        if (ExpTonnageMt <= 0 || string.IsNullOrWhiteSpace(ExpTruckPlate)) return;
        var ship = new ExportShipment
        {
            ShipmentCode = NextDocumentCode($"EXP-{DateTime.UtcNow.Year}", ExportShipments.Select(s => s.ShipmentCode)),
            CustomsDeclNo = ExpCustomsDecl.Trim(),
            BorderPost = ExpBorderPost,
            BuyerName = ExpBuyer.Trim(),
            TruckPlate = ExpTruckPlate.Trim(),
            TonnageMt = ExpTonnageMt,
            FreightCostAfn = ExpFreightAfn,
            Status = "AT_MINE",
            UpdatedAt = DateTime.Now.ToString("yyyy-MM-dd HH:mm")
        };
        ExportShipments.Insert(0, ship);
        _snapshot.ExportShipments.Insert(0, ship);
        AddAudit("export_shipments", ship.ShipmentCode, "INSERT", $"Created export {ship.TonnageMt} MT via {ship.BorderPost} ({ship.CustomsDeclNo})");
        PersistAndRefresh();
        ShowToast($"Created export shipment {ship.ShipmentCode}");
    }

    private void AdvanceShipmentStatus(ExportShipment? ship)
    {
        if (ship is null || ship.Status == "DELIVERED") return;
        ship.Status = ship.Status switch
        {
            "AT_MINE" => "IN_TRANSIT",
            "IN_TRANSIT" => "BORDER_CLEARED",
            "BORDER_CLEARED" => "DELIVERED",
            _ => "DELIVERED"
        };
        ship.UpdatedAt = DateTime.Now.ToString("yyyy-MM-dd HH:mm");
        if (ship.Status == "BORDER_CLEARED" && ship.FreightCostAfn > 0)
        {
            PostDoubleEntry("5200", "1020", ship.FreightCostAfn, $"Export customs & freight cleared — {ship.ShipmentCode} ({ship.CustomsDeclNo})");
        }
        AddAudit("export_shipments", ship.ShipmentCode, "STATUS_UPDATE", $"Advanced {ship.ShipmentCode} to {ship.Status}");
        System.Windows.Data.CollectionViewSource.GetDefaultView(ExportShipments)?.Refresh();
        PersistAndRefresh();
        ShowToast($"{ship.ShipmentCode} -> {ship.Status}");
    }

    private void AddConsumable()
    {
        if (string.IsNullOrWhiteSpace(NewStoreItemName)) return;
        var item = new ConsumableItem
        {
            SkuCode = NextDocumentCode("STR-NEW", ConsumableItems.Select(c => c.SkuCode), "D3"),
            ItemName = NewStoreItemName.Trim(),
            Category = NewStoreCategory,
            Unit = string.IsNullOrWhiteSpace(NewStoreUnit) ? "Units" : NewStoreUnit.Trim(),
            StockQty = Math.Max(0, NewStoreQty),
            ReorderLevel = Math.Max(0, NewStoreReorder),
            UnitCostAfn = Math.Max(0, NewStoreUnitCost)
        };
        ConsumableItems.Insert(0, item);
        _snapshot.ConsumableItems.Insert(0, item);
        NewStoreItemName = "";
        OnPropertyChanged(nameof(NewStoreItemName));
        AddAudit("consumables_store", item.SkuCode, "INSERT", $"Added store SKU {item.ItemName} ({item.StockQty} {item.Unit})");
        PersistAndRefresh();
        ShowToast($"Added store item {item.ItemName}");
    }

    private void AdjustConsumable(ConsumableItem? item, bool isRestock)
    {
        if (item is null) return;
        double delta = item.Unit.Equals("Liters", StringComparison.OrdinalIgnoreCase) ? 500
                     : item.Unit.Equals("Bags", StringComparison.OrdinalIgnoreCase) ? 1000
                     : 10;
        if (isRestock)
        {
            item.StockQty = Math.Round(item.StockQty + delta, 1);
            var cost = Math.Round(delta * item.UnitCostAfn, 0);
            if (cost > 0)
            {
                var expCode = item.Category is "PACKAGING_BAGS" or "POTASSIUM_IODATE" ? "5100" : "5000";
                PostDoubleEntry(expCode, "1000", cost, $"Store restock +{delta} {item.Unit} {item.ItemName}");
            }
            AddAudit("consumables_store", item.SkuCode, "RESTOCK", $"+{delta} {item.Unit} ({item.ItemName})");
            ShowToast($"Restocked +{delta} {item.Unit} {item.ItemName}");
        }
        else
        {
            item.StockQty = Math.Max(0, Math.Round(item.StockQty - delta, 1));
            AddAudit("consumables_store", item.SkuCode, "ISSUE", $"-{delta} {item.Unit} issued to mine/plant ({item.ItemName})");
            ShowToast($"Issued -{delta} {item.Unit} {item.ItemName}");
        }
        System.Windows.Data.CollectionViewSource.GetDefaultView(ConsumableItems)?.Refresh();
        PersistAndRefresh();
    }

    private void PrintExecutiveReport()
    {
        if (!CanViewFinancials) { ShowToast("Owner or Finance Officer role required."); return; }
        var dlg = new PrintDialog();
        if (dlg.ShowDialog() != true) return;
        var sb = new System.Text.StringBuilder();
        sb.AppendLine($"Company: {SettingsCompanyName}  |  MoMP: {SettingsMompLicense}");
        sb.AppendLine($"Date: {DateTime.Now:yyyy-MM-dd HH:mm}  |  FX: 1 USD = {UsdToAfn:F2} AFN");
        sb.AppendLine("==============================================================");
        sb.AppendLine($"Extracted Today:    {KpiExtractedText}");
        sb.AppendLine($"Dispatched (Kanta): {KpiDispatchedText}");
        sb.AppendLine($"Exports Tracked:    {TotalExportTonnageText}");
        sb.AppendLine($"Total AR Due:       {TotalArOutstandingText}");
        sb.AppendLine($"Total Unpaid AP:    {TotalApUnpaidText}");
        sb.AppendLine($"GL Revenue (P&L):   {GlRevenueText}");
        sb.AppendLine($"GL Net Profit:      {GlNetProfitText}");
        sb.AppendLine("==============================================================");
        sb.AppendLine("PROFITABILITY BY SALT GRADE:");
        foreach (var g in GradeProfitability)
            sb.AppendLine($"  {g.SaltGrade,-24} {g.DispatchedMt,6:F1} MT | Rev {g.RevenueAfn,10:N0} | Profit {g.EstProfitAfn,10:N0} ({g.MarginPct:F1}%)");
        var doc = new FlowDocument
        {
            PageWidth = 560, PagePadding = new Thickness(24), FlowDirection = WindowFlowDirection,
            FontFamily = new FontFamily("Consolas, Segoe UI"), FontSize = 10.5
        };
        doc.Blocks.Add(new Paragraph(new Bold(new Run("HERAT SALT MINE — EXECUTIVE MANAGEMENT & AGING REPORT"))) { TextAlignment = TextAlignment.Center });
        doc.Blocks.Add(new Paragraph(new Run(sb.ToString())));
        dlg.PrintDocument(((IDocumentPaginatorSource)doc).DocumentPaginator, $"ExecutiveReport-{DateTime.Now:yyyy-MM-dd}");
        ShowToast("Printed Executive Management Report");
    }

    private void RecordMineExpense()
    {
        if (!CanViewFinancials || NewExpAmountAfn <= 0) { ShowToast("Owner/Finance role & valid amount required."); return; }
        var exp = new MineExpense
        {
            ExpenseCode = NextDocumentCode("EXP-OP", MineExpenses.Select(e => e.ExpenseCode)),
            Date = DateTime.Now.ToString("yyyy-MM-dd HH:mm"),
            Category = NewExpCategory,
            Description = string.IsNullOrWhiteSpace(NewExpDescription) ? NewExpCategory : NewExpDescription.Trim(),
            Payee = string.IsNullOrWhiteSpace(NewExpPayee) ? "Site Vendor" : NewExpPayee.Trim(),
            AmountAfn = Math.Round(NewExpAmountAfn, 0),
            PaymentAccountCode = NewExpPayAccount,
            ReceiptRef = string.IsNullOrWhiteSpace(NewExpReceiptRef) ? "-" : NewExpReceiptRef.Trim(),
            RecordedBy = ActiveRole.ToString()
        };
        MineExpenses.Insert(0, exp);
        _snapshot.MineExpenses.Insert(0, exp);

        string debitGl = exp.Category switch
        {
            "ROAD_TOLL_CUSTOMS" => "5200",
            "OFFICE_UTILITIES" or "OTHER_OPEX" => "5100",
            _ => "5000"
        };
        PostDoubleEntry(debitGl, exp.PaymentAccountCode, exp.AmountAfn, $"Mine Expense {exp.ExpenseCode} ({exp.Category}): {exp.Description}");

        var fin = new FinancialEntry
        {
            EntryType = "MINE_EXPENSE",
            Counterparty = exp.Payee,
            Currency = "AFN",
            Amount = exp.AmountAfn,
            LockedUsdToAfn = UsdToAfn,
            Method = exp.PaymentAccountCode == "1000" ? "CASH" : exp.PaymentAccountCode == "1010" ? "BANK_TRANSFER" : "HAWALA",
            Reference = $"{exp.ExpenseCode} / {exp.ReceiptRef}"
        };
        FinancialLedger.Insert(0, fin);
        _snapshot.FinancialLedger.Insert(0, fin);
        AddAudit("mine_expenses", exp.ExpenseCode, "INSERT", $"Recorded {exp.AmountAfn:N0} AFN ({exp.Category}) to {exp.Payee}");
        PersistAndRefresh();
        ShowToast($"Recorded expense {exp.ExpenseCode} ({FormatMoney(exp.AmountAfn)})");
    }

    private void AddLaborer()
    {
        if (string.IsNullOrWhiteSpace(NewLaborName) || NewLaborDailyWage <= 0) { ShowToast("Enter worker name & daily wage."); return; }
        var emp = new EmployeePayroll
        {
            EmployeeCode = NextDocumentCode("EMP-GHR", PayrollRecords.Select(p => p.EmployeeCode), "D3"),
            FullName = NewLaborName.Trim(),
            TazkiraNo = string.IsNullOrWhiteSpace(NewLaborTazkira) ? "-" : NewLaborTazkira.Trim(),
            RoleTitle = string.IsNullOrWhiteSpace(NewLaborRole) ? "Pit Laborer" : NewLaborRole.Trim(),
            SiteZone = NewLaborZone,
            DaysWorked = Math.Max(1, NewLaborDays),
            DailyWageAfn = NewLaborDailyWage,
            TonBonusAfn = Math.Max(0, NewLaborBonus),
            AdvancesDeductionAfn = 0,
            SalaryStatus = "UNPAID",
            LastPaidDate = "-"
        };
        PayrollRecords.Insert(0, emp);
        _snapshot.PayrollRecords.Insert(0, emp);
        NewLaborName = "";
        OnPropertyChanged(nameof(NewLaborName));
        AddAudit("payroll_labors", emp.EmployeeCode, "INSERT", $"Registered laborer {emp.FullName} ({emp.RoleTitle}, {emp.DailyWageAfn:N0} AFN/day)");
        PersistAndRefresh();
        ShowToast($"Added laborer {emp.FullName} ({emp.EmployeeCode})");
    }

    private void GiveLaborAdvance(EmployeePayroll? emp)
    {
        if (emp is null || !CanViewFinancials) { ShowToast("Owner/Finance role required for salary advances."); return; }
        const double advAfn = 2000;
        emp.AdvancesDeductionAfn += advAfn;
        PostDoubleEntry("5000", "1000", advAfn, $"Labor salary advance (2,000 AFN) to {emp.FullName} ({emp.EmployeeCode})");
        AddAudit("payroll_advances", emp.EmployeeCode, "ADVANCE", $"Issued 2,000 AFN salary advance to {emp.FullName}");
        System.Windows.Data.CollectionViewSource.GetDefaultView(PayrollRecords)?.Refresh();
        PersistAndRefresh();
        ShowToast($"Issued 2,000 AFN advance to {emp.FullName}");
    }

    private void PayWorkerSalary(EmployeePayroll? emp)
    {
        if (emp is null || !CanViewFinancials || emp.SalaryStatus == "PAID") return;
        double net = emp.NetPayableAfn;
        emp.SalaryStatus = "PAID";
        emp.LastPaidDate = DateTime.Now.ToString("yyyy-MM-dd");
        if (net > 0)
        {
            PostDoubleEntry("5000", "1000", net, $"Monthly salary paid to {emp.FullName} ({emp.EmployeeCode}, {emp.DaysWorked} days)");
            var fin = new FinancialEntry
            {
                EntryType = "PAYROLL_SALARY",
                Counterparty = emp.FullName,
                Currency = "AFN",
                Amount = net,
                LockedUsdToAfn = UsdToAfn,
                Method = "CASH",
                Reference = $"SAL-{emp.EmployeeCode}-{DateTime.Now:MMdd}"
            };
            FinancialLedger.Insert(0, fin);
            _snapshot.FinancialLedger.Insert(0, fin);
        }
        AddAudit("payroll_salaries", emp.EmployeeCode, "SALARY_PAID", $"Paid {net:N0} AFN salary to {emp.FullName}");
        System.Windows.Data.CollectionViewSource.GetDefaultView(PayrollRecords)?.Refresh();
        PersistAndRefresh();
        ShowToast($"Paid salary {FormatMoney(net)} to {emp.FullName}");
    }

    private void PayAllSalaries()
    {
        if (!CanViewFinancials) { ShowToast("Owner or Finance Officer role required."); return; }
        var unpaid = PayrollRecords.Where(p => p.SalaryStatus != "PAID").ToList();
        if (unpaid.Count == 0) { ShowToast("All worker salaries are already paid."); return; }
        double totalPaid = 0;
        foreach (var emp in unpaid)
        {
            double net = emp.NetPayableAfn;
            emp.SalaryStatus = "PAID";
            emp.LastPaidDate = DateTime.Now.ToString("yyyy-MM-dd");
            totalPaid += net;
        }
        if (totalPaid > 0)
        {
            PostDoubleEntry("5000", "1000", totalPaid, $"Bulk monthly payroll run ({unpaid.Count} mine workers)");
            var fin = new FinancialEntry
            {
                EntryType = "PAYROLL_SALARY",
                Counterparty = $"Mine Workforce ({unpaid.Count} workers)",
                Currency = "AFN",
                Amount = totalPaid,
                LockedUsdToAfn = UsdToAfn,
                Method = "CASH",
                Reference = $"PAYROLL-{DateTime.Now:yyyy-MM}"
            };
            FinancialLedger.Insert(0, fin);
            _snapshot.FinancialLedger.Insert(0, fin);
        }
        AddAudit("payroll_salaries", $"PAYROLL-{DateTime.Now:yyyy-MM}", "BULK_PAY", $"Paid {unpaid.Count} workers totaling {totalPaid:N0} AFN");
        System.Windows.Data.CollectionViewSource.GetDefaultView(PayrollRecords)?.Refresh();
        PersistAndRefresh();
        ShowToast($"Paid {unpaid.Count} salaries ({FormatMoney(totalPaid)})");
    }

    private void AddGovObligation()
    {
        if (!CanViewFinancials || string.IsNullOrWhiteSpace(NewGovTitle) || NewGovBudgetAfn <= 0)
        {
            ShowToast("Owner/Finance role, title & budget required.");
            return;
        }
        var gov = new GovernmentObligation
        {
            ObligationCode = NextDocumentCode("GOV", GovernmentObligations.Select(g => g.ObligationCode), "D3"),
            Title = NewGovTitle.Trim(),
            ObligationType = NewGovType,
            Category = NewGovCategory,
            MinistryOrAgency = string.IsNullOrWhiteSpace(NewGovMinistry) ? "MoMP" : NewGovMinistry.Trim(),
            BudgetOrDueAfn = Math.Round(NewGovBudgetAfn, 0),
            PaidOrSpentAfn = 0,
            DueDate = NewGovDueDate,
            Status = "PENDING",
            ReferenceDoc = $"MOMP-CL-{DateTime.Now:yyyyMMdd}"
        };
        GovernmentObligations.Insert(0, gov);
        _snapshot.GovernmentObligations.Insert(0, gov);
        NewGovTitle = "";
        OnPropertyChanged(nameof(NewGovTitle));
        AddAudit("government_obligations", gov.ObligationCode, "INSERT", $"Added {gov.ObligationType}: {gov.Title} ({gov.BudgetOrDueAfn:N0} AFN)");
        PersistAndRefresh();
        ShowToast($"Added government obligation {gov.ObligationCode}");
    }

    private void AddEmptyGovObligation()
    {
        if (!CanViewFinancials) { ShowToast("Owner or Finance Officer role required."); return; }
        var gov = new GovernmentObligation
        {
            ObligationCode = NextDocumentCode("GOV", GovernmentObligations.Select(g => g.ObligationCode), "D3"),
            Title = "New Government Obligation / Build Project",
            ObligationType = "CASH_PAYMENT",
            Category = "OTHER_GOV",
            MinistryOrAgency = "MoMP / Provincial Gov",
            BudgetOrDueAfn = 250000,
            PaidOrSpentAfn = 0,
            DueDate = DateTime.Now.AddMonths(3).ToString("yyyy-MM-dd"),
            Status = "PENDING",
            ReferenceDoc = $"MOMP-CL-{DateTime.Now:yyyyMMdd}"
        };
        GovernmentObligations.Add(gov);
        _snapshot.GovernmentObligations.Add(gov);
        PersistAndRefresh();
        ShowToast($"Added editable row {gov.ObligationCode} — edit inline & Save");
    }

    private void RemoveGovObligation(GovernmentObligation? gov)
    {
        if (gov is null || !CanViewFinancials) { ShowToast("Owner or Finance Officer role required."); return; }
        GovernmentObligations.Remove(gov);
        _snapshot.GovernmentObligations.Remove(gov);
        AddAudit("government_obligations", gov.ObligationCode, "DELETE", $"Removed government obligation {gov.Title}");
        PersistAndRefresh();
        ShowToast($"Removed {gov.ObligationCode}");
    }

    private void SaveGovObligationsConfig()
    {
        if (!CanViewFinancials) { ShowToast("Owner or Finance Officer role required."); return; }
        _snapshot.GovernmentObligations = GovernmentObligations.ToList();
        System.Windows.Data.CollectionViewSource.GetDefaultView(GovernmentObligations)?.Refresh();
        AddAudit("settings_gov_obligations", "CONTRACT_COMMITMENTS", "UPDATE", $"Saved {GovernmentObligations.Count} contract government obligations from Settings");
        PersistAndRefresh();
        ShowToast($"Saved {GovernmentObligations.Count} government obligations to SQLite");
    }

    private void PayGovObligation(GovernmentObligation? gov)
    {
        if (gov is null || !CanViewFinancials || gov.RemainingAfn <= 0) return;
        double amount = Math.Min(gov.RemainingAfn, GovInstallmentAfn > 0 ? GovInstallmentAfn : gov.RemainingAfn);
        gov.PaidOrSpentAfn = Math.Round(gov.PaidOrSpentAfn + amount, 0);
        gov.Status = gov.RemainingAfn <= 0 ? "COMPLETED" : "IN_PROGRESS";

        PostDoubleEntry("5200", "1010", amount, $"Gov Obligation {gov.ObligationCode} ({gov.Category}): {gov.Title}");
        var fin = new FinancialEntry
        {
            EntryType = "GOV_OBLIGATION",
            Counterparty = $"{gov.MinistryOrAgency} — {gov.Title}",
            Currency = "AFN",
            Amount = amount,
            LockedUsdToAfn = UsdToAfn,
            Method = "BANK_TRANSFER",
            Reference = gov.ObligationCode
        };
        FinancialLedger.Insert(0, fin);
        _snapshot.FinancialLedger.Insert(0, fin);
        AddAudit("government_obligations", gov.ObligationCode, "PAYMENT", $"Paid/Spent {amount:N0} AFN on {gov.Title} ({gov.ProgressPct:F0}%)");
        System.Windows.Data.CollectionViewSource.GetDefaultView(GovernmentObligations)?.Refresh();
        PersistAndRefresh();
        ShowToast($"Recorded {FormatMoney(amount)} on {gov.ObligationCode} ({gov.ProgressPct:F0}%)");
    }

    private void CompleteGovObligation(GovernmentObligation? gov)
    {
        if (gov is null || !CanViewFinancials || gov.Status == "COMPLETED") return;
        double rem = gov.RemainingAfn;
        gov.PaidOrSpentAfn = gov.BudgetOrDueAfn;
        gov.Status = "COMPLETED";
        if (rem > 0)
        {
            PostDoubleEntry("5200", "1010", rem, $"Final fulfillment {gov.ObligationCode}: {gov.Title}");
        }
        AddAudit("government_obligations", gov.ObligationCode, "COMPLETED", $"Marked {gov.Title} 100% fulfilled");
        System.Windows.Data.CollectionViewSource.GetDefaultView(GovernmentObligations)?.Refresh();
        PersistAndRefresh();
        ShowToast($"{gov.ObligationCode} marked 100% COMPLETED");
    }

    private void PrintGovObligations()
    {
        if (!CanViewFinancials) { ShowToast("Owner or Finance Officer role required."); return; }
        var dlg = new PrintDialog();
        if (dlg.ShowDialog() != true) return;
        var sb = new System.Text.StringBuilder();
        sb.AppendLine($"Company: {SettingsCompanyName}  |  MoMP License: {SettingsMompLicense}");
        sb.AppendLine($"Date: {DateTime.Now:yyyy-MM-dd HH:mm}  |  Total Committed: {GovTotalCommittedText}");
        sb.AppendLine($"Total Paid/Spent: {GovTotalPaidText}  |  Remaining: {GovTotalRemainingText}");
        sb.AppendLine("======================================================================");
        foreach (var g in GovernmentObligations)
        {
            sb.AppendLine($"{g.ObligationCode} [{g.ObligationType}] {g.Title}");
            sb.AppendLine($"   Agency: {g.MinistryOrAgency} | Due: {g.DueDate} | Status: {g.Status} ({g.ProgressPct:F0}%)");
            sb.AppendLine($"   Budget: {g.BudgetOrDueAfn:N0} AFN | Paid/Spent: {g.PaidOrSpentAfn:N0} AFN | Remaining: {g.RemainingAfn:N0} AFN");
            sb.AppendLine();
        }
        var doc = new FlowDocument
        {
            PageWidth = 580, PagePadding = new Thickness(24), FlowDirection = WindowFlowDirection,
            FontFamily = new FontFamily("Consolas, Segoe UI"), FontSize = 10.5
        };
        doc.Blocks.Add(new Paragraph(new Bold(new Run("HERAT SALT MINE — GOVERNMENT OBLIGATIONS & CSR COMPLIANCE STATEMENT"))) { TextAlignment = TextAlignment.Center });
        doc.Blocks.Add(new Paragraph(new Run(sb.ToString())));
        dlg.PrintDocument(((IDocumentPaginatorSource)doc).DocumentPaginator, $"GovObligations-{DateTime.Now:yyyy-MM-dd}");
        ShowToast("Printed Government Obligations & CSR Statement");
    }

    private void RefreshKpis()
    {
        OnPropertyChanged(nameof(KpiExtractedText));
        OnPropertyChanged(nameof(KpiProcessedText));
        OnPropertyChanged(nameof(KpiDispatchedText));
        OnPropertyChanged(nameof(KpiRevenueText));
        OnPropertyChanged(nameof(KpiRoyaltyText));
        OnPropertyChanged(nameof(KpiFuelText));
        OnPropertyChanged(nameof(SaleTotalPreview));
        OnPropertyChanged(nameof(BalanceSheetAssets));
        OnPropertyChanged(nameof(BalanceSheetLiabilities));
        OnPropertyChanged(nameof(BalanceSheetEquity));
        OnPropertyChanged(nameof(GlTotalAssetsText));
        OnPropertyChanged(nameof(GlTotalLiabilitiesText));
        OnPropertyChanged(nameof(GlTotalEquityWithProfitText));
        OnPropertyChanged(nameof(GlTotalLiabEquityText));
        OnPropertyChanged(nameof(GlRevenueText));
        OnPropertyChanged(nameof(GlExpensesText));
        OnPropertyChanged(nameof(GlNetProfitText));
        OnPropertyChanged(nameof(BalanceSheetEquationText));
        OnPropertyChanged(nameof(TrialBalanceCheckText));
        OnPropertyChanged(nameof(LowStockAlertText));
        OnPropertyChanged(nameof(TotalArOutstandingText));
        OnPropertyChanged(nameof(TotalApUnpaidText));
        OnPropertyChanged(nameof(TotalExportTonnageText));
        OnPropertyChanged(nameof(GradeProfitability));
        OnPropertyChanged(nameof(TotalMineExpensesText));
        OnPropertyChanged(nameof(CashDeskExpensesText));
        OnPropertyChanged(nameof(RepairFuelExpensesText));
        OnPropertyChanged(nameof(TotalLaborsCountText));
        OnPropertyChanged(nameof(TotalPayrollDueText));
        OnPropertyChanged(nameof(TotalPayrollPaidText));
        OnPropertyChanged(nameof(TotalPayrollUnpaidText));
        OnPropertyChanged(nameof(GovTotalCommittedText));
        OnPropertyChanged(nameof(GovTotalPaidText));
        OnPropertyChanged(nameof(GovTotalRemainingText));
        OnPropertyChanged(nameof(GovCompletedCountText));
        OnPropertyChanged(nameof(PendingSyncCount));
        OnPropertyChanged(nameof(PendingSyncLabel));
        OnPropertyChanged(nameof(HasPendingSync));
    }

    public async void ShowToast(string msg)
    {
        ToastMessage = msg;
        await Task.Delay(2600);
        if (ToastMessage == msg) ToastMessage = "";
    }
}
