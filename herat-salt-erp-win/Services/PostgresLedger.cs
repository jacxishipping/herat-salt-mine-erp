using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Security.Cryptography;
using System.Text;
using HeratSaltErp.Models;
using Npgsql;
using NpgsqlTypes;

namespace HeratSaltErp.Services;

public readonly record struct PostgresAuthResult(bool Available, bool Accepted, string FullName, UserRole Role);

/// <summary>
/// Reads and writes the operational ledger in the same PostgreSQL database as the web ERP.
/// SQLite remains the offline copy. A failed database call never blocks a local save.
/// </summary>
public sealed partial class PostgresLedger
{
    private static readonly string? ConnectionString = ResolveConnectionString();
    private static readonly HashSet<string> Directions = new(StringComparer.Ordinal) { "INBOUND_SUPPLY", "OUTBOUND_DISPATCH" };
    private static readonly HashSet<string> Statuses = new(StringComparer.Ordinal) { "ACTIVE", "VOID_PENDING", "VOIDED" };
    private static readonly HashSet<string> Grades = new(StringComparer.Ordinal)
    {
        "INDUSTRIAL_RAW_ROCK", "REFINED_IODIZED_25KG", "REFINED_IODIZED_50KG",
        "REFINED_IODIZED_1KG", "LIVESTOCK_SALT_BLOCK", "DEICING_CHEMICAL"
    };
    private static readonly HashSet<string> Destinations = new(StringComparer.Ordinal)
    {
        "HERAT_LOCAL", "DOMESTIC_PROVINCE", "ISLAM_QALA_EXPORT", "TORGHUNDI_EXPORT"
    };
    private static readonly HashSet<string> Methods = new(StringComparer.Ordinal) { "ROCK_BLASTING_CUTTING", "SOLAR_EVAPORATION" };

    private readonly Dictionary<string, Guid> _userIds = new(StringComparer.OrdinalIgnoreCase);
    private readonly Dictionary<string, Guid> _zoneIds = new(StringComparer.OrdinalIgnoreCase);

    public bool IsConnected { get; private set; }
    public string Status { get; private set; } = ConnectionString is null ? "PostgreSQL not configured" : "PostgreSQL configured";
    public string? LastError { get; private set; }

    public static void EnsureIds(ErpLocalSnapshot snapshot)
    {
        foreach (var ticket in snapshot.WeighbridgeTickets)
        {
            if (CanonicalTickets.TryGetValue(ticket.TicketNumber, out var canonical))
                ticket.ClientSyncId = canonical;
            else if (!Guid.TryParse(ticket.ClientSyncId, out _))
                ticket.ClientSyncId = Guid.NewGuid().ToString();
        }
        foreach (var log in snapshot.ExtractionLogs)
        {
            if (log.CrewLeadName.StartsWith("Eng. Ahmadullah", StringComparison.Ordinal))
                log.ClientSyncId = "c1010000-0000-4000-8000-000000000101";
            else if (log.CrewLeadName.StartsWith("Zabihullah", StringComparison.Ordinal))
                log.ClientSyncId = "c1010000-0000-4000-8000-000000000102";
            else if (log.CrewLeadName.StartsWith("Haji Gulabuddin", StringComparison.Ordinal))
                log.ClientSyncId = "c1010000-0000-4000-8000-000000000103";
            else if (!Guid.TryParse(log.ClientSyncId, out _))
                log.ClientSyncId = Guid.NewGuid().ToString();
        }
        foreach (var entry in snapshot.FinancialLedger)
        {
            var reference = entry.Reference ?? "";
            if (reference.Contains("HW-9921", StringComparison.Ordinal))
                entry.ClientSyncId = "a1000000-0000-4000-8000-000000000011";
            else if (reference.Contains("884120", StringComparison.Ordinal))
                entry.ClientSyncId = "a1000000-0000-4000-8000-000000000012";
            else if (!Guid.TryParse(entry.ClientSyncId, out _))
                entry.ClientSyncId = DeterministicGuid($"finance:{entry.EntryType}:{entry.Counterparty}:{entry.Amount}:{entry.RecordedAt:O}:{reference}").ToString();
        }
        foreach (var incident in snapshot.HseIncidents)
        {
            if (incident.Description.Contains("PM10", StringComparison.Ordinal))
                incident.ClientSyncId = "b2010000-0000-4000-8000-000000000301";
            else if (incident.Description.Contains("reversing", StringComparison.OrdinalIgnoreCase))
                incident.ClientSyncId = "b2010000-0000-4000-8000-000000000302";
            else if (!Guid.TryParse(incident.ClientSyncId, out _))
                incident.ClientSyncId = Guid.NewGuid().ToString();
        }
    }

    private static readonly Dictionary<string, string> CanonicalTickets = new(StringComparer.Ordinal)
    {
        ["KNT-2026-001842"] = "d2010000-0000-4000-8000-000000000201",
        ["KNT-2026-001843"] = "d2010000-0000-4000-8000-000000000202",
        ["KNT-2026-001844"] = "d2010000-0000-4000-8000-000000000203",
    };

