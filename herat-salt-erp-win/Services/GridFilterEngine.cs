using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Globalization;
using System.Reflection;

namespace HeratSaltErp.Services;

public sealed class GridColumnFilter
{
    public GridColumnFilter(string propertyName)
    {
        PropertyName = propertyName;
    }

    public string PropertyName { get; }
    public string Text { get; set; } = "";
}

public static class GridFilterEngine
{
    public static bool MatchesSearch(object? item, string search)
    {
        if (item is null) return false;
        var needle = Normalize(search);
        if (string.IsNullOrEmpty(needle)) return true;

        foreach (var property in item.GetType().GetProperties(BindingFlags.Instance | BindingFlags.Public))
        {
            if (property.GetIndexParameters().Length != 0) continue;
            object? value;
            try
            {
                value = property.GetValue(item);
            }
            catch (TargetInvocationException exception)
            {
                Trace.TraceError("Grid search could not read property {0} ({1}).", property.Name, exception.GetType().Name);
                continue;
            }
            if (value is not null && Normalize(Convert.ToString(value, CultureInfo.InvariantCulture)).Contains(needle, StringComparison.Ordinal))
                return true;
        }
        return false;
    }

    public static bool MatchesColumn(object? item, GridColumnFilter filter)
    {
        if (item is null || string.IsNullOrWhiteSpace(filter.Text)) return true;
        var property = item.GetType().GetProperty(filter.PropertyName, BindingFlags.Instance | BindingFlags.Public);
        if (property is null) return true;
        object? value;
        try
        {
            value = property.GetValue(item);
        }
        catch (TargetInvocationException exception)
        {
            Trace.TraceError("Grid filter could not read property {0} ({1}).", property.Name, exception.GetType().Name);
            return false;
        }
        var actual = Normalize(Convert.ToString(value, CultureInfo.InvariantCulture));
        var needle = Normalize(filter.Text);
        return string.IsNullOrEmpty(needle) || actual.Contains(needle, StringComparison.Ordinal);
    }

    public static bool Matches(object? item, string search, IReadOnlyCollection<GridColumnFilter> filters)
    {
        if (!MatchesSearch(item, search)) return false;
        foreach (var filter in filters)
        {
            if (!MatchesColumn(item, filter)) return false;
        }
        return true;
    }

    private static string Normalize(string? value) =>
        (value ?? "").Trim().ToLowerInvariant();
}
