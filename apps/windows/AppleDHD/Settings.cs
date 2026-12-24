using System.Reflection;
using Microsoft.UI.Xaml;
using Microsoft.UI.Xaml.Automation;
using Microsoft.UI.Xaml.Controls;
using Microsoft.UI.Xaml.Media;
using Microsoft.UI.Xaml.Media.Imaging;
using Microsoft.Windows.Storage.Pickers;
using Windows.Graphics.Imaging;
using static AppleDHD.Kit;

namespace AppleDHD;

/// Settings, and everything that goes in or out as a file.
public sealed partial class MainWindow
{
    static readonly string[] Currencies = ["৳", "₹", "$", "€", "£", "¥", "₦", "₨"]; string armed = "";
    static UIElement Group(params UIElement?[] rows) { var l = rows.OfType<UIElement>().ToList(); return Box(Stack(0, [.. l.Select((r, i) => new Border { BorderBrush = B(Ink, 0.16), BorderThickness = new(0, i > 0 ? 2 : 0, 0, 0), Child = r })]), Paper, 20, new(0), 3, new(2, 3, 0.25)); }
    static FrameworkElement Said2(string title, string? hint, UIElement? end, UIElement? lead = null, double tall = 58) { var s = Stack(0, T(title, F.Heavy, 15, Word, tall: 1.3), hint is null ? null : T(hint, F.Hand, 15, Said, true, tall: 1.25)); s.VerticalAlignment = VerticalAlignment.Center; var g = Row(12, lead, Fill(s), end); g.MinHeight = tall; g.Padding = new(13, 7, 13, 8); return g; }
    static Border RowBadge(string icon, string bg, string ink) => new() { Width = 38, Height = 38, CornerRadius = new(14), Background = B(bg), BorderBrush = B(Ink), BorderThickness = new(3), VerticalAlignment = VerticalAlignment.Center, Child = Icon(icon, 17, ink, 2.7) };
    static FrameworkElement Does(string title, string hint, UIElement end, Action act, string? key = null) => Btn(Said2(title, hint, end), title, act, "Quiet", key, radius: 17);
    /// Asks once more in place before it goes ahead: the second press has to come within a few seconds.
    void Sure(string key, bool ask, Action act) { if (ask && armed != key) { armed = key; Draw(); Later(5000, () => { if (armed == key) { armed = ""; Draw(); } }); return; } armed = ""; act(); }
    static string Version => Assembly.GetExecutingAssembly().GetName().Version is { } v ? $"{v.Major}.{v.Minor}.{v.Build}" : "";