    private static Guid DeterministicGuid(string key)
    {
        var hash = SHA256.HashData(Encoding.UTF8.GetBytes(key));
        hash[6] = (byte)((hash[6] & 0x0f) | 0x40);
        hash[8] = (byte)((hash[8] & 0x3f) | 0x80);
        var bytes = hash.AsSpan(0, 16).ToArray();
        return new Guid(bytes);
    }

    public void MergeInto(ErpLocalSnapshot snapshot)
    {
        try
        {
            using var conn = Open();
            if (conn is null) return;
            MergeUsers(conn, snapshot);
            MergeZones(conn, snapshot);
            MergeRate(conn, snapshot);
            MergeExtractions(conn, snapshot);
            MergeTickets(conn, snapshot);
            MergeModules(conn, snapshot);
        }
        catch (Exception ex)
        {
            Fail(ex);
        }
    }

    public bool Push(ErpLocalSnapshot snapshot, string? signedInEmail, UserRole? signedInRole = null)
    {
        var changed = false;
        try
        {
            using var conn = Open();
            if (conn is null) return false;
            Guid operatorId;
            try
            {
                operatorId = RequireUser(conn, signedInEmail);
            }
            catch (Exception ex)
            {
                Fail(ex);
                return false;
            }

            foreach (var ticket in snapshot.WeighbridgeTickets)
            {
                if (PushTicket(conn, ticket, operatorId, signedInRole, signedInEmail))
                {
                    if (ticket.SyncState != "SYNCED") changed = true;
                    ticket.SyncState = "SYNCED";
                }
            }
            foreach (var log in snapshot.ExtractionLogs)
            {
                if (PushExtraction(conn, log, operatorId))
                {
                    if (log.SyncState != "SYNCED") changed = true;
                    log.SyncState = "SYNCED";
                }
            }
            PushModules(conn, snapshot, operatorId, signedInRole);
            if (LastError is not null)
                Status = $"Connected to PostgreSQL. Last write skipped: {LastError}";
        }
        catch (Exception ex)
        {
            Fail(ex);
        }
        return changed;
    }

    public PostgresAuthResult Authenticate(string email, string password)
    {
        try
        {
            using var conn = Open();
            if (conn is null) return new PostgresAuthResult(false, false, "", default);
            using var cmd = new NpgsqlCommand(
                """
                SELECT full_name, role::text, password_hash
                FROM users
                WHERE lower(email) = lower(@email) AND is_active = TRUE
                LIMIT 1
                """,
                conn);
            cmd.Parameters.AddWithValue("email", email.Trim());
            using var reader = cmd.ExecuteReader();
            if (!reader.Read()) return new PostgresAuthResult(true, false, "", default);
            var name = reader.GetString(0);
            var roleText = reader.GetString(1);
            var hash = reader.GetString(2);
            if (!Enum.TryParse(roleText, out UserRole role) || !VerifyScrypt(password, hash))
                return new PostgresAuthResult(true, false, "", default);
            return new PostgresAuthResult(true, true, name, role);
        }
        catch (Exception ex)
        {
            Fail(ex);
            return new PostgresAuthResult(false, false, "", default);
        }
    }

    private void MergeUsers(NpgsqlConnection conn, ErpLocalSnapshot snapshot)
    {
        using var cmd = new NpgsqlCommand(
            "SELECT email, full_name, role::text, is_active FROM users ORDER BY email", conn);
        using var reader = cmd.ExecuteReader();
        var operators = new List<OperatorAccount>();
        while (reader.Read())
        {
            if (!Enum.TryParse(reader.GetString(2), out UserRole role)) continue;
            operators.Add(new OperatorAccount
            {
                Email = reader.GetString(0),
                FullName = reader.GetString(1),
                Role = role,
                IsActive = reader.GetBoolean(3)
            });
        }
        if (operators.Count > 0) snapshot.Operators = operators;
    }

    private static void MergeZones(NpgsqlConnection conn, ErpLocalSnapshot snapshot)
    {
        using var cmd = new NpgsqlCommand(
            """
            SELECT code, region, name_en, name_fa, name_ps, zone_type::text,
                   estimated_reserves_mt, daily_target_mt, COALESCE(gps_coords, ''), today_extracted_mt
            FROM mine_zones
            ORDER BY code
            """,
            conn);
        using var reader = cmd.ExecuteReader();
        while (reader.Read())
        {
            var code = reader.GetString(0);
            var zone = snapshot.Zones.FirstOrDefault(z => z.Code.Equals(code, StringComparison.OrdinalIgnoreCase));
            if (zone is null)
            {
                zone = new MineZone { Code = code };
                snapshot.Zones.Add(zone);
            }
            zone.Region = reader.GetString(1);
            zone.NameEn = reader.GetString(2);
            zone.NameFa = reader.GetString(3);
            zone.NamePs = reader.GetString(4);
            zone.ZoneType = reader.GetString(5);
            zone.EstimatedReservesMt = (double)reader.GetDecimal(6);
            zone.DailyTargetMt = (double)reader.GetDecimal(7);
            zone.GpsCoords = reader.GetString(8);
            zone.TodayExtractedMt = (double)reader.GetDecimal(9);
        }
    }

