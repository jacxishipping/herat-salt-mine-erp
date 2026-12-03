import { LangCode } from "@/types/erp";
import type {
  AttendanceRecord,
  CustomerAccount,
  EmployeePayrollRecord,
  FinancialEntry,
  HseIncident,
  InvoiceRecord,
  MompRoyaltyAssessment,
  SyncState,
} from "@/types/erp";

export interface SettingsDict {
  title: string;
  restrictedDescription: string;
  loading: string;
  description: string;
  loadFailed: string;
  saveFailed: string;
  companyRates: string;
  companyName: string;
  mompLicense: string;
  taxId: string;
  scaleDevice: string;
  royaltyRate: string;
  targetMargin: string;
  usdToAfn: string;
  saveCompanyRates: string;
  companySaved: string;
  quarryZones: string;
  warehouses: string;
  buyers: string;
  operators: string;
  zoneSaved: string;
  warehouseSaved: string;
  buyerSaved: string;
  operatorSaved: string;
  noZones: string;
  noWarehouses: string;
  noBuyers: string;
  noOperators: string;
  newOperatorName: string;
  email: string;
  role: string;
  password: string;
  addOperator: string;
  phone: string;
  newPassword: string;
  active: string;
  save: string;
  englishName: string;
  dariName: string;
  pashtoName: string;
  region: string;
  regions: Record<string, string>;
  zoneType: string;
  zoneTypes: Record<string, string>;
  gps: string;
  reserves: string;
  dailyTarget: string;
  saveZone: string;
  location: string;
  warehouseLocations: Record<string, string>;
  capacity: string;
  saveWarehouse: string;
  buyer: string;
  type: string;
  currency: string;
  currencies: Record<string, string>;
  creditLimit: string;
  outstanding: string;
  saveBuyer: string;
  languageSection: string;
  applicationLanguage: string;
  languages: Record<"en" | "fa" | "ps", string>;
  languageStorageHint: string;
  translationsTitle: string;
  translationsDescription: string;
  import: string;
  export: string;
  resetLanguage: string;
  saveTranslations: string;
  searchTranslations: string;
  searchPlaceholder: string;
  noTranslationMatches: string;
  translationSaveFailed: string;
  translationImportFailed: string;
  translationsSaved: string;
  invalidCatalog: string;
  invalidLanguageCatalog: string;
  invalidTranslationKey: string;
  unknownTranslationKey: string;
  unknownCatalogKey: string;
  invalidTranslationValue: string;
  translationValueTooLong: string;
}

const SETTINGS_EN: SettingsDict = {
  title: "Settings",
  restrictedDescription: "Only the mine owner can change the company profile, rates, sites, buyers, and operator accounts.",
  loading: "Loading settings…",
  description: "Company profile, rates, quarry zones, warehouses, buyers, and operator accounts.",
  loadFailed: "Settings could not be loaded.",
  saveFailed: "Settings could not be saved.",
  companyRates: "Company and rates",
  companyName: "Company name",
  mompLicense: "MoMP license",
  taxId: "Tax ID",
  scaleDevice: "Scale device",
  royaltyRate: "Royalty AFN / MT",
  targetMargin: "Target margin %",
  usdToAfn: "USD to AFN",
  saveCompanyRates: "Save company and rates",
  companySaved: "Company settings saved.",
  quarryZones: "Quarry zones",
  warehouses: "Warehouses",
  buyers: "Buyers",
  operators: "Operators",
  zoneSaved: "{code} saved.",
  warehouseSaved: "{code} saved.",
  buyerSaved: "{name} saved.",
  operatorSaved: "Operator saved.",
  noZones: "No quarry zones configured.",
  noWarehouses: "No warehouses configured.",
  noBuyers: "No buyers configured.",
  noOperators: "No operator accounts configured.",
  newOperatorName: "New operator name",
  email: "Email",
  role: "Role",
  password: "Password",
  addOperator: "Add operator",
  phone: "Phone",
  newPassword: "New password",
  active: "Active",
  save: "Save",
  englishName: "English name",
  dariName: "Dari name",
  pashtoName: "Pashto name",
  region: "Region",
  regions: { Ghoryan: "Ghoryan", Kuhsan: "Kuhsan" },
  zoneType: "Type",
  zoneTypes: { PIT: "Pit", TUNNEL: "Tunnel", BRINE_PAN: "Brine pan" },
  gps: "GPS",
  reserves: "Reserves MT",
  dailyTarget: "Daily target MT",
  saveZone: "Save zone",
  location: "Location",
  warehouseLocations: {
    ON_SITE_STOCKPILE: "On-site stockpile",
    HERAT_CITY_DEPOT: "Herat city depot",
    BORDER_STAGING: "Border staging",
  },
  capacity: "Capacity MT",
  saveWarehouse: "Save warehouse",
  buyer: "Buyer",
  type: "Type",
  currency: "Currency",
  currencies: { AFN: "AFN", USD: "USD" },
  creditLimit: "Credit limit",
  outstanding: "Outstanding",
  saveBuyer: "Save buyer",
  languageSection: "Language and translation",
  applicationLanguage: "Application language",
  languages: { en: "English", fa: "Dari (دری)", ps: "Pashto (پښتو)" },
  languageStorageHint: "The selected language is saved in this browser when storage is available.",
  translationsTitle: "Translations",
  translationsDescription: "Edit application text without changing source code.",
  import: "Import",
  export: "Export",
  resetLanguage: "Reset {language}",
  saveTranslations: "Save translations",
  searchTranslations: "Search translations",
  searchPlaceholder: "Search keys or text...",
  noTranslationMatches: "No translation entries match this search.",
  translationSaveFailed: "Translations could not be saved.",
  translationImportFailed: "Translation import failed.",
  translationsSaved: "Translations saved.",
  invalidCatalog: "Translation catalog must be an object.",
  invalidLanguageCatalog: "{language} translations must be an object.",
  invalidTranslationKey: "Invalid translation key: {key}",
  unknownTranslationKey: "Unknown {language} translation key: {key}",
  unknownCatalogKey: "Unknown translation key: {key}",
  invalidTranslationValue: "Translation value for {key} must be a string.",
  translationValueTooLong: "Translation value for {key} is too long.",
};

