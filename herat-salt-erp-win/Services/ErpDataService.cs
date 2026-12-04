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
        string? raw;
        try
        {
            using var conn = OpenConnection();
            using var cmd = conn.CreateCommand();
            cmd.CommandText = "SELECT payload_json FROM erp_snapshots WHERE id = 1";
            raw = cmd.ExecuteScalar() as string;
        }
        catch (Exception ex)
        {
            // Never replace an unreadable snapshot with bootstrap data: that would
            // silently discard the operator's ledger. Fail loudly instead.
            throw new InvalidOperationException(
                $"Cannot read the local ERP snapshot at {_dbPath}. The file was left untouched.", ex);
        }

        if (!string.IsNullOrWhiteSpace(raw))
        {
            ErpLocalSnapshot loaded;
            try
            {
                loaded = JsonSerializer.Deserialize<ErpLocalSnapshot>(raw)
                    ?? throw new InvalidOperationException("Snapshot payload deserialized to null.");
            }
            catch (Exception ex)
            {
                throw new InvalidOperationException(
                    $"The local ERP snapshot at {_dbPath} is corrupt and was left untouched. " +
                    "Restore a backup or delete the file to start from bootstrap data.", ex);
            }

            loaded.Settings ??= new AppSettings();
            loaded.Settings.NavigationOrder = DesktopNavigationOrder.Normalize(loaded.Settings.NavigationOrder);
            var bootstrap = BuildBootstrapSnapshot();
            if (loaded.Operators.Count == 0) loaded.Operators = bootstrap.Operators;
            if (loaded.ChartOfAccounts.Count == 0) loaded.ChartOfAccounts = bootstrap.ChartOfAccounts;
            if (loaded.Zones.Count == 0) loaded.Zones = bootstrap.Zones;
            _postgres.MergeInto(loaded);
            return loaded;
        }

        var seed = BuildBootstrapSnapshot();
        Save(seed);
        _postgres.MergeInto(seed);
        return seed;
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
            sb.AppendLine(CsvRow("WEIGHBRIDGE", t.TicketNumber, t.CounterpartyName, (t.NetWeightKg / 1000.0).ToString("F2"), "MT", t.Status));
        foreach (var f in snapshot.FinancialLedger)
            sb.AppendLine(CsvRow(f.EntryType, f.Reference, f.Counterparty, f.AmountAfnEquiv.ToString("F2"), "AFN", f.Method));
        foreach (var b in snapshot.SupplierBills)
            sb.AppendLine(CsvRow("SUPPLIER_AP", b.BillNumber, b.SupplierName, b.AmountAfn.ToString("F2"), "AFN", b.Status));
        foreach (var r in snapshot.MompRoyalties)
            sb.AppendLine(CsvRow("MOMP_ROYALTY", r.CustomsBorderRef, r.PeriodLabel, r.TotalRoyaltyAfn.ToString("F2"), "AFN", r.Status));
        foreach (var j in snapshot.JournalEntries)
            sb.AppendLine(CsvRow("GL_JOURNAL", j.EntryNumber, $"DR {j.DebitAccountCode} / CR {j.CreditAccountCode}", j.AmountAfn.ToString("F2"), "AFN", j.Memo));
        foreach (var e in snapshot.MineExpenses)
            sb.AppendLine(CsvRow("MINE_EXPENSE", e.ExpenseCode, $"{e.Payee} ({e.Category})", e.AmountAfn.ToString("F2"), "AFN", $"GL-{e.PaymentAccountCode}"));
        foreach (var p in snapshot.PayrollRecords)
            sb.AppendLine(CsvRow("PAYROLL", p.EmployeeCode, $"{p.FullName} ({p.RoleTitle})", p.NetPayableAfn.ToString("F2"), "AFN", p.SalaryStatus));
        foreach (var q in snapshot.QcLabTests)
            sb.AppendLine(CsvRow("QC_LAB_COA", q.TestCode, $"{q.BatchCode} ({q.SaltGrade})", q.NaClPurityPct.ToString("F1"), "NaCl%", q.Status));
        foreach (var x in snapshot.ExportShipments)
            sb.AppendLine(CsvRow("EXPORT_CUSTOMS", x.CustomsDeclNo, $"{x.BuyerName} ({x.BorderPost})", x.TonnageMt.ToString("F1"), "MT", x.Status));
        foreach (var g in snapshot.GovernmentObligations)
            sb.AppendLine(CsvRow("GOV_OBLIGATION", g.ObligationCode, $"{g.Title} ({g.MinistryOrAgency})", g.PaidOrSpentAfn.ToString("F2"), "AFN", $"{g.Status} ({g.ProgressPct:F0}%)"));
        File.WriteAllText(path, sb.ToString(), Encoding.UTF8);
        return path;
    }

    /// <summary>
    /// Builds one RFC 4180 row. Fields are always quoted, embedded quotes are doubled,
    /// and a leading =, +, -, @, tab, or CR is prefixed with an apostrophe so a
    /// spreadsheet cannot evaluate the cell as a formula.
    /// </summary>
    internal static string CsvRow(params string?[] fields)
    {
        var cells = new string[fields.Length];
        for (var i = 0; i < fields.Length; i++)
        {
            var value = fields[i] ?? "";
            if (value.Length > 0 && value[0] is '=' or '+' or '-' or '@' or '\t' or '\r')
                value = "'" + value;
            cells[i] = "\"" + value.Replace("\"", "\"\"") + "\"";
        }
        return string.Join(",", cells);
    }

    /// <summary>
    /// Reference data only: mine zones, warehouse locations, the equipment registry,
    /// the operator roster, and the chart of accounts. No transactional rows are
    /// seeded, so a fresh install never shows fabricated tickets, stock, or payroll.
    /// </summary>
    private static ErpLocalSnapshot BuildBootstrapSnapshot() => new()
    {
        UsdToAfn = 71.50,
        Settings = new() { ComPort = "COM3", BaudRate = 9600, SyncApiBaseUrl = "http://localhost:3000" },
        Zones = new()
        {
            new() { Code = "GHR-PIT-01", Region = "Ghoryan", NameEn = "Ghoryan North Rock Pit", NameFa = "گودال سنگ نمک شمال غوریان", NamePs = "د غوریان شمالي ډبرین کنده", ZoneType = "PIT", EstimatedReservesMt = 420000, DailyTargetMt = 180, TodayExtractedMt = 0 },
            new() { Code = "GHR-TUN-02", Region = "Ghoryan", NameEn = "Ghoryan Deep Seam Tunnel B", NameFa = "تونل رگه عمیق غوریان ب", NamePs = "د غوریان ژور تونل ب", ZoneType = "TUNNEL", EstimatedReservesMt = 285000, DailyTargetMt = 110, TodayExtractedMt = 0 },
            new() { Code = "KHS-PAN-03", Region = "Kuhsan", NameEn = "Kuhsan Solar Brine Pan #3", NameFa = "حوضچه تبخیر آفتابی کهسان ۳", NamePs = "د کهسان لمریز تبخیر حوض ۳", ZoneType = "BRINE_PAN", EstimatedReservesMt = 165000, DailyTargetMt = 95, TodayExtractedMt = 0 }
        },
        FleetAssets = new()
        {
            new() { AssetCode = "EXC-CAT336-02", Name = "CAT 336D Hydraulic Excavator", Category = "EXCAVATOR", Status = "OPERATIONAL" },
            new() { AssetCode = "LDR-KOM950-01", Name = "Komatsu WA470 Wheel Loader", Category = "LOADER", Status = "OPERATIONAL" },
            new() { AssetCode = "CRUSH-METSO-01", Name = "Metso Primary Jaw Crusher", Category = "CRUSHER", Status = "OPERATIONAL" },
            new() { AssetCode = "TRK-HINO-05", Name = "Hino 700 25-Ton Dump Truck", Category = "DUMP_TRUCK", Status = "OPERATIONAL" }
        },
        WarehouseStocks = new()
        {
            new() { WarehouseCode = "WH-GHR-SITE", WarehouseName = "Ghoryan On-Site Stockpile", SaltGrade = "INDUSTRIAL_RAW_ROCK", QuantityMt = 0, CapacityMt = 15000 },
            new() { WarehouseCode = "WH-HRT-CITY", WarehouseName = "Herat Industrial Park Depot", SaltGrade = "REFINED_IODIZED_25KG", QuantityMt = 0, CapacityMt = 6500 },
            new() { WarehouseCode = "WH-ISQ-STG", WarehouseName = "Islam Qala Border Staging", SaltGrade = "LIVESTOCK_SALT_BLOCK", QuantityMt = 0, CapacityMt = 2500 }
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
            new() { Code = "1000", Name = "Herat Cash Desk (AFN)", AccountType = "ASSET" },
            new() { Code = "1010", Name = "Azizi / AIB Corporate Bank", AccountType = "ASSET" },
            new() { Code = "1020", Name = "Hawala Saraf Clearing", AccountType = "ASSET" },
            new() { Code = "1200", Name = "Accounts Receivable (Buyers)", AccountType = "ASSET" },
            new() { Code = "1300", Name = "Salt Stockpile & Inventory", AccountType = "ASSET" },
            new() { Code = "2000", Name = "Accounts Payable (Suppliers)", AccountType = "LIABILITY" },
            new() { Code = "2100", Name = "MoMP Royalty Payable", AccountType = "LIABILITY" },
            new() { Code = "2200", Name = "Workforce Payroll Payable", AccountType = "LIABILITY" },
            new() { Code = "3000", Name = "Owner Capital & Equity", AccountType = "EQUITY" },
            new() { Code = "4000", Name = "Salt Sales Revenue", AccountType = "REVENUE" },
            new() { Code = "5000", Name = "Extraction & Diesel COGS", AccountType = "EXPENSE" },
            new() { Code = "5100", Name = "Processing, Iodine & Bags", AccountType = "EXPENSE" },
            new() { Code = "5200", Name = "MoMP Royalty & Freight Exp.", AccountType = "EXPENSE" }
        }
    };
}

public sealed record OperatorSession(string Token, string FullName, UserRole Role);
public sealed record OfflineOperatorSession(string FullName, UserRole Role);
internal sealed record OfflineCredential(
    string Email, string FullName, UserRole Role, string Salt, string PasswordHash, DateTimeOffset ExpiresAt);