    private static void MergeRate(NpgsqlConnection conn, ErpLocalSnapshot snapshot)
    {
        using var cmd = new NpgsqlCommand(
            "SELECT usd_to_afn FROM exchange_rates ORDER BY rate_date DESC LIMIT 1", conn);
        var value = cmd.ExecuteScalar();
        if (value is decimal rate && rate > 0) snapshot.UsdToAfn = (double)rate;
    }

    private static void MergeExtractions(NpgsqlConnection conn, ErpLocalSnapshot snapshot)
    {
        using var cmd = new NpgsqlCommand(
            """
            SELECT e.client_sync_id, z.code, e.shift_code, e.method::text, e.raw_tonnage_mt,
                   e.crew_lead_name, COALESCE(f.asset_code, ''), e.fuel_used_l, e.engine_hours_delta,
                   COALESCE(e.moisture_pct, 0), e.offline_created_at
            FROM extraction_logs e
            JOIN mine_zones z ON z.id = e.zone_id
            LEFT JOIN equipment_fleet f ON f.id = e.equipment_id
            ORDER BY e.offline_created_at DESC
            """,
            conn);
        using var reader = cmd.ExecuteReader();
        while (reader.Read())
        {
            var sync = reader.GetGuid(0).ToString();
            var existing = snapshot.ExtractionLogs.FirstOrDefault(e => SameGuid(e.ClientSyncId, sync));
            if (existing is null)
            {
                existing = new ExtractionLog { ClientSyncId = sync };
                snapshot.ExtractionLogs.Insert(0, existing);
            }
            existing.ClientSyncId = sync;
            existing.ZoneCode = reader.GetString(1);
            existing.ShiftCode = reader.GetString(2);
            existing.Method = reader.GetString(3);
            existing.RawTonnageMt = (double)reader.GetDecimal(4);
            existing.CrewLeadName = reader.GetString(5);
            var equipment = reader.GetString(6);
            if (!string.IsNullOrWhiteSpace(equipment)) existing.EquipmentCode = equipment;
            existing.FuelUsedL = (double)reader.GetDecimal(7);
            existing.EngineHoursDelta = (double)reader.GetDecimal(8);
            existing.MoisturePct = (double)reader.GetDecimal(9);
            existing.CreatedAt = reader.GetDateTime(10);
            existing.SyncState = "SYNCED";
        }
    }

    private static void MergeTickets(NpgsqlConnection conn, ErpLocalSnapshot snapshot)
    {
        using var cmd = new NpgsqlCommand(
            """
            SELECT t.client_sync_id, t.ticket_number, t.direction::text, t.status::text,
                   t.truck_plate, t.driver_name, t.driver_tazkira, COALESCE(t.destination_detail, ''),
                   t.salt_grade::text, t.destination_type::text,                    t.gross_weight_kg, t.tare_weight_kg,
                   t.scale_device_id, t.qr_payload_hash, t.weigh_out_at, COALESCE(t.void_reason, ''),
                   COALESCE(a.full_name, ''), COALESCE(u.full_name, ''),
                   COALESCE(t.counterparty_name, ''), COALESCE(t.payment_method::text, ''),
                   COALESCE(t.hawala_ref, ''), COALESCE(t.unit_price_afn_per_mt, 0), COALESCE(t.locked_usd_to_afn, 0),
                   COALESCE(a.email, '')
            FROM weighbridge_tickets t
            JOIN users u ON u.id = t.operator_id
            LEFT JOIN users a ON a.id = t.void_approved_by
            ORDER BY t.weigh_out_at DESC
            """,
            conn);
        using var reader = cmd.ExecuteReader();
        while (reader.Read())
        {
            var sync = reader.GetGuid(0).ToString();
            var number = reader.GetString(1);
            var existing = snapshot.WeighbridgeTickets.FirstOrDefault(t =>
                SameGuid(t.ClientSyncId, sync) ||
                t.TicketNumber.Equals(number, StringComparison.OrdinalIgnoreCase));
            if (existing is null)
            {
                existing = new WeighbridgeTicket { ClientSyncId = sync, TicketNumber = number };
                snapshot.WeighbridgeTickets.Insert(0, existing);
            }
            existing.ClientSyncId = sync;
            existing.TicketNumber = number;
            existing.Direction = reader.GetString(2);
            existing.Status = reader.GetString(3);
            existing.TruckPlate = reader.GetString(4);
            existing.DriverName = reader.GetString(5);
            existing.DriverTazkira = reader.GetString(6);
            var detail = reader.GetString(7);
            if (!string.IsNullOrWhiteSpace(detail)) existing.CounterpartyName = detail;
            existing.SaltGrade = reader.GetString(8);
            existing.DestinationType = reader.GetString(9);
            existing.GrossWeightKg = (double)reader.GetDecimal(10);
            existing.TareWeightKg = (double)reader.GetDecimal(11);
            existing.ScaleDeviceId = reader.GetString(12);
            existing.QrPayloadHash = reader.GetString(13);
            existing.WeighOutAt = reader.GetDateTime(14);
            existing.VoidReason = reader.GetString(15);
            existing.VoidApprovedBy = reader.GetString(16);
            existing.OperatorName = reader.GetString(17);
            var buyer = reader.GetString(18);
            if (!string.IsNullOrWhiteSpace(buyer)) existing.CounterpartyName = buyer;
            existing.PaymentMethod = reader.GetString(19);
            var hawala = reader.GetString(20);
            if (!string.IsNullOrWhiteSpace(hawala)) existing.HawalaRef = hawala;
            var price = (double)reader.GetDecimal(21);
            if (price > 0) existing.UnitPriceAfnPerMt = price;
            var fx = (double)reader.GetDecimal(22);
            if (fx > 0) existing.LockedUsdToAfn = fx;
            existing.VoidApprovedByEmail = reader.GetString(23);
            existing.SyncState = "SYNCED";
        }
    }

