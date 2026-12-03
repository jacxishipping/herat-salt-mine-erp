import {
  DestinationType,
  ExtractionMethod,
  LangCode,
  SaltGrade,
  UserRole,
} from "@/types/erp";

export interface TranslationDict {
  dir: "ltr" | "rtl";
  brandName: string;
  brandSub: string;
  nav: {
    dashboard: string;
    weighbridge: string;
    extraction: string;
    processing: string;
    finance: string;
    sales: string;
    customers: string;
    qc: string;
    stores: string;
    exports: string;
    accounting: string;
    expenses: string;
    suppliers: string;
    obligations: string;
    reports: string;
    settings: string;
    hrHse: string;
    auditLogs: string;
  };
  topbar: {
    online: string;
    offlineSite: string;
    pendingSync: string;
    syncNow: string;
    syncing: string;
    fxRate: string;
    roleLabel: string;
    simulateOffline: string;
  };
  login: {
    title: string;
    closeDialog: string;
    operatorEmail: string;
    password: string;
    authenticating: string;
    signInIssueJwt: string;
    loginFailed: string;
    authenticationFailed: string;
    emailPasswordRequired: string;
    invalidCredentials: string;
    authServiceUnavailable: string;
  };
  shell: {
    operations: string;
    financeGovernance: string;
    reorderNavigationItem: string;
    navigationItemMoved: string;
    navigationOrderSaveFailed: string;
    operatorJwtSignIn: string;
    jwtSessionLabel: string;
    siteSyncLink: string;
    simulateOfflineLabel: string;
    closeNavigation: string;
    openNavigation: string;
    signedOut: string;
    signOut: string;
    signIn: string;
    toggleTheme: string;
    darkTheme: string;
    lightTheme: string;
    refreshingMineData: string;
    failedToFetchErpState: string;
    couldNotRefreshErpData: string;
    tryAgain: string;
    signInToContinue: string;
    approvedOperatorAccount: string;
    openSecureSignIn: string;
    offlineModeEnabled: string;
    reconnectedToCentralServer: string;
    switchedTheme: string;
    signedInAs: string;
    feedback: {
      offlineSyncFailed: string;
      reconciledOfflineRecords: string;
      ticketSavedOffline: string;
      ticketNotIssued: string;
      ticketIssued: string;
      voidActionRejected: string;
      ticketVoidApproved: string;
      voidRequested: string;
      extractionSavedOffline: string;
      extractionSaveFailed: string;
      extractionRecorded: string;
      fleetUpdateFailed: string;
      fleetUpdated: string;
      processingBatchFailed: string;
      processingBatchRecorded: string;
      inventoryTransferFailed: string;
      inventoryTransferRecorded: string;
      financialEntrySaveFailed: string;
      settlementPosted: string;
      royaltyStatusUpdateFailed: string;
      royaltyMarked: string;
      invoicePaymentSaveFailed: string;
      invoiceSettled: string;
      hseReportSavedOffline: string;
      hseReportSaveFailed: string;
      hseReportLogged: string;
      attendanceQueuedOffline: string;
      attendanceSaveFailed: string;
      attendanceLogged: string;
      ppeIssuanceSaveFailed: string;
      ppeIssuanceRecorded: string;
      workbookExported: string;
      saveFailed: string;
      saved: string;
      settingsLoadFailed: string;
      settingsSaveFailed: string;
    };
  };
  roles: Record<UserRole, string>;
  kpi: {
    extractedToday: string;
    processedToday: string;
    dispatchedToday: string;
    revenueToday: string;
    costPerTon: string;
    fuelEfficiency: string;
    mompRoyalty: string;
    activeZones: string;
    productionVsDispatch: string;
    extractedLabel: string;
    processedLabel: string;
    dispatchedLabel: string;
    complianceBannerTitle: string;
    complianceBannerSub: string;
    ticketCount: string;
    dieselConsumed: string;
    royaltyRateAssessment: string;
    plantThroughput: string;
    chartBarTooltip: string;
    live: string;
    terminalOnline: string;
    terminalIdempotent: string;
    weighbridgeTelemetry: string;
    syncTelemetry: string;
  };
  weighbridge: {
    title: string;
    subtitle: string;
    newTicketBtn: string;
    ticketNo: string;
    direction: string;
    inbound: string;
    outbound: string;
    truckPlate: string;
    driverName: string;
    driverTazkira: string;
    counterparty: string;
    saltGrade: string;
    destination: string;
    destinationDetail: string;
    grossKg: string;
    tareKg: string;
    netKg: string;
    unitPriceAfn: string;
    paymentMethod: string;
    hawalaRef: string;
    scaleSerial: string;
    weighTime: string;
    unpaid: string;
    zone: string;
    ticketTotal: string;
    status: string;
    actions: string;
    issueTicket: string;
    viewWaybill: string;
    requestVoid: string;
    approveVoid: string;
    voidReasonPrompt: string;
    antiFraudNotice: string;
    waybillTitle: string;
    printWaybill: string;
    close: string;
    qrVerify: string;
    scaleId: string;
    scaleSerialPlaceholder: string;
    truckPlatePlaceholder: string;
    driverTazkiraPlaceholder: string;
    hawalaCodePlaceholder: string;
    grossWeightValidation: string;
    weighTimeValidation: string;
    ticketIssueFailed: string;
    voidActionFailed: string;
    scaleBridgeUnavailable: string;
    lockedScaleWeight: string;
    captureScaleWeight: string;
    allTickets: string;
    value: string;
    pricingBreakdown: string;
    landedCost: string;
    suggestedPrice: string;
    marginPercent: string;
    applySuggestedPrice: string;
    printThermalPdf: string;
    qrSealLabel: string;
  };
  extraction: {
    title: string;
    subtitle: string;
    logExtractionBtn: string;
    zone: string;
    shift: string;
    shiftDay: string;
    shiftNight: string;
    method: string;
    rawTonnage: string;
    crewLead: string;
    equipment: string;
    fuelLiters: string;
    engineHours: string;
    moisturePct: string;
    notes: string;
    submitLog: string;
    targetProgress: string;
    reserves: string;
    date: string;
    crewLeadPlaceholder: string;
    notesPlaceholder: string;
    zoneRequired: string;
    saveFailed: string;
    fleetUpdateFailed: string;
    fleetMaintenanceTitle: string;
    serviceIntervals: string;
    fleetTableName: string;
    asset: string;
    engineHoursHeader: string;
    nextService: string;
    downtimeMonth: string;
    operational: string;
    serviceDue: string;
    maintenance: string;
    down: string;
    completeService: string;
    logBreakdown: string;
    fleetExcavator: string;
    fleetWheelLoader: string;
    fleetDumpTruck: string;
    fleetPrimaryCrusher: string;
    fleetGenerator: string;
  };
  audit: {
    title: string;
    subtitle: string;
    timestamp: string;
    table: string;
    record: string;
    action: string;
    summary: string;
    actor: string;
    restricted: string;
    noEntries: string;
    actions: Record<string, string>;
    tables: Record<string, string>;
  };
  grades: Record<SaltGrade, string>;
  destinations: Record<DestinationType, string>;
  methods: Record<ExtractionMethod, string>;
  common: {
    mt: string;
    kg: string;
    liters: string;
    hours: string;
    synced: string;
    pending: string;
    active: string;
    voidPending: string;
    voided: string;
    cash: string;
    bankTransfer: string;
    hawala: string;
    noPermission: string;
    rbacRestricted: string;
  };
}