export interface Phase2Dict {
  exportCsv: string;
  processing: {
    title: string;
    subtitle: string;
    newBatchBtn: string;
    batchCode: string;
    intakeMt: string;
    outputMt: string;
    shrinkageMt: string;
    iodinePpm: string;
    moistureAfter: string;
    warehouse: string;
    submitBatch: string;
    stockTitle: string;
    onHandMt: string;
    iodineCompliant: string;
    iodineWarning: string;
    batchTableTitle: string;
    transferSectionTitle: string;
    transferType: string;
    warehouseTransfer: string;
    shrinkageAdjustment: string;
    transferFromWarehouse: string;
    transferToWarehouse: string;
    transferFromOption: string;
    transferToOption: string;
    shrinkageReason: string;
    quantityMt: string;
    recordTransfer: string;
    dispatchedSalt: string;
    unknownBuyer: string;
    buyer: string;
    grade: string;
    loads: string;
    netMt: string;
    value: string;
    shrinkageSummary: string;
  };
  finance: {
    title: string;
    subtitle: string;
    newPaymentBtn: string;
    customersTitle: string;
    creditLimit: string;
    outstanding: string;
    ledgerTitle: string;
    entryType: string;
    counterparty: string;
    amount: string;
    method: string;
    reference: string;
    sarafName: string;
    hawalaCode: string;
    recordPayment: string;
    mompTitle: string;
    period: string;
    extractedMt: string;
    exportedMt: string;
    royaltyDue: string;
    borderRef: string;
    markFiled: string;
    markPaid: string;
    restricted: string;
    currency: string;
    bankReference: string;
    hawalaCodePlaceholder: string;
    bankReferencePlaceholder: string;
    cashDeskFallback: string;
    contractsTitle: string;
    invoicesTitle: string;
    settleBalance: string;
    invoicePaidAmount: string;
    customerTypes: Record<CustomerAccount["customerType"], string>;
    entryTypes: Record<FinancialEntry["entryType"], string>;
    statuses: Record<MompRoyaltyAssessment["status"] | InvoiceRecord["status"], string>;
  };
  reports: {
    title: string;
    restrictedDescription: string;
    subtitle: string;
    dispatchedSalt: string;
    dispatchValue: string;
    buyerBalances: string;
    financialReports: string;
    dispatchedByBuyer: string;
    financialReportsByCategory: string;
    reportLines: string;
    buyer: string;
    loads: string;
    netMt: string;
    value: string;
    report: string;
    lines: string;
    amount: string;
    date: string;
    payee: string;
    description: string;
    unknownBuyer: string;
    expenseCategories: Record<string, string>;
  };
  parity: {
    common: {
      saving: string;
      noneYet: string;
      noRecordsYet: string;
      roleCannotChange: string;
    };
    sales: {
      title: string;
      subtitle: string;
      kantaTicket: string;
      selectKantaTicket: string;
      buyer: string;
      grade: string;
      tons: string;
      priceAfnPerMt: string;
      payment: string;
      hawalaReference: string;
      lineTotal: string;
      balanceDue: string;
      recordSale: string;
      invoice: string;
      total: string;
      status: string;
    };
    customers: {
      title: string;
      subtitle: string;
      buyerName: string;
      contactPerson: string;
      phone: string;
      heratAddress: string;
      type: string;
      addBuyer: string;
      openContract: string;
      contract: string;
      contracted: string;
      delivered: string;
      price: string;
      validUntil: string;
    };
    paymentTypes: {
      CREDIT: string;
    };
    qc: {
      title: string;
      subtitle: string;
      batch: string;
      grade: string;
      nacl: string;
      moisture: string;
      iodine: string;
      insoluble: string;
      logTest: string;
      test: string;
      result: string;
    };
    stores: {
      title: string;
      subtitle: string;
      item: string;
      category: string;
      unit: string;
      onHand: string;
      reorderAt: string;
      unitCostAfn: string;
      addItem: string;
      sku: string;
      reorder: string;
      restock: string;
      issue: string;
    };
    accounting: {
      title: string;
      subtitle: string;
      debit: string;
      credit: string;
      amountAfn: string;
      memo: string;
      postJournal: string;
      assets: string;
      liabilities: string;
      equity: string;
      revenue: string;
      expenses: string;
      account: string;
      name: string;
      type: string;
      debitColumn: string;
      creditColumn: string;
      journal: string;
      amount: string;
      memoColumn: string;
    };
    expenses: {
      title: string;
      subtitle: string;
      category: string;
      description: string;
      payee: string;
      amountAfn: string;
      paidFrom: string;
      receipt: string;
      recordExpense: string;
      code: string;
      amount: string;
      account: string;
    };
    suppliers: {
      title: string;
      subtitle: string;
      supplier: string;
      category: string;
      amountAfn: string;
      dueDate: string;
      addBill: string;
      unpaidBill: string;
      hawalaReference: string;
      payByHawala: string;
      bill: string;
      amount: string;
      status: string;
    };
    obligations: {
      title: string;
      subtitle: string;
      titleField: string;
      type: string;
      category: string;
      ministry: string;
      budgetAfn: string;
      dueDate: string;
      addObligation: string;
      code: string;
      budget: string;
      spent: string;
      amountPlaceholder: string;
      recordSpend: string;
    };
    exports: {
      title: string;
      subtitle: string;
      buyer: string;
      customsDeclaration: string;
      truckPlate: string;
      border: string;
      tons: string;
      freightAfn: string;
      createShipment: string;
      shipment: string;
      advance: string;
    };
    statuses: Record<string, string>;
    consumableCategories: Record<string, string>;
    storeUnits: Record<string, string>;
    borderPosts: Record<string, string>;
    accountTypes: Record<string, string>;
    obligationTypes: Record<string, string>;
    obligationCategories: Record<string, string>;
  };
  hrHse: {
    title: string;
    subtitle: string;
    payrollTitle: string;
    employee: string;
    roleTitle: string;
    daysWorked: string;
    baseWage: string;
    tonBonus: string;
    overtime: string;
    deductions: string;
    netPayable: string;
    hseTitle: string;
    logIncidentBtn: string;
    zone: string;
    incidentType: string;
    severity: string;
    description: string;
    ppeCompliant: string;
    submitIncident: string;
    incidentDescriptionPlaceholder: string;
    incidentTypes: Record<HseIncident["incidentType"], string>;
    severities: Record<HseIncident["severity"], string>;
    salaryStatuses: Record<NonNullable<EmployeePayrollRecord["salaryStatus"]>, string>;
    attendanceStatuses: Record<AttendanceRecord["status"], string>;
    attendanceMethods: Record<AttendanceRecord["method"], string>;
    syncStates: Record<SyncState, string>;
    ppeStatuses: { compliant: string; alert: string };
    attendanceTitle: string;
    logCheckIn: string;
    ppeTitle: string;
    issuePpeKit: string;
    emptyPayroll: string;
    emptyIncidents: string;
    emptyAttendance: string;
    emptyPpe: string;
    laborTitle: string;
    laborName: string;
    laborRole: string;
    laborDailyWage: string;
    laborDays: string;
    laborTonBonus: string;
    laborTazkira: string;
    laborRoleSuggestions: Record<string, string>;
    addLaborer: string;
    payrollAccessRequired: string;
    payAllUnpaid: string;
    laborPayments: string;
    worker: string;
    netAfn: string;
    status: string;
    advanceAmount: string;
    pay: string;
    emptyLaborRecords: string;
  };
  settings: SettingsDict;
}

