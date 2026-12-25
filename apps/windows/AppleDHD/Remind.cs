using System.Security;
using System.Text.RegularExpressions;
using Microsoft.UI.Dispatching;
using Microsoft.Win32;
using Windows.Data.Xml.Dom;
using Windows.UI.Notifications;

namespace AppleDHD;

/// The reminders are handed to Windows a month ahead, so they come whether AppleDHD is open or not and nothing has to run for them.
/// Windows learns of the app only when there is a first reminder to show.
public static partial class Remind
{
    const string Who = "tonni19.AppleDHD", Classes = @"Software\Classes\"; const int Ahead = 30, Most = 300;
    static string Note => Path.Combine(Store.Home, "asked.txt"); static DispatcherQueueTimer? soon; static string last = "";
    [GeneratedRegex(@"^appledhd:/*day/(\d{4}-\d{2}-\d{2})/([A-Za-z0-9_-]{1,64})/?$")] private static partial Regex Address();
    public static string? Asked;
    /// All an address may ask for is a day.
    public static string? Known(string address) => Address().Match(address) is { Success: true } m && Days.Is(m.Groups[1].Value) ? $"{m.Groups[1].Value}/{m.Groups[2].Value}" : null;
    /// Started by a click while the window is open: that one gets it when it comes forward.
    public static void Pass() { if (Asked is not null) try { Directory.CreateDirectory(Store.Home); File.WriteAllText(Note, Asked); } catch (IOException) { } }
    public static (string? Date, string? Task) Take()
    {
        if (Asked is null) try { if (File.Exists(Note)) { Asked = Known("appledhd:day/" + File.ReadAllText(Note).Trim()); File.Delete(Note); } } catch (IOException) { }
        if (Asked?.Split('/') is not [var d, var t]) return (null, null); Asked = null; return (d, t);
    }

    public static void Start() { soon = DispatcherQueue.GetForCurrentThread().CreateTimer(); soon.Interval = TimeSpan.FromMilliseconds(900); soon.IsRepeating = false; soon.Tick += (_, _) => Now(); Store.Changed += Sync; Sync(); }
    /// Soon, and once for many changes.
    public static void Sync() { soon?.Stop(); soon?.Start(); }
    static ToastNotifier Notifier() => ToastNotificationManager.CreateToastNotifier(Who);
    /// Switched off for this app, or for all, in the settings of Windows.
    public static bool Blocked { get { if (Store.Test) return false; try { return Notifier().Setting != NotificationSetting.Enabled; } catch (Exception) { return false; } } }
    static string Safe(string s) => SecurityElement.Escape(new string([.. s.Where(c => c >= ' ')])) ?? "";

    static void Now()
    {
        var l = Store.Data.Settings.Notifications ? Rules.Reminders(Store.Data.Tasks, Days.Now() + 2000, Ahead).OrderBy(r => r.At).Take(Most).ToList() : [];
        // The timer can end while the window is closed or behind another.
        if (Store.Data.Settings.Notifications && Store.Data.Timer is { TaskId: { } id, Minutes: { } m } w && w.StartedAt + m * 60000.0 is var ends && ends > Days.Now() + 2000 && Store.Data.Tasks.FirstOrDefault(t => t.Id == Rules.RowId(id).Task) is { } on) l.Insert(0, new("timer", on.Id, w.Date ?? Days.Today(), "time is up", $"{on.Title}: carry on, or call it done?", ends));
        var sum = string.Join('\n', l.Select(r => $"{r.At}|{r.Key}|{r.Title}|{r.Body}")); if (sum == last && l.Count > 0) return; last = sum;
        if (Store.Test) { try { File.WriteAllText(Path.Combine(Store.Home, "reminders.txt"), string.Join('\n', l.Select(r => $"{Days.When(r.At):yyyy-MM-dd HH:mm} | {r.Title} | {r.Body} | appledhd:day/{r.Date}/{r.TaskId}"))); } catch (IOException) { } return; }
        try
        {
            if (l.Count > 0) Register(); else if (Registry.CurrentUser.OpenSubKey(Classes + @"AppUserModelId\" + Who) is null) return; var to = Notifier(); foreach (var old in to.GetScheduledToastNotifications()) to.RemoveFromSchedule(old);
            foreach (var r in l) { var doc = new XmlDocument(); doc.LoadXml($"<toast scenario=\"reminder\" activationType=\"protocol\" launch=\"appledhd:day/{r.Date}/{Safe(r.TaskId)}\"><visual><binding template=\"ToastGeneric\"><text>{Safe(r.Title)}</text><text>{Safe(r.Body)}</text></binding></visual><actions><action content=\"open the day\" activationType=\"protocol\" arguments=\"appledhd:day/{r.Date}/{Safe(r.TaskId)}\"/><action content=\"got it\" activationType=\"system\" arguments=\"dismiss\"/></actions></toast>"); to.AddToSchedule(new ScheduledToastNotification(doc, Days.When(r.At)) { ExpirationTime = Days.When(r.At).AddDays(1) }); }
        }
        catch (Exception e) { App.Log("reminders: " + e.Message); }
    }
    /// When the app is removed: nothing may come up for something that is no longer there.
    public static void Forget()
    {
        if (Store.Test || Registry.CurrentUser.OpenSubKey(Classes + @"AppUserModelId\" + Who) is null) return;
        try { var to = Notifier(); foreach (var old in to.GetScheduledToastNotifications()) to.RemoveFromSchedule(old); ToastNotificationManager.History.Clear(Who); } catch (Exception e) { App.Log("reminders: " + e.Message); }
        Registry.CurrentUser.DeleteSubKeyTree(Classes + @"AppUserModelId\" + Who, false); Registry.CurrentUser.DeleteSubKeyTree(Classes + "appledhd", false);
    }
    static void Register()
    {
        using (var k = Registry.CurrentUser.CreateSubKey(Classes + @"AppUserModelId\" + Who)) { k.SetValue("DisplayName", "AppleDHD"); k.SetValue("IconUri", Path.Combine(AppContext.BaseDirectory, "Assets", "appledhd.png")); k.SetValue("IconBackgroundColor", "FFFAE5D8"); }
        using (var k = Registry.CurrentUser.CreateSubKey(Classes + "appledhd")) { k.SetValue("", "URL:appledhd"); k.SetValue("URL Protocol", ""); using var c = k.CreateSubKey(@"shell\open\command"); c.SetValue("", $"\"{Environment.ProcessPath}\" \"%1\""); }
    }
}