    private bool PushTicket(NpgsqlConnection conn, WeighbridgeTicket ticket, Guid operatorId, UserRole? role, string? signedInEmail)
    {
        if (!Guid.TryParse(ticket.ClientSyncId, out var syncId)) return false;
        if (string.IsNullOrWhiteSpace(ticket.TicketNumber) || ticket.TicketNumber.Length > 32) return false;
        if (!Directions.Contains(ticket.Direction) || !Grades.Contains(ticket.SaltGrade) || !Destinations.Contains(ticket.DestinationType))
            return false;
        if (!Statuses.Contains(ticket.Status)) return false;
        if (ticket.TareWeightKg <= 0 || ticket.GrossWeightKg <= ticket.TareWeightKg) return false;

        var status = ticket.Status;
        if (status == "VOIDED" && !CanApproveVoid(role)) status = "VOID_PENDING";
        if (status == "VOID_PENDING" && !CanRequestVoid(role) && role is not null) status = "ACTIVE";
        Guid? approver = null;
        if (ticket.Status == "VOIDED" && status == "VOIDED")
        {
            var email = string.IsNullOrWhiteSpace(ticket.VoidApprovedByEmail) ? signedInEmail : ticket.VoidApprovedByEmail;
            approver = RequireUser(conn, email);
        }
        ticket.QrPayloadHash = Seal(ticket.TicketNumber, ticket.TruckPlate, ticket.NetWeightKg, ticket.WeighOutAt);

        try
        {
            using (var insert = new NpgsqlCommand(
                """
                INSERT INTO weighbridge_tickets (
                  client_sync_id, ticket_number, direction, status,
                  truck_plate, driver_name, driver_tazkira,
                  salt_grade, destination_type, destination_detail,
                  gross_weight_kg, tare_weight_kg, scale_device_id, qr_payload_hash,
                  weigh_in_at, weigh_out_at, operator_id,
                  void_reason, void_approved_by, void_approved_at, offline_created_at,
                  counterparty_name, payment_method, hawala_ref, unit_price_afn_per_mt, locked_usd_to_afn
                ) VALUES (
                  @sync, @number, @direction::ticket_direction, @status::ticket_status,
                  @plate, @driver, @tazkira,
                  @grade::salt_grade, @dest::destination_type, @detail,
                  @gross, @tare, @scale, @qr,
                  @weigh, @weigh, @operator,
                  @reason, @approver, @approved_at, @weigh,
                  @buyer, @method::payment_method, @hawala, @price, @fx
                )
                ON CONFLICT (client_sync_id) DO UPDATE SET
                  status = CASE
                    WHEN weighbridge_tickets.status = 'VOIDED' THEN 'VOIDED'::ticket_status
                    WHEN weighbridge_tickets.status = 'VOID_PENDING' AND EXCLUDED.status = 'ACTIVE' THEN weighbridge_tickets.status
                    ELSE EXCLUDED.status
                  END,
                  counterparty_name = COALESCE(EXCLUDED.counterparty_name, weighbridge_tickets.counterparty_name),
                  payment_method = EXCLUDED.payment_method,
                  hawala_ref = COALESCE(EXCLUDED.hawala_ref, weighbridge_tickets.hawala_ref),
                  unit_price_afn_per_mt = COALESCE(EXCLUDED.unit_price_afn_per_mt, weighbridge_tickets.unit_price_afn_per_mt),
                  locked_usd_to_afn = COALESCE(EXCLUDED.locked_usd_to_afn, weighbridge_tickets.locked_usd_to_afn),
                  qr_payload_hash = CASE WHEN length(EXCLUDED.qr_payload_hash) = 64 THEN EXCLUDED.qr_payload_hash ELSE weighbridge_tickets.qr_payload_hash END,
                  void_reason = COALESCE(EXCLUDED.void_reason, weighbridge_tickets.void_reason),
                  void_approved_by = COALESCE(weighbridge_tickets.void_approved_by, EXCLUDED.void_approved_by),
                  void_approved_at = COALESCE(weighbridge_tickets.void_approved_at, EXCLUDED.void_approved_at)
                """,
                conn))
            {
                var weigh = AsUtc(ticket.WeighOutAt);
                insert.Parameters.Add("sync", NpgsqlDbType.Uuid).Value = syncId;
                insert.Parameters.AddWithValue("number", Clip(ticket.TicketNumber, 32, "KNT"));
                insert.Parameters.AddWithValue("direction", ticket.Direction);
                insert.Parameters.AddWithValue("status", status);
                insert.Parameters.AddWithValue("plate", Clip(ticket.TruckPlate, 30));
                insert.Parameters.AddWithValue("driver", Clip(ticket.DriverName, 120));
                insert.Parameters.AddWithValue("tazkira", Clip(ticket.DriverTazkira, 40));
                insert.Parameters.AddWithValue("grade", ticket.SaltGrade);
                insert.Parameters.AddWithValue("dest", ticket.DestinationType);
                insert.Parameters.Add("detail", NpgsqlDbType.Varchar).Value = (object?)NullIfBlank(ticket.CounterpartyName, 200) ?? DBNull.Value;
                insert.Parameters.Add("gross", NpgsqlDbType.Numeric).Value = (decimal)ticket.GrossWeightKg;
                insert.Parameters.Add("tare", NpgsqlDbType.Numeric).Value = (decimal)ticket.TareWeightKg;
                insert.Parameters.AddWithValue("scale", Clip(ticket.ScaleDeviceId, 40, "KANTA-GHR-01"));
                insert.Parameters.AddWithValue("qr", QrOrHash(ticket));
                insert.Parameters.Add("weigh", NpgsqlDbType.TimestampTz).Value = weigh;
                insert.Parameters.Add("operator", NpgsqlDbType.Uuid).Value = operatorId;
                insert.Parameters.Add("reason", NpgsqlDbType.Text).Value = (object?)NullIfBlank(ticket.VoidReason, 2000) ?? DBNull.Value;
                insert.Parameters.Add("approver", NpgsqlDbType.Uuid).Value = approver is Guid id ? id : DBNull.Value;
                insert.Parameters.Add("approved_at", NpgsqlDbType.TimestampTz).Value = approver is null ? DBNull.Value : weigh;
                insert.Parameters.Add("buyer", NpgsqlDbType.Varchar).Value = (object?)NullIfBlank(ticket.CounterpartyName, 160) ?? DBNull.Value;
                var method = ticket.PaymentMethod is "CASH" or "BANK_TRANSFER" or "HAWALA" ? ticket.PaymentMethod : null;
                insert.Parameters.Add("method", NpgsqlDbType.Text).Value = (object?)method ?? DBNull.Value;
                insert.Parameters.Add("hawala", NpgsqlDbType.Varchar).Value = (object?)NullIfBlank(ticket.HawalaRef, 80) ?? DBNull.Value;
                insert.Parameters.Add("price", NpgsqlDbType.Numeric).Value = ticket.UnitPriceAfnPerMt > 0 ? (decimal)ticket.UnitPriceAfnPerMt : DBNull.Value;
                insert.Parameters.Add("fx", NpgsqlDbType.Numeric).Value = ticket.LockedUsdToAfn > 0 ? (decimal)ticket.LockedUsdToAfn : DBNull.Value;
                insert.ExecuteNonQuery();
            }

            if (status == "ACTIVE") return true;
            if (status == "VOIDED" && approver is null) return true;
            using var update = new NpgsqlCommand(
                """
                UPDATE weighbridge_tickets
                SET status = @status::ticket_status,
                    void_reason = @reason,
                    void_approved_by = CASE WHEN @status = 'VOIDED' THEN @approver ELSE void_approved_by END,
                    void_approved_at = CASE WHEN @status = 'VOIDED' THEN COALESCE(void_approved_at, NOW()) ELSE void_approved_at END
                WHERE client_sync_id = @sync
                """,
                conn);
            update.Parameters.AddWithValue("status", status);
            update.Parameters.Add("reason", NpgsqlDbType.Text).Value = (object?)NullIfBlank(ticket.VoidReason, 2000) ?? DBNull.Value;
            update.Parameters.Add("approver", NpgsqlDbType.Uuid).Value = approver is Guid approved ? approved : DBNull.Value;
            update.Parameters.Add("sync", NpgsqlDbType.Uuid).Value = syncId;
            update.ExecuteNonQuery();
            return true;
        }
        catch (Exception ex)
        {
            if (LastError is null) LastError = Safe(ex);
            return false;
        }
    }