    FrameworkElement SettingsPage()
    {
        var full = !D.Empty; var clear = (int)Math.Round((1 - S.CardOpacity) * 100); var k = Rules.Streak(D.ActiveDays, today); static UIElement Part(string head, params UIElement?[] all) => Stack(0, [Kit.Section(head), .. all]); static UIElement Hand(string text) => T(text, F.Hand, 15.5, Said, true, tall: 1.3).At(0, -5, 0, 9);
        FrameworkElement Asks(string key, string title, string hint, UIElement badge, Action act) => Does(armed == key ? "press again to go ahead" : title, armed == key ? "it takes the place of everything you have now" : hint, badge, () => Sure(key, full, act), key);
        var left = Stack(20, Part("what you use", Hand("hide what you do not use. it leaves home and the menu, and nothing in it is deleted."), Group([.. Settings.Keys.Select(x => Said2(Settings.Label(x), null, Switch(S.Shows(x), $"show {Settings.Label(x)}", _ => Store.Quiet(d => d.ToggleSection(x))))),
                Said2("daily streak", S.Streak ? $"{Many(k.Current, "day")} in a row · best {k.Best}" : "your days are still counted", Switch(S.Streak, "daily streak", v => Store.Set(s => s with { Streak = v })), Flame(24, S.Streak && k.ActiveToday, S.Streak && k.Current > 0, 4.2))])),
            Part("help", Group(Does("take the tour again", "a quick walk around the app, one step at a time", RowBadge("info", "#ffe0c2", "#8a3f31"), () => { Select("home"); StartTour(); }), Does("keyboard shortcuts", "press ? anywhere to see them", Cap("?"), Keys))));

        var says = Chip($"{clear}%", "#f1e2d8", "#6d4136", 12.5); var slide = Kept("clear", () =>
        {
            var x = new Slider { Minimum = 0, Maximum = 60, StepFrequency = 2, Value = clear, HorizontalAlignment = HorizontalAlignment.Stretch, IsThumbToolTipEnabled = false, Tag = "clear" }; AutomationProperties.SetName(x, "see-through cards"); foreach (var part in new[] { "SliderTrackValueFill", "SliderTrackValueFillPointerOver", "SliderTrackValueFillPressed", "SliderThumbBackground", "SliderThumbBackgroundPointerOver", "SliderThumbBackgroundPressed" }) x.Resources[part] = B(Red); foreach (var part in new[] { "SliderTrackFill", "SliderTrackFillPointerOver", "SliderTrackFillPressed" }) x.Resources[part] = B("#ecd5ca"); foreach (var part in new[] { "SliderOuterThumbBackground" }) x.Resources[part] = B(Paper); x.Resources["SliderThumbBorderBrush"] = B(Ink);
            x.ValueChanged += (_, e) => { if (Math.Abs(1 - e.NewValue / 100 - S.CardOpacity) > 0.004) Store.Set(s => s with { CardOpacity = Math.Round(1 - e.NewValue / 100, 2) }); }; return x;
        }); if (Math.Abs(slide.Value - clear) > 1) slide.Value = clear;
        var look = Part("look", Group(Stack(0, Row(10, Fill(Stack(0, T("see-through cards", F.Heavy, 15, Word), T("higher lets more of the wall show through", F.Hand, 15, Said))), says), Seat(slide)).At(13, 9, 13, 4), Said2("show artwork", "turn off for a plain painted background", Switch(S.ArtworkEnabled, "show artwork", v => Store.Set(s => s with { ArtworkEnabled = v }))), Said2("week starts on", "calendars and weekly totals follow this", Choice("week starts on", S.WeekStart, [.. Days.Long.Select((d, i) => (i, d))], v => Store.Set(s => s with { WeekStart = v })))));
        var ahead = Part("upcoming", Group(Stack(8, Stack(0, T("show tasks due within", F.Heavy, 15, Word), T("how far ahead the upcoming list on home looks", F.Hand, 15, Said)), Flow(7, [.. new[] { (7, "7 days"), (14, "2 weeks"), (30, "30 days"), (60, "2 months") }.Select(x => { var on = S.UpcomingDays == x.Item1; return ChipBtn(x.Item2, on ? "#ffe6b3" : "#f1e2d8", on ? "#7a5312" : "#7d4d41", () => Store.Set(s => s with { UpcomingDays = x.Item1 })).Chosen(on); })])).At(13, 10, 13, 13)));
        var own = Kept("currency", () => Field(S.Currency, "or type your own", "custom currency symbol", t => { if (t != S.Currency && t.Length <= 3) Store.Set(s => s with { Currency = t }); }, 48)); own.MaxLength = 3; if (own.Text != S.Currency) own.Text = S.Currency;
        var money = Part("money", Group(Stack(10, T("currency", F.Heavy, 15, Word), Flow(7, [.. Currencies.Select(c => { var on = S.Currency == c; var b = Btn(new Border { Background = B(on ? "#b9a9e0" : Paper), BorderBrush = B(Ink), BorderThickness = new(3), CornerRadius = new(14), Child = T(c, F.Show, 17, on ? "#2f2350" : "#5b4a80").Mid() }, c, () => Store.Set(s => s with { Currency = c }), key: "money " + c, radius: 14).Sized(46, 44).Chosen(on); return b; })]), Seat(own)).At(13, 10, 13, 13)));
        var alerts = Part("alerts", Group(Said2("task reminders", Remind.Blocked ? "windows has them switched off for appledhd, in its own notification settings" : "windows shows them even while appledhd is closed", Switch(S.Notifications, "task reminders", v => { Store.Set(s => s with { Notifications = v }); Remind.Sync(); }))));
        var erase = Big(armed == "erase" ? "press again to erase it all" : "erase everything", armed == "erase" ? Red : "#ffd2cb", armed == "erase" ? OnRed : "#8f2c20", () => Sure("erase", true, () => { Store.Replace(new Planner { Settings = S with { PinnedNote = null } }, "everything erased"); selected = null; turned = null; }), 52, 15, "trash", key: "erase");
        var safe = Part("your data", Hand("appledhd keeps everything on this computer and sends it nowhere. keep a backup somewhere safe."), Group(Does("back up to a file", "saves every task, goal, note and record", RowBadge("download", "#dcecc9", "#3a5a29"), BackUp), Asks("restore", "restore from a backup", "from this app, the website or your phone", RowBadge("upload", "#e2dcf2", "#463668"), Restore), Asks("sample", "load sample data", "fills the app with an example week to explore", RowBadge("refresh", "#ffe6b3", "#7a5312"), () => { Store.Replace(Sample.Make(S, today), "sample data loaded"); selected = null; turned = null; }),
            Does("where it is kept", "opens the folder with your planner in it", RowBadge("eye", "#ffe0c2", "#8a3f31"), () => { Store.Flush(); var f = Path.Combine(Store.Home, "planner.json"); if (File.Exists(f)) Show(f); else Tell("nothing has been saved yet"); })), erase.At(0, 13), T($"appledhd {Version} · your planner, on your computer", F.Hand, 15, Said).Mid().At(0, 13));
        var right = Stack(20, look, ahead, money, alerts, safe); return Screen("settings", "#fffdf7", Header("settings", null, Plain, BackIf, HeadArt("settings")), Side ? Side2(28, 1040, (1, left), (1, right)) : Stack(20, left, right));
    }

