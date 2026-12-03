using System;
using System.Linq;
using System.Windows.Controls;
using System.Windows;
using System.Windows.Input;
using System.Windows.Media;
using HeratSaltErp.Models;
using HeratSaltErp.ViewModels;

namespace HeratSaltErp;

public partial class MainWindow : Window
{
    private Point _navigationDragStart;
    private RadioButton? _navigationDragCandidate;
    private RadioButton? _navigationDropTarget;

    public MainWindow()
    {
        InitializeComponent();
        var vm = new MainViewModel();
        DataContext = vm;
        ApplyNavigationOrder(vm.NavigationOrder);
        LoginPasswordBox.Password = vm.LoginPassword;
    }

    private void Navigation_PreviewMouseLeftButtonDown(object sender, MouseButtonEventArgs e)
    {
        var source = e.OriginalSource as DependencyObject;
        if (!IsWithinReorderGrip(source)) return;
        var item = FindVisualAncestor<RadioButton>(source);
        if (item is null || GetNavigationSection(item) is null) return;

        _navigationDragCandidate = item;
        _navigationDragStart = e.GetPosition(NavigationScrollViewer);
        e.Handled = true;
    }

    private void Navigation_PreviewMouseMove(object sender, MouseEventArgs e)
    {
        if (_navigationDragCandidate is null || e.LeftButton != MouseButtonState.Pressed) return;
        var position = e.GetPosition(NavigationScrollViewer);
        var delta = position - _navigationDragStart;
        if (Math.Abs(delta.X) < SystemParameters.MinimumHorizontalDragDistance &&
            Math.Abs(delta.Y) < SystemParameters.MinimumVerticalDragDistance)
            return;

        var item = _navigationDragCandidate;
        _navigationDragCandidate = null;
        var section = GetNavigationSection(item);
        if (section is null) return;

        var data = new DataObject();
        data.SetData(typeof(NavigationDragPayload), new NavigationDragPayload(section, item));
        DragDrop.DoDragDrop(item, data, DragDropEffects.Move);
        ClearNavigationDropTarget();
        e.Handled = true;
    }

    private void Navigation_PreviewMouseLeftButtonUp(object sender, MouseButtonEventArgs e)
    {
        if (_navigationDragCandidate is null) return;
        _navigationDragCandidate = null;
        e.Handled = true;
    }

    private void Navigation_PreviewKeyDown(object sender, KeyEventArgs e)
    {
        var key = e.Key == Key.System ? e.SystemKey : e.Key;
        if ((Keyboard.Modifiers & ModifierKeys.Alt) == 0 || key is not (Key.Up or Key.Down)) return;
        var item = FindVisualAncestor<RadioButton>(e.OriginalSource as DependencyObject);
        var section = item is null ? null : GetNavigationSection(item);
        if (item is not null && section is not null)
        {
            MoveNavigationItem(section, item, key == Key.Up ? -1 : 1);
            e.Handled = true;
        }
    }

    private void Navigation_DragOver(object sender, DragEventArgs e)
    {
        var payload = GetNavigationDragPayload(e.Data);
        if (payload is null) return;

        var target = FindVisualAncestor<RadioButton>(e.OriginalSource as DependencyObject);
        if (target is null || !ReferenceEquals(GetNavigationSection(target), payload.Section) ||
            ReferenceEquals(target, payload.Item))
        {
            ClearNavigationDropTarget();
            e.Effects = DragDropEffects.None;
            e.Handled = true;
            return;
        }

        var insertAfter = e.GetPosition(target).Y >= target.ActualHeight / 2;
        SetNavigationDropTarget(target, insertAfter);
        e.Effects = DragDropEffects.Move;
        e.Handled = true;
    }

    private void Navigation_Drop(object sender, DragEventArgs e)
    {
        var payload = GetNavigationDragPayload(e.Data);
        var target = FindVisualAncestor<RadioButton>(e.OriginalSource as DependencyObject);
        if (payload is null) return;
        if (target is null || !ReferenceEquals(GetNavigationSection(target), payload.Section))
        {
            e.Effects = DragDropEffects.None;
            e.Handled = true;
            ClearNavigationDropTarget();
            return;
        }

        if (!ReferenceEquals(target, payload.Item))
        {
            var insertAfter = e.GetPosition(target).Y >= target.ActualHeight / 2;
            var section = payload.Section;
            section.Children.Remove(payload.Item);
            var targetIndex = section.Children.IndexOf(target);
            section.Children.Insert(targetIndex + (insertAfter ? 1 : 0), payload.Item);
            PersistNavigationOrder();
        }

        e.Effects = DragDropEffects.Move;
        e.Handled = true;
        ClearNavigationDropTarget();
    }