    private bool PushExtraction(NpgsqlConnection conn, ExtractionLog log, Guid operatorId)
    {
        if (!Guid.TryParse(log.ClientSyncId, out var syncId)) return false;
        if (!Methods.Contains(log.Method) || log.RawTonnageMt <= 0) return false;
        if (!TryZone(conn, log.ZoneCode, out var zoneId))
        {
            LastError ??= $"Unknown mine zone {log.ZoneCode}.";
            return false;
        }

        try
        {
            using var cmd = new NpgsqlCommand(
                """
                INSERT INTO extraction_logs (
                  client_sync_id, zone_id, shift_code, log_date, method, raw_tonnage_mt,
                  crew_lead_name, equipment_id, fuel_used_l, engine_hours_delta, moisture_pct,
                  offline_created_at, created_by
                ) VALUES (
                  @sync, @zone, @shift, @day, @method::extraction_method, @tons,
                  @crew, @equipment, @fuel, @hours, @moisture, @created, @creator
                )
                ON CONFLICT (client_sync_id) DO NOTHING
                """,
                conn);
            cmd.Parameters.Add("sync", NpgsqlDbType.Uuid).Value = syncId;
            cmd.Parameters.Add("zone", NpgsqlDbType.Uuid).Value = zoneId;
            cmd.Parameters.AddWithValue("shift", Clip(log.ShiftCode, 20, "SHIFT_A_DAY"));
            cmd.Parameters.Add("day", NpgsqlDbType.Date).Value = DateOnly.FromDateTime(AsUtc(log.CreatedAt));
            cmd.Parameters.AddWithValue("method", log.Method);
            cmd.Parameters.Add("tons", NpgsqlDbType.Numeric).Value = (decimal)log.RawTonnageMt;
            cmd.Parameters.AddWithValue("crew", Clip(log.CrewLeadName, 120));
            cmd.Parameters.Add("equipment", NpgsqlDbType.Uuid).Value = TryEquipment(conn, log.EquipmentCode, out var equipment) ? equipment : DBNull.Value;
            cmd.Parameters.Add("fuel", NpgsqlDbType.Numeric).Value = (decimal)Math.Max(0, log.FuelUsedL);
            cmd.Parameters.Add("hours", NpgsqlDbType.Numeric).Value = (decimal)Math.Max(0, log.EngineHoursDelta);
            cmd.Parameters.Add("moisture", NpgsqlDbType.Numeric).Value = (decimal)log.MoisturePct;
            cmd.Parameters.Add("created", NpgsqlDbType.TimestampTz).Value = AsUtc(log.CreatedAt);
            cmd.Parameters.Add("creator", NpgsqlDbType.Uuid).Value = operatorId;
            cmd.ExecuteNonQuery();
            return true;
        }
        catch (Exception ex)
        {
            if (LastError is null) LastError = Safe(ex);
            return false;
        }
    }

