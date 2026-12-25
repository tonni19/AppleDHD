using System.Runtime.InteropServices;
using Microsoft.UI.Xaml;

namespace AppleDHD;

public static class Program
{
    /// By hand, or by a click on a reminder (`appledhd:day/2026-12-25/id`).
    [STAThread]
    static void Main(string[] args) { if (args is ["--forget"]) { Remind.Forget(); return; } if (args is [var one]) Remind.Asked = Remind.Known(one); XamlGeneratedProgram.XamlGeneratedMain(); }
}

public partial class App : Application
{
    Window? window; static Mutex? mine;
    public App()
    {
        AppDomain.CurrentDomain.UnhandledException += (_, e) => Log(e.ExceptionObject?.ToString());
        TaskScheduler.UnobservedTaskException += (_, e) => { Log(e.Exception.ToString()); e.SetObserved(); };
        UnhandledException += (_, e) => Log(e.Message + "\n" + e.Exception);
        InitializeComponent();
    }
    protected override void OnLaunched(LaunchActivatedEventArgs args)
    {
        if (!Alone()) { Environment.Exit(0); return; }
        Environment.CurrentDirectory = Path.GetTempPath();      // nothing started from here may stand in the app's folder: an update could not replace it
        try
        {
            window = new MainWindow();
            if (!Store.Test) { window.Activate(); return; }
            var h = WinRT.Interop.WindowNative.GetWindowHandle(window); SetWindowLongPtrW(h, -20, GetWindowLongPtrW(h, -20) | 0x08000000); window.AppWindow.Show(false); window.AppWindow.MoveInZOrderAtBottom();       // a test copy stays behind, and what is typed never lands in it
        }
        catch (Exception e) { Log(e.ToString()); throw; }
    }
    /// Windows may only make the button blink: a program that is not in front cannot always put itself there.
    public static void Front() { if (Current is App { window: { } w }) SetForegroundWindow(WinRT.Interop.WindowNative.GetWindowHandle(w)); }
    /// One window at a time: starting it again brings the open one forward, and hands it the reminder that was clicked.
    static bool Alone()
    {
        if (Store.Test) return true; mine = new Mutex(true, "AppleDHD-window", out var first); if (first) return true;
        Remind.Pass();
        foreach (var p in System.Diagnostics.Process.GetProcessesByName("AppleDHD")) using (p) if (p.Id != Environment.ProcessId && p.MainWindowHandle != 0) { if (IsIconic(p.MainWindowHandle)) ShowWindow(p.MainWindowHandle, 9); SetForegroundWindow(p.MainWindowHandle); return false; }
        return true;
    }
    [LibraryImport("user32.dll")][return: MarshalAs(UnmanagedType.Bool)] private static partial bool SetForegroundWindow(nint h);
    [LibraryImport("user32.dll")][return: MarshalAs(UnmanagedType.Bool)] private static partial bool ShowWindow(nint h, int how);
    [LibraryImport("user32.dll")][return: MarshalAs(UnmanagedType.Bool)] private static partial bool IsIconic(nint h);
    [LibraryImport("user32.dll")] private static partial nint GetWindowLongPtrW(nint h, int which);
    [LibraryImport("user32.dll")] private static partial nint SetWindowLongPtrW(nint h, int which, nint to);
    public static void Log(string? what) { try { Directory.CreateDirectory(Store.Home); File.AppendAllText(Path.Combine(Store.Home, "app.log"), $"{DateTime.Now:s} {what}\n"); } catch { } }
}
