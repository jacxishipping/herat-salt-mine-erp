using System;
using System.Windows;
using System.Windows.Threading;

namespace HeratSaltErp;

public partial class App : Application
{
    protected override void OnStartup(StartupEventArgs e)
    {
        DispatcherUnhandledException += OnDispatcherUnhandledException;
        base.OnStartup(e);
        // MainWindow is created here rather than via StartupUri so a snapshot
        // failure inside the view model reaches the handler above.
        MainWindow = new MainWindow();
        MainWindow.Show();
    }

    // A corrupt or unreadable snapshot now fails loudly instead of being
    // overwritten with seed data. Surface the reason to the operator rather
    // than letting WPF show its generic crash dialog.
    private void OnDispatcherUnhandledException(object sender, DispatcherUnhandledExceptionEventArgs e)
    {
        MessageBox.Show(
            $"The ERP could not start.\n\n{e.Exception.Message}\n\nNo data was changed.",
            "Herat Salt Mine ERP",
            MessageBoxButton.OK,
            MessageBoxImage.Error);
        e.Handled = true;
        Shutdown(1);
    }

    public static void ApplyTheme(bool isDark)
    {
        if (Current is null) return;
        var dicts = Current.Resources.MergedDictionaries;
        var themeUri = new Uri(isDark ? "Themes/DarkTheme.xaml" : "Themes/LightTheme.xaml", UriKind.Relative);
        if (dicts.Count > 0)
        {
            dicts[0] = new ResourceDictionary { Source = themeUri };
        }
    }
}