    public int NextTicketSequence(IEnumerable<string> localNumbers)
    {
        var max = 1844;
        foreach (var number in localNumbers)
        {
            var parts = number.Split('-');
            if (parts.Length == 3 && int.TryParse(parts[2], out var value) && value > max)
                max = value;
        }
        try
        {
            using var conn = Open();
            if (conn is not null)
            {
                using var cmd = new NpgsqlCommand(
                    "SELECT COALESCE(MAX(CAST(split_part(ticket_number, '-', 3) AS INTEGER)), 0) FROM weighbridge_tickets WHERE ticket_number ~ '^KNT-[0-9]{4}-[0-9]+$'",
                    conn);
                max = Math.Max(max, Convert.ToInt32(cmd.ExecuteScalar()));
            }
        }
        catch (Exception ex)
        {
            LastError ??= Safe(ex);
        }
        return max + 1;
    }

    public static string Seal(string ticketNo, string plate, double netKg, DateTime weighOutAt)
    {
        var when = AsUtc(weighOutAt).ToString("yyyy-MM-dd'T'HH:mm:ss.fff'Z'", System.Globalization.CultureInfo.InvariantCulture);
        var payload = $"{ticketNo}|{plate.Trim()}|{FormatNet(netKg)}|{when}";
        var secret = ReadSealSecret();
        if (string.IsNullOrWhiteSpace(secret))
        {
            var hash = SHA256.HashData(Encoding.UTF8.GetBytes(payload + "|HERAT-MOMP-SALT"));
            return Convert.ToHexString(hash)[..24];
        }
        using var hmac = new HMACSHA256(Encoding.UTF8.GetBytes(secret));
        return Convert.ToHexString(hmac.ComputeHash(Encoding.UTF8.GetBytes(payload)));
    }

    private static bool CanApproveVoid(UserRole? role) =>
        role is UserRole.MINE_OWNER or UserRole.SITE_OPS_MANAGER;

    private static bool CanRequestVoid(UserRole? role) =>
        role is UserRole.MINE_OWNER or UserRole.SITE_OPS_MANAGER or UserRole.WEIGHBRIDGE_CLERK;

    internal static bool CanWriteFinance(UserRole? role) =>
        role is null || role is UserRole.MINE_OWNER or UserRole.FINANCE_OFFICER;

    private static string FormatNet(double net)
    {
        var rounded = Math.Round(net, 3);
        if (Math.Abs(rounded - Math.Round(rounded)) < 0.0000001)
            return Math.Round(rounded).ToString("0", System.Globalization.CultureInfo.InvariantCulture);
        return rounded.ToString("0.###", System.Globalization.CultureInfo.InvariantCulture);
    }

