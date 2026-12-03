using System;
using System.Collections;
using System.Collections.Generic;
using System.ComponentModel;
using System.Windows;
using System.Windows.Controls;
using System.Windows.Controls.Primitives;
using System.Windows.Data;
using System.Windows.Media;
using HeratSaltErp.Services;

namespace HeratSaltErp.Behaviors;

public static class DataGridSearchFilterBehavior
{
    public static readonly DependencyProperty EnableSearchFilterProperty =
        DependencyProperty.RegisterAttached(
            "EnableSearchFilter",
            typeof(bool),
            typeof(DataGridSearchFilterBehavior),
            new PropertyMetadata(false, OnEnableChanged));

    public static bool GetEnableSearchFilter(DependencyObject element) =>
        (bool)element.GetValue(EnableSearchFilterProperty);

    public static void SetEnableSearchFilter(DependencyObject element, bool value) =>
        element.SetValue(EnableSearchFilterProperty, value);

    private static readonly HashSet<DataGrid> AttachedGrids = new();

    private static void OnEnableChanged(DependencyObject dependencyObject, DependencyPropertyChangedEventArgs args)
    {
        if (dependencyObject is not DataGrid grid || args.NewValue is not true) return;
        if (AttachedGrids.Add(grid)) grid.Loaded += OnGridLoaded;
    }

    private static void OnGridLoaded(object sender, RoutedEventArgs e)
    {
        if (sender is not DataGrid grid) return;
        grid.Loaded -= OnGridLoaded;
        InstallToolbar(grid);
    }

    private static void InstallToolbar(DataGrid grid)
    {
        if (grid.Tag as string == "GridSearchFilterInstalled") return;
        grid.Tag = "GridSearchFilterInstalled";

        var search = "";
        var columnFilters = new List<GridColumnFilter>();
        var filterBoxes = new List<TextBox>();
        var filterPanel = new WrapPanel { Margin = new Thickness(12, 0, 12, 12), Visibility = Visibility.Collapsed };

        foreach (var column in grid.Columns)
        {
            if (column is not DataGridTextColumn textColumn) continue;
            var binding = textColumn.Binding as Binding;
            var header = Convert.ToString(textColumn.Header) ?? "";
            var propertyName = binding?.Path?.Path;
            if (string.IsNullOrWhiteSpace(propertyName) || propertyName.Contains('.')) continue;

            var columnFilter = new GridColumnFilter(propertyName);
            columnFilters.Add(columnFilter);

            var filterBox = new TextBox
            {
                Width = 180,
                Margin = new Thickness(0, 0, 8, 8),
                ToolTip = header
            };
            filterBox.Style = grid.TryFindResource("SaaSTextBoxStyle") as Style;

            var labeledFilter = new StackPanel();
            labeledFilter.Children.Add(new TextBlock
            {
                Text = header,
                FontSize = 11,
                Margin = new Thickness(0, 0, 0, 4),
                Foreground = grid.TryFindResource("TextSecondaryBrush") as Brush
            });
            labeledFilter.Children.Add(filterBox);
            filterPanel.Children.Add(labeledFilter);
            filterBoxes.Add(filterBox);

            filterBox.TextChanged += (_, _) =>
            {
                columnFilter.Text = filterBox.Text;
                Refresh();
            };
        }

        var searchBox = new TextBox
        {
            Width = 260,
            HorizontalAlignment = HorizontalAlignment.Left
        };
        BindLocalizedLabel(searchBox, TextBox.ToolTipProperty, grid, "GridSearch", "Search");
        searchBox.Style = grid.TryFindResource("SaaSTextBoxStyle") as Style;
        searchBox.TextChanged += (_, _) =>
        {
            search = searchBox.Text;
            Refresh();
        };

        var filtersButton = new Button
        {
            HorizontalAlignment = HorizontalAlignment.Right,
            Style = grid.TryFindResource("SecondaryButtonStyle") as Style
        };
        BindLocalizedLabel(filtersButton, ContentControl.ContentProperty, grid, "GridFilters", "Filters");
        filtersButton.Click += (_, _) =>
        {
            filterPanel.Visibility = filterPanel.Visibility == Visibility.Visible
                ? Visibility.Collapsed
                : Visibility.Visible;
        };

        var resetButton = new Button
        {
            Margin = new Thickness(6, 0, 0, 0),
            Style = grid.TryFindResource("SecondaryButtonStyle") as Style
        };
        BindLocalizedLabel(resetButton, ContentControl.ContentProperty, grid, "GridReset", "Reset");
        resetButton.Click += (_, _) =>
        {
            searchBox.Clear();
            foreach (var filterBox in filterBoxes) filterBox.Clear();
            search = "";
            foreach (var columnFilter in columnFilters) columnFilter.Text = "";
            Refresh();
        };

        var toolbar = new Grid { Margin = new Thickness(12) };
        toolbar.ColumnDefinitions.Add(new ColumnDefinition { Width = new GridLength(1, GridUnitType.Star) });
        toolbar.ColumnDefinitions.Add(new ColumnDefinition { Width = GridLength.Auto });
        Grid.SetColumn(searchBox, 0);
        toolbar.Children.Add(searchBox);
        var toolbarActions = new StackPanel
        {
            Orientation = Orientation.Horizontal,
            HorizontalAlignment = HorizontalAlignment.Right
        };
        Grid.SetColumn(toolbarActions, 1);
        toolbarActions.Children.Add(resetButton);
        toolbarActions.Children.Add(filtersButton);
        toolbar.Children.Add(toolbarActions);

        var resultGrid = new Grid();
        resultGrid.RowDefinitions.Add(new RowDefinition { Height = GridLength.Auto });
        resultGrid.RowDefinitions.Add(new RowDefinition { Height = GridLength.Auto });
        resultGrid.RowDefinitions.Add(new RowDefinition { Height = new GridLength(1, GridUnitType.Star) });
        Grid.SetRow(toolbar, 0);
        Grid.SetRow(filterPanel, 1);
        Grid.SetRow(grid, 2);
        resultGrid.Children.Add(toolbar);
        resultGrid.Children.Add(filterPanel);
        resultGrid.Children.Add(grid);

        ReplaceWithWrapper(grid, resultGrid);

        void Refresh()
        {
            if (grid.ItemsSource is ICollectionView view)
                view.Refresh();
        }

        if (grid.ItemsSource is IList source && source.Count >= 0)
        {
            var view = new ListCollectionView(source);
            view.Filter = item => GridFilterEngine.Matches(item, search, columnFilters);
            grid.ItemsSource = view;
        }
    }