    // ------------------------------------------------------------ files
    async Task<string?> Target(string name, string kind, string ext, PickerLocationId where)
    {
        if (Store.Test) return Path.Combine(Store.Home, name + ext); var p = new FileSavePicker(AppWindow.Id) { SuggestedFileName = name, DefaultFileExtension = ext, SuggestedStartLocation = where }; p.FileTypeChoices.Add(kind, [ext]); return (await p.PickSaveFileAsync())?.Path;
    }
    async void BackUp()
    {
        try { if (await Target($"appledhd-backup-{today}", "appledhd backup", ".json", PickerLocationId.DocumentsLibrary) is not { } file) return; await File.WriteAllTextAsync(file, Saved.Write(D, true)); Tell("backup saved", "show it", () => Show(file)); }
        catch (Exception e) { App.Log(e.ToString()); Tell("the backup could not be saved there. try another folder?"); }
    }
    async void Restore()
    {
        try
        {
            string? file; if (Store.Test) file = Path.Combine(Store.Home, "restore.json"); else { var p = new FileOpenPicker(AppWindow.Id) { SuggestedStartLocation = PickerLocationId.Downloads }; p.FileTypeFilter.Add(".json"); file = (await p.PickSingleFileAsync())?.Path; }
            if (file is null) return; if (new FileInfo(file).Length > 50_000_000 || Saved.Read(await File.ReadAllTextAsync(file)) is not { } d) { Tell("that file is not an appledhd backup, so nothing was changed"); return; } selected = null; turned = null; Store.Replace(d, "restored from backup"); Remind.Sync();
        }
        catch (Exception e) { App.Log(e.ToString()); Tell("that file could not be read, so nothing was changed"); }
    }
    /// The page as a picture, in the note's own colour, drawn clean and not as a copy of the screen.
    async void SaveNote(Note n)
    {
        var tint = Tint[n.Color % 6]; var lines = Stack(0, [.. Lines.Of(n.Text, n.Checked).Select(l => new Border { MinHeight = 44, BorderBrush = B(Ink, 0.14), BorderThickness = new(0, 0, 0, 2), Child = T(l.Raw, F.Bold, 30, l.Item && l.Checked ? "#8f7f6c" : "#4a3a26", true, tall: 1.4).Struck(l.Item && l.Checked) })]); var name = Row(16, Dot(30, tint, 5), Fill(T(n.Title, F.Show, 40, Title_, true, tall: 1.15)));
        var sheet = new Grid { Width = 840, Background = B(Mix(tint, 0.55, "#fbeede")), Children = { new Border { Margin = new(26), Padding = new(48, 36, 48, 46), CornerRadius = new(40), BorderBrush = B(Ink), BorderThickness = new(6), Background = B(Mix(tint, 0.3, "#fffdf7")), Child = Stack(0, name, T($"appledhd · {Days.PrettyFull(today)}", F.Bold, 24, Said).At(46, 2, 0, 22), new Microsoft.UI.Xaml.Shapes.Line { X2 = 690, Stroke = B(Ink, 0.35), StrokeThickness = 4, StrokeDashArray = [1.5, 2] }.At(0, 0, 0, 16), lines) } } };
        var stand = new Canvas { IsHitTestVisible = false, Margin = new(-9000, 0, 0, 0), Children = { sheet } }; root.Children.Insert(0, stand);
        try
        {
            var slug = System.Text.RegularExpressions.Regex.Replace(n.Title, @"[^\p{L}\p{M}\p{N}]+", "-").Trim('-').ToLowerInvariant(); if (slug.Length > 60) slug = slug[..60]; if (await Target($"appledhd-{(slug == "" ? "note" : slug)}", "picture", ".png", PickerLocationId.PicturesLibrary) is not { } file) return;
            sheet.UpdateLayout(); await Task.Delay(60); var k = Math.Min(1.0, 8000 / sheet.ActualHeight); var shot = new RenderTargetBitmap(); await shot.RenderAsync(sheet, (int)(1680 * k / root.XamlRoot.RasterizationScale), 0); var px = System.Runtime.InteropServices.WindowsRuntime.WindowsRuntimeBufferExtensions.ToArray(await shot.GetPixelsAsync());
            using (var to = File.Create(file)) using (var s = to.AsRandomAccessStream()) { var e = await BitmapEncoder.CreateAsync(BitmapEncoder.PngEncoderId, s); e.SetPixelData(BitmapPixelFormat.Bgra8, BitmapAlphaMode.Premultiplied, (uint)shot.PixelWidth, (uint)shot.PixelHeight, 96, 96, px); await e.FlushAsync(); }
            Tell("note saved as a picture", "show it", () => Show(file));
        }
        catch (Exception e) { App.Log(e.ToString()); Tell("the picture could not be saved. is there space left?"); }
        finally { root.Children.Remove(stand); }
    }
}