    private static string? ReadSealSecret()
    {
        var fromEnv = Environment.GetEnvironmentVariable("JWT_SECRET");
        if (!string.IsNullOrWhiteSpace(fromEnv) && fromEnv.Trim().Length >= 32) return fromEnv.Trim();
        foreach (var start in new[] { AppContext.BaseDirectory, Directory.GetCurrentDirectory() })
        {
            if (string.IsNullOrWhiteSpace(start)) continue;
            for (var dir = new DirectoryInfo(start); dir is not null; dir = dir.Parent)
            {
                var nested = Path.Combine(dir.FullName, "herat-salt-erp", "data", "dev-jwt-secret");
                var local = Path.Combine(dir.FullName, "data", "dev-jwt-secret");
                if (File.Exists(nested)) return File.ReadAllText(nested).Trim();
                if (File.Exists(local)) return File.ReadAllText(local).Trim();
            }
        }
        return null;
    }

    private Guid RequireUser(NpgsqlConnection conn, string? email)
    {
        var key = string.IsNullOrWhiteSpace(email) ? "owner@heratsalt.af" : email.Trim();
        if (_userIds.TryGetValue(key, out var cached)) return cached;
        using var cmd = new NpgsqlCommand("SELECT id FROM users WHERE lower(email) = lower(@email) LIMIT 1", conn);
        cmd.Parameters.AddWithValue("email", key);
        var value = cmd.ExecuteScalar();
        if (value is Guid id)
        {
            _userIds[key] = id;
            return id;
        }
        if (!key.Equals("owner@heratsalt.af", StringComparison.OrdinalIgnoreCase))
            return RequireUser(conn, "owner@heratsalt.af");
        throw new InvalidOperationException("No operator account exists in PostgreSQL.");
    }

    private bool TryZone(NpgsqlConnection conn, string code, out Guid zoneId)
    {
        if (_zoneIds.TryGetValue(code, out zoneId)) return true;
        using var cmd = new NpgsqlCommand("SELECT id FROM mine_zones WHERE code = @code LIMIT 1", conn);
        cmd.Parameters.AddWithValue("code", code);
        if (cmd.ExecuteScalar() is Guid id)
        {
            zoneId = id;
            _zoneIds[code] = id;
            return true;
        }
        zoneId = default;
        return false;
    }

    private static bool TryEquipment(NpgsqlConnection conn, string code, out Guid equipmentId)
    {
        equipmentId = default;
        if (string.IsNullOrWhiteSpace(code)) return false;
        using var cmd = new NpgsqlCommand("SELECT id FROM equipment_fleet WHERE asset_code = @code LIMIT 1", conn);
        cmd.Parameters.AddWithValue("code", code.Trim());
        if (cmd.ExecuteScalar() is not Guid id) return false;
        equipmentId = id;
        return true;
    }

    private NpgsqlConnection? Open()
    {
        if (ConnectionString is null)
        {
            IsConnected = false;
            Status = "PostgreSQL not configured";
            return null;
        }
        try
        {
            var conn = new NpgsqlConnection(ConnectionString);
            conn.Open();
            var info = new NpgsqlConnectionStringBuilder(ConnectionString);
            IsConnected = true;
            Status = $"Connected to PostgreSQL {info.Database} at {info.Host}:{info.Port}";
            LastError = null;
            return conn;
        }
        catch (Exception ex)
        {
            Fail(ex);
            return null;
        }
    }

    private void Fail(Exception ex)
    {
        IsConnected = false;
        LastError = Safe(ex);
        Status = "PostgreSQL unavailable";
    }

    internal static string HashPassword(string password)
    {
        var salt = RandomNumberGenerator.GetBytes(16);
        var saltHex = Convert.ToHexString(salt).ToLowerInvariant();
        var derived = Org.BouncyCastle.Crypto.Generators.SCrypt.Generate(
            Encoding.UTF8.GetBytes(password),
            Encoding.UTF8.GetBytes(saltHex),
            16384, 8, 1, 64);
        return $"scrypt:{saltHex}:{Convert.ToHexString(derived).ToLowerInvariant()}";
    }

    private static bool VerifyScrypt(string password, string stored)
    {
        var parts = stored.Split(':');
        if (parts.Length != 3 || !parts[0].Equals("scrypt", StringComparison.Ordinal)) return false;
        byte[] expected;
        try { expected = Convert.FromHexString(parts[2]); }
        catch (FormatException) { return false; }
        if (expected.Length == 0) return false;
        // Node hashes the hex salt as a UTF-8 string, matching crypto.scryptSync(password, salt, 64).
        var actual = Org.BouncyCastle.Crypto.Generators.SCrypt.Generate(
            Encoding.UTF8.GetBytes(password),
            Encoding.UTF8.GetBytes(parts[1]),
            16384,
            8,
            1,
            expected.Length);
        return actual.Length == expected.Length && CryptographicOperations.FixedTimeEquals(actual, expected);
    }

