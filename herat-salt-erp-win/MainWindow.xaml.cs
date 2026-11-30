using System.Windows;
using HeratSaltErp.ViewModels;

namespace HeratSaltErp;

public partial class MainWindow : Window
{
    public MainWindow()
    {
        InitializeComponent();
        var vm = new MainViewModel();
        DataContext = vm;
        LoginPasswordBox.Password = vm.LoginPassword;
    }

    private void LoginPasswordBox_PasswordChanged(object sender, RoutedEventArgs e)
    {
        if (DataContext is MainViewModel vm && sender is System.Windows.Controls.PasswordBox box)
            vm.LoginPassword = box.Password;
    }
}