export const TRANSLATIONS: Record<LangCode, TranslationDict> = {
  en: {
    dir: "ltr",
    brandName: "Herat Salt ERP",
    brandSub: "Ghoryan & Kuhsan Operations",
    nav: {
      dashboard: "Executive Dashboard",
      weighbridge: "Weighbridge (Kanta)",
      extraction: "Extraction & Fleet",
      processing: "Processing & Inventory",
      finance: "Finance, Hawala & MoMP",
      sales: "Sales & Spot Orders",
      customers: "Customers & Contracts",
      qc: "QC Lab & Certificates",
      stores: "Consumables & Spare Parts",
      exports: "Export Customs & Logistics",
      accounting: "Accounting & General Ledger",
      expenses: "Mine Expenses & Petty Cash",
      suppliers: "Suppliers & AP Bills",
      obligations: "Gov Obligations & CSR",
      reports: "Stock & Reports",
      settings: "Settings",
      hrHse: "HR, Payroll & HSE",
      auditLogs: "Immutable Audit Log",
    },
    topbar: {
      online: "Cloud Connected",
      offlineSite: "Offline Site Mode",
      pendingSync: "Pending Sync",
      syncNow: "Sync Queue",
      syncing: "Syncing...",
      fxRate: "Locked FX",
      roleLabel: "Active Role",
      simulateOffline: "Simulate Mine Offline",
    },
    login: {
      title: "JWT Operator Sign-In (RBAC)",
      closeDialog: "Close sign-in dialog",
      operatorEmail: "Operator Email",
      password: "Password",
      authenticating: "Authenticating...",
      signInIssueJwt: "Sign In & Issue JWT",
      loginFailed: "Login failed",
      authenticationFailed: "Authentication failed",
      emailPasswordRequired: "Email and password required",
      invalidCredentials: "Invalid credentials",
      authServiceUnavailable: "Authentication service unavailable",
    },
    shell: {
      operations: "Operations",
      financeGovernance: "Finance & Governance",
      reorderNavigationItem: "Reorder {item}. Use Alt+Up or Alt+Down to move.",
      navigationItemMoved: "{item} moved to position {position}.",
      navigationOrderSaveFailed: "Your navigation order could not be saved in this browser.",
      operatorJwtSignIn: "Operator JWT Sign-In",
      jwtSessionLabel: "JWT: {name}",
      siteSyncLink: "Site Sync Link",
      simulateOfflineLabel: "Simulate Offline",
      closeNavigation: "Close navigation",
      openNavigation: "Open navigation",
      signedOut: "Signed out",
      signOut: "Sign out",
      signIn: "Sign in",
      toggleTheme: "Toggle Light / Dark Theme",
      darkTheme: "dark",
      lightTheme: "light",
      refreshingMineData: "Refreshing mine data…",
      failedToFetchErpState: "Failed to fetch ERP state",
      couldNotRefreshErpData: "Could not refresh ERP data.",
      tryAgain: "Try again",
      signInToContinue: "Sign in to continue",
      approvedOperatorAccount: "Use an approved mine operator account to open the Ghoryan and Kuhsan ledger.",
      openSecureSignIn: "Open secure sign-in",
      offlineModeEnabled: "Offline Mine Mode enabled (IndexedDB queue)",
      reconnectedToCentralServer: "Reconnected to Central Server",
      switchedTheme: "Switched to {theme} mode",
      signedInAs: "Signed in as {name}",
      feedback: {
        offlineSyncFailed: "Offline sync failed",
        reconciledOfflineRecords: "Reconciled {count} offline record(s) from IndexedDB",
        ticketSavedOffline: "Saved ticket to IndexedDB offline queue",
        ticketNotIssued: "Ticket was not issued",
        ticketIssued: "Weighbridge ticket issued & QR sealed",
        voidActionRejected: "Void action rejected",
        ticketVoidApproved: "Ticket void approved",
        voidRequested: "Void requested",
        extractionSavedOffline: "Saved extraction log to offline IndexedDB",
        extractionSaveFailed: "Extraction log could not be saved",
        extractionRecorded: "Shift extraction log recorded",
        fleetUpdateFailed: "Fleet update failed",
        fleetUpdated: "Fleet updated: {action}",
        processingBatchFailed: "Processing batch failed",
        processingBatchRecorded: "Processing batch recorded & stockpile updated",
        inventoryTransferFailed: "Inventory transfer failed",
        inventoryTransferRecorded: "Inventory transfer / shrinkage recorded",
        financialEntrySaveFailed: "Financial entry could not be saved",
        settlementPosted: "Settlement posted to financial ledger",
        royaltyStatusUpdateFailed: "Royalty status could not be updated",
        royaltyMarked: "MoMP Royalty marked {status}",
        invoicePaymentSaveFailed: "Invoice payment could not be saved",
        invoiceSettled: "Invoice balance settled",
        hseReportSavedOffline: "Saved HSE report to offline IndexedDB",
        hseReportSaveFailed: "HSE report could not be saved",
        hseReportLogged: "HSE safety report logged",
        attendanceQueuedOffline: "Biometric check-in queued offline",
        attendanceSaveFailed: "Attendance could not be saved",
        attendanceLogged: "Biometric attendance logged",
        ppeIssuanceSaveFailed: "PPE issuance could not be saved",
        ppeIssuanceRecorded: "PPE kit issuance recorded",
        workbookExported: "Exported multi-sheet Excel (.xlsx) audit workbook",
        saveFailed: "Save failed",
        saved: "Saved",
        settingsLoadFailed: "Failed to load settings",
        settingsSaveFailed: "Save failed",
      },
    },
    roles: {
      MINE_OWNER: "Mine Owner / MD",
      SITE_OPS_MANAGER: "Site Ops Manager",
      WEIGHBRIDGE_CLERK: "Weighbridge Clerk",
      WAREHOUSE_OFFICER: "Warehouse Officer",
      FINANCE_OFFICER: "Finance Officer",
      HSE_COMPLIANCE_OFFICER: "HSE & Compliance",
    },
    kpi: {
      extractedToday: "Extracted Today",
      processedToday: "Processed & Iodized",
      dispatchedToday: "Dispatched (Kanta)",
      revenueToday: "Gross Dispatch Value",
      costPerTon: "Extraction Cost / MT",
      fuelEfficiency: "Fleet Fuel Efficiency",
      mompRoyalty: "Pending MoMP Royalty",
      activeZones: "Active Quarry Zones",
      productionVsDispatch: "7-Day Extraction vs. Processing vs. Dispatch (MT)",
      extractedLabel: "Extracted",
      processedLabel: "Processed",
      dispatchedLabel: "Dispatched",
      complianceBannerTitle: "MoMP & Herat Customs Compliance",
      complianceBannerSub:
        "Islam Qala & Torghundi export waybills include SHA-256 QR verification & locked daily AFN/USD rate.",
      ticketCount: "{count} Kanta Tickets",
      dieselConsumed: "{value} {unit} Diesel",
      royaltyRateAssessment: "{rate} AFN / MT (MoMP Assessment)",
      plantThroughput: "Plant Throughput (60m)",
      chartBarTooltip: "{label}: {value} MT",
      live: "Live",
      terminalOnline: "ONLINE",
      terminalIdempotent: "IDEMPOTENT",
      weighbridgeTelemetry: "RS-232 Weighbridge active · SHA-256 QR sealing enabled.",
      syncTelemetry: "IndexedDB offline queue ready · {tickets} tickets & {logs} shift logs reconciled.",
    },
    weighbridge: {
      title: "Digital Weighbridge (Kanta) & QR Dispatch",
      subtitle:
        "ACID-protected scale tickets. Weights are immutable after issuance; voiding requires supervisor approval.",
      newTicketBtn: "Issue Kanta Ticket",
      ticketNo: "Ticket #",
      direction: "Direction",
      inbound: "Inbound Supply",
      outbound: "Outbound Dispatch",
      truckPlate: "Truck Plate",
      driverName: "Driver Name",
      driverTazkira: "Driver Tazkira ID",
      counterparty: "Customer / Supplier",
      saltGrade: "Salt Grade / SKU",
      destination: "Destination / Border",
      destinationDetail: "Route / Depot Detail",
      grossKg: "Gross (kg)",
      tareKg: "Tare (kg)",
      netKg: "Net Weight (kg)",
      unitPriceAfn: "Rate (AFN / MT)",
      paymentMethod: "Settlement",
      hawalaRef: "Hawala / Saraf Ref",
      scaleSerial: "Scale serial on the slip",
      weighTime: "Weigh date and time",
      unpaid: "Unpaid",
      zone: "Quarry zone",
      ticketTotal: "Slip total",
      status: "Status",
      actions: "Actions",
      issueTicket: "Record & Generate QR",
      viewWaybill: "QR Waybill",
      requestVoid: "Req. Void",
      approveVoid: "Approve Void",
      voidReasonPrompt: "Enter mandatory reason for voiding this ticket:",
      antiFraudNotice:
        "Anti-Fraud Lock: Gross/Tare weights cannot be edited or deleted once issued.",
      waybillTitle: "Official Salt Mine Waybill / Bilty",
      printWaybill: "Print Waybill",
      close: "Close",
      qrVerify: "Scan to verify MoMP & Kanta integrity",
      scaleId: "Scale ID",
      scaleSerialPlaceholder: "32AG2W-3214",
      truckPlatePlaceholder: "Plate on the slip",
      driverTazkiraPlaceholder: "1399-0211-54820",
      hawalaCodePlaceholder: "Saraf / Hawala Code",
      grossWeightValidation: "Gross weight must be greater than tare weight.",
      weighTimeValidation: "Write the weigh date and time from the slip.",
      ticketIssueFailed: "Ticket was not issued.",
      voidActionFailed: "Action failed",
      scaleBridgeUnavailable: "The scale bridge is not connected. Type the gross weight from the slip.",
      lockedScaleWeight: "Locked {weight} kg from {device} ({mode})",
      captureScaleWeight: "Capture RS-232 Kanta Weight",
      allTickets: "All",
      value: "Value",
      pricingBreakdown:
        "Extraction {extraction} + Processing/I₂ {processing} + Bags {bags} + MoMP {royalty} + Freight {freight} =",
      landedCost: "Landed {landed} AFN/MT",
      suggestedPrice:
        "Suggested ({source}): {priceAfn} AFN/MT (${priceUsd}/MT) · Est. Profit: {profit}",
      marginPercent: "Margin %",
      applySuggestedPrice: "Apply Auto-Price",
      printThermalPdf: "80mm RTL / PDF",
      qrSealLabel: "SHA-256 SEAL",
    },
    extraction: {
      title: "Quarry, Brine Pan & Fleet Extraction Logs",
      subtitle:
        "Track Ghoryan rock salt blasting and Kuhsan solar evaporation pans with fuel & engine-hour logs.",
      logExtractionBtn: "Log Shift Extraction",
      zone: "Mine Zone",
      shift: "Shift",
      shiftDay: "Shift A (Day)",
      shiftNight: "Shift B (Night)",
      method: "Extraction Method",
      rawTonnage: "Raw Tonnage (MT)",
      crewLead: "Crew Lead",
      equipment: "Equipment Asset",
      fuelLiters: "Diesel Used (L)",
      engineHours: "Engine Hrs",
      moisturePct: "Moisture %",
      notes: "Shift Notes",
      submitLog: "Save Extraction Log",
      targetProgress: "Daily Target Progress",
      reserves: "Est. Reserves",
      date: "Date",
      crewLeadPlaceholder: "e.g. Eng. Hamidullah",
      notesPlaceholder: "Bench seam quality, dust check, or maintenance note...",
      zoneRequired: "Add a mine zone before recording extraction.",
      saveFailed: "Extraction log could not be saved.",
      fleetUpdateFailed: "Fleet update failed.",
      fleetMaintenanceTitle: "Fleet Preventive Maintenance",
      serviceIntervals: "500-hr Service Intervals",
      fleetTableName: "Fleet maintenance",
      asset: "Asset",
      engineHoursHeader: "Engine Hrs",
      nextService: "Next Service",
      downtimeMonth: "Downtime (Mo)",
      operational: "Operational",
      serviceDue: "Service Due",
      maintenance: "Maintenance",
      down: "Down",
      completeService: "Complete Service",
      logBreakdown: "+{hours}h Breakdown",
      fleetExcavator: "Excavator",
      fleetWheelLoader: "Wheel Loader",
      fleetDumpTruck: "Dump Truck",
      fleetPrimaryCrusher: "Primary Crusher",
      fleetGenerator: "Site Generator",
    },
    audit: {
      title: "Immutable Security & Anti-Fraud Audit Log",
      subtitle:
        "Append-only ledger of all weighbridge issuances, supervisor void approvals, and offline sync reconciliations.",
      timestamp: "Timestamp",
      table: "Entity",
      record: "Record Ref",
      action: "Action",
      summary: "Audit Summary",
      actor: "Actor",
      restricted:
        "Access Restricted: Only Mine Owner, Site Ops Manager, and Finance Officer can inspect immutable audit logs.",
      noEntries: "No audit events have been recorded yet.",
      actions: {
        INSERT: "Created",
        VOID_REQUEST: "Void requested",
        VOID_APPROVE: "Void approved",
        STATUS_UPDATE: "Status updated",
        TRANSFER: "Transferred",
        SYNC_RECONCILE: "Offline sync reconciled",
      },
      tables: {
        weighbridge_tickets: "Weighbridge tickets",
        extraction_logs: "Extraction logs",
        processing_batches: "Processing batches",
        financial_ledger: "Financial ledger",
        hse_incidents: "HSE incidents",
        fleet_maintenance: "Fleet maintenance",
        inventory_transfers: "Inventory transfers",
        contracts_invoices: "Contracts and invoices",
        attendance: "Attendance",
      },
    },
    grades: {
      INDUSTRIAL_RAW_ROCK: "Industrial Raw Rock Salt (Bulk)",
      REFINED_IODIZED_25KG: "Refined Iodized Table Salt (25kg)",
      REFINED_IODIZED_50KG: "Refined Iodized Table Salt (50kg)",
      REFINED_IODIZED_1KG: "Refined Iodized Retail (1kg)",
      LIVESTOCK_SALT_BLOCK: "Livestock Salt Blocks",
      DEICING_CHEMICAL: "De-icing / Chemical Grade",
    },
    destinations: {
      HERAT_LOCAL: "Herat Local Market",
      DOMESTIC_PROVINCE: "Domestic Provinces",
      ISLAM_QALA_EXPORT: "Islam Qala Border (Export)",
      TORGHUNDI_EXPORT: "Torghundi Border (Export)",
    },
    methods: {
      ROCK_BLASTING_CUTTING: "Rock Salt Blasting / Cutting",
      SOLAR_EVAPORATION: "Solar Evaporation Pan",
    },
    common: {
      mt: "MT",
      kg: "kg",
      liters: "L",
      hours: "hrs",
      synced: "Synced",
      pending: "Pending Sync",
      active: "Active",
      voidPending: "Void Pending",
      voided: "Voided",
      cash: "Cash",
      bankTransfer: "Bank Transfer",
      hawala: "Hawala",
      noPermission: "Your active role does not have permission for this action.",
      rbacRestricted: "RBAC Restricted",
    },
  },
  fa: {
    dir: "rtl",
    brandName: "سیستم جامع معدن نمک هرات",
    brandSub: "عملیات غوریان و کهسان",
    nav: {
      dashboard: "داشبورد مدیریتی",
      weighbridge: "کانته و توزین (بارنامه)",
      extraction: "استخراج و ماشین‌آلات",
      processing: "پروسس و گدام‌داری",
      finance: "مالی، حواله و وزارت معادن",
      sales: "فروش و سفارش نقدی",
      customers: "مشتریان و قراردادها",
      qc: "آزمایشگاه و تصدیق",
      stores: "اجناس و پرزه",
      exports: "صادرات و گمرک",
      accounting: "حسابداری و دفتر کل",
      expenses: "مصارف معدن",
      suppliers: "عرضه کنندگان",
      obligations: "تعهدات دولتی",
      reports: "موجودی و گزارش‌ها",
      settings: "تنظیمات",
      hrHse: "منابع بشری، معاشات و ایمنی",
      auditLogs: "ثبت وقایع غیرقابل تغییر",
    },
    topbar: {
      online: "متصل به سرور مرکزی",
      offlineSite: "حالت آفلاین معدن",
      pendingSync: "در انتظار همگام‌سازی",
      syncNow: "همگام‌سازی صف",
      syncing: "در حال همگام‌سازی...",
      fxRate: "نرخ قفل‌شده اسعار",
      roleLabel: "نقش فعلی",
      simulateOffline: "شبیه‌سازی قطع اینترنت",
    },
    login: {
      title: "JWT Operator Sign-In (RBAC)",
      closeDialog: "Close sign-in dialog",
      operatorEmail: "Operator Email",
      password: "Password",
      authenticating: "Authenticating...",
      signInIssueJwt: "Sign In & Issue JWT",
      loginFailed: "Login failed",
      authenticationFailed: "Authentication failed",
      emailPasswordRequired: "Email and password required",
      invalidCredentials: "Invalid credentials",
      authServiceUnavailable: "Authentication service unavailable",
    },
    shell: {
      operations: "Operations",
      financeGovernance: "Finance & Governance",
      reorderNavigationItem: "ترتیب {item} را تغییر دهید. برای جابه‌جایی از Alt+بالا یا Alt+پایین استفاده کنید.",
      navigationItemMoved: "{item} به جایگاه {position} منتقل شد.",
      navigationOrderSaveFailed: "ترتیب منو در این مرورگر ذخیره نشد.",
      operatorJwtSignIn: "Operator JWT Sign-In",
      jwtSessionLabel: "JWT: {name}",
      siteSyncLink: "Site Sync Link",
      simulateOfflineLabel: "Simulate Offline",
      closeNavigation: "Close navigation",
      openNavigation: "Open navigation",
      signedOut: "Signed out",
      signOut: "Sign out",
      signIn: "Sign in",
      toggleTheme: "Toggle Light / Dark Theme",
      darkTheme: "dark",
      lightTheme: "light",
      refreshingMineData: "Refreshing mine data…",
      failedToFetchErpState: "Failed to fetch ERP state",
      couldNotRefreshErpData: "Could not refresh ERP data.",
      tryAgain: "Try again",
      signInToContinue: "Sign in to continue",
      approvedOperatorAccount: "Use an approved mine operator account to open the Ghoryan and Kuhsan ledger.",
      openSecureSignIn: "Open secure sign-in",
      offlineModeEnabled: "Offline Mine Mode enabled (IndexedDB queue)",
      reconnectedToCentralServer: "Reconnected to Central Server",
      switchedTheme: "Switched to {theme} mode",
      signedInAs: "Signed in as {name}",
      feedback: {
        offlineSyncFailed: "Offline sync failed",
        reconciledOfflineRecords: "Reconciled {count} offline record(s) from IndexedDB",
        ticketSavedOffline: "Saved ticket to IndexedDB offline queue",
        ticketNotIssued: "Ticket was not issued",
        ticketIssued: "Weighbridge ticket issued & QR sealed",
        voidActionRejected: "Void action rejected",
        ticketVoidApproved: "Ticket void approved",
        voidRequested: "Void requested",
        extractionSavedOffline: "Saved extraction log to offline IndexedDB",
        extractionSaveFailed: "Extraction log could not be saved",
        extractionRecorded: "Shift extraction log recorded",
        fleetUpdateFailed: "Fleet update failed",
        fleetUpdated: "Fleet updated: {action}",
        processingBatchFailed: "Processing batch failed",
        processingBatchRecorded: "Processing batch recorded & stockpile updated",
        inventoryTransferFailed: "Inventory transfer failed",
        inventoryTransferRecorded: "Inventory transfer / shrinkage recorded",
        financialEntrySaveFailed: "Financial entry could not be saved",
        settlementPosted: "Settlement posted to financial ledger",
        royaltyStatusUpdateFailed: "Royalty status could not be updated",
        royaltyMarked: "MoMP Royalty marked {status}",
        invoicePaymentSaveFailed: "Invoice payment could not be saved",
        invoiceSettled: "Invoice balance settled",
        hseReportSavedOffline: "Saved HSE report to offline IndexedDB",
        hseReportSaveFailed: "HSE report could not be saved",
        hseReportLogged: "HSE safety report logged",
        attendanceQueuedOffline: "Biometric check-in queued offline",
        attendanceSaveFailed: "Attendance could not be saved",
        attendanceLogged: "Biometric attendance logged",
        ppeIssuanceSaveFailed: "PPE issuance could not be saved",
        ppeIssuanceRecorded: "PPE kit issuance recorded",
        workbookExported: "Exported multi-sheet Excel (.xlsx) audit workbook",
        saveFailed: "Save failed",
        saved: "Saved",
        settingsLoadFailed: "Failed to load settings",
        settingsSaveFailed: "Save failed",
      },
    },
    roles: {
      MINE_OWNER: "مالک معدن / رئیس",
      SITE_OPS_MANAGER: "مدیر عملیات ساحه",
      WEIGHBRIDGE_CLERK: "مسئول کانته و دروازه",
      WAREHOUSE_OFFICER: "مسئول گدام و موجودی",
      FINANCE_OFFICER: "مدیر مالی و حسابداری",
      HSE_COMPLIANCE_OFFICER: "مسئول ایمنی و مقررات",
    },
    kpi: {
      extractedToday: "استخراج امروز",
      processedToday: "پروسس و آیودین‌دار شده",
      dispatchedToday: "ارسال شده (کانته)",
      revenueToday: "ارزش ناخالص فروش",
      costPerTon: "هزینه استخراج هر تُن",
      fuelEfficiency: "مصرف سوخت ناوگان",
      mompRoyalty: "حق‌الامتیاز معوق وزارت معادن",
      activeZones: "زون‌های فعال معدن",
      productionVsDispatch: "مقایسه ۷ روزه استخراج، پروسس و ارسال (تُن)",
      extractedLabel: "استخراج",
      processedLabel: "پروسس",
      dispatchedLabel: "ارسال",
      complianceBannerTitle: "انطباق با وزارت معادن و گمرک هرات",
      complianceBannerSub:
        "بارنامه‌های صادراتی اسلام‌قلعه و تورغندی دارای کد QR امنیتی و نرخ قفل‌شده دالر/افغانی می‌باشند.",
      ticketCount: "{count} Kanta Tickets",
      dieselConsumed: "{value} {unit} Diesel",
      royaltyRateAssessment: "{rate} AFN / MT (MoMP Assessment)",
      plantThroughput: "Plant Throughput (60m)",
      chartBarTooltip: "{label}: {value} MT",
      live: "Live",
      terminalOnline: "ONLINE",
      terminalIdempotent: "IDEMPOTENT",
      weighbridgeTelemetry: "RS-232 Weighbridge active · SHA-256 QR sealing enabled.",
      syncTelemetry: "IndexedDB offline queue ready · {tickets} tickets & {logs} shift logs reconciled.",
    },
    weighbridge: {
      title: "کانته دیجیتال (ترازو) و صدور بارنامه QR",
      subtitle:
        "تکت‌های کانته با محافظت ضدتقلب؛ وزن پس از صدور غیرقابل تغییر است و ابطال نیاز به تایید آمر دارد.",
      newTicketBtn: "ثبت تکت کانته جدید",
      ticketNo: "شماره تکت",
      direction: "نوع تردد",
      inbound: "ورودی (تدارکات)",
      outbound: "خروجی (فروش/ارسال)",
      truckPlate: "پلیت موتر",
      driverName: "نام راننده",
      driverTazkira: "نمبر تذکره راننده",
      counterparty: "مشتری / تمویل‌کننده",
      saltGrade: "نوع و گرید نمک",
      destination: "مقصد / سرحد",
      destinationDetail: "جزئیات مسیر / گدام",
      grossKg: "وزن مجموع (کیلو)",
      tareKg: "وزن خالی موتر (کیلو)",
      netKg: "وزن خالص (کیلو)",
      unitPriceAfn: "نرخ (افغانی / تُن)",
      paymentMethod: "روش پرداخت",
      hawalaRef: "حواله / صرافی",
      scaleSerial: "نمبر سریال روی تکت",
      weighTime: "تاریخ و ساعت وزن",
      unpaid: "باقی",
      zone: "زون معدن",
      ticketTotal: "جمله تکت",
      status: "وضعیت",
      actions: "عملیات",
      issueTicket: "ثبت و صدور بارنامه QR",
      viewWaybill: "بارنامه QR",
      requestVoid: "درخواست ابطال",
      approveVoid: "تایید ابطال",
      voidReasonPrompt: "دلیل الزامی ابطال این تکت کانته را وارد کنید:",
      antiFraudNotice:
        "قفل ضدتقلب: اوزان خالص و ناخالص پس از ثبت قابل ویرایش یا حذف نیستند.",
      waybillTitle: "بارنامه رسمی معدن نمک هرات",
      printWaybill: "چاپ بارنامه",
      close: "بستن",
      qrVerify: "برای تایید اصالت وزارت معادن اسکن کنید",
      scaleId: "شناسه کانته",
      scaleSerialPlaceholder: "32AG2W-3214",
      truckPlatePlaceholder: "Plate on the slip",
      driverTazkiraPlaceholder: "1399-0211-54820",
      hawalaCodePlaceholder: "Saraf / Hawala Code",
      grossWeightValidation: "Gross weight must be greater than tare weight.",
      weighTimeValidation: "Write the weigh date and time from the slip.",
      ticketIssueFailed: "Ticket was not issued.",
      voidActionFailed: "Action failed",
      scaleBridgeUnavailable: "The scale bridge is not connected. Type the gross weight from the slip.",
      lockedScaleWeight: "Locked {weight} kg from {device} ({mode})",
      captureScaleWeight: "Capture RS-232 Kanta Weight",
      allTickets: "All",
      value: "Value",
      pricingBreakdown:
        "Extraction {extraction} + Processing/I₂ {processing} + Bags {bags} + MoMP {royalty} + Freight {freight} =",
      landedCost: "Landed {landed} AFN/MT",
      suggestedPrice:
        "Suggested ({source}): {priceAfn} AFN/MT (${priceUsd}/MT) · Est. Profit: {profit}",
      marginPercent: "Margin %",
      applySuggestedPrice: "Apply Auto-Price",
      printThermalPdf: "80mm RTL / PDF",
      qrSealLabel: "SHA-256 SEAL",
    },
    extraction: {
      title: "گزارش استخراج معدن، حوضچه‌های تبخیر و ماشین‌آلات",
      subtitle:
        "ثبت استخراج سنگ نمک غوریان و حوضچه‌های آفتابی کهسان همراه با مصرف تیل و ساعت کار ماشین‌آلات.",
      logExtractionBtn: "ثبت گزارش استخراج شفت",
      zone: "زون معدن",
      shift: "شفت کاری",
      shiftDay: "شفت الف (روز)",
      shiftNight: "شفت ب (شب)",
      method: "روش استخراج",
      rawTonnage: "تناژ خام (تُن)",
      crewLead: "سرگروه تیم",
      equipment: "ماشین / تجهیزات",
      fuelLiters: "دیزل مصرفی (لیتر)",
      engineHours: "ساعت کار موتور",
      moisturePct: "رطوبت %",
      notes: "ملاحظات شفت",
      submitLog: "ذخیره گزارش استخراج",
      targetProgress: "پیشرفت هدف روزانه",
      reserves: "ذخیره تخمینی",
      date: "Date",
      crewLeadPlaceholder: "e.g. Eng. Hamidullah",
      notesPlaceholder: "Bench seam quality, dust check, or maintenance note...",
      zoneRequired: "Add a mine zone before recording extraction.",
      saveFailed: "Extraction log could not be saved.",
      fleetUpdateFailed: "Fleet update failed.",
      fleetMaintenanceTitle: "Fleet Preventive Maintenance",
      serviceIntervals: "500-hr Service Intervals",
      fleetTableName: "Fleet maintenance",
      asset: "Asset",
      engineHoursHeader: "Engine Hrs",
      nextService: "Next Service",
      downtimeMonth: "Downtime (Mo)",
      operational: "Operational",
      serviceDue: "Service Due",
      maintenance: "Maintenance",
      down: "Down",
      completeService: "Complete Service",
      logBreakdown: "+{hours}h Breakdown",
      fleetExcavator: "Excavator",
      fleetWheelLoader: "Wheel Loader",
      fleetDumpTruck: "Dump Truck",
      fleetPrimaryCrusher: "Primary Crusher",
      fleetGenerator: "Site Generator",
    },
    audit: {
      title: "دفتر ثبت وقایع غیرقابل تغییر و ضدتقلب",
      subtitle:
        "گزارش دائمی تمام تکت‌های کانته، تاییدیه‌های ابطال و همگام‌سازی‌های آفلاین.",
      timestamp: "زمان ثبت",
      table: "بخش",
      record: "شناسه سند",
      action: "عملیات",
      summary: "شرح واقعه",
      actor: "کاربر",
      restricted:
        "دسترسی محدود: فقط مالک معدن، مدیر عملیات و مدیر مالی مجاز به مشاهده دفتر ممیزی هستند.",
      noEntries: "هنوز رویدادی در دفتر ممیزی ثبت نشده است.",
      actions: {
        INSERT: "ایجاد شد",
        VOID_REQUEST: "درخواست ابطال",
        VOID_APPROVE: "ابطال تایید شد",
        STATUS_UPDATE: "وضعیت تغییر کرد",
        TRANSFER: "انتقال",
        SYNC_RECONCILE: "همگام‌سازی آفلاین تطبیق شد",
      },
      tables: {
        weighbridge_tickets: "تکت‌های کانته",
        extraction_logs: "گزارش‌های استخراج",
        processing_batches: "بچ‌های پروسس",
        financial_ledger: "دفتر مالی",
        hse_incidents: "حوادث HSE",
        fleet_maintenance: "تعمیرات وسایط",
        inventory_transfers: "انتقالات موجودی",
        contracts_invoices: "قراردادها و بل‌ها",
        attendance: "حاضری",
      },
    },
    grades: {
      INDUSTRIAL_RAW_ROCK: "سنگ نمک صنعتی خام (فله)",
      REFINED_IODIZED_25KG: "نمک طعام تصفیه‌شده آیودین‌دار (۲۵ کیلو)",
      REFINED_IODIZED_50KG: "نمک طعام تصفیه‌شده آیودین‌دار (۵۰ کیلو)",
      REFINED_IODIZED_1KG: "نمک طعام بسته‌بندی (۱ کیلو)",
      LIVESTOCK_SALT_BLOCK: "بلوک نمک مالداری",
      DEICING_CHEMICAL: "نمک کیمیاوی / ضدیخ جاده",
    },
    destinations: {
      HERAT_LOCAL: "بازار محلی هرات",
      DOMESTIC_PROVINCE: "ولایات داخلی",
      ISLAM_QALA_EXPORT: "مرز اسلام‌قلعه (صادرات)",
      TORGHUNDI_EXPORT: "مرز تورغندی (صادرات)",
    },
    methods: {
      ROCK_BLASTING_CUTTING: "انفجار و برش سنگ نمک",
      SOLAR_EVAPORATION: "تبخیر آفتابی (حوضچه)",
    },
    common: {
      mt: "تُن",
      kg: "کیلو",
      liters: "لیتر",
      hours: "ساعت",
      synced: "همگام‌سازی شد",
      pending: "در صف آفلاین",
      active: "فعال",
      voidPending: "در انتظار ابطال",
      voided: "باطل‌شده",
      cash: "نقد",
      bankTransfer: "انتقال بانکی",
      hawala: "حواله",
      noPermission: "نقش فعلی شما اجازه انجام این عملیات را ندارد.",
      rbacRestricted: "RBAC Restricted",
    },
  },
  ps: {
    dir: "rtl",
    brandName: "د هرات د مالګې کان ERP سیستم",
    brandSub: "د غوریان او کهسان عملیات",
    nav: {
      dashboard: "اجرائیوي ډشبورډ",
      weighbridge: "کانته او تله (بارنامه)",
      extraction: "استخراج او ماشینري",
      processing: "پروسس او ګودام",
      finance: "مالي، حواله او کانونو وزارت",
      sales: "پلور او نغدي فرمایش",
      customers: "پیرودونکي او قراردادونه",
      qc: "لابراتوار او تصدیق",
      stores: "توکي او پرزې",
      exports: "صادرات او ګمرک",
      accounting: "حسابداري او عمومي دفتر",
      expenses: "د کان لګښتونه",
      suppliers: "عرضه کوونکي",
      obligations: "دولتي ژمنې",
      reports: "زېرمه او راپورونه",
      settings: "تنظیمات",
      hrHse: "بشري سرچینې، معاشونه او خوندیتوب",
      auditLogs: "نه بدلیدونکی تفتیش ثبت",
    },
    topbar: {
      online: "له مرکزي سرور سره وصل",
      offlineSite: "د کان آفلاین حالت",
      pendingSync: "د همغږۍ په تمه",
      syncNow: "صف همغږی کړئ",
      syncing: "همغږي روانه ده...",
      fxRate: "ثبت شوی اسعار نرخ",
      roleLabel: "فعال رول",
      simulateOffline: "د انټرنیټ پرېکېدل وازمویئ",
    },
    login: {
      title: "JWT Operator Sign-In (RBAC)",
      closeDialog: "Close sign-in dialog",
      operatorEmail: "Operator Email",
      password: "Password",
      authenticating: "Authenticating...",
      signInIssueJwt: "Sign In & Issue JWT",
      loginFailed: "Login failed",
      authenticationFailed: "Authentication failed",
      emailPasswordRequired: "Email and password required",
      invalidCredentials: "Invalid credentials",
      authServiceUnavailable: "Authentication service unavailable",
    },
    shell: {
      operations: "Operations",
      financeGovernance: "Finance & Governance",
      reorderNavigationItem: "د {item} ترتیب بدل کړئ. د پورته او ښکته کولو لپاره Alt+پورته یا Alt+ښکته وکاروئ.",
      navigationItemMoved: "{item} د {position} ځای ته ولېږدول شو.",
      navigationOrderSaveFailed: "د مېنو ترتیب په دې براوزر کې خوندي نه شو.",
      operatorJwtSignIn: "Operator JWT Sign-In",
      jwtSessionLabel: "JWT: {name}",
      siteSyncLink: "Site Sync Link",
      simulateOfflineLabel: "Simulate Offline",
      closeNavigation: "Close navigation",
      openNavigation: "Open navigation",
      signedOut: "Signed out",
      signOut: "Sign out",
      signIn: "Sign in",
      toggleTheme: "Toggle Light / Dark Theme",
      darkTheme: "dark",
      lightTheme: "light",
      refreshingMineData: "Refreshing mine data…",
      failedToFetchErpState: "Failed to fetch ERP state",
      couldNotRefreshErpData: "Could not refresh ERP data.",
      tryAgain: "Try again",
      signInToContinue: "Sign in to continue",
      approvedOperatorAccount: "Use an approved mine operator account to open the Ghoryan and Kuhsan ledger.",
      openSecureSignIn: "Open secure sign-in",
      offlineModeEnabled: "Offline Mine Mode enabled (IndexedDB queue)",
      reconnectedToCentralServer: "Reconnected to Central Server",
      switchedTheme: "Switched to {theme} mode",
      signedInAs: "Signed in as {name}",
      feedback: {
        offlineSyncFailed: "Offline sync failed",
        reconciledOfflineRecords: "Reconciled {count} offline record(s) from IndexedDB",
        ticketSavedOffline: "Saved ticket to IndexedDB offline queue",
        ticketNotIssued: "Ticket was not issued",
        ticketIssued: "Weighbridge ticket issued & QR sealed",
        voidActionRejected: "Void action rejected",
        ticketVoidApproved: "Ticket void approved",
        voidRequested: "Void requested",
        extractionSavedOffline: "Saved extraction log to offline IndexedDB",
        extractionSaveFailed: "Extraction log could not be saved",
        extractionRecorded: "Shift extraction log recorded",
        fleetUpdateFailed: "Fleet update failed",
        fleetUpdated: "Fleet updated: {action}",
        processingBatchFailed: "Processing batch failed",
        processingBatchRecorded: "Processing batch recorded & stockpile updated",
        inventoryTransferFailed: "Inventory transfer failed",
        inventoryTransferRecorded: "Inventory transfer / shrinkage recorded",
        financialEntrySaveFailed: "Financial entry could not be saved",
        settlementPosted: "Settlement posted to financial ledger",
        royaltyStatusUpdateFailed: "Royalty status could not be updated",
        royaltyMarked: "MoMP Royalty marked {status}",
        invoicePaymentSaveFailed: "Invoice payment could not be saved",
        invoiceSettled: "Invoice balance settled",
        hseReportSavedOffline: "Saved HSE report to offline IndexedDB",
        hseReportSaveFailed: "HSE report could not be saved",
        hseReportLogged: "HSE safety report logged",
        attendanceQueuedOffline: "Biometric check-in queued offline",
        attendanceSaveFailed: "Attendance could not be saved",
        attendanceLogged: "Biometric attendance logged",
        ppeIssuanceSaveFailed: "PPE issuance could not be saved",
        ppeIssuanceRecorded: "PPE kit issuance recorded",
        workbookExported: "Exported multi-sheet Excel (.xlsx) audit workbook",
        saveFailed: "Save failed",
        saved: "Saved",
        settingsLoadFailed: "Failed to load settings",
        settingsSaveFailed: "Save failed",
      },
    },
    roles: {
      MINE_OWNER: "د کان مالک / رئیس",
      SITE_OPS_MANAGER: "د ساحې عملیاتو مدیر",
      WEIGHBRIDGE_CLERK: "د کانتې او دروازې مامور",
      WAREHOUSE_OFFICER: "د ګودام او زېرمو مسؤل",
      FINANCE_OFFICER: "مالي او محاسبې مدیر",
      HSE_COMPLIANCE_OFFICER: "د خوندیتوب او مقرراتو مسؤل",
    },
    kpi: {
      extractedToday: "نننی استخراج",
      processedToday: "پروسس او ایوډین شوې",
      dispatchedToday: "لېږل شوې (کانته)",
      revenueToday: "د پلور ناخالص ارزښت",
      costPerTon: "د یو ټن استخراج لګښت",
      fuelEfficiency: "د موټرو د تېلو مصرف",
      mompRoyalty: "د کانونو وزارت پاتې حق‌الامتیاز",
      activeZones: "د کان فعال زونونه",
      productionVsDispatch: "د ۷ ورځو استخراج، پروسس او لېږد مقایسه (ټن)",
      extractedLabel: "استخراج",
      processedLabel: "پروسس",
      dispatchedLabel: "لېږد",
      complianceBannerTitle: "د کانونو وزارت او هرات ګمرک مطابقت",
      complianceBannerSub:
        "د اسلام‌قلعه او تورغندي صادراتي بارنامې د QR تصدیق او ثبت شوي ډالر/افغانۍ نرخ لري.",
      ticketCount: "{count} Kanta Tickets",
      dieselConsumed: "{value} {unit} Diesel",
      royaltyRateAssessment: "{rate} AFN / MT (MoMP Assessment)",
      plantThroughput: "Plant Throughput (60m)",
      chartBarTooltip: "{label}: {value} MT",
      live: "Live",
      terminalOnline: "ONLINE",
      terminalIdempotent: "IDEMPOTENT",
      weighbridgeTelemetry: "RS-232 Weighbridge active · SHA-256 QR sealing enabled.",
      syncTelemetry: "IndexedDB offline queue ready · {tickets} tickets & {logs} shift logs reconciled.",
    },
    weighbridge: {
      title: "ډیجیټل کانته (تله) او د QR بارنامه",
      subtitle:
        "د درغلۍ ضد کانته ټکټونه؛ وزن تر ثبت وروسته نه بدلېږي او لغوه کول د مدیر تایید ته اړتیا لري.",
      newTicketBtn: "نوی کانته ټکټ ثبت کړئ",
      ticketNo: "د ټکټ شمېره",
      direction: "د تګ راتګ ډول",
      inbound: "راغلی (اکمالات)",
      outbound: "وتلی (پلور/لېږد)",
      truckPlate: "د موټر پلیت",
      driverName: "د چلوونکي نوم",
      driverTazkira: "د چلوونکي تذکره",
      counterparty: "پیرودونکی / اکمالوونکی",
      saltGrade: "د مالګې درجه",
      destination: "مقصد / سرحد",
      destinationDetail: "د لارې / ګودام جزئیات",
      grossKg: "ټول وزن (کیلو)",
      tareKg: "خالي موټر وزن (کیلو)",
      netKg: "خالص وزن (کیلو)",
      unitPriceAfn: "نرخ (افغانۍ / ټن)",
      paymentMethod: "د تادیې طریقه",
      hawalaRef: "حواله / صراف",
      scaleSerial: "د کانته پر ټکټ سریال",
      weighTime: "د وزن نېټه او وخت",
      unpaid: "پاتې",
      zone: "د کان زون",
      ticketTotal: "د ټکټ مجموعه",
      status: "حالت",
      actions: "کړنې",
      issueTicket: "ثبت او QR بارنامه جوړه کړئ",
      viewWaybill: "QR بارنامه",
      requestVoid: "د لغوه غوښتنه",
      approveVoid: "لغوه تایید کړئ",
      voidReasonPrompt: "د دې کانته ټکټ د لغوه کولو لازمي دلیل ولیکئ:",
      antiFraudNotice:
        "د درغلۍ ضد قلف: خالص او ناخالص وزن تر ثبت وروسته نشي بدلیدای یا حذف کیدای.",
      waybillTitle: "د هرات مالګې کان رسمي بارنامه",
      printWaybill: "بارنامه چاپ کړئ",
      close: "تړل",
      qrVerify: "د کانونو وزارت تصدیق لپاره سکن کړئ",
      scaleId: "د کانتې کوډ",
      scaleSerialPlaceholder: "32AG2W-3214",
      truckPlatePlaceholder: "Plate on the slip",
      driverTazkiraPlaceholder: "1399-0211-54820",
      hawalaCodePlaceholder: "Saraf / Hawala Code",
      grossWeightValidation: "Gross weight must be greater than tare weight.",
      weighTimeValidation: "Write the weigh date and time from the slip.",
      ticketIssueFailed: "Ticket was not issued.",
      voidActionFailed: "Action failed",
      scaleBridgeUnavailable: "The scale bridge is not connected. Type the gross weight from the slip.",
      lockedScaleWeight: "Locked {weight} kg from {device} ({mode})",
      captureScaleWeight: "Capture RS-232 Kanta Weight",
      allTickets: "All",
      value: "Value",
      pricingBreakdown:
        "Extraction {extraction} + Processing/I₂ {processing} + Bags {bags} + MoMP {royalty} + Freight {freight} =",
      landedCost: "Landed {landed} AFN/MT",
      suggestedPrice:
        "Suggested ({source}): {priceAfn} AFN/MT (${priceUsd}/MT) · Est. Profit: {profit}",
      marginPercent: "Margin %",
      applySuggestedPrice: "Apply Auto-Price",
      printThermalPdf: "80mm RTL / PDF",
      qrSealLabel: "SHA-256 SEAL",
    },
    extraction: {
      title: "د کان استخراج، تبخیر حوضونو او ماشینرۍ راپور",
      subtitle:
        "د غوریان ډبرینې مالګې او کهسان لمریزو حوضونو استخراج، د تېلو مصرف او انجن ساعتونه ثبت کړئ.",
      logExtractionBtn: "د شفت استخراج ثبت کړئ",
      zone: "د کان زون",
      shift: "کاري شفت",
      shiftDay: "شفت الف (ورځ)",
      shiftNight: "شفت ب (شپه)",
      method: "د استخراج طریقه",
      rawTonnage: "خام تناژ (ټن)",
      crewLead: "د ټیم مشر",
      equipment: "ماشین / تجهیزات",
      fuelLiters: "مصرف شوي ډیزل (لیتر)",
      engineHours: "د انجن ساعتونه",
      moisturePct: "رطوبت %",
      notes: "د شفت یادښتونه",
      submitLog: "د استخراج راپور خوندي کړئ",
      targetProgress: "د ورځني هدف پرمختګ",
      reserves: "اټکلي زېرمه",
      date: "Date",
      crewLeadPlaceholder: "e.g. Eng. Hamidullah",
      notesPlaceholder: "Bench seam quality, dust check, or maintenance note...",
      zoneRequired: "Add a mine zone before recording extraction.",
      saveFailed: "Extraction log could not be saved.",
      fleetUpdateFailed: "Fleet update failed.",
      fleetMaintenanceTitle: "Fleet Preventive Maintenance",
      serviceIntervals: "500-hr Service Intervals",
      fleetTableName: "Fleet maintenance",
      asset: "Asset",
      engineHoursHeader: "Engine Hrs",
      nextService: "Next Service",
      downtimeMonth: "Downtime (Mo)",
      operational: "Operational",
      serviceDue: "Service Due",
      maintenance: "Maintenance",
      down: "Down",
      completeService: "Complete Service",
      logBreakdown: "+{hours}h Breakdown",
      fleetExcavator: "Excavator",
      fleetWheelLoader: "Wheel Loader",
      fleetDumpTruck: "Dump Truck",
      fleetPrimaryCrusher: "Primary Crusher",
      fleetGenerator: "Site Generator",
    },
    audit: {
      title: "نه بدلیدونکی امنیتي او د درغلۍ ضد تفتیش ثبت",
      subtitle:
        "د ټولو کانته ټکټونو، د مدیرانو لغوه تاییدونو او آفلاین همغږیو دایمي تاریخچه.",
      timestamp: "وخت",
      table: "برخه",
      record: "د سند کوډ",
      action: "کړنه",
      summary: "د پېښې لنډیز",
      actor: "کاروونکی",
      restricted:
        "محدود لاسرسی: یوازې د کان مالک، د عملیاتو مدیر او مالي مدیر دا ثبت کتلای شي.",
      noEntries: "د تفتیش پېښې لا نه دي ثبت شوې.",
      actions: {
        INSERT: "جوړ شو",
        VOID_REQUEST: "د لغوه کولو غوښتنه",
        VOID_APPROVE: "لغوه کول تایید شول",
        STATUS_UPDATE: "حالت بدل شو",
        TRANSFER: "لېږد",
        SYNC_RECONCILE: "آفلاین همغږي برابره شوه",
      },
      tables: {
        weighbridge_tickets: "د ترازو ټکټونه",
        extraction_logs: "د استخراج ریکارډونه",
        processing_batches: "د پروسس ډلې",
        financial_ledger: "مالي دفتر",
        hse_incidents: "د HSE پېښې",
        fleet_maintenance: "د وسایطو ساتنه",
        inventory_transfers: "د زېرمو لېږد",
        contracts_invoices: "قراردادونه او بلونه",
        attendance: "حاضري",
      },
    },
    grades: {
      INDUSTRIAL_RAW_ROCK: "صنعتي خامه ډبرینه مالګه",
      REFINED_IODIZED_25KG: "تصفیه شوې ایوډین لرونکې مالګه (۲۵ کیلو)",
      REFINED_IODIZED_50KG: "تصفیه شوې ایوډین لرونکې مالګه (۵۰ کیلو)",
      REFINED_IODIZED_1KG: "پرچون تصفیه شوې مالګه (۱ کیلو)",
      LIVESTOCK_SALT_BLOCK: "د مالدارۍ مالګې بلاکونه",
      DEICING_CHEMICAL: "کیمیاوي / د سړک یخ ویلي کولو مالګه",
    },
    destinations: {
      HERAT_LOCAL: "د هرات محلي بازار",
      DOMESTIC_PROVINCE: "کورني ولایتونه",
      ISLAM_QALA_EXPORT: "د اسلام‌قلعه سرحد (صادرات)",
      TORGHUNDI_EXPORT: "د تورغندي سرحد (صادرات)",
    },
    methods: {
      ROCK_BLASTING_CUTTING: "د ډبرینې مالګې چاودنه او پرې کول",
      SOLAR_EVAPORATION: "لمریز تبخیر حوضونه",
    },
    common: {
      mt: "ټن",
      kg: "کیلو",
      liters: "لیتر",
      hours: "ساعتونه",
      synced: "همغږی شو",
      pending: "آفلاین صف کې",
      active: "فعال",
      voidPending: "لغوه په تمه",
      voided: "لغوه شوی",
      cash: "نغد",
      bankTransfer: "بانکي انتقال",
      hawala: "حواله",
      noPermission: "ستاسو فعال رول د دې کړنې اجازه نلري.",
      rbacRestricted: "RBAC Restricted",
    },
  },
};
