using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Net.Http;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using System.Threading.Tasks;
using HeratSaltErp.Models;
using Microsoft.Data.Sqlite;

namespace HeratSaltErp.Services;

/// <summary>
/// Local SQLite cache (%LocalAppData%\HeratSaltErp\herat_salt_erp.db), PostgreSQL ledger,
/// Windows DPAPI JWT vault, SHA-256 QR seal generator, and API batch sync client.
/// </summary>
public sealed class ErpDataService
{
    private readonly string _dbPath;
    private readonly string _tokenVaultPath;
    private readonly string _offlineCredentialPath;
    private readonly PostgresLedger _postgres = new();
    private readonly HttpClient _http = new() { Timeout = TimeSpan.FromSeconds(8) };

    public string? SignedInEmail { get; set; }
    public UserRole? SignedInRole { get; set; }
    public bool PostgresConnected => _postgres.IsConnected;
    public string PostgresStatus => _postgres.Status;

    public PostgresAuthResult AuthenticatePostgres(string email, string password) =>
        _postgres.Authenticate(email, password);

    public int NextTicketNumber(IEnumerable<string> existingNumbers) =>
        _postgres.NextTicketSequence(existingNumbers);

    private static readonly JsonSerializerOptions JsonOpts = new() { WriteIndented = false };

