using System.Text.Json;
using HeratSaltErp.Models;
using HeratSaltErp.Services;
using Microsoft.Data.Sqlite;
using Xunit;

namespace HeratSaltErp.Tests;

public sealed class NavigationOrderTests
{
    [Fact]
    public void NormalizeRepairsOutdatedAndDuplicateIdsWithinEachSection()
    {
        var order = DesktopNavigationOrder.Normalize(new DesktopNavigationOrder
        {
            Operations = ["Processing", "Unknown", "Processing", "Dashboard"],
            Commercial = ["Exports", "Sales", "Sales"],
            FinanceGovernance = ["Audit"]
        });

        Assert.Equal(
            ["Processing", "Dashboard", "Weighbridge", "Extraction", "QcLab", "Stores"],
            order.Operations);
        Assert.Equal(["Exports", "Sales", "Customers"], order.Commercial);
        Assert.Equal(
            ["Audit", "Finance", "GovObligations", "Accounting", "Expenses", "Suppliers", "Reports", "HrHse", "Settings"],
            order.FinanceGovernance);
    }

    [Fact]
    public void MissingOrNullSavedOrderUsesDefaults()
    {
        var missing = JsonSerializer.Deserialize<ErpLocalSnapshot>("{\"Zones\":[{}]}");
        var nullOrder = JsonSerializer.Deserialize<ErpLocalSnapshot>(
            "{\"Settings\":{\"NavigationOrder\":null},\"Zones\":[{}]}");

        Assert.Equal(new DesktopNavigationOrder().Operations, missing!.Settings.NavigationOrder.Operations);
        var normalizedNullOrder = DesktopNavigationOrder.Normalize(nullOrder!.Settings.NavigationOrder);
        Assert.Equal(new DesktopNavigationOrder().FinanceGovernance, normalizedNullOrder.FinanceGovernance);
    }

    [Fact]
    public void SavingLocalPreferencesPersistsOnlyTheSnapshotWithoutAddingAuditRows()
    {
        var directory = Path.Combine(Path.GetTempPath(), $"HeratSaltErpTests-{Guid.NewGuid():N}");
        Directory.CreateDirectory(directory);

        try
        {
            var service = new ErpDataService(Path.Combine(directory, "snapshot.db"));
            var snapshot = new ErpLocalSnapshot { UsdToAfn = 72.25 };
            snapshot.Settings.NavigationOrder.Operations = ["Weighbridge", "Dashboard"];

            service.SaveLocalPreferences(snapshot);

            using var connection = new SqliteConnection($"Data Source={service.DatabasePath}");
            connection.Open();
            using var snapshotCommand = connection.CreateCommand();
            snapshotCommand.CommandText = "SELECT payload_json FROM erp_snapshots WHERE id = 1";
            var raw = (string)snapshotCommand.ExecuteScalar()!;
            var saved = JsonSerializer.Deserialize<ErpLocalSnapshot>(raw)!;
            using var auditCommand = connection.CreateCommand();
            auditCommand.CommandText = "SELECT COUNT(*) FROM immutable_audit_trail";

            Assert.Equal(72.25, saved.UsdToAfn);
            Assert.Equal(["Weighbridge", "Dashboard", "Extraction", "Processing", "QcLab", "Stores"], saved.Settings.NavigationOrder.Operations);
            Assert.Equal(0L, (long)auditCommand.ExecuteScalar()!);
        }
        finally
        {
            SqliteConnection.ClearAllPools();
            Directory.Delete(directory, recursive: true);
        }
    }
}