    private static string? ResolveConnectionString()
    {
        var fromEnv = ToNpgsql(Environment.GetEnvironmentVariable("DATABASE_URL"));
        if (fromEnv is not null) return fromEnv;

        foreach (var start in new[] { AppContext.BaseDirectory, Directory.GetCurrentDirectory() })
        {
            if (string.IsNullOrWhiteSpace(start)) continue;
            for (var dir = new DirectoryInfo(start); dir is not null; dir = dir.Parent)
            {
                var nested = Path.Combine(dir.FullName, "herat-salt-erp", ".env.local");
                var local = Path.Combine(dir.FullName, ".env.local");
                var parsed = ToNpgsql(ReadDatabaseUrl(nested) ?? ReadDatabaseUrl(local));
                if (parsed is not null) return parsed;
            }
        }

        var fallback = Path.Combine(
            Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),
            "HeratSaltErp",
            "database.url");
        return File.Exists(fallback) ? ToNpgsql(File.ReadAllText(fallback)) : null;
    }

    private static string? ReadDatabaseUrl(string path)
    {
        if (!File.Exists(path)) return null;
        foreach (var raw in File.ReadLines(path))
        {
            var line = raw.Trim();
            if (line.Length == 0 || line.StartsWith('#')) continue;
            const string key = "DATABASE_URL=";
            if (!line.StartsWith(key, StringComparison.Ordinal)) continue;
            return line[key.Length..].Trim().Trim('"');
        }
        return null;
    }

    private static string? ToNpgsql(string? url)
    {
        if (string.IsNullOrWhiteSpace(url)) return null;
        url = url.Trim().Trim('"');
        try
        {
            if (url.StartsWith("Host=", StringComparison.OrdinalIgnoreCase))
            {
                var existing = new NpgsqlConnectionStringBuilder(url) { Timeout = 3, CommandTimeout = 10, Pooling = true };
                return string.IsNullOrWhiteSpace(existing.Database) ? null : existing.ConnectionString;
            }
            if (!url.StartsWith("postgres://", StringComparison.OrdinalIgnoreCase) &&
                !url.StartsWith("postgresql://", StringComparison.OrdinalIgnoreCase))
                return null;
            if (!Uri.TryCreate(url, UriKind.Absolute, out var uri)) return null;
            var info = Uri.UnescapeDataString(uri.UserInfo);
            var colon = info.IndexOf(':');
            if (colon <= 0 || colon >= info.Length - 1) return null;
            var remote = uri.Query.Contains("sslmode=require", StringComparison.OrdinalIgnoreCase)
                || uri.Query.Contains("sslmode=verify", StringComparison.OrdinalIgnoreCase);
            var builder = new NpgsqlConnectionStringBuilder
            {
                Host = uri.Host,
                Port = uri.Port > 0 ? uri.Port : 5432,
                Database = uri.AbsolutePath.Trim('/'),
                Username = info[..colon],
                Password = info[(colon + 1)..],
                SslMode = remote ? SslMode.Require : SslMode.Prefer,
                Timeout = remote ? 15 : 3,
                CommandTimeout = remote ? 30 : 10,
                Pooling = true
            };
            return string.IsNullOrWhiteSpace(builder.Database) ? null : builder.ConnectionString;
        }
        catch (ArgumentException)
        {
            return null;
        }
    }

    private static bool SameGuid(string left, string right) =>
        Guid.TryParse(left, out var a) && Guid.TryParse(right, out var b) && a == b;

    private static DateTime AsUtc(DateTime value) => value.Kind switch
    {
        DateTimeKind.Utc => value,
        DateTimeKind.Local => value.ToUniversalTime(),
        _ => DateTime.SpecifyKind(value, DateTimeKind.Utc)
    };

    private static string Clip(string? value, int max, string fallback = "-")
    {
        var text = string.IsNullOrWhiteSpace(value) ? fallback : value.Trim();
        return text.Length <= max ? text : text[..max];
    }

    private static string? NullIfBlank(string? value, int max)
    {
        if (string.IsNullOrWhiteSpace(value)) return null;
        var text = value.Trim();
        return text.Length <= max ? text : text[..max];
    }

    private static string QrOrHash(WeighbridgeTicket ticket)
    {
        if (!string.IsNullOrWhiteSpace(ticket.QrPayloadHash) && ticket.QrPayloadHash.Length <= 128)
            return ticket.QrPayloadHash.Trim();
        var raw = $"{ticket.TicketNumber}|{ticket.TruckPlate}|{ticket.NetWeightKg}|{ticket.WeighOutAt:O}";
        return Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(raw)));
    }

    private static string Safe(Exception ex)
    {
        var message = ex.Message.Replace(Environment.NewLine, " ");
        var secret = message.IndexOf("Password=", StringComparison.OrdinalIgnoreCase);
        if (secret >= 0) message = message[..secret] + "Password=(redacted)";
        return message.Length > 240 ? message[..240] : message;
    }
}