    private void LoginPasswordBox_PasswordChanged(object sender, RoutedEventArgs e)
    {
        if (DataContext is MainViewModel vm && sender is System.Windows.Controls.PasswordBox box)
            vm.LoginPassword = box.Password;
    }

    private void MoveNavigationItem(StackPanel section, RadioButton item, int offset)
    {
        var currentIndex = section.Children.IndexOf(item);
        var targetIndex = currentIndex + offset;
        if (targetIndex < 0 || targetIndex >= section.Children.Count) return;

        section.Children.Remove(item);
        section.Children.Insert(targetIndex, item);
        PersistNavigationOrder();
    }

    private void PersistNavigationOrder()
    {
        if (DataContext is not MainViewModel vm) return;
        vm.SaveNavigationOrder(new DesktopNavigationOrder
        {
            Operations = ReadSectionOrder(OperationsNavigationItems),
            Commercial = ReadSectionOrder(CommercialNavigationItems),
            FinanceGovernance = ReadSectionOrder(FinanceGovernanceNavigationItems)
        });
    }

    private void ApplyNavigationOrder(DesktopNavigationOrder order)
    {
        ApplySectionOrder(OperationsNavigationItems, order.Operations);
        ApplySectionOrder(CommercialNavigationItems, order.Commercial);
        ApplySectionOrder(FinanceGovernanceNavigationItems, order.FinanceGovernance);
    }

    private static void ApplySectionOrder(StackPanel section, System.Collections.Generic.IReadOnlyList<string> order)
    {
        for (var targetIndex = 0; targetIndex < order.Count; targetIndex++)
        {
            var currentIndex = -1;
            for (var index = targetIndex; index < section.Children.Count; index++)
            {
                if (section.Children[index] is RadioButton radio &&
                    string.Equals(radio.CommandParameter?.ToString(), order[targetIndex], StringComparison.Ordinal))
                {
                    currentIndex = index;
                    break;
                }
            }

            if (currentIndex < 0 || currentIndex == targetIndex) continue;
            var item = section.Children[currentIndex];
            section.Children.RemoveAt(currentIndex);
            section.Children.Insert(targetIndex, item);
        }
    }

    private static System.Collections.Generic.List<string> ReadSectionOrder(StackPanel section) =>
        section.Children.OfType<RadioButton>()
            .Select(radio => radio.CommandParameter?.ToString())
            .Where(id => !string.IsNullOrEmpty(id))
            .Select(id => id!)
            .ToList();

    private void SetNavigationDropTarget(RadioButton target, bool insertAfter)
    {
        ClearNavigationDropTarget();
        _navigationDropTarget = target;
        target.BorderBrush = (Brush)FindResource("AccentBrush");
        target.BorderThickness = insertAfter
            ? new Thickness(0, 0, 0, 2)
            : new Thickness(0, 2, 0, 0);
    }

    private void ClearNavigationDropTarget()
    {
        if (_navigationDropTarget is null) return;
        _navigationDropTarget.ClearValue(Control.BorderBrushProperty);
        _navigationDropTarget.ClearValue(Control.BorderThicknessProperty);
        _navigationDropTarget = null;
    }

    private static NavigationDragPayload? GetNavigationDragPayload(IDataObject data) =>
        data.GetDataPresent(typeof(NavigationDragPayload))
            ? data.GetData(typeof(NavigationDragPayload)) as NavigationDragPayload
            : null;

    private static StackPanel? GetNavigationSection(RadioButton item) => item.Parent as StackPanel;

    private static bool IsWithinReorderGrip(DependencyObject? source)
    {
        while (source is not null)
        {
            if (source is FrameworkElement element && element.Name == "ReorderGrip") return true;
            source = VisualTreeHelper.GetParent(source);
        }
        return false;
    }

    private static T? FindVisualAncestor<T>(DependencyObject? source) where T : DependencyObject
    {
        while (source is not null)
        {
            if (source is T ancestor) return ancestor;
            source = VisualTreeHelper.GetParent(source);
        }
        return null;
    }

    private sealed record NavigationDragPayload(StackPanel Section, RadioButton Item);
}
