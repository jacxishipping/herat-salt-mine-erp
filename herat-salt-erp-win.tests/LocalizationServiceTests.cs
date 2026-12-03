using System.IO;
using System.Linq;
using System.Text.RegularExpressions;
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

    [Fact]
    public void BuiltInLocalesHaveMatchingKeys()
    {
        var english = LocalizationService.GetStrings(LangCode.EN);
        var dari = LocalizationService.GetStrings(LangCode.FA);
        var pashto = LocalizationService.GetStrings(LangCode.PS);
        var englishKeys = english.Keys.ToHashSet();

        Assert.True(englishKeys.SetEquals(dari.Keys));
        Assert.True(englishKeys.SetEquals(pashto.Keys));

        static string[] Placeholders(string value) =>
            Regex.Matches(value, @"\{([A-Za-z][A-Za-z0-9_]*)\}")
                .Select(match => match.Groups[1].Value)
                .OrderBy(name => name)
                .ToArray();

        foreach (var key in englishKeys)
        {
            Assert.Equal(Placeholders(english[key]), Placeholders(dari[key]));
            Assert.Equal(Placeholders(english[key]), Placeholders(pashto[key]));
        }
    }

    [Fact]
    public void TranslationCatalogEditingRequiresAuthenticatedMineOwner()
    {
        Assert.True(LocalizationService.CanEditTranslationCatalog(UserRole.MINE_OWNER, true));
        Assert.False(LocalizationService.CanEditTranslationCatalog(UserRole.MINE_OWNER, false));
        Assert.All(
            Enum.GetValues<UserRole>().Where(role => role != UserRole.MINE_OWNER),
            role => Assert.False(LocalizationService.CanEditTranslationCatalog(role, true)));
    }

    [Fact]
    public void FormatTemplateSubstitutesNamedValuesAndPreservesMissingPlaceholders()
    {
        var formatted = LocalizationService.FormatTemplate(
            "Saved {record} ({count}) {missing}",
            new Dictionary<string, string>
            {
                ["record"] = "Batch-1",
                ["count"] = "3"
            });

        Assert.Equal("Saved Batch-1 (3) {missing}", formatted);
    }

    [Fact]
    public void EditablePendingSyncTemplateKeepsItsDynamicCount()
    {
        var strings = LocalizationService.ApplyOverrides(
            LocalizationService.GetStrings(LangCode.EN),
            new Dictionary<string, string>
            {
                ["PendingSyncLabelTemplate"] = "Queued items: {count}"
            });

        var label = LocalizationService.FormatTemplate(
            strings["PendingSyncLabelTemplate"],
            new Dictionary<string, string> { ["count"] = "3" });

        Assert.Equal("Queued items: 3", label);
    }

    [Fact]
    public void ValidateCatalogRejectsUnknownKeysAndPlaceholderChanges()
    {
        var unknownKeyCatalog = new TranslationCatalog();
        unknownKeyCatalog.En["UnknownKey"] = "Value";
        Assert.Throws<InvalidDataException>(() => LocalizationService.ValidateCatalog(unknownKeyCatalog));

        var changedPlaceholderCatalog = new TranslationCatalog();
        changedPlaceholderCatalog.Fa["GridSearch"] = "Search {count}";
        Assert.Throws<InvalidDataException>(() => LocalizationService.ValidateCatalog(changedPlaceholderCatalog));
    }

    [Fact]
    public void ClearingOverridesRestoresBuiltInText()
    {
        var defaults = LocalizationService.GetStrings(LangCode.EN);
        var restored = LocalizationService.ApplyOverrides(
            defaults,
            new Dictionary<string, string>());

        Assert.Equal(defaults["GridSearch"], restored["GridSearch"]);
    }
}
