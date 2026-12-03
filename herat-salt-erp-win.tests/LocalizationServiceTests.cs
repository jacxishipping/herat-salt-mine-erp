using HeratSaltErp.Models;
using HeratSaltErp.Services;
using Xunit;

namespace HeratSaltErp.Tests;

public sealed class LocalizationServiceTests
{
    [Fact]
    public void ApplyOverridesUpdatesKnownStringsWithoutMutatingDefaults()
    {
        var defaults = LocalizationService.GetStrings(LangCode.EN);
        var originalSearch = defaults["GridSearch"];

        var translated = LocalizationService.ApplyOverrides(
            defaults,
            new Dictionary<string, string>
            {
                ["GridSearch"] = "Find records",
                ["UnknownKey"] = "Not part of the catalog"
            });

        Assert.Equal("Find records", translated["GridSearch"]);
        Assert.Equal(defaults["GridFilters"], translated["GridFilters"]);
        Assert.False(translated.ContainsKey("UnknownKey"));
        Assert.Equal(originalSearch, defaults["GridSearch"]);
    }
}
