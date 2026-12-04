using System;
using System.IO;
using System.Linq;
using System.Text.Json;
using HeratSaltErp.Models;
using HeratSaltErp.Services;
using Microsoft.Data.Sqlite;
using Xunit;

namespace HeratSaltErp.Tests;

/// <summary>
/// Regression coverage for the data-loss and ledger bugs found in the audit.
/// Each test fails against the pre-fix code.
/// </summary>
public sealed class DataIntegrityTests
{
    private static string NewTempDirectory()
    {
        var directory = Path.Combine(Path.GetTempPath(), $"HeratSaltErpTests-{Guid.NewGuid():N}");
        Directory.CreateDirectory(directory);
        return directory;
    }

    private static void Cleanup(string directory)
    {
        SqliteConnection.ClearAllPools();
        Directory.Delete(directory, recursive: true);
    }

    [Fact]
    public void FreshInstallSeedsReferenceDataOnly()
    {
        var directory = NewTempDirectory();
        try
        {
            var service = new ErpDataService(Path.Combine(directory, "snapshot.db"));
            var snapshot = service.LoadOrSeed();

            Assert.NotEmpty(snapshot.Zones);
            Assert.NotEmpty(snapshot.WarehouseStocks);
            Assert.NotEmpty(snapshot.FleetAssets);
            Assert.NotEmpty(snapshot.Operators);
            Assert.NotEmpty(snapshot.ChartOfAccounts);

            Assert.Empty(snapshot.WeighbridgeTickets);
            Assert.Empty(snapshot.ExtractionLogs);
            Assert.Empty(snapshot.FinancialLedger);
            Assert.Empty(snapshot.Customers);
            Assert.Empty(snapshot.Invoices);
            Assert.Empty(snapshot.PayrollRecords);
            Assert.Empty(snapshot.ProcessingBatches);
            Assert.Empty(snapshot.InventoryTransfers);
            Assert.Empty(snapshot.SupplierBills);
            Assert.Empty(snapshot.JournalEntries);
            Assert.Empty(snapshot.QcLabTests);
            Assert.Empty(snapshot.ExportShipments);
            Assert.Empty(snapshot.ConsumableItems);
            Assert.Empty(snapshot.GovernmentObligations);
            Assert.Empty(snapshot.MineExpenses);
            Assert.Empty(snapshot.HseIncidents);
            Assert.Empty(snapshot.AttendanceRecords);
            Assert.Empty(snapshot.PpeIssuances);
            Assert.Empty(snapshot.MompRoyalties);

            Assert.All(snapshot.Zones, zone => Assert.Equal(0, zone.TodayExtractedMt));
            Assert.All(snapshot.WarehouseStocks, stock => Assert.Equal(0, stock.QuantityMt));
        }
        finally
        {
            Cleanup(directory);
        }
    }

    [Fact]
    public void RealRecordsSurviveAReload()
    {
        var directory = NewTempDirectory();
        try
        {
            var path = Path.Combine(directory, "snapshot.db");
            var service = new ErpDataService(path);
            var snapshot = service.LoadOrSeed();
            snapshot.WeighbridgeTickets.Add(new WeighbridgeTicket
            {
                TicketNumber = "KNT-2026-001845",
                TruckPlate = "HRT-48291",
                GrossWeightKg = 38450,
                TareWeightKg = 13450,
                Status = "ACTIVE"
            });
            snapshot.Customers.Add(new CustomerAccount { Code = "CUS-EXP-001", CompanyName = "Real Buyer" });
            snapshot.PayrollRecords.Add(new EmployeePayroll { EmployeeCode = "EMP-GHR-011", FullName = "Real Worker" });
            service.Save(snapshot);

            var reloaded = new ErpDataService(path).LoadOrSeed();

            Assert.Single(reloaded.WeighbridgeTickets);
            Assert.Equal("KNT-2026-001845", reloaded.WeighbridgeTickets[0].TicketNumber);
            Assert.Single(reloaded.Customers);
            Assert.Single(reloaded.PayrollRecords);
        }
        finally
        {
            Cleanup(directory);
        }
    }

