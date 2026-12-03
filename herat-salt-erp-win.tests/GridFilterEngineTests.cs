using HeratSaltErp.Services;
using Xunit;

namespace HeratSaltErp.Tests;

public sealed class GridFilterEngineTests
{
    private sealed class Row
    {
        public string Name { get; init; } = "";
        public string Status { get; init; } = "";
        public double Amount { get; init; }
    }

    [Fact]
    public void MatchesSearchAcrossPublicProperties()
    {
        var row = new Row { Name = "Khorasan Food", Status = "ACTIVE", Amount = 6800 };

        Assert.True(GridFilterEngine.MatchesSearch(row, "active"));
        Assert.True(GridFilterEngine.MatchesSearch(row, "6800"));
        Assert.False(GridFilterEngine.MatchesSearch(row, "missing"));
    }

    [Fact]
    public void ColumnFiltersCombineWithSearch()
    {
        var row = new Row { Name = "Khorasan Food", Status = "ACTIVE", Amount = 6800 };
        var filters = new[]
        {
            new GridColumnFilter("Status") { Text = "active" },
            new GridColumnFilter("Amount") { Text = "680" }
        };

        Assert.True(GridFilterEngine.Matches(row, "food", filters));
        Assert.False(GridFilterEngine.Matches(row, "missing", filters));
    }

    [Fact]
    public void ClearingSearchAndFiltersMatchesEveryRow()
    {
        var row = new Row { Name = "Buyer", Status = "VOIDED", Amount = 125 };
        var filters = new[] { new GridColumnFilter("Status") { Text = "" } };

        Assert.True(GridFilterEngine.Matches(row, "", filters));
    }
}