    private static void BindLocalizedLabel(FrameworkElement target, DependencyProperty property, FrameworkElement sourceElement, string key, string fallback)
    {
        var binding = new Binding($"Strings[{key}]")
        {
            Source = sourceElement.DataContext,
            FallbackValue = fallback,
            TargetNullValue = fallback
        };
        target.SetBinding(property, binding);
    }

    private static void ReplaceWithWrapper(DataGrid grid, Grid wrapper)
    {
        if (grid.Parent is Panel panel)
        {
            if (panel is Grid parentGrid)
            {
                var index = parentGrid.Children.IndexOf(grid);
                var row = Grid.GetRow(grid);
                var column = Grid.GetColumn(grid);
                var rowSpan = Grid.GetRowSpan(grid);
                var columnSpan = Grid.GetColumnSpan(grid);
                var margin = grid.Margin;
                var horizontal = grid.HorizontalAlignment;
                var vertical = grid.VerticalAlignment;

                parentGrid.Children.Remove(grid);
                parentGrid.Children.Add(wrapper);
                parentGrid.Children[parentGrid.Children.Count - 1].SetValue(Grid.RowProperty, row);
                parentGrid.Children[parentGrid.Children.Count - 1].SetValue(Grid.ColumnProperty, column);
                parentGrid.Children[parentGrid.Children.Count - 1].SetValue(Grid.RowSpanProperty, rowSpan);
                parentGrid.Children[parentGrid.Children.Count - 1].SetValue(Grid.ColumnSpanProperty, columnSpan);
                wrapper.Margin = margin;
                wrapper.HorizontalAlignment = horizontal;
                wrapper.VerticalAlignment = vertical;
                return;
            }

            var indexInPanel = panel.Children.IndexOf(grid);
            panel.Children.Remove(grid);
            wrapper.Margin = grid.Margin;
            panel.Children.Insert(indexInPanel, wrapper);
            return;
        }

        if (grid.Parent is Border border)
        {
            wrapper.Margin = grid.Margin;
            border.Child = wrapper;
        }

        if (grid.Parent is Decorator decorator)
        {
            decorator.Child = wrapper;
        }
    }
}