    [Fact]
    public void CorruptSnapshotFailsLoudlyAndIsLeftUntouched()
    {
        var directory = NewTempDirectory();
        try
        {
            var path = Path.Combine(directory, "snapshot.db");
            new ErpDataService(path).LoadOrSeed();

            using (var connection = new SqliteConnection($"Data Source={path}"))
            {
                connection.Open();
                using var command = connection.CreateCommand();
                command.CommandText = "UPDATE erp_snapshots SET payload_json = '{ not json' WHERE id = 1";
                command.ExecuteNonQuery();
            }
            SqliteConnection.ClearAllPools();

            var service = new ErpDataService(path);
            var error = Assert.Throws<InvalidOperationException>(() => service.LoadOrSeed());
            Assert.Contains("corrupt", error.Message, StringComparison.OrdinalIgnoreCase);

            using var verify = new SqliteConnection($"Data Source={path}");
            verify.Open();
            using var read = verify.CreateCommand();
            read.CommandText = "SELECT payload_json FROM erp_snapshots WHERE id = 1";
            Assert.Equal("{ not json", (string)read.ExecuteScalar()!);
        }
        finally
        {
            Cleanup(directory);
        }
    }

    [Fact]
    public void CsvRowQuotesEmbeddedCommasQuotesAndNewlines()
    {
        Assert.Equal("\"plain\",\"value\"", ErpDataService.CsvRow("plain", "value"));
        Assert.Equal("\"a,b\",\"c\"", ErpDataService.CsvRow("a,b", "c"));
        Assert.Equal("\"say \"\"hi\"\"\"", ErpDataService.CsvRow("say \"hi\""));
        Assert.Equal("\"line1\nline2\"", ErpDataService.CsvRow("line1\nline2"));
        Assert.Equal("\"\"", ErpDataService.CsvRow(new string?[] { null }));
    }

    [Fact]
    public void CsvRowNeutralisesSpreadsheetFormulas()
    {
        Assert.Equal("\"'=1+1\"", ErpDataService.CsvRow("=1+1"));
        Assert.Equal("\"'+93 700 000 000\"", ErpDataService.CsvRow("+93 700 000 000"));
        Assert.Equal("\"'-5\"", ErpDataService.CsvRow("-5"));
        Assert.Equal("\"'@SUM(A1)\"", ErpDataService.CsvRow("@SUM(A1)"));
        Assert.Equal("\"'\tcmd\"", ErpDataService.CsvRow("\tcmd"));
        // A value that merely contains a formula character is not a formula.
        Assert.Equal("\"total = 5\"", ErpDataService.CsvRow("total = 5"));
    }

    [Fact]
    public void EnsureIdsAssignsUniqueGuidsAndKeepsExistingOnes()
    {
        var snapshot = new ErpLocalSnapshot();
        snapshot.WeighbridgeTickets.Add(new WeighbridgeTicket { TicketNumber = "KNT-2026-000001" });
        snapshot.WeighbridgeTickets.Add(new WeighbridgeTicket { TicketNumber = "KNT-2026-000002" });
        snapshot.ExtractionLogs.Add(new ExtractionLog { ClientSyncId = "11111111-1111-4111-8111-111111111111" });
        snapshot.HseIncidents.Add(new HseIncident());

        PostgresLedger.EnsureIds(snapshot);

        var ticketIds = snapshot.WeighbridgeTickets.Select(ticket => ticket.ClientSyncId).ToArray();
        Assert.All(ticketIds, id => Assert.True(Guid.TryParse(id, out _)));
        Assert.Equal(2, ticketIds.Distinct().Count());

        Assert.Equal("11111111-1111-4111-8111-111111111111", snapshot.ExtractionLogs[0].ClientSyncId);
        Assert.True(Guid.TryParse(snapshot.HseIncidents[0].ClientSyncId, out _));
    }

    [Fact]
    public void EnsureIdsIsStableAcrossRepeatedSaves()
    {
        var snapshot = new ErpLocalSnapshot();
        snapshot.FinancialLedger.Add(new FinancialEntry
        {
            EntryType = "RECEIVABLE_PAYMENT",
            Counterparty = "Khorasan Food Industries",
            Amount = 4500,
            Reference = "HW-9921-KHR",
            RecordedAt = new DateTime(2026, 11, 18, 8, 0, 0, DateTimeKind.Utc)
        });

        PostgresLedger.EnsureIds(snapshot);
        var first = snapshot.FinancialLedger[0].ClientSyncId;
        PostgresLedger.EnsureIds(snapshot);

        Assert.Equal(first, snapshot.FinancialLedger[0].ClientSyncId);
    }
}