    public ErpDataService()
        : this(Path.Combine(
            Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),
            "HeratSaltErp",
            "herat_salt_erp.db"))
    {
    }

    internal ErpDataService(string databasePath)
    {
        var appDir = Path.GetDirectoryName(databasePath)
            ?? throw new ArgumentException("Database path must include a directory.", nameof(databasePath));
        Directory.CreateDirectory(appDir);
        _dbPath = databasePath;
        _tokenVaultPath = Path.Combine(appDir, "dpapi_jwt.bin");
        _offlineCredentialPath = Path.Combine(appDir, "dpapi_offline_credentials.bin");
        EnsureSqliteSchema();
    }

    public string DatabasePath => _dbPath;

    public string BackupDatabaseToDesktop()
    {
        var desktop = Environment.GetFolderPath(Environment.SpecialFolder.DesktopDirectory);
        var backupPath = Path.Combine(desktop, $"HeratSaltErp-Backup-{DateTime.Now:yyyy-MM-dd-HHmm}.db");
        using var source = OpenConnection();
        using var destination = new SqliteConnection($"Data Source={backupPath}");
        destination.Open();
        source.BackupDatabase(destination);
        return backupPath;
    }

    private SqliteConnection OpenConnection()
    {
        var conn = new SqliteConnection($"Data Source={_dbPath}");
        conn.Open();
        return conn;
    }

    private void EnsureSqliteSchema()
    {
        using var conn = OpenConnection();
        using var cmd = conn.CreateCommand();
        cmd.CommandText = @"
            PRAGMA journal_mode = WAL;
            CREATE TABLE IF NOT EXISTS erp_snapshots (
                id INTEGER PRIMARY KEY CHECK (id = 1),
                payload_json TEXT NOT NULL,
                updated_at TEXT NOT NULL
            );
            CREATE TABLE IF NOT EXISTS immutable_audit_trail (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                created_at TEXT NOT NULL,
                table_name TEXT NOT NULL,
                record_ref TEXT NOT NULL,
                action TEXT NOT NULL,
                summary TEXT NOT NULL,
                actor TEXT NOT NULL
            );";
        cmd.ExecuteNonQuery();
    }

    public ErpLocalSnapshot LoadOrSeed()
    {
        try
        {
            using var conn = OpenConnection();
            using var cmd = conn.CreateCommand();
            cmd.CommandText = "SELECT payload_json FROM erp_snapshots WHERE id = 1";
            var raw = cmd.ExecuteScalar() as string;
            if (!string.IsNullOrWhiteSpace(raw))
            {
                var loaded = JsonSerializer.Deserialize<ErpLocalSnapshot>(raw);
                if (loaded is not null && loaded.Zones.Count > 0)
                {
                    loaded.Settings ??= new AppSettings();
                    loaded.Settings.NavigationOrder = DesktopNavigationOrder.Normalize(loaded.Settings.NavigationOrder);
                    if (loaded.Operators.Count == 0) loaded.Operators = BuildSeedSnapshot().Operators;
                    if (loaded.ChartOfAccounts.Count == 0)
                        loaded.ChartOfAccounts = BuildSeedSnapshot().ChartOfAccounts;
                    DropDemo(loaded);
                    _postgres.MergeInto(loaded);
                    return loaded;
                }
            }
        }
        catch { /* fall through to seed */ }

        var seed = BuildSeedSnapshot();
        DropDemo(seed);
        Save(seed);
        _postgres.MergeInto(seed);
        return seed;
    }

    private static void DropDemo(ErpLocalSnapshot snapshot)
    {
        var hadDemo =
            snapshot.WeighbridgeTickets.Any(t => t.TicketNumber.StartsWith("KNT-", StringComparison.OrdinalIgnoreCase)) ||
            snapshot.Customers.Any(c => c.Code == "CUS-EXP-001") ||
            snapshot.FleetAssets.Any(a => a.AssetCode == "EXC-CAT336-02") ||
            snapshot.PayrollRecords.Any(e => e.EmployeeCode == "EMP-GHR-011");
        if (!hadDemo) return;
        snapshot.WeighbridgeTickets.RemoveAll(t => t.TicketNumber.StartsWith("KNT-", StringComparison.OrdinalIgnoreCase));
        snapshot.Customers.RemoveAll(c => !c.Code.StartsWith("CUS-W-", StringComparison.OrdinalIgnoreCase));
        snapshot.Invoices.RemoveAll(i =>
            i.TicketNumber.StartsWith("KNT-", StringComparison.OrdinalIgnoreCase) ||
            i.InvoiceNumber.StartsWith("INV-2026-", StringComparison.OrdinalIgnoreCase));
        snapshot.PayrollRecords.RemoveAll(e => !e.EmployeeCode.StartsWith("EMP-W-", StringComparison.OrdinalIgnoreCase));
        snapshot.MineExpenses.RemoveAll(e => !e.ExpenseCode.StartsWith("WX", StringComparison.OrdinalIgnoreCase));
        snapshot.FinancialLedger.RemoveAll(e =>
            e.ClientSyncId is "a1000000-0000-4000-8000-000000000011" or "a1000000-0000-4000-8000-000000000012");
        snapshot.AuditLogs.RemoveAll(a => a.RecordRef.StartsWith("KNT-", StringComparison.OrdinalIgnoreCase));
        snapshot.ExtractionLogs.Clear();
        snapshot.FleetAssets.Clear();
        snapshot.WarehouseStocks.Clear();
        snapshot.InventoryTransfers.Clear();
        snapshot.ProcessingBatches.Clear();
        snapshot.Contracts.Clear();
        snapshot.SupplierBills.Clear();
        snapshot.MompRoyalties.Clear();
        snapshot.AttendanceRecords.Clear();
        snapshot.PpeIssuances.Clear();
        snapshot.HseIncidents.Clear();
        snapshot.JournalEntries.Clear();
        snapshot.QcLabTests.Clear();
        snapshot.ExportShipments.Clear();
        snapshot.ConsumableItems.Clear();
        snapshot.GovernmentObligations.Clear();
    }

    public void Save(ErpLocalSnapshot snapshot)
    {
        PostgresLedger.EnsureIds(snapshot);
        WriteSqlite(snapshot);
        if (_postgres.Push(snapshot, SignedInEmail, SignedInRole))
            WriteSqlite(snapshot);
    }

    public void SaveLocalPreferences(ErpLocalSnapshot snapshot)
    {
        snapshot.Settings ??= new AppSettings();
        snapshot.Settings.NavigationOrder = DesktopNavigationOrder.Normalize(snapshot.Settings.NavigationOrder);
        WriteSqlite(snapshot);
    }

    private void WriteSqlite(ErpLocalSnapshot snapshot)
    {
        using var conn = OpenConnection();
        using var tx = conn.BeginTransaction();
        using var cmd = conn.CreateCommand();
        cmd.Transaction = tx;
        cmd.CommandText = @"
            INSERT INTO erp_snapshots (id, payload_json, updated_at)
            VALUES (1, $json, $now)
            ON CONFLICT(id) DO UPDATE SET payload_json = excluded.payload_json, updated_at = excluded.updated_at;";
        cmd.Parameters.AddWithValue("$json", JsonSerializer.Serialize(snapshot, JsonOpts));
        cmd.Parameters.AddWithValue("$now", DateTime.UtcNow.ToString("O"));
        cmd.ExecuteNonQuery();
        tx.Commit();
    }

    public void AppendAuditRowSqlite(AuditLogEntry entry)
    {
        try
        {
            using var conn = OpenConnection();
            using var cmd = conn.CreateCommand();
            cmd.CommandText = @"
                INSERT INTO immutable_audit_trail (created_at, table_name, record_ref, action, summary, actor)
                VALUES ($ts, $tbl, $ref, $act, $sum, $actor);";
            cmd.Parameters.AddWithValue("$ts", DateTime.UtcNow.ToString("O"));
            cmd.Parameters.AddWithValue("$tbl", entry.TableName);
            cmd.Parameters.AddWithValue("$ref", entry.RecordRef);
            cmd.Parameters.AddWithValue("$act", entry.Action);
            cmd.Parameters.AddWithValue("$sum", entry.Summary);
            cmd.Parameters.AddWithValue("$actor", entry.Actor);
            cmd.ExecuteNonQuery();
        }
        catch { /* non-fatal */ }
    }

    public static string GenerateSha256QrSeal(string ticketNo, string plate, double netKg, DateTime weighOutAt)
    {
        return PostgresLedger.Seal(ticketNo, plate, netKg, weighOutAt);
    }

    public void SealJwtTokenDpapi(string jwt)
    {
        var bytes = Encoding.UTF8.GetBytes(jwt);
        var protectedBytes = ProtectedData.Protect(bytes, null, DataProtectionScope.CurrentUser);
        File.WriteAllBytes(_tokenVaultPath, protectedBytes);
    }

    public string? ReadJwtTokenDpapi()
    {
        if (!File.Exists(_tokenVaultPath)) return null;
        try
        {
            var protectedBytes = File.ReadAllBytes(_tokenVaultPath);
            var bytes = ProtectedData.Unprotect(protectedBytes, null, DataProtectionScope.CurrentUser);
            var token = Encoding.UTF8.GetString(bytes);
            return token.Count(c => c == '.') == 2 ? token : null;
        }
        catch
        {
            return null;
        }
    }

    public void ClearJwtToken()
    {
        if (File.Exists(_tokenVaultPath)) File.Delete(_tokenVaultPath);
    }

    public void CacheOfflineCredential(string email, string password, string fullName, UserRole role)
    {
        try
        {
            var credentials = ReadOfflineCredentials();
            var normalizedEmail = email.Trim().ToLowerInvariant();
            credentials.RemoveAll(item => string.Equals(item.Email, normalizedEmail, StringComparison.OrdinalIgnoreCase));
            var salt = RandomNumberGenerator.GetBytes(16);
            var key = Rfc2898DeriveBytes.Pbkdf2(password, salt, 210_000, HashAlgorithmName.SHA256, 32);
            credentials.Add(new OfflineCredential(
                normalizedEmail, fullName, role, Convert.ToBase64String(salt),
                Convert.ToBase64String(key), DateTimeOffset.UtcNow.AddDays(14)));
            var bytes = JsonSerializer.SerializeToUtf8Bytes(credentials, JsonOpts);
            var protectedBytes = ProtectedData.Protect(bytes, null, DataProtectionScope.CurrentUser);
            var temporaryPath = _offlineCredentialPath + ".tmp";
            File.WriteAllBytes(temporaryPath, protectedBytes);
            File.Move(temporaryPath, _offlineCredentialPath, true);
        }
        catch { }
    }

    public OfflineOperatorSession? VerifyOfflineCredential(string email, string password)
    {
        var normalizedEmail = email.Trim().ToLowerInvariant();
        foreach (var credential in ReadOfflineCredentials())
        {
            if (!string.Equals(credential.Email, normalizedEmail, StringComparison.OrdinalIgnoreCase)
                || credential.ExpiresAt <= DateTimeOffset.UtcNow) continue;
            try
            {
                var salt = Convert.FromBase64String(credential.Salt);
                var expected = Convert.FromBase64String(credential.PasswordHash);
                var actual = Rfc2898DeriveBytes.Pbkdf2(password, salt, 210_000, HashAlgorithmName.SHA256, expected.Length);
                if (CryptographicOperations.FixedTimeEquals(actual, expected))
                    return new OfflineOperatorSession(credential.FullName, credential.Role);
            }
            catch { }
        }
        return null;
    }

    private List<OfflineCredential> ReadOfflineCredentials()
    {
        if (!File.Exists(_offlineCredentialPath)) return new List<OfflineCredential>();
        try
        {
            var protectedBytes = File.ReadAllBytes(_offlineCredentialPath);
            var bytes = ProtectedData.Unprotect(protectedBytes, null, DataProtectionScope.CurrentUser);
            return JsonSerializer.Deserialize<List<OfflineCredential>>(bytes, JsonOpts) ?? new List<OfflineCredential>();
        }
        catch
        {
            return new List<OfflineCredential>();
        }
    }

    public async Task<OperatorSession?> LoginAsync(string apiBaseUrl, string email, string password)
    {
        var response = await _http.PostAsJsonAsync(
            $"{apiBaseUrl.TrimEnd('/')}/api/v1/auth/login",
            new { email, password }
        );
        if (!response.IsSuccessStatusCode) return null;
        var payload = await response.Content.ReadFromJsonAsync<LoginResponse>();
        if (payload?.Token is null || payload.User is null) return null;
        if (!Enum.TryParse<UserRole>(payload.User.Role, out var role)) return null;
        return new OperatorSession(payload.Token, payload.User.FullName, role);
    }

    public async Task<(int Count, string? Error)> SyncPendingRecordsAsync(ErpLocalSnapshot snapshot, string apiBaseUrl)
    {
        var pendingTickets = snapshot.WeighbridgeTickets.Where(t => t.SyncState == "PENDING_SYNC").ToList();
        var pendingExt = snapshot.ExtractionLogs.Where(e => e.SyncState == "PENDING_SYNC").ToList();
        var pendingAtt = snapshot.AttendanceRecords.Where(a => a.SyncState == "PENDING_SYNC").ToList();
        var pendingHse = snapshot.HseIncidents.Where(h => h.SyncState == "PENDING_SYNC").ToList();
        int total = pendingTickets.Count + pendingExt.Count + pendingAtt.Count + pendingHse.Count;
        if (total == 0) return (0, null);

        var token = ReadJwtTokenDpapi();
        if (string.IsNullOrWhiteSpace(token))
            return (0, "Sign in against the API before syncing. Records stay queued.");

        HttpResponseMessage response;
        try
        {
            using var request = new HttpRequestMessage(
                HttpMethod.Post,
                $"{apiBaseUrl.TrimEnd('/')}/api/v1/sync/batch"
            );
            request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", token);
            request.Content = JsonContent.Create(new
            {
                tickets = pendingTickets,
                extractions = pendingExt,
                attendance = pendingAtt,
                hse = pendingHse
            });
            response = await _http.SendAsync(request);
        }
        catch
        {
            return (0, "API unreachable. Records stay queued.");
        }

        if (!response.IsSuccessStatusCode)
            return (0, $"Sync rejected ({(int)response.StatusCode}). Records stay queued.");

        var result = await response.Content.ReadFromJsonAsync<SyncBatchResponse>() ?? new SyncBatchResponse();
        var ticketIds = result.SyncedTicketSyncIds.ToHashSet();
        var extractionIds = result.SyncedExtractionSyncIds.ToHashSet();
        var attendanceIds = result.SyncedAttendanceSyncIds.ToHashSet();
        var hseIds = result.SyncedHseSyncIds.ToHashSet();
        foreach (var t in pendingTickets.Where(t => ticketIds.Contains(t.ClientSyncId))) t.SyncState = "SYNCED";
        foreach (var e in pendingExt.Where(e => extractionIds.Contains(e.ClientSyncId))) e.SyncState = "SYNCED";
        foreach (var a in pendingAtt.Where(a => attendanceIds.Contains(a.ClientSyncId))) a.SyncState = "SYNCED";
        foreach (var h in pendingHse.Where(h => hseIds.Contains(h.ClientSyncId))) h.SyncState = "SYNCED";
        total = ticketIds.Count + extractionIds.Count + attendanceIds.Count + hseIds.Count;

        var audit = new AuditLogEntry
        {
            Timestamp = DateTime.Now.ToString("HH:mm:ss"),
            TableName = "sync_batch",
            RecordRef = "SQLITE-QUEUE",
            Action = "SYNC_RECONCILE",
            Summary = $"Reconciled {total} offline record(s) from local SQLite.",
            Actor = "Windows Sync Engine"
        };
        snapshot.AuditLogs.Insert(0, audit);
        AppendAuditRowSqlite(audit);
        Save(snapshot);
        return (total, null);
    }

    private sealed class LoginResponse
    {
        public string? Token { get; set; }
        public LoginUser? User { get; set; }
    }

    private sealed class LoginUser
    {
        public string FullName { get; set; } = "";
        public string Role { get; set; } = "";
    }

    private sealed class SyncBatchResponse
    {
        public List<string> SyncedTicketSyncIds { get; set; } = new();
        public List<string> SyncedExtractionSyncIds { get; set; } = new();
        public List<string> SyncedAttendanceSyncIds { get; set; } = new();
        public List<string> SyncedHseSyncIds { get; set; } = new();
    }

    public string ExportAuditCsv(ErpLocalSnapshot snapshot)
    {
        var desktop = Environment.GetFolderPath(Environment.SpecialFolder.DesktopDirectory);
        var path = Path.Combine(desktop, $"Herat-Salt-ERP-Audit-{DateTime.Now:yyyy-MM-dd-HHmm}.csv");
        var sb = new StringBuilder();
        sb.AppendLine("Category,Reference,CounterpartyOrZone,QuantityOrAmount,Unit,StatusOrMethod");
        foreach (var t in snapshot.WeighbridgeTickets)
            sb.AppendLine($"WEIGHBRIDGE,\"{t.TicketNumber}\",\"{t.CounterpartyName}\",{t.NetWeightKg / 1000.0:F2},MT,{t.Status}");
        foreach (var f in snapshot.FinancialLedger)
            sb.AppendLine($"{f.EntryType},\"{f.Reference}\",\"{f.Counterparty}\",{f.AmountAfnEquiv:F2},AFN,{f.Method}");
        foreach (var b in snapshot.SupplierBills)
            sb.AppendLine($"SUPPLIER_AP,\"{b.BillNumber}\",\"{b.SupplierName}\",{b.AmountAfn:F2},AFN,{b.Status}");
        foreach (var r in snapshot.MompRoyalties)
            sb.AppendLine($"MOMP_ROYALTY,\"{r.CustomsBorderRef}\",\"{r.PeriodLabel}\",{r.TotalRoyaltyAfn:F2},AFN,{r.Status}");
        foreach (var j in snapshot.JournalEntries)
            sb.AppendLine($"GL_JOURNAL,\"{j.EntryNumber}\",\"DR {j.DebitAccountCode} / CR {j.CreditAccountCode}\",{j.AmountAfn:F2},AFN,\"{j.Memo}\"");
        foreach (var e in snapshot.MineExpenses)
            sb.AppendLine($"MINE_EXPENSE,\"{e.ExpenseCode}\",\"{e.Payee} ({e.Category})\",{e.AmountAfn:F2},AFN,GL-{e.PaymentAccountCode}");
        foreach (var p in snapshot.PayrollRecords)
            sb.AppendLine($"PAYROLL,\"{p.EmployeeCode}\",\"{p.FullName} ({p.RoleTitle})\",{p.NetPayableAfn:F2},AFN,{p.SalaryStatus}");
        foreach (var q in snapshot.QcLabTests)
            sb.AppendLine($"QC_LAB_COA,\"{q.TestCode}\",\"{q.BatchCode} ({q.SaltGrade})\",{q.NaClPurityPct:F1},NaCl%,{q.Status}");
        foreach (var x in snapshot.ExportShipments)
            sb.AppendLine($"EXPORT_CUSTOMS,\"{x.CustomsDeclNo}\",\"{x.BuyerName} ({x.BorderPost})\",{x.TonnageMt:F1},MT,{x.Status}");
        foreach (var g in snapshot.GovernmentObligations)
            sb.AppendLine($"GOV_OBLIGATION,\"{g.ObligationCode}\",\"{g.Title} ({g.MinistryOrAgency})\",{g.PaidOrSpentAfn:F2},AFN,{g.Status} ({g.ProgressPct:F0}%)");
        File.WriteAllText(path, sb.ToString(), Encoding.UTF8);
        return path;
    }

    private static ErpLocalSnapshot BuildSeedSnapshot() => new()
    {
        UsdToAfn = 71.50,
        Settings = new() { ComPort = "COM3", BaudRate = 9600, SyncApiBaseUrl = "http://localhost:3000" },
        Zones = new()
        {
            new() { Code = "GHR-PIT-01", Region = "Ghoryan", NameEn = "Ghoryan North Rock Pit", NameFa = "گودال سنگ نمک شمال غوریان", NamePs = "د غوریان شمالي ډبرین کنده", ZoneType = "PIT", EstimatedReservesMt = 420000, DailyTargetMt = 180, TodayExtractedMt = 148.5 },
            new() { Code = "GHR-TUN-02", Region = "Ghoryan", NameEn = "Ghoryan Deep Seam Tunnel B", NameFa = "تونل رگه عمیق غوریان ب", NamePs = "د غوریان ژور تونل ب", ZoneType = "TUNNEL", EstimatedReservesMt = 285000, DailyTargetMt = 110, TodayExtractedMt = 94.0 },
            new() { Code = "KHS-PAN-03", Region = "Kuhsan", NameEn = "Kuhsan Solar Brine Pan #3", NameFa = "حوضچه تبخیر آفتابی کهسان ۳", NamePs = "د کهسان لمریز تبخیر حوض ۳", ZoneType = "BRINE_PAN", EstimatedReservesMt = 165000, DailyTargetMt = 95, TodayExtractedMt = 82.4 }
        },
        FleetAssets = new()
        {
            new() { AssetCode = "EXC-CAT336-02", Name = "CAT 336D Hydraulic Excavator", Category = "EXCAVATOR", EngineHours = 4892.5, NextServiceHours = 5000, Status = "OPERATIONAL", DowntimeHoursMonth = 2.0, LastServiceDate = "2026-10-22" },
            new() { AssetCode = "LDR-KOM950-01", Name = "Komatsu WA470 Wheel Loader", Category = "LOADER", EngineHours = 3510.0, NextServiceHours = 3500, Status = "SERVICE_DUE", DowntimeHoursMonth = 6.5, LastServiceDate = "2026-09-14" },
            new() { AssetCode = "CRUSH-METSO-01", Name = "Metso Primary Jaw Crusher", Category = "CRUSHER", EngineHours = 6120.0, NextServiceHours = 6500, Status = "OPERATIONAL", DowntimeHoursMonth = 1.5, LastServiceDate = "2026-11-01" },
            new() { AssetCode = "TRK-HINO-05", Name = "Hino 700 25-Ton Dump Truck", Category = "DUMP_TRUCK", EngineHours = 2940.0, NextServiceHours = 3000, Status = "MAINTENANCE", DowntimeHoursMonth = 11.0, LastServiceDate = "2026-10-28" }
        },
        ExtractionLogs = new()
        {
            new() { ZoneCode = "GHR-PIT-01", ShiftCode = "SHIFT_A_DAY", Method = "ROCK_BLASTING_CUTTING", RawTonnageMt = 148.5, CrewLeadName = "Eng. Ahmadullah Noori", EquipmentCode = "EXC-CAT336-02", FuelUsedL = 310, EngineHoursDelta = 7.5 },
            new() { ZoneCode = "GHR-TUN-02", ShiftCode = "SHIFT_A_DAY", Method = "ROCK_BLASTING_CUTTING", RawTonnageMt = 94.0, CrewLeadName = "Zabihullah Karimi", EquipmentCode = "LDR-KOM950-01", FuelUsedL = 220, EngineHoursDelta = 6.8 },
            new() { ZoneCode = "KHS-PAN-03", ShiftCode = "SHIFT_A_DAY", Method = "SOLAR_EVAPORATION", RawTonnageMt = 82.4, CrewLeadName = "Haji Gulabuddin", EquipmentCode = "TRK-HINO-05", FuelUsedL = 145, EngineHoursDelta = 5.5 }
        },
        WeighbridgeTickets = new()
        {
            new() { TicketNumber = "KNT-2026-001842", TruckPlate = "HRT-48291", DriverName = "Mohammad Naser", DriverTazkira = "1398-0402-88412", CounterpartyName = "Khorasan Food Industries (Mashhad)", SaltGrade = "REFINED_IODIZED_25KG", DestinationType = "ISLAM_QALA_EXPORT", GrossWeightKg = 38450, TareWeightKg = 13450, UnitPriceAfnPerMt = 6800, PaymentMethod = "HAWALA", HawalaRef = "Saraf Aria #HW-9921", QrPayloadHash = "8F2A91C4B0E3D7721940A12C", OperatorName = "Fardin Ahmadi" },
            new() { TicketNumber = "KNT-2026-001843", TruckPlate = "HRT-19044", DriverName = "Abdul Qadir", DriverTazkira = "1400-0119-44210", CounterpartyName = "Herat Central Salt Wholesalers", SaltGrade = "INDUSTRIAL_RAW_ROCK", DestinationType = "HERAT_LOCAL", GrossWeightKg = 42100, TareWeightKg = 14100, UnitPriceAfnPerMt = 3200, PaymentMethod = "CASH", QrPayloadHash = "4C7E19D8A2F05B3188C2E019", OperatorName = "Fardin Ahmadi" },
            new() { TicketNumber = "KNT-2026-001844", Status = "VOID_PENDING", TruckPlate = "KBL-77310", DriverName = "Shir Agha", DriverTazkira = "1395-0881-12093", CounterpartyName = "Mazar Livestock Co-op", SaltGrade = "LIVESTOCK_SALT_BLOCK", DestinationType = "TORGHUNDI_EXPORT", GrossWeightKg = 31200, TareWeightKg = 11200, UnitPriceAfnPerMt = 5400, PaymentMethod = "BANK_TRANSFER", VoidReason = "Truck axle hydraulic fault at gate", QrPayloadHash = "9A11D3F7E4C802B516D9F304", OperatorName = "Fardin Ahmadi" }
        },
        WarehouseStocks = new()
        {
            new() { WarehouseCode = "WH-GHR-SITE", WarehouseName = "Ghoryan On-Site Stockpile", SaltGrade = "INDUSTRIAL_RAW_ROCK", QuantityMt = 4820.5, CapacityMt = 15000 },
            new() { WarehouseCode = "WH-HRT-CITY", WarehouseName = "Herat Industrial Park Depot", SaltGrade = "REFINED_IODIZED_25KG", QuantityMt = 440.0, CapacityMt = 6500 },
            new() { WarehouseCode = "WH-ISQ-STG", WarehouseName = "Islam Qala Border Staging", SaltGrade = "LIVESTOCK_SALT_BLOCK", QuantityMt = 290.0, CapacityMt = 2500 }
        },
        InventoryTransfers = new()
        {
            new() { TransferCode = "TRF-2026-0192", TransferType = "TRANSFER", FromWarehouse = "WH-GHR-SITE", ToWarehouse = "WH-HRT-CITY", SaltGrade = "REFINED_IODIZED_25KG", QuantityMt = 65.0, Reason = "Replenish Herat city depot" },
            new() { TransferCode = "ADJ-2026-0044", TransferType = "SHRINKAGE_ADJUSTMENT", FromWarehouse = "WH-GHR-SITE", ToWarehouse = "-", SaltGrade = "INDUSTRIAL_RAW_ROCK", QuantityMt = 8.5, Reason = "Seasonal moisture loss audit" }
        },
        ProcessingBatches = new()
        {
            new() { BatchCode = "PRC-2026-0412", SaltGrade = "REFINED_IODIZED_25KG", WarehouseCode = "WH-HRT-CITY", IntakeMt = 120.0, OutputMt = 105.6, IodinePpm = 42.5 },
            new() { BatchCode = "PRC-2026-0413", SaltGrade = "LIVESTOCK_SALT_BLOCK", WarehouseCode = "WH-ISQ-STG", IntakeMt = 85.0, OutputMt = 78.2, IodinePpm = 0 }
        },
        Customers = new()
        {
            new() { Code = "CUS-EXP-001", CompanyName = "Khorasan Food Industries (Mashhad)", CustomerType = "EXPORT_BUYER", CreditLimitAfn = 2500000, OutstandingAfn = 480000 },
            new() { Code = "CUS-HRT-014", CompanyName = "Herat Central Salt Wholesalers", CustomerType = "WHOLESALER", CreditLimitAfn = 1200000, OutstandingAfn = 195000 },
            new() { Code = "CUS-GOV-003", CompanyName = "Western Provinces Municipal Tender", CustomerType = "GOV_TENDER", CreditLimitAfn = 4000000, OutstandingAfn = 920000 }
        },
        Contracts = new()
        {
            new() { ContractCode = "CTR-EXP-2026-01", CustomerName = "Khorasan Food Industries (Mashhad)", SaltGrade = "REFINED_IODIZED_25KG", ContractedMt = 1500, DeliveredMt = 640, TierPriceAfnPerMt = 6800 },
            new() { ContractCode = "CTR-GOV-2026-04", CustomerName = "Western Provinces Municipal Tender", SaltGrade = "DEICING_CHEMICAL", ContractedMt = 2000, DeliveredMt = 820, TierPriceAfnPerMt = 3600 }
        },
        Invoices = new()
        {
            new() { InvoiceNumber = "INV-2026-0881", TicketNumber = "KNT-2026-001842", CustomerName = "Khorasan Food Industries (Mashhad)", QuantityMt = 25.0, TotalAfn = 170000, PaidAfn = 120000, Status = "PARTIAL" },
            new() { InvoiceNumber = "INV-2026-0882", TicketNumber = "KNT-2026-001843", CustomerName = "Herat Central Salt Wholesalers", QuantityMt = 28.0, TotalAfn = 89600, PaidAfn = 89600, Status = "PAID" }
        },
        SupplierBills = new()
        {
            new() { BillNumber = "AP-2026-301", SupplierName = "Herat Industrial Fuel & Diesel Co.", Category = "DIESEL_FUEL", AmountAfn = 215000, DueDate = "2026-11-28", Status = "UNPAID" },
            new() { BillNumber = "AP-2026-302", SupplierName = "Ariana Woven Polypropylene Bags", Category = "PACKAGING_BAGS", AmountAfn = 84000, DueDate = "2026-12-02", Status = "UNPAID" },
            new() { BillNumber = "AP-2026-303", SupplierName = "Khorasan Potassium Iodate Chem", Category = "POTASSIUM_IODATE", AmountAfn = 128000, DueDate = "2026-11-15", Status = "PAID", PaymentRef = "HW-8841" }
        },
        FinancialLedger = new()
        {
            new() { EntryType = "RECEIVABLE_PAYMENT", Counterparty = "Khorasan Food Industries (Mashhad)", Currency = "USD", Amount = 4500, Method = "HAWALA", Reference = "Saraf Aria #HW-9921-KHR" },
            new() { EntryType = "SUPPLIER_BILL", Counterparty = "Herat Industrial Fuel & Diesel Co.", Currency = "AFN", Amount = 145000, Method = "BANK_TRANSFER", Reference = "AIB-TXN-884120" }
        },
        MompRoyalties = new()
        {
            new() { PeriodLabel = "2026-11 (Current Cycle)", ExtractedMt = 2274.9, ExportedMt = 640.0, CustomsBorderRef = "ISQ-CUS-2026-4410", TotalRoyaltyAfn = 796215, Status = "PENDING" },
            new() { PeriodLabel = "2026-10 (Closed Cycle)", ExtractedMt = 8920.0, ExportedMt = 2150.0, CustomsBorderRef = "ISQ-CUS-2026-3982", TotalRoyaltyAfn = 3122000, Status = "PAID" }
        },
        PayrollRecords = new()
        {
            new() { EmployeeCode = "EMP-GHR-011", FullName = "Eng. Ahmadullah Noori", TazkiraNo = "1391-0512-33104", RoleTitle = "Pit Shift Supervisor", DaysWorked = 26, DailyWageAfn = 950, TonBonusAfn = 6400, AdvancesDeductionAfn = 2000 },
            new() { EmployeeCode = "EMP-GHR-024", FullName = "Zabihullah Karimi", TazkiraNo = "1396-0901-77215", RoleTitle = "CAT 336 Excavator Operator", DaysWorked = 26, DailyWageAfn = 850, TonBonusAfn = 4200, AdvancesDeductionAfn = 0 },
            new() { EmployeeCode = "EMP-KHS-008", FullName = "Haji Gulabuddin", TazkiraNo = "1388-0218-19044", RoleTitle = "Solar Brine Pan Lead", DaysWorked = 25, DailyWageAfn = 700, TonBonusAfn = 3100, AdvancesDeductionAfn = 1500 },
            new() { EmployeeCode = "EMP-KNT-002", FullName = "Fardin Ahmadi", TazkiraNo = "1399-1104-60122", RoleTitle = "Weighbridge (Kanta) Clerk", DaysWorked = 26, DailyWageAfn = 680, TonBonusAfn = 0, AdvancesDeductionAfn = 1000 }
        },
        AttendanceRecords = new()
        {
            new() { EmployeeCode = "EMP-GHR-011", FullName = "Eng. Ahmadullah Noori", ShiftCode = "SHIFT_A_DAY", Method = "BIOMETRIC_FINGERPRINT", CheckInTime = "05:55:00", Status = "PRESENT" },
            new() { EmployeeCode = "EMP-GHR-024", FullName = "Zabihullah Karimi", ShiftCode = "SHIFT_A_DAY", Method = "TAZKIRA_RFID", CheckInTime = "06:04:00", Status = "PRESENT" }
        },
        PpeIssuances = new()
        {
            new() { EmployeeCode = "EMP-GHR-011", FullName = "Eng. Ahmadullah Noori", Items = "N95 Dust Respirator (x5), Hard Hat, Safety Boots", IssuedDate = "2026-11-15", Inspector = "Dr. Zabiullah Rahimi" },
            new() { EmployeeCode = "EMP-KHS-008", FullName = "Haji Gulabuddin", Items = "UV Polarized Goggles, Salt-Resistant Rubber Boots", IssuedDate = "2026-11-16", Inspector = "Dr. Zabiullah Rahimi" }
        },
        HseIncidents = new()
        {
            new() { ZoneCode = "GHR-TUN-02", IncidentType = "DUST_EXCEEDANCE", Severity = "LOW", Description = "Routine PM10 check after blasting; misting fans activated.", PpeCompliant = true },
            new() { ZoneCode = "GHR-PIT-01", IncidentType = "NEAR_MISS", Severity = "MEDIUM", Description = "Dump truck reversing alarm replaced during Shift A inspection.", PpeCompliant = true }
        },
        Operators = new()
        {
            new() { Email = "owner@heratsalt.af", FullName = "Abdul Hameed Faizi", Role = UserRole.MINE_OWNER, IsActive = true },
            new() { Email = "ops@heratsalt.af", FullName = "Eng. Ahmadullah Noori", Role = UserRole.SITE_OPS_MANAGER, IsActive = true },
            new() { Email = "kanta@heratsalt.af", FullName = "Fardin Ahmadi", Role = UserRole.WEIGHBRIDGE_CLERK, IsActive = true },
            new() { Email = "warehouse@heratsalt.af", FullName = "Eng. Jawid Sadat", Role = UserRole.WAREHOUSE_OFFICER, IsActive = true },
            new() { Email = "finance@heratsalt.af", FullName = "Mirwais Sultani", Role = UserRole.FINANCE_OFFICER, IsActive = true },
            new() { Email = "hse@heratsalt.af", FullName = "Dr. Zabiullah Rahimi", Role = UserRole.HSE_COMPLIANCE_OFFICER, IsActive = true }
        },
        ChartOfAccounts = new()
        {
            new() { Code = "1000", Name = "Herat Cash Desk (AFN)", AccountType = "ASSET", TotalDebitAfn = 2489600, TotalCreditAfn = 145000 },
            new() { Code = "1010", Name = "Azizi / AIB Corporate Bank", AccountType = "ASSET", TotalDebitAfn = 7650000, TotalCreditAfn = 3122000 },
            new() { Code = "1020", Name = "Hawala Saraf Clearing", AccountType = "ASSET", TotalDebitAfn = 1321750, TotalCreditAfn = 128000 },
            new() { Code = "1200", Name = "Accounts Receivable (Buyers)", AccountType = "ASSET", TotalDebitAfn = 1916750, TotalCreditAfn = 321750 },
            new() { Code = "1300", Name = "Salt Stockpile & Inventory", AccountType = "ASSET", TotalDebitAfn = 3500000, TotalCreditAfn = 0 },
            new() { Code = "2000", Name = "Accounts Payable (Suppliers)", AccountType = "LIABILITY", TotalDebitAfn = 128000, TotalCreditAfn = 427000 },
            new() { Code = "2100", Name = "MoMP Royalty Payable", AccountType = "LIABILITY", TotalDebitAfn = 3122000, TotalCreditAfn = 3918215 },
            new() { Code = "2200", Name = "Workforce Payroll Payable", AccountType = "LIABILITY", TotalDebitAfn = 0, TotalCreditAfn = 96580 },
            new() { Code = "3000", Name = "Owner Capital & Equity", AccountType = "EQUITY", TotalDebitAfn = 0, TotalCreditAfn = 10000000 },
            new() { Code = "4000", Name = "Salt Sales Revenue", AccountType = "REVENUE", TotalDebitAfn = 0, TotalCreditAfn = 5456350 },
            new() { Code = "5000", Name = "Extraction & Diesel COGS", AccountType = "EXPENSE", TotalDebitAfn = 360000, TotalCreditAfn = 0 },
            new() { Code = "5100", Name = "Processing, Iodine & Bags", AccountType = "EXPENSE", TotalDebitAfn = 212000, TotalCreditAfn = 0 },
            new() { Code = "5200", Name = "MoMP Royalty & Freight Exp.", AccountType = "EXPENSE", TotalDebitAfn = 2914795, TotalCreditAfn = 0 }
        },
        JournalEntries = new()
        {
            new() { EntryNumber = "JE-2026-0004", Date = "2026-11-18 08:30", DebitAccountCode = "5000", DebitAccountName = "Extraction & Diesel COGS", CreditAccountCode = "1000", CreditAccountName = "Herat Cash Desk (AFN)", AmountAfn = 145000, Memo = "Diesel fuel settlement — Herat Industrial Fuel Co.", PostedBy = "Finance Officer" },
            new() { EntryNumber = "JE-2026-0003", Date = "2026-11-18 08:00", DebitAccountCode = "1020", DebitAccountName = "Hawala Saraf Clearing", CreditAccountCode = "1200", CreditAccountName = "Accounts Receivable (Buyers)", AmountAfn = 321750, Memo = "Khorasan Food Industries ($4,500 Hawala #HW-9921)", PostedBy = "Finance Officer" },
            new() { EntryNumber = "JE-2026-0002", Date = "2026-11-18 07:50", DebitAccountCode = "1200", DebitAccountName = "Accounts Receivable (Buyers)", CreditAccountCode = "4000", CreditAccountName = "Salt Sales Revenue", AmountAfn = 170000, Memo = "Kanta Dispatch KNT-2026-001842 (25 MT Refined Iodized)", PostedBy = "System Auto-Post" },
            new() { EntryNumber = "JE-2026-0001", Date = "2026-11-01 08:00", DebitAccountCode = "1010", DebitAccountName = "Azizi / AIB Corporate Bank", CreditAccountCode = "3000", CreditAccountName = "Owner Capital & Equity", AmountAfn = 4200000, Memo = "Opening capital & mine operating liquidity", PostedBy = "Mine Owner" }
        },
        QcLabTests = new()
        {
            new() { TestCode = "COA-2026-0218", BatchCode = "PRC-2026-0412", SaltGrade = "REFINED_IODIZED_25KG", NaClPurityPct = 98.8, MoisturePct = 1.2, IodinePpm = 42.5, InsolublePct = 0.18, Status = "PASS_FOOD_GRADE", TestedBy = "Dr. Zabiullah Rahimi", TestedAt = "2026-11-18 07:15" },
            new() { TestCode = "COA-2026-0217", BatchCode = "PRC-2026-0413", SaltGrade = "LIVESTOCK_SALT_BLOCK", NaClPurityPct = 95.4, MoisturePct = 2.6, IodinePpm = 0, InsolublePct = 0.85, Status = "PASS_INDUSTRIAL", TestedBy = "Dr. Zabiullah Rahimi", TestedAt = "2026-11-17 15:40" },
            new() { TestCode = "COA-2026-0216", BatchCode = "PRC-2026-0411", SaltGrade = "REFINED_IODIZED_1KG", NaClPurityPct = 99.1, MoisturePct = 0.9, IodinePpm = 38.0, InsolublePct = 0.12, Status = "PASS_FOOD_GRADE", TestedBy = "Eng. Jawid Sadat", TestedAt = "2026-11-16 11:20" }
        },
        ExportShipments = new()
        {
            new() { ShipmentCode = "EXP-2026-0114", CustomsDeclNo = "ISQ-ASY-2026-8841", BorderPost = "ISLAM_QALA_EXPORT", BuyerName = "Khorasan Food Industries (Mashhad)", TruckPlate = "HRT-48291", TonnageMt = 25.0, FreightCostAfn = 19500, Status = "BORDER_CLEARED", UpdatedAt = "2026-11-18 09:10" },
            new() { ShipmentCode = "EXP-2026-0115", CustomsDeclNo = "TRG-ASY-2026-3310", BorderPost = "TORGHUNDI_EXPORT", BuyerName = "Turkmen Agro-Livestock Corp.", TruckPlate = "HRT-62910", TonnageMt = 28.0, FreightCostAfn = 24600, Status = "IN_TRANSIT", UpdatedAt = "2026-11-18 08:40" },
            new() { ShipmentCode = "EXP-2026-0116", CustomsDeclNo = "ISQ-ASY-2026-8852", BorderPost = "ISLAM_QALA_EXPORT", BuyerName = "Khorasan Food Industries (Mashhad)", TruckPlate = "HRT-30912", TonnageMt = 26.5, FreightCostAfn = 20500, Status = "AT_MINE", UpdatedAt = "2026-11-18 09:45" }
        },
        ConsumableItems = new()
        {
            new() { SkuCode = "STR-DSL-001", ItemName = "Main Site Diesel Tank (Ghoryan)", Category = "DIESEL_FUEL", Unit = "Liters", StockQty = 8400, ReorderLevel = 5000, UnitCostAfn = 68 },
            new() { SkuCode = "STR-BAG-025", ItemName = "25kg Woven Polypropylene Salt Bags", Category = "PACKAGING_BAGS", Unit = "Bags", StockQty = 14200, ReorderLevel = 10000, UnitCostAfn = 11.5 },
            new() { SkuCode = "STR-KIO-003", ItemName = "Potassium Iodate (KIO3) Food-Grade", Category = "POTASSIUM_IODATE", Unit = "kg", StockQty = 38, ReorderLevel = 50, UnitCostAfn = 4200 },
            new() { SkuCode = "STR-EXP-009", ItemName = "ANFO Blasting Compound (MoI Custody)", Category = "EXPLOSIVES", Unit = "kg", StockQty = 620, ReorderLevel = 400, UnitCostAfn = 210 },
            new() { SkuCode = "STR-PRT-336", ItemName = "CAT 336D Hydraulic Filter & Seals Kit", Category = "SPARE_PARTS", Unit = "Kits", StockQty = 2, ReorderLevel = 3, UnitCostAfn = 18500 }
        },
        MineExpenses = new()
        {
            new() { ExpenseCode = "EXP-OP-0412", Date = "2026-11-18 08:15", Category = "CREW_FOOD_CAMP", Description = "Daily Ghoryan pit crew kitchen & camp rations (45 workers)", Payee = "Haji Noor Ahmad Catering", AmountAfn = 18500, PaymentAccountCode = "1000", ReceiptRef = "RCP-8812", RecordedBy = "Site Ops Manager" },
            new() { ExpenseCode = "EXP-OP-0411", Date = "2026-11-17 16:40", Category = "EQUIPMENT_REPAIR", Description = "Emergency hydraulic hose replacement on Komatsu WA470", Payee = "Herat Heavy Hydraulics", AmountAfn = 32400, PaymentAccountCode = "1000", ReceiptRef = "RCP-8794", RecordedBy = "Finance Officer" },
            new() { ExpenseCode = "EXP-OP-0410", Date = "2026-11-17 11:20", Category = "DIESEL_GENERATOR", Description = "Camp & Iodization Plant 150kVA generator diesel refill", Payee = "Ghoryan Fuel Station", AmountAfn = 24000, PaymentAccountCode = "1000", ReceiptRef = "RCP-8788", RecordedBy = "Site Ops Manager" },
            new() { ExpenseCode = "EXP-OP-0409", Date = "2026-11-16 14:05", Category = "ROAD_TOLL_CUSTOMS", Description = "Herat–Islam Qala highway weigh-station & municipal tolls", Payee = "Herat Transport Union", AmountAfn = 9500, PaymentAccountCode = "1020", ReceiptRef = "HW-TOLL-19", RecordedBy = "Finance Officer" }
        },
        GovernmentObligations = new()
        {
            new() { ObligationCode = "GOV-001", Title = "Annual Surface Rent / Mining Area Lease", ObligationType = "CASH_PAYMENT", Category = "SURFACE_RENT", MinistryOrAgency = "MoMP (Mining Cadastre)", BudgetOrDueAfn = 650000, PaidOrSpentAfn = 650000, DueDate = "2026-12-31", Status = "COMPLETED", ReferenceDoc = "MOMP-SR-2026-114" },
            new() { ObligationCode = "GOV-002", Title = "Ghoryan Village Primary School & Water Well Build", ObligationType = "BUILD_PROJECT", Category = "COMMUNITY_BUILD", MinistryOrAgency = "Provincial Gov / Community CSR", BudgetOrDueAfn = 2400000, PaidOrSpentAfn = 1450000, DueDate = "2027-03-20", Status = "IN_PROGRESS", ReferenceDoc = "CSR-GHR-2026-02" },
            new() { ObligationCode = "GOV-003", Title = "12km Public Mine-to-Highway Access Road Grading", ObligationType = "BUILD_PROJECT", Category = "ROAD_INFRASTRUCTURE", MinistryOrAgency = "Ministry of Public Works / MoMP", BudgetOrDueAfn = 1850000, PaidOrSpentAfn = 920000, DueDate = "2027-02-15", Status = "IN_PROGRESS", ReferenceDoc = "MPW-RD-2026-08" },
            new() { ObligationCode = "GOV-004", Title = "Environmental Rehabilitation & Dust Mitigation Bond", ObligationType = "CASH_PAYMENT", Category = "ENV_RECLAMATION", MinistryOrAgency = "NEPA / MoMP", BudgetOrDueAfn = 900000, PaidOrSpentAfn = 450000, DueDate = "2026-12-15", Status = "IN_PROGRESS", ReferenceDoc = "NEPA-ENV-2026-41" },
            new() { ObligationCode = "GOV-005", Title = "Quarterly Business Receipts Tax (BRT) & Mustofiat Filing", ObligationType = "CASH_PAYMENT", Category = "BRT_TAX", MinistryOrAgency = "MoF / Herat Mustofiat", BudgetOrDueAfn = 540000, PaidOrSpentAfn = 270000, DueDate = "2026-11-30", Status = "IN_PROGRESS", ReferenceDoc = "MOF-BRT-Q4-2026" },
            new() { ObligationCode = "GOV-006", Title = "Mine Perimeter Security & Protection Post Support", ObligationType = "CASH_PAYMENT", Category = "SITE_SECURITY_GOV", MinistryOrAgency = "MoI / Provincial Security", BudgetOrDueAfn = 480000, PaidOrSpentAfn = 360000, DueDate = "2026-12-05", Status = "IN_PROGRESS", ReferenceDoc = "MOI-SEC-2026-19" },
            new() { ObligationCode = "GOV-007", Title = "Local Afghan Mining Workforce Training & Clinic Support", ObligationType = "BUILD_PROJECT", Category = "TRAINING_FUND", MinistryOrAgency = "MoMP Social Services", BudgetOrDueAfn = 750000, PaidOrSpentAfn = 250000, DueDate = "2027-01-30", Status = "IN_PROGRESS", ReferenceDoc = "MOMP-SOC-2026-07" }
        },
        AuditLogs = new()
        {
            new() { Timestamp = "08:54:00", TableName = "weighbridge_tickets", RecordRef = "KNT-2026-001844", Action = "VOID_REQUEST", Summary = "Clerk requested void: Truck axle hydraulic fault.", Actor = "Fardin Ahmadi" },
            new() { Timestamp = "07:45:12", TableName = "weighbridge_tickets", RecordRef = "KNT-2026-001842", Action = "INSERT", Summary = "Issued 25.00 MT Refined Iodized (Islam Qala Export)", Actor = "Fardin Ahmadi" }
        }
    };
}

public sealed record OperatorSession(string Token, string FullName, UserRole Role);
public sealed record OfflineOperatorSession(string FullName, UserRole Role);
internal sealed record OfflineCredential(
    string Email, string FullName, UserRole Role, string Salt, string PasswordHash, DateTimeOffset ExpiresAt);