export const PHASE2_TRANSLATIONS: Record<LangCode, Phase2Dict> = {
  en: {
    exportCsv: "Export CSV / Excel",
    settings: SETTINGS_EN,
    processing: {
      title: "Processing Plant, Iodization & Warehouse Stockpiles",
      subtitle:
        "Track crushing, washing, 30–50 ppm food-grade iodization, shrinkage, and multi-warehouse balances.",
      newBatchBtn: "Log Processing Batch",
      batchCode: "Batch Code",
      intakeMt: "Raw Intake (MT)",
      outputMt: "Refined Output (MT)",
      shrinkageMt: "Shrinkage / Loss",
      iodinePpm: "Iodine (ppm)",
      moistureAfter: "Moisture %",
      warehouse: "Target Warehouse",
      submitBatch: "Record Batch & Update Stock",
      stockTitle: "Real-Time Warehouse & Border Staging Inventory",
      onHandMt: "On-Hand (MT)",
      iodineCompliant: "Food-Grade OK",
      iodineWarning: "Industrial Only",
      batchTableTitle: "Processing plant batches",
      transferSectionTitle: "Inter-Warehouse Stock Transfers & Moisture Shrinkage",
      transferType: "Transfer type",
      warehouseTransfer: "Warehouse Transfer",
      shrinkageAdjustment: "Shrinkage / Moisture Loss",
      transferFromWarehouse: "Source warehouse",
      transferToWarehouse: "Destination warehouse",
      transferFromOption: "From: {warehouse}",
      transferToOption: "To: {warehouse}",
      shrinkageReason: "Shrinkage audit reason",
      quantityMt: "Quantity (MT)",
      recordTransfer: "Record",
      dispatchedSalt: "Dispatched salt",
      unknownBuyer: "Unknown buyer",
      buyer: "Buyer",
      grade: "Grade",
      loads: "Loads",
      netMt: "Net MT",
      value: "Value",
      shrinkageSummary: "Shrinkage @ {warehouse}",
    },
    finance: {
      title: "Sales, Multi-Currency Hawala Ledger & MoMP Royalties",
      subtitle:
        "Manage buyer credit, AFN/USD locked settlements (Cash, Bank, Hawala), and MoMP/Customs royalty filings.",
      newPaymentBtn: "Record Settlement",
      customersTitle: "Offtaker & Wholesale Accounts",
      creditLimit: "Credit Limit",
      outstanding: "Outstanding",
      ledgerTitle: "Financial & Hawala Ledger",
      entryType: "Entry Type",
      counterparty: "Counterparty",
      amount: "Amount",
      method: "Method",
      reference: "Saraf / Bank Ref",
      sarafName: "Hawala Saraf Name",
      hawalaCode: "Hawala Code",
      recordPayment: "Post to Ledger",
      mompTitle: "MoMP Royalty & Herat Customs Assessments",
      period: "Assessment Period",
      extractedMt: "Extracted (MT)",
      exportedMt: "Exported (MT)",
      royaltyDue: "Royalty Due",
      borderRef: "Customs Border Ref",
      markFiled: "Mark Filed",
      markPaid: "Mark Paid",
      restricted:
        "Access Restricted: Only Mine Owner and Finance Officer can manage financial ledgers and Hawala settlements.",
      currency: "Currency",
      bankReference: "Bank Reference #",
      hawalaCodePlaceholder: "HW-2026-XXXX",
      bankReferencePlaceholder: "AIB / Azizi Bank Ref",
      cashDeskFallback: "Cash desk",
      contractsTitle: "Long-Term Tonnage Contracts",
      invoicesTitle: "Weighbridge-Linked Invoices & Partial Payments",
      settleBalance: "Settle Balance",
      invoicePaidAmount: "Paid: {paid} / {total}",
      customerTypes: {
        WHOLESALER: "Wholesale buyer",
        FOOD_PROCESSOR: "Food processor",
        GOV_TENDER: "Government tender",
        EXPORT_BUYER: "Export buyer",
      },
      entryTypes: {
        RECEIVABLE_PAYMENT: "Buyer Payment (AR)",
        SUPPLIER_BILL: "Supplier Bill (AP)",
        ROYALTY_PAYMENT: "MoMP Royalty Payment",
        MINE_EXPENSE: "Mine Expense",
        PAYROLL_SALARY: "Payroll Salary",
      },
      statuses: {
        PENDING: "Pending",
        FILED: "Filed",
        PAID: "Paid",
        ISSUED: "Issued",
        PARTIAL: "Partially paid",
      },
    },
    reports: {
      title: "Stock & Reports",
      restrictedDescription: "Mine Owner and Finance Officer can open the scale-book stock and the financial reports.",
      subtitle: "Dispatched salt from the scale books, buyer balances, and the imported financial reports.",
      dispatchedSalt: "Dispatched salt",
      dispatchValue: "Dispatch value",
      buyerBalances: "Buyer balances",
      financialReports: "Financial reports",
      dispatchedByBuyer: "Dispatched salt by buyer",
      financialReportsByCategory: "Financial reports by category",
      reportLines: "Report lines",
      buyer: "Buyer",
      loads: "Loads",
      netMt: "Net MT",
      value: "Value",
      report: "Report",
      lines: "Lines",
      amount: "Amount",
      date: "Date",
      payee: "Payee",
      description: "Description",
      unknownBuyer: "Unknown buyer",
      expenseCategories: {
        EQUIPMENT_REPAIR: "Equipment repair",
        CONTRACTOR_PAYMENT: "Contractor payments",
        OFFICE_ADMIN: "Herat office",
        ROAD_TRANSPORT: "Transport fares",
        DIESEL_GENERATOR: "Diesel and generator",
        CREW_FOOD_CAMP: "Crew food and camp",
        MOBILE_AIRTIME: "Mobile cards",
        MEDICAL: "Medical",
        OVERTIME: "Overtime",
        BANK_CHARGE: "Bank charges",
        STAFF_WELFARE: "Staff welfare",
        ROAD_TOLL_CUSTOMS: "Road toll and customs",
        OFFICE_UTILITIES: "Office utilities",
        OTHER_OPEX: "Other operating expenses",
      },
    },
    parity: {
      common: {
        saving: "Saving…",
        noneYet: "None yet",
        noRecordsYet: "No records yet.",
        roleCannotChange: "Your role cannot change this page.",
      },
      sales: {
        title: "Sales and spot orders",
        subtitle: "Pick a buyer or a kanta ticket. The contract price fills in when one exists. Cash, bank, and hawala mark the invoice paid.",
        kantaTicket: "Kanta ticket",
        selectKantaTicket: "Select a ticket",
        buyer: "Buyer",
        grade: "Grade",
        tons: "Tons",
        priceAfnPerMt: "Price AFN / MT",
        payment: "Payment",
        hawalaReference: "Hawala reference",
        lineTotal: "Line total",
        balanceDue: "Balance due",
        recordSale: "Record sale",
        invoice: "Invoice",
        total: "Total",
        status: "Status",
      },
      customers: {
        title: "Customers and contracts",
        subtitle: "New buyers start with a zero balance. A contract tracks tons still to deliver.",
        buyerName: "Buyer name",
        contactPerson: "Contact person",
        phone: "Phone",
        heratAddress: "Herat address",
        type: "Type",
        addBuyer: "Add buyer",
        openContract: "Open contract",
        contract: "Contract",
        contracted: "Contracted",
        delivered: "Delivered",
        price: "Price",
        validUntil: "Valid until",
      },
      paymentTypes: {
        CREDIT: "Credit",
      },
      qc: {
        title: "QC lab and certificates",
        subtitle: "Iodized grades pass when NaCl is at least 97, moisture is at most 3, and iodine is 30 to 60 ppm. Other grades pass at 92 percent NaCl.",
        batch: "Batch",
        grade: "Grade",
        nacl: "NaCl %",
        moisture: "Moisture %",
        iodine: "Iodine ppm",
        insoluble: "Insoluble %",
        logTest: "Log test",
        test: "Test",
        result: "Result",
      },
      stores: {
        title: "Consumables and spare parts",
        subtitle: "Restock of bags or iodate posts to processing. Other restocks post to extraction cost. Issue only reduces the quantity.",
        item: "Item",
        category: "Category",
        unit: "Unit",
        onHand: "On hand",
        reorderAt: "Reorder at",
        unitCostAfn: "Unit cost AFN",
        addItem: "Add item",
        sku: "SKU",
        reorder: "Reorder",
        restock: "Restock",
        issue: "Issue",
      },
      exports: {
        title: "Export customs and logistics",
        subtitle: "A shipment moves from the mine, onto the road, through the border, then to delivery. Freight posts when the border clears.",
        buyer: "Buyer",
        customsDeclaration: "Customs declaration",
        truckPlate: "Truck plate",
        border: "Border",
        tons: "Tons",
        freightAfn: "Freight AFN",
        createShipment: "Create shipment",
        shipment: "Shipment",
        advance: "Advance",
      },
      statuses: {
        ACTIVE: "Active",
        PENDING: "Pending",
        FILED: "Filed",
        PAID: "Paid",
        ISSUED: "Issued",
        PARTIAL: "Partially paid",
        UNPAID: "Unpaid",
        PASS: "Pass",
        FAIL: "Fail",
        AT_MINE: "At mine",
        IN_TRANSIT: "In transit",
        BORDER_CLEARED: "Border cleared",
        DELIVERED: "Delivered",
        IN_PROGRESS: "In progress",
        COMPLETED: "Completed",
      },
      consumableCategories: {
        PACKAGING_BAGS: "Packaging bags",
        POTASSIUM_IODATE: "Potassium iodate",
        DIESEL: "Diesel",
        SPARE_PARTS: "Spare parts",
        OTHER: "Other",
      },
      storeUnits: {
        Units: "Units",
        Bags: "Bags",
        Liters: "Liters",
        Kg: "Kg",
      },
      borderPosts: {
        ISLAM_QALA: "Islam Qala",
        TORGHUNDI: "Torghundi",
      },
      accounting: {
        title: "Accounting and general ledger",
        subtitle: "Each journal needs two different accounts and an amount above zero. Balances come from posted lines.",
        debit: "Debit",
        credit: "Credit",
        amountAfn: "Amount AFN",
        memo: "Memo",
        postJournal: "Post journal",
        assets: "Assets",
        liabilities: "Liabilities",
        equity: "Equity",
        revenue: "Revenue",
        expenses: "Expenses",
        account: "Account",
        name: "Name",
        type: "Type",
        debitColumn: "Debit",
        creditColumn: "Credit",
        journal: "Journal",
        amount: "Amount",
        memoColumn: "Memo",
      },
      expenses: {
        title: "Mine expenses and petty cash",
        subtitle: "The category chooses the expense account. Cash, bank, and hawala choose how it was paid.",
        category: "Category",
        description: "Description",
        payee: "Payee",
        amountAfn: "Amount AFN",
        paidFrom: "Paid from",
        receipt: "Receipt",
        recordExpense: "Record expense",
        code: "Code",
        amount: "Amount",
        account: "Account",
      },
      suppliers: {
        title: "Suppliers and accounts payable",
        subtitle: "A new bill stays unpaid and credits accounts payable. Paying it uses hawala and clears that balance.",
        supplier: "Supplier",
        category: "Category",
        amountAfn: "Amount AFN",
        dueDate: "Due date",
        addBill: "Add bill",
        unpaidBill: "Unpaid bill",
        hawalaReference: "Hawala reference",
        payByHawala: "Pay by hawala",
        bill: "Bill",
        amount: "Amount",
        status: "Status",
      },
      obligations: {
        title: "Government obligations and CSR builds",
        subtitle: "Cash payments and build projects keep a budget and the amount already spent.",
        titleField: "Title",
        type: "Type",
        category: "Category",
        ministry: "Ministry",
        budgetAfn: "Budget AFN",
        dueDate: "Due date",
        addObligation: "Add obligation",
        code: "Code",
        budget: "Budget",
        spent: "Spent",
        amountPlaceholder: "AFN",
        recordSpend: "Record spend",
      },
      accountTypes: {
        ASSET: "Asset",
        LIABILITY: "Liability",
        EQUITY: "Equity",
        REVENUE: "Revenue",
        EXPENSE: "Expense",
      },
      obligationTypes: {
        CASH_PAYMENT: "Cash payment",
        BUILD_PROJECT: "Build project",
      },
      obligationCategories: {
        ROYALTY: "Royalty",
        CSR: "Corporate social responsibility",
        ROAD: "Road",
        CLINIC: "Clinic",
        OTHER_GOV: "Other government obligation",
      },
    },
    hrHse: {
      title: "Workforce Payroll & Mine Safety (HSE)",
      subtitle:
        "Calculate daily wages, per-ton extraction bonuses, advances, and log mine safety & dust inspections.",
      payrollTitle: "Shift Workforce & Payroll Summary",
      employee: "Employee / Tazkira",
      roleTitle: "Position",
      daysWorked: "Days",
      baseWage: "Daily Wage",
      tonBonus: "Ton Bonus",
      overtime: "Overtime",
      deductions: "Advances",
      netPayable: "Net Payable",
      hseTitle: "HSE Incidents, Dust & PPE Compliance",
      logIncidentBtn: "Log HSE Report",
      zone: "Mine Zone",
      incidentType: "Category",
      severity: "Severity",
      description: "Inspection / Incident Details",
      ppeCompliant: "PPE Compliant",
      submitIncident: "Save HSE Record",
      incidentDescriptionPlaceholder: "Describe safety inspection, PPE check, or corrective action...",
      incidentTypes: {
        DUST_EXCEEDANCE: "Dust / PM10 Check",
        NEAR_MISS: "Near Miss",
        EQUIPMENT_HAZARD: "Equipment Hazard",
        INJURY: "Injury",
      },
      severities: { LOW: "Low", MEDIUM: "Medium", HIGH: "High", CRITICAL: "Critical" },
      salaryStatuses: { PAID: "Paid", UNPAID: "Unpaid" },
      attendanceStatuses: { PRESENT: "Present", LATE: "Late", ABSENT: "Absent" },
      attendanceMethods: {
        BIOMETRIC_FINGERPRINT: "Biometric fingerprint",
        TAZKIRA_RFID: "Tazkira RFID",
      },
      syncStates: { SYNCED: "Synced", PENDING_SYNC: "Pending" },
      ppeStatuses: { compliant: "OK", alert: "Alert" },
      attendanceTitle: "Biometric / Tazkira RFID Shift Attendance",
      logCheckIn: "Log Biometric Check-In",
      ppeTitle: "PPE Issuance & Dust Compliance Log",
      issuePpeKit: "Issue PPE Kit",
      emptyPayroll: "No payroll records yet.",
      emptyIncidents: "No HSE incidents recorded yet.",
      emptyAttendance: "No attendance records yet.",
      emptyPpe: "No PPE issuances recorded yet.",
      laborTitle: "Register a laborer",
      laborName: "Name",
      laborRole: "Role",
      laborDailyWage: "Daily wage AFN",
      laborDays: "Days",
      laborTonBonus: "Ton bonus AFN",
      laborTazkira: "Tazkira",
      laborRoleSuggestions: {
        "Pit Laborer": "Pit Laborer",
        Driver: "Driver",
        Loader: "Loader",
        "Plant Operator": "Plant Operator",
        Cook: "Cook",
        Guard: "Guard",
      },
      addLaborer: "Add laborer",
      payrollAccessRequired: "Payroll access is required to register a worker.",
      payAllUnpaid: "Pay all unpaid salaries ({count})",
      laborPayments: "Labor and salary payments",
      worker: "Worker",
      netAfn: "Net AFN",
      status: "Status",
      advanceAmount: "Advance 2,000",
      pay: "Pay",
      emptyLaborRecords: "No labor records yet.",
    },
  },
  fa: {
    exportCsv: "خروجی اکسل / CSV",
    settings: SETTINGS_EN,
    processing: {
      title: "کارخانه پروسس، آیودین‌سازی و موجودی گدام‌ها",
      subtitle:
        "کنترول آسیاب، شستشو، آیودین‌سازی غذایی (۳۰ تا ۵۰ ppm)، افت رطوبت و موجودی گدام‌های هرات و مرز.",
      newBatchBtn: "ثبت بچ پروسس جدید",
      batchCode: "کود بچ",
      intakeMt: "ورودی خام (تُن)",
      outputMt: "محصول نهایی (تُن)",
      shrinkageMt: "ضایعات / افت رطوبت",
      iodinePpm: "آیودین (ppm)",
      moistureAfter: "رطوبت نهایی %",
      warehouse: "گدام مقصد",
      submitBatch: "ثبت بچ و بروزرسانی گدام",
      stockTitle: "موجودی لحظه‌ای گدام‌ها و نقاط مرزی",
      onHandMt: "موجودی (تُن)",
      iodineCompliant: "تایید غذایی",
      iodineWarning: "صنعتی",
      batchTableTitle: "Processing plant batches",
      transferSectionTitle: "Inter-Warehouse Stock Transfers & Moisture Shrinkage",
      transferType: "Transfer type",
      warehouseTransfer: "Warehouse Transfer",
      shrinkageAdjustment: "Shrinkage / Moisture Loss",
      transferFromWarehouse: "Source warehouse",
      transferToWarehouse: "Destination warehouse",
      transferFromOption: "From: {warehouse}",
      transferToOption: "To: {warehouse}",
      shrinkageReason: "Shrinkage audit reason",
      quantityMt: "Quantity (MT)",
      recordTransfer: "Record",
      dispatchedSalt: "Dispatched salt",
      unknownBuyer: "Unknown buyer",
      buyer: "Buyer",
      grade: "Grade",
      loads: "Loads",
      netMt: "Net MT",
      value: "Value",
      shrinkageSummary: "Shrinkage @ {warehouse}",
    },
    finance: {
      title: "فروش، دفتر حواله دوارزی و حق‌الامتیاز وزارت معادن",
      subtitle:
        "مدیریت حساب مشتریان، تصفیه نقدی/بانکی/حواله با نرخ قفل‌شده دالر و پیگیری تعرفه‌های وزارت معادن و گمرک.",
      newPaymentBtn: "ثبت پرداخت / حواله",
      customersTitle: "حساب مشتریان و خریداران عمده",
      creditLimit: "سقف اعتبار",
      outstanding: "باقی‌دار",
      ledgerTitle: "دفتر روزنامه مالی و حواله‌جات",
      entryType: "نوع سند",
      counterparty: "طرف حساب",
      amount: "مبلغ",
      method: "روش",
      reference: "شماره حواله / بانک",
      sarafName: "نام صرافی / حواله‌دار",
      hawalaCode: "کود حواله",
      recordPayment: "ثبت در دفتر مالی",
      mompTitle: "ارزیابی حق‌الامتیاز وزارت معادن و گمرک هرات",
      period: "دوره مالی",
      extractedMt: "استخراج (تُن)",
      exportedMt: "صادرات (تُن)",
      royaltyDue: "حق‌الامتیاز",
      borderRef: "سند گمرک مرزی",
      markFiled: "ثبت اظهارنامه",
      markPaid: "تایید پرداخت",
      restricted:
        "دسترسی محدود: فقط مالک معدن و مدیر مالی مجاز به مدیریت دفتر مالی و حواله‌جات هستند.",
      currency: "Currency",
      bankReference: "Bank Reference #",
      hawalaCodePlaceholder: "HW-2026-XXXX",
      bankReferencePlaceholder: "AIB / Azizi Bank Ref",
      cashDeskFallback: "Cash desk",
      contractsTitle: "Long-Term Tonnage Contracts",
      invoicesTitle: "Weighbridge-Linked Invoices & Partial Payments",
      settleBalance: "Settle Balance",
      invoicePaidAmount: "Paid: {paid} / {total}",
      customerTypes: {
        WHOLESALER: "Wholesale buyer",
        FOOD_PROCESSOR: "Food processor",
        GOV_TENDER: "Government tender",
        EXPORT_BUYER: "Export buyer",
      },
      entryTypes: {
        RECEIVABLE_PAYMENT: "Buyer Payment (AR)",
        SUPPLIER_BILL: "Supplier Bill (AP)",
        ROYALTY_PAYMENT: "MoMP Royalty Payment",
        MINE_EXPENSE: "Mine Expense",
        PAYROLL_SALARY: "Payroll Salary",
      },
      statuses: {
        PENDING: "Pending",
        FILED: "Filed",
        PAID: "Paid",
        ISSUED: "Issued",
        PARTIAL: "Partially paid",
      },
    },
    reports: {
      title: "Stock & Reports",
      restrictedDescription: "Mine Owner and Finance Officer can open the scale-book stock and the financial reports.",
      subtitle: "Dispatched salt from the scale books, buyer balances, and the imported financial reports.",
      dispatchedSalt: "Dispatched salt",
      dispatchValue: "Dispatch value",
      buyerBalances: "Buyer balances",
      financialReports: "Financial reports",
      dispatchedByBuyer: "Dispatched salt by buyer",
      financialReportsByCategory: "Financial reports by category",
      reportLines: "Report lines",
      buyer: "Buyer",
      loads: "Loads",
      netMt: "Net MT",
      value: "Value",
      report: "Report",
      lines: "Lines",
      amount: "Amount",
      date: "Date",
      payee: "Payee",
      description: "Description",
      unknownBuyer: "Unknown buyer",
      expenseCategories: {
        EQUIPMENT_REPAIR: "Equipment repair",
        CONTRACTOR_PAYMENT: "Contractor payments",
        OFFICE_ADMIN: "Herat office",
        ROAD_TRANSPORT: "Transport fares",
        DIESEL_GENERATOR: "Diesel and generator",
        CREW_FOOD_CAMP: "Crew food and camp",
        MOBILE_AIRTIME: "Mobile cards",
        MEDICAL: "Medical",
        OVERTIME: "Overtime",
        BANK_CHARGE: "Bank charges",
        STAFF_WELFARE: "Staff welfare",
        ROAD_TOLL_CUSTOMS: "Road toll and customs",
        OFFICE_UTILITIES: "Office utilities",
        OTHER_OPEX: "Other operating expenses",
      },
    },
    parity: {
      common: {
        saving: "Saving…",
        noneYet: "None yet",
        noRecordsYet: "No records yet.",
        roleCannotChange: "Your role cannot change this page.",
      },
      sales: {
        title: "Sales and spot orders",
        subtitle: "Pick a buyer or a kanta ticket. The contract price fills in when one exists. Cash, bank, and hawala mark the invoice paid.",
        kantaTicket: "Kanta ticket",
        selectKantaTicket: "Select a ticket",
        buyer: "Buyer",
        grade: "Grade",
        tons: "Tons",
        priceAfnPerMt: "Price AFN / MT",
        payment: "Payment",
        hawalaReference: "Hawala reference",
        lineTotal: "Line total",
        balanceDue: "Balance due",
        recordSale: "Record sale",
        invoice: "Invoice",
        total: "Total",
        status: "Status",
      },
      customers: {
        title: "Customers and contracts",
        subtitle: "New buyers start with a zero balance. A contract tracks tons still to deliver.",
        buyerName: "Buyer name",
        contactPerson: "Contact person",
        phone: "Phone",
        heratAddress: "Herat address",
        type: "Type",
        addBuyer: "Add buyer",
        openContract: "Open contract",
        contract: "Contract",
        contracted: "Contracted",
        delivered: "Delivered",
        price: "Price",
        validUntil: "Valid until",
      },
      paymentTypes: {
        CREDIT: "Credit",
      },
      qc: {
        title: "QC lab and certificates",
        subtitle: "Iodized grades pass when NaCl is at least 97, moisture is at most 3, and iodine is 30 to 60 ppm. Other grades pass at 92 percent NaCl.",
        batch: "Batch",
        grade: "Grade",
        nacl: "NaCl %",
        moisture: "Moisture %",
        iodine: "Iodine ppm",
        insoluble: "Insoluble %",
        logTest: "Log test",
        test: "Test",
        result: "Result",
      },
      stores: {
        title: "Consumables and spare parts",
        subtitle: "Restock of bags or iodate posts to processing. Other restocks post to extraction cost. Issue only reduces the quantity.",
        item: "Item",
        category: "Category",
        unit: "Unit",
        onHand: "On hand",
        reorderAt: "Reorder at",
        unitCostAfn: "Unit cost AFN",
        addItem: "Add item",
        sku: "SKU",
        reorder: "Reorder",
        restock: "Restock",
        issue: "Issue",
      },
      exports: {
        title: "Export customs and logistics",
        subtitle: "A shipment moves from the mine, onto the road, through the border, then to delivery. Freight posts when the border clears.",
        buyer: "Buyer",
        customsDeclaration: "Customs declaration",
        truckPlate: "Truck plate",
        border: "Border",
        tons: "Tons",
        freightAfn: "Freight AFN",
        createShipment: "Create shipment",
        shipment: "Shipment",
        advance: "Advance",
      },
      statuses: {
        ACTIVE: "Active",
        PENDING: "Pending",
        FILED: "Filed",
        PAID: "Paid",
        ISSUED: "Issued",
        PARTIAL: "Partially paid",
        UNPAID: "Unpaid",
        PASS: "Pass",
        FAIL: "Fail",
        AT_MINE: "At mine",
        IN_TRANSIT: "In transit",
        BORDER_CLEARED: "Border cleared",
        DELIVERED: "Delivered",
        IN_PROGRESS: "In progress",
        COMPLETED: "Completed",
      },
      consumableCategories: {
        PACKAGING_BAGS: "Packaging bags",
        POTASSIUM_IODATE: "Potassium iodate",
        DIESEL: "Diesel",
        SPARE_PARTS: "Spare parts",
        OTHER: "Other",
      },
      storeUnits: {
        Units: "Units",
        Bags: "Bags",
        Liters: "Liters",
        Kg: "Kg",
      },
      borderPosts: {
        ISLAM_QALA: "Islam Qala",
        TORGHUNDI: "Torghundi",
      },
      accounting: {
        title: "Accounting and general ledger",
        subtitle: "Each journal needs two different accounts and an amount above zero. Balances come from posted lines.",
        debit: "Debit",
        credit: "Credit",
        amountAfn: "Amount AFN",
        memo: "Memo",
        postJournal: "Post journal",
        assets: "Assets",
        liabilities: "Liabilities",
        equity: "Equity",
        revenue: "Revenue",
        expenses: "Expenses",
        account: "Account",
        name: "Name",
        type: "Type",
        debitColumn: "Debit",
        creditColumn: "Credit",
        journal: "Journal",
        amount: "Amount",
        memoColumn: "Memo",
      },
      expenses: {
        title: "Mine expenses and petty cash",
        subtitle: "The category chooses the expense account. Cash, bank, and hawala choose how it was paid.",
        category: "Category",
        description: "Description",
        payee: "Payee",
        amountAfn: "Amount AFN",
        paidFrom: "Paid from",
        receipt: "Receipt",
        recordExpense: "Record expense",
        code: "Code",
        amount: "Amount",
        account: "Account",
      },
      suppliers: {
        title: "Suppliers and accounts payable",
        subtitle: "A new bill stays unpaid and credits accounts payable. Paying it uses hawala and clears that balance.",
        supplier: "Supplier",
        category: "Category",
        amountAfn: "Amount AFN",
        dueDate: "Due date",
        addBill: "Add bill",
        unpaidBill: "Unpaid bill",
        hawalaReference: "Hawala reference",
        payByHawala: "Pay by hawala",
        bill: "Bill",
        amount: "Amount",
        status: "Status",
      },
      obligations: {
        title: "Government obligations and CSR builds",
        subtitle: "Cash payments and build projects keep a budget and the amount already spent.",
        titleField: "Title",
        type: "Type",
        category: "Category",
        ministry: "Ministry",
        budgetAfn: "Budget AFN",
        dueDate: "Due date",
        addObligation: "Add obligation",
        code: "Code",
        budget: "Budget",
        spent: "Spent",
        amountPlaceholder: "AFN",
        recordSpend: "Record spend",
      },
      accountTypes: {
        ASSET: "Asset",
        LIABILITY: "Liability",
        EQUITY: "Equity",
        REVENUE: "Revenue",
        EXPENSE: "Expense",
      },
      obligationTypes: {
        CASH_PAYMENT: "Cash payment",
        BUILD_PROJECT: "Build project",
      },
      obligationCategories: {
        ROYALTY: "Royalty",
        CSR: "Corporate social responsibility",
        ROAD: "Road",
        CLINIC: "Clinic",
        OTHER_GOV: "Other government obligation",
      },
    },
    hrHse: {
      title: "منابع بشری، معاشات و ایمنی معدن (HSE)",
      subtitle:
        "محاسبه معاش روزانه، پاداش استخراج هر تُن، مساعده و ثبت گزارش‌های ایمنی، گردوغبار و تجهیزات محافظتی.",
      payrollTitle: "فهرست کارمندان و محاسبه معاشات",
      employee: "کارمند / تذکره",
      roleTitle: "وظیفه",
      daysWorked: "روز کار",
      baseWage: "مزد روزانه",
      tonBonus: "پاداش تناژ",
      overtime: "اضافه‌کاری",
      deductions: "کسورات / مساعده",
      netPayable: "خالص قابل پرداخت",
      hseTitle: "گزارش حوادث، گردوغبار و رعایت PPE",
      logIncidentBtn: "ثبت گزارش ایمنی HSE",
      zone: "زون معدن",
      incidentType: "نوع واقعه",
      severity: "شدت",
      description: "شرح بررسی / حادثه",
      ppeCompliant: "رعایت تجهیزات ایمنی",
      submitIncident: "ذخیره گزارش ایمنی",
      incidentDescriptionPlaceholder: "شرح بررسی ایمنی، تجهیزات محافظتی یا اقدام اصلاحی...",
      incidentTypes: {
        DUST_EXCEEDANCE: "بررسی گردوغبار / PM10",
        NEAR_MISS: "حادثه نزدیک",
        EQUIPMENT_HAZARD: "خطر تجهیزات",
        INJURY: "آسیب",
      },
      severities: { LOW: "کم", MEDIUM: "متوسط", HIGH: "زیاد", CRITICAL: "بحرانی" },
      salaryStatuses: { PAID: "پرداخت‌شده", UNPAID: "پرداخت‌نشده" },
      attendanceStatuses: { PRESENT: "حاضر", LATE: "ناوقت", ABSENT: "غایب" },
      attendanceMethods: {
        BIOMETRIC_FINGERPRINT: "اثر انگشت بیومتریک",
        TAZKIRA_RFID: "RFID تذکره",
      },
      syncStates: { SYNCED: "همگام‌شده", PENDING_SYNC: "در انتظار" },
      ppeStatuses: { compliant: "موافق", alert: "هشدار" },
      attendanceTitle: "حاضری شیفت با اثر انگشت / RFID تذکره",
      logCheckIn: "ثبت ورود بیومتریک",
      ppeTitle: "ثبت توزیع PPE و رعایت گردوغبار",
      issuePpeKit: "توزیع تجهیزات ایمنی",
      emptyPayroll: "هنوز اطلاعات معاش ثبت نشده است.",
      emptyIncidents: "هنوز حادثه‌ای ثبت نشده است.",
      emptyAttendance: "هنوز اطلاعات حاضری ثبت نشده است.",
      emptyPpe: "هنوز تجهیزات ایمنی توزیع نشده است.",
      laborTitle: "ثبت کارگر",
      laborName: "نام",
      laborRole: "وظیفه",
      laborDailyWage: "مزد روزانه AFN",
      laborDays: "روز",
      laborTonBonus: "پاداش تناژ AFN",
      laborTazkira: "تذکره",
      laborRoleSuggestions: {
        "Pit Laborer": "کارگر معدن",
        Driver: "راننده",
        Loader: "لودرکار",
        "Plant Operator": "اپراتور کارخانه",
        Cook: "آشپز",
        Guard: "نگهبان",
      },
      addLaborer: "افزودن کارگر",
      payrollAccessRequired: "برای ثبت کارگر، دسترسی معاشات لازم است.",
      payAllUnpaid: "پرداخت تمام معاشات پرداخت‌نشده ({count})",
      laborPayments: "پرداخت مزد و معاش",
      worker: "کارگر",
      netAfn: "خالص AFN",
      status: "وضعیت",
      advanceAmount: "مساعده ۲٬۰۰۰",
      pay: "پرداخت",
      emptyLaborRecords: "هنوز اطلاعات کارگران ثبت نشده است.",
    },
  },
  ps: {
    exportCsv: "د اکسل / CSV راپور",
    settings: SETTINGS_EN,
    processing: {
      title: "د پروسس فابریکه، ایوډین کول او د ګودام زېرمې",
      subtitle:
        "د میده کولو، مینځلو، خوراکي ایوډین (۳۰–۵۰ ppm)، ضایعاتو او د هرات/سرحد ګودامونو کنترول.",
      newBatchBtn: "نوی پروسس بیچ ثبت کړئ",
      batchCode: "د بیچ کوډ",
      intakeMt: "خام داخل (ټن)",
      outputMt: "پروسس محصول (ټن)",
      shrinkageMt: "ضایعات / رطوبت",
      iodinePpm: "ایوډین (ppm)",
      moistureAfter: "رطوبت %",
      warehouse: "ګودام",
      submitBatch: "بیچ ثبت او زېرمه تازه کړئ",
      stockTitle: "د ګودامونو او سرحدي تمځایونو اوسنۍ زېرمه",
      onHandMt: "موجودي (ټن)",
      iodineCompliant: "خوراکي تایید",
      iodineWarning: "صنعتي",
      batchTableTitle: "Processing plant batches",
      transferSectionTitle: "Inter-Warehouse Stock Transfers & Moisture Shrinkage",
      transferType: "Transfer type",
      warehouseTransfer: "Warehouse Transfer",
      shrinkageAdjustment: "Shrinkage / Moisture Loss",
      transferFromWarehouse: "Source warehouse",
      transferToWarehouse: "Destination warehouse",
      transferFromOption: "From: {warehouse}",
      transferToOption: "To: {warehouse}",
      shrinkageReason: "Shrinkage audit reason",
      quantityMt: "Quantity (MT)",
      recordTransfer: "Record",
      dispatchedSalt: "Dispatched salt",
      unknownBuyer: "Unknown buyer",
      buyer: "Buyer",
      grade: "Grade",
      loads: "Loads",
      netMt: "Net MT",
      value: "Value",
      shrinkageSummary: "Shrinkage @ {warehouse}",
    },
    finance: {
      title: "پلور، دوه اسعاري حواله او د کانونو وزارت حق‌الامتیاز",
      subtitle:
        "د پیرودونکو کریډیټ، نغد/بانکي/حوالې تصفیه او د کانونو وزارت او اسلام‌قلعه ګمرک حق‌الامتیاز.",
      newPaymentBtn: "تادیه / حواله ثبت کړئ",
      customersTitle: "د پیرودونکو او عمده پلورونکو حسابونه",
      creditLimit: "کریډیټ حد",
      outstanding: "پاتې پور",
      ledgerTitle: "مالي او د حوالې کتابچه",
      entryType: "د سند ډول",
      counterparty: "حساب لرونکی",
      amount: "مبلغ",
      method: "طریقه",
      reference: "د صراف / بانک حواله",
      sarafName: "د صراف نوم",
      hawalaCode: "د حوالې کوډ",
      recordPayment: "مالي کتابچه کې ثبت کړئ",
      mompTitle: "د کانونو وزارت حق‌الامتیاز او هرات ګمرک",
      period: "مالي دوره",
      extractedMt: "استخراج (ټن)",
      exportedMt: "صادرات (ټن)",
      royaltyDue: "حق‌الامتیاز",
      borderRef: "د ګمرک سند",
      markFiled: "سپارل شوی",
      markPaid: "تادیه شوی",
      restricted:
        "محدود لاسرسی: یوازې د کان مالک او مالي مدیر مالي حسابونه او حوالې اداره کولای شي.",
      currency: "Currency",
      bankReference: "Bank Reference #",
      hawalaCodePlaceholder: "HW-2026-XXXX",
      bankReferencePlaceholder: "AIB / Azizi Bank Ref",
      cashDeskFallback: "Cash desk",
      contractsTitle: "Long-Term Tonnage Contracts",
      invoicesTitle: "Weighbridge-Linked Invoices & Partial Payments",
      settleBalance: "Settle Balance",
      invoicePaidAmount: "Paid: {paid} / {total}",
      customerTypes: {
        WHOLESALER: "Wholesale buyer",
        FOOD_PROCESSOR: "Food processor",
        GOV_TENDER: "Government tender",
        EXPORT_BUYER: "Export buyer",
      },
      entryTypes: {
        RECEIVABLE_PAYMENT: "Buyer Payment (AR)",
        SUPPLIER_BILL: "Supplier Bill (AP)",
        ROYALTY_PAYMENT: "MoMP Royalty Payment",
        MINE_EXPENSE: "Mine Expense",
        PAYROLL_SALARY: "Payroll Salary",
      },
      statuses: {
        PENDING: "Pending",
        FILED: "Filed",
        PAID: "Paid",
        ISSUED: "Issued",
        PARTIAL: "Partially paid",
      },
    },
    reports: {
      title: "Stock & Reports",
      restrictedDescription: "Mine Owner and Finance Officer can open the scale-book stock and the financial reports.",
      subtitle: "Dispatched salt from the scale books, buyer balances, and the imported financial reports.",
      dispatchedSalt: "Dispatched salt",
      dispatchValue: "Dispatch value",
      buyerBalances: "Buyer balances",
      financialReports: "Financial reports",
      dispatchedByBuyer: "Dispatched salt by buyer",
      financialReportsByCategory: "Financial reports by category",
      reportLines: "Report lines",
      buyer: "Buyer",
      loads: "Loads",
      netMt: "Net MT",
      value: "Value",
      report: "Report",
      lines: "Lines",
      amount: "Amount",
      date: "Date",
      payee: "Payee",
      description: "Description",
      unknownBuyer: "Unknown buyer",
      expenseCategories: {
        EQUIPMENT_REPAIR: "Equipment repair",
        CONTRACTOR_PAYMENT: "Contractor payments",
        OFFICE_ADMIN: "Herat office",
        ROAD_TRANSPORT: "Transport fares",
        DIESEL_GENERATOR: "Diesel and generator",
        CREW_FOOD_CAMP: "Crew food and camp",
        MOBILE_AIRTIME: "Mobile cards",
        MEDICAL: "Medical",
        OVERTIME: "Overtime",
        BANK_CHARGE: "Bank charges",
        STAFF_WELFARE: "Staff welfare",
        ROAD_TOLL_CUSTOMS: "Road toll and customs",
        OFFICE_UTILITIES: "Office utilities",
        OTHER_OPEX: "Other operating expenses",
      },
    },
    parity: {
      common: {
        saving: "Saving…",
        noneYet: "None yet",
        noRecordsYet: "No records yet.",
        roleCannotChange: "Your role cannot change this page.",
      },
      sales: {
        title: "Sales and spot orders",
        subtitle: "Pick a buyer or a kanta ticket. The contract price fills in when one exists. Cash, bank, and hawala mark the invoice paid.",
        kantaTicket: "Kanta ticket",
        selectKantaTicket: "Select a ticket",
        buyer: "Buyer",
        grade: "Grade",
        tons: "Tons",
        priceAfnPerMt: "Price AFN / MT",
        payment: "Payment",
        hawalaReference: "Hawala reference",
        lineTotal: "Line total",
        balanceDue: "Balance due",
        recordSale: "Record sale",
        invoice: "Invoice",
        total: "Total",
        status: "Status",
      },
      customers: {
        title: "Customers and contracts",
        subtitle: "New buyers start with a zero balance. A contract tracks tons still to deliver.",
        buyerName: "Buyer name",
        contactPerson: "Contact person",
        phone: "Phone",
        heratAddress: "Herat address",
        type: "Type",
        addBuyer: "Add buyer",
        openContract: "Open contract",
        contract: "Contract",
        contracted: "Contracted",
        delivered: "Delivered",
        price: "Price",
        validUntil: "Valid until",
      },
      paymentTypes: {
        CREDIT: "Credit",
      },
      qc: {
        title: "QC lab and certificates",
        subtitle: "Iodized grades pass when NaCl is at least 97, moisture is at most 3, and iodine is 30 to 60 ppm. Other grades pass at 92 percent NaCl.",
        batch: "Batch",
        grade: "Grade",
        nacl: "NaCl %",
        moisture: "Moisture %",
        iodine: "Iodine ppm",
        insoluble: "Insoluble %",
        logTest: "Log test",
        test: "Test",
        result: "Result",
      },
      stores: {
        title: "Consumables and spare parts",
        subtitle: "Restock of bags or iodate posts to processing. Other restocks post to extraction cost. Issue only reduces the quantity.",
        item: "Item",
        category: "Category",
        unit: "Unit",
        onHand: "On hand",
        reorderAt: "Reorder at",
        unitCostAfn: "Unit cost AFN",
        addItem: "Add item",
        sku: "SKU",
        reorder: "Reorder",
        restock: "Restock",
        issue: "Issue",
      },
      exports: {
        title: "Export customs and logistics",
        subtitle: "A shipment moves from the mine, onto the road, through the border, then to delivery. Freight posts when the border clears.",
        buyer: "Buyer",
        customsDeclaration: "Customs declaration",
        truckPlate: "Truck plate",
        border: "Border",
        tons: "Tons",
        freightAfn: "Freight AFN",
        createShipment: "Create shipment",
        shipment: "Shipment",
        advance: "Advance",
      },
      statuses: {
        ACTIVE: "Active",
        PENDING: "Pending",
        FILED: "Filed",
        PAID: "Paid",
        ISSUED: "Issued",
        PARTIAL: "Partially paid",
        UNPAID: "Unpaid",
        PASS: "Pass",
        FAIL: "Fail",
        AT_MINE: "At mine",
        IN_TRANSIT: "In transit",
        BORDER_CLEARED: "Border cleared",
        DELIVERED: "Delivered",
        IN_PROGRESS: "In progress",
        COMPLETED: "Completed",
      },
      consumableCategories: {
        PACKAGING_BAGS: "Packaging bags",
        POTASSIUM_IODATE: "Potassium iodate",
        DIESEL: "Diesel",
        SPARE_PARTS: "Spare parts",
        OTHER: "Other",
      },
      storeUnits: {
        Units: "Units",
        Bags: "Bags",
        Liters: "Liters",
        Kg: "Kg",
      },
      borderPosts: {
        ISLAM_QALA: "Islam Qala",
        TORGHUNDI: "Torghundi",
      },
      accounting: {
        title: "Accounting and general ledger",
        subtitle: "Each journal needs two different accounts and an amount above zero. Balances come from posted lines.",
        debit: "Debit",
        credit: "Credit",
        amountAfn: "Amount AFN",
        memo: "Memo",
        postJournal: "Post journal",
        assets: "Assets",
        liabilities: "Liabilities",
        equity: "Equity",
        revenue: "Revenue",
        expenses: "Expenses",
        account: "Account",
        name: "Name",
        type: "Type",
        debitColumn: "Debit",
        creditColumn: "Credit",
        journal: "Journal",
        amount: "Amount",
        memoColumn: "Memo",
      },
      expenses: {
        title: "Mine expenses and petty cash",
        subtitle: "The category chooses the expense account. Cash, bank, and hawala choose how it was paid.",
        category: "Category",
        description: "Description",
        payee: "Payee",
        amountAfn: "Amount AFN",
        paidFrom: "Paid from",
        receipt: "Receipt",
        recordExpense: "Record expense",
        code: "Code",
        amount: "Amount",
        account: "Account",
      },
      suppliers: {
        title: "Suppliers and accounts payable",
        subtitle: "A new bill stays unpaid and credits accounts payable. Paying it uses hawala and clears that balance.",
        supplier: "Supplier",
        category: "Category",
        amountAfn: "Amount AFN",
        dueDate: "Due date",
        addBill: "Add bill",
        unpaidBill: "Unpaid bill",
        hawalaReference: "Hawala reference",
        payByHawala: "Pay by hawala",
        bill: "Bill",
        amount: "Amount",
        status: "Status",
      },
      obligations: {
        title: "Government obligations and CSR builds",
        subtitle: "Cash payments and build projects keep a budget and the amount already spent.",
        titleField: "Title",
        type: "Type",
        category: "Category",
        ministry: "Ministry",
        budgetAfn: "Budget AFN",
        dueDate: "Due date",
        addObligation: "Add obligation",
        code: "Code",
        budget: "Budget",
        spent: "Spent",
        amountPlaceholder: "AFN",
        recordSpend: "Record spend",
      },
      accountTypes: {
        ASSET: "Asset",
        LIABILITY: "Liability",
        EQUITY: "Equity",
        REVENUE: "Revenue",
        EXPENSE: "Expense",
      },
      obligationTypes: {
        CASH_PAYMENT: "Cash payment",
        BUILD_PROJECT: "Build project",
      },
      obligationCategories: {
        ROYALTY: "Royalty",
        CSR: "Corporate social responsibility",
        ROAD: "Road",
        CLINIC: "Clinic",
        OTHER_GOV: "Other government obligation",
      },
    },
    hrHse: {
      title: "بشري سرچینې، معاشونه او د کان خوندیتوب (HSE)",
      subtitle:
        "د ورځني مزد، د هر ټن استخراج بخشش، پیشکي او د خوندیتوب او دوړو معایناتو ثبت.",
      payrollTitle: "د کارکوونکو لیست او معاشونو محاسبه",
      employee: "کارکوونکی / تذکره",
      roleTitle: "دنده",
      daysWorked: "ورځې",
      baseWage: "ورځنی مزد",
      tonBonus: "د ټن بخشش",
      overtime: "اضافه کاري",
      deductions: "پیشکي / کسر",
      netPayable: "خالص معاش",
      hseTitle: "د HSE پېښې، دوړې او د PPE رعایت",
      logIncidentBtn: "د خوندیتوب راپور ثبت",
      zone: "د کان زون",
      incidentType: "کټګوري",
      severity: "شدت",
      description: "د معاینې / پېښې جزئیات",
      ppeCompliant: "د خوندیتوب وسایل",
      submitIncident: "د خوندیتوب راپور خوندي کړئ",
      incidentDescriptionPlaceholder: "د خوندیتوب معاینې، PPE یا اصلاحي اقدام تفصیل ولیکئ...",
      incidentTypes: {
        DUST_EXCEEDANCE: "د دوړو / PM10 معاینه",
        NEAR_MISS: "نږدې پېښه",
        EQUIPMENT_HAZARD: "د وسایلو خطر",
        INJURY: "ټپ",
      },
      severities: { LOW: "ټیټ", MEDIUM: "منځنی", HIGH: "لوړ", CRITICAL: "جدي" },
      salaryStatuses: { PAID: "ورکړل شوی", UNPAID: "نه دی ورکړل شوی" },
      attendanceStatuses: { PRESENT: "حاضر", LATE: "ناوخته", ABSENT: "غایب" },
      attendanceMethods: {
        BIOMETRIC_FINGERPRINT: "بایومتریک ګوته",
        TAZKIRA_RFID: "د تذکرې RFID",
      },
      syncStates: { SYNCED: "همغږی شوی", PENDING_SYNC: "په تمه" },
      ppeStatuses: { compliant: "سم", alert: "خبرتیا" },
      attendanceTitle: "د بایومتریک / تذکرې RFID شیفټ حاضري",
      logCheckIn: "بایومتریک حاضري ثبت کړئ",
      ppeTitle: "د PPE وېش او دوړو رعایت ثبت",
      issuePpeKit: "PPE وسایل ورکړئ",
      emptyPayroll: "د معاشونو ریکارډونه نشته.",
      emptyIncidents: "د HSE پېښې نه دي ثبت شوې.",
      emptyAttendance: "د حاضري ریکارډونه نشته.",
      emptyPpe: "د PPE وېش نه دی ثبت شوی.",
      laborTitle: "کارګر ثبت کړئ",
      laborName: "نوم",
      laborRole: "دنده",
      laborDailyWage: "ورځنی مزد AFN",
      laborDays: "ورځې",
      laborTonBonus: "د ټن بخشش AFN",
      laborTazkira: "تذکره",
      laborRoleSuggestions: {
        "Pit Laborer": "د کان کارګر",
        Driver: "چلوونکی",
        Loader: "لوډر چلوونکی",
        "Plant Operator": "د فابریکې اپراتور",
        Cook: "پخلی",
        Guard: "ساتونکی",
      },
      addLaborer: "کارګر زیات کړئ",
      payrollAccessRequired: "د کارګر د ثبت لپاره د معاشاتو اجازه اړینه ده.",
      payAllUnpaid: "ټول نه ورکړل شوي معاشونه ورکړئ ({count})",
      laborPayments: "د کار او معاش ورکړې",
      worker: "کارګر",
      netAfn: "خالص AFN",
      status: "حالت",
      advanceAmount: "۲٬۰۰۰ پیشکي",
      pay: "ورکړه",
      emptyLaborRecords: "د کارګرانو ریکارډونه نشته.",
    },
  },
};
