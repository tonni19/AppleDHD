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
    static readonly (string Sign, string Name, string Coin)[] Currencies = [("৳", "taka", "taka"), ("₹", "indian rupee", "rupee"), ("$", "dollar", "dollar"), ("€", "euro", "euro"), ("£", "pound", "pound"), ("¥", "yen or yuan", "yen"), ("₦", "naira", "naira"), ("₨", "rupee", "rs")]; string armed = "";
    static UIElement Group(params UIElement?[] rows) { var l = rows.OfType<UIElement>().ToList(); return new Border { CornerRadius = new(20), Background = B(Paper), BorderBrush = B(Edge), BorderThickness = new(2), Child = Stack(0, [.. l.Select((r, i) => new Border { BorderBrush = B(Hair), BorderThickness = new(0, i > 0 ? 2 : 0, 0, 0), Child = r })]) }; }
    static FrameworkElement Item(string title, string? hint, UIElement? end, UIElement? lead = null, double tall = 58) { var g = Row(12, lead, Fill(Stack(0, T(title, F.Heavy, 15, Word, tall: 1.3), hint is null ? null : Aside(hint, 15, wrap: true)).Middle()), end); g.MinHeight = tall; g.Padding = new(14, 7, 13, 8); return g; }
    static Border RowBadge(string icon, string bg, string ink) => new() { Width = 38, Height = 38, CornerRadius = new(14), Background = B(bg), BorderBrush = B(Edge), BorderThickness = new(2), VerticalAlignment = VerticalAlignment.Center, Child = Icon(icon, 17, ink, 2.6) };
    static FrameworkElement Does(string title, string hint, UIElement end, Action act, string? key = null) => Btn(Item(title, hint, end), title, act, "Quiet", key, radius: 17);
    /// Asks once more in place before it goes ahead: the second press has to come within a few seconds.
    void Sure(string key, bool ask, Action act) { if (ask && armed != key) { armed = key; Draw(); Later(5000, () => { if (armed == key) { armed = ""; Draw(); } }); return; } armed = ""; act(); }
    static string Version => Assembly.GetExecutingAssembly().GetName().Version is { } v ? $"{v.Major}.{v.Minor}.{v.Build}" : "";
    static string FlameOf(StreakInfo k) => k.ActiveToday ? "flame" : k.Current > 0 ? "flame-low" : "flame-out";

    /// A tiny page in the colours it offers, so the choice is made by looking and not by a name.
    static Button Swatch(Look l, bool on)
    {
        static Border Bit(string color, double tall, double round) => new() { Height = tall, CornerRadius = new(round), Background = B(color) }; var line = Bit(l.Title, 6, 3); line.Width = 44; line.HorizontalAlignment = HorizontalAlignment.Left;
        var page = new Border { Height = 80, Margin = new(9, 9, 9, -14), Padding = new(7), CornerRadius = new(11), Background = B(l.Card), BorderBrush = B(l.Ink), BorderThickness = new(2), Child = Stack(7, line, Cols(4, (1.4, Bit(l.Red, 15, 6)), (1, Bit(l.Lit, 15, 6))), Bit(l.Sunk, 6, 3)) };
        // What hangs over the foot is cut off by a grid of its own: a border only draws round what is in it.
        var tile = new Grid { Height = 76, CornerRadius = new(17), Background = B(l.Wall), Children = { new Grid { VerticalAlignment = VerticalAlignment.Top, Children = { page } }, new Border { CornerRadius = new(17), BorderBrush = B(on ? Ink : Edge), BorderThickness = new(2.5) } } };
        return Btn(Stack(6, tile, Mid(Row(5, on ? Icon("check", 13, Kit.Title, 3.4) : null, T(l.Name, on ? F.Show : F.Soft, 14, on ? Kit.Title : Said)))), l.Name, () => Store.Set(s => s with { Look = l.Name }), "Still", "look " + l.Name, radius: 17).Chosen(on);
    }

    FrameworkElement SettingsPage()
    {
        var full = !D.Empty; var clear = (int)Math.Round((1 - S.CardOpacity) * 100); var k = Rules.Streak(D.ActiveDays, today); static UIElement Part(string head, params UIElement?[] all) => Stack(0, [Kit.Section(head), .. all]); static UIElement Hand(string text) => Aside(text, wrap: true).At(0, -5, 0, 9); static T2 Wide2<T2>(T2 el, double w) where T2 : FrameworkElement { el.Width = w; el.VerticalAlignment = VerticalAlignment.Center; return el; }
        FrameworkElement Asks(string key, string title, string hint, UIElement badge, Action act) => Does(armed == key ? "press again to go ahead" : title, armed == key ? Cloud.In ? "it takes the place of what you have now, on every device" : "it takes the place of everything you have now" : hint, badge, () => Sure(key, full, act), key);
        var use = Part("what you use", Hand("hide what you do not use. it leaves home and the menu, and nothing in it is deleted."), Group([.. Settings.Keys.Select(x => Item(Settings.Label(x), null, Kit.Switch(S.Shows(x), $"show {Settings.Label(x)}", _ => Store.Quiet(d => d.ToggleSection(x))))),
                Item("daily streak", S.Streak ? $"{Many(k.Current, "day")} · best {k.Best}. a day off now and then does not end it" : "your days are still counted", Kit.Switch(S.Streak, "daily streak", v => Store.Set(s => s with { Streak = v })), Art(S.Streak ? FlameOf(k) : "flame-out", 34))]));
        var help = Part("help", Group(Does("take the tour again", "a quick walk around the app, one step at a time", RowBadge("info", Pale, Said), () => { Select("home"); StartTour(); }), Side ? Does("keyboard shortcuts", "press ? anywhere to see them", Cap("?"), Keys) : null, Side ? Item("show the keys in the menu", "a small key next to each page. the keys work either way", Kit.Switch(S.ShowKeys, "show the keys in the menu", v => Store.Set(s => s with { ShowKeys = v }))) : null));

        // The hours that get planned.
        FrameworkElement Clock2(string value, string name, Func<string, bool> fits, Func<Settings, string, Settings> put) => Wide2(TimeField(value, name, t => { if (t is not null && fits(t)) Store.Set(s => put(s, t)); else Draw(); }, tall: 44), 140);
        int[] limits = [60, 120, 180, 240, 360]; if (!limits.Contains(S.DailyLimit)) limits = [.. limits.Append(S.DailyLimit).Order()]; var rest = Seven(5); for (var i = 0; i < 7; i++) { var d = (i + S.WeekStart) % 7; var on = S.RestDays.Contains(d); Put(rest, Kit.Pill(Days.Short[d], on, () => Store.Set(s => s with { RestDays = on ? [.. s.RestDays.Where(x => x != d)] : [.. s.RestDays.Append(d).Order()] }), 42, 13, Days.Long[d], "rest " + d, true, Green.Soft, Green.Ink), i); }
        var day = Part("your day", Hand("used when the app looks for free time. it only ever suggests."), Group(Item("starts at", null, Clock2(S.DayStart, "your day starts at", t => string.CompareOrdinal(t, S.DayEnd) < 0, (s, t) => s with { DayStart = t })), Item("ends at", null, Clock2(S.DayEnd, "your day ends at", t => string.CompareOrdinal(t, S.DayStart) > 0, (s, t) => s with { DayEnd = t })),
            Item("planned work a day", "no day gets more than this", Choice("planned work a day", S.DailyLimit, [.. limits.Select(m => (m, Days.HowLong(m)))], v => Store.Set(s => s with { DailyLimit = v }))), Item("easiest to focus", null, Choice<string?>("when it is easiest to focus", S.BestTime, [(null, "no preference"), ("morning", "mornings"), ("afternoon", "afternoons"), ("evening", "evenings")], v => Store.Set(s => s with { BestTime = v }))),
            Stack(8, T("rest days", F.Heavy, 15, Word), rest).At(14, 10, 13, 13)));
        var menu = Side ? null : Part("your menu", Hand("today and the calendar are always there. pick two more, the rest wait under more."), Table2([.. Settings.Pickable.Where(S.Shows).Select(t => Kit.Pill(t, S.Tabs.Contains(t), () => { if (!S.Tabs.Contains(t)) Store.Set(s => s with { Tabs = [.. s.Tabs.Append(t).TakeLast(2)] }); }, 46, 14.5, key: "menu " + t, wide: true))]));

        var says = Chip($"{clear}%", Sunk, Said, 12.5); var slide = Kept("clear", () =>
        {
            var x = new Slider { Minimum = 0, Maximum = 60, StepFrequency = 2, Value = clear, HorizontalAlignment = HorizontalAlignment.Stretch, IsThumbToolTipEnabled = false, Tag = "clear" }; AutomationProperties.SetName(x, "see-through cards"); void Dye(string color, params string[] parts) { foreach (var part in parts) x.Resources[part] = B(color); }
            Dye(Red, "SliderTrackValueFill", "SliderTrackValueFillPointerOver", "SliderTrackValueFillPressed", "SliderThumbBackground", "SliderThumbBackgroundPointerOver", "SliderThumbBackgroundPressed"); Dye(Hair, "SliderTrackFill", "SliderTrackFillPointerOver", "SliderTrackFillPressed"); Dye(Paper, "SliderOuterThumbBackground"); Dye(Edge, "SliderThumbBorderBrush");
            x.ValueChanged += (_, e) => { if (Math.Abs(1 - e.NewValue / 100 - S.CardOpacity) > 0.004) Store.Set(s => s with { CardOpacity = Math.Round(1 - e.NewValue / 100, 2) }); }; return x;
        }); if (Math.Abs(slide.Value - clear) > 1) slide.Value = clear;
        var look = Part("look", Group(Stack(9, T("colours", F.Heavy, 15, Word), Cols(9, [.. Look.All.Select(l => (1.0, (UIElement?)Swatch(l, S.Look == l.Name)))])).At(14, 11, 14, 12), Stack(0, Row(10, Fill(Stack(0, T("see-through cards", F.Heavy, 15, Word), Aside("higher lets more of the wall show through", 15))), says), Seat(slide)).At(14, 9, 13, 4), Item("show artwork", "turn off for a plain painted background", Kit.Switch(S.ArtworkEnabled, "show artwork", v => Store.Set(s => s with { ArtworkEnabled = v }))), Item("week starts on", "calendars and weekly totals follow this", Choice("week starts on", S.WeekStart, [.. Days.Long.Select((d, i) => (i, d))], v => Store.Set(s => s with { WeekStart = v })))));
        var ahead = Part("upcoming", Group(Stack(9, Stack(0, T("show tasks due within", F.Heavy, 15, Word), Aside("how far ahead the upcoming list on home looks", 15)), Flow(7, [.. new[] { (7, "7 days"), (14, "2 weeks"), (30, "30 days"), (60, "2 months") }.Select(x => Kit.Pill(x.Item2, S.UpcomingDays == x.Item1, () => Store.Set(s => s with { UpcomingDays = x.Item1 }), bg: Gold.Soft, ink: Gold.Ink))])).At(14, 10, 13, 13)));
        var own = Kept("currency", () => { var f = Field(S.Currency, "", "custom currency symbol", t => { if (t != S.Currency && t.Length <= 3) Store.Set(s => s with { Currency = t }); }, 46); f.Width = 92; f.MaxLength = 3; f.TextAlignment = TextAlignment.Center; return f; }); if (own.Text != S.Currency) own.Text = S.Currency;
        var coins = new Grid(); var wide = Side ? 8 : 4; for (var i = 0; i < Currencies.Length; i++) { var c = Currencies[i]; var on = S.Currency == c.Sign; if (i < wide) coins.ColumnDefinitions.Add(new() { Width = new(1, GridUnitType.Star) }); if (i % wide == 0) coins.RowDefinitions.Add(new() { Height = GridLength.Auto }); var b = Btn(new Border { Background = on ? B(RedSoft) : None, BorderBrush = on ? B(Ink) : None, BorderThickness = new(2.5), CornerRadius = new(17), Child = Mid2(Art(c.Coin, 44)) }, c.Name, () => Store.Set(s => s with { Currency = c.Sign }), key: "money " + c.Name, tip: c.Name, radius: 17).Sized(55, 55).Chosen(on); Grid.SetColumn(b, i % wide); Grid.SetRow(b, i / wide); coins.Children.Add(b); }
        var money = Part("money", Group(Stack(10, T("currency", F.Heavy, 15, Word), coins.At(-7, 0, -7), Row(12, Fill(Aside("not here? type your own")), Seat(own))).At(14, 10, 13, 13)));
        (int?, string)[] minds = [(null, "none"), (0, "at the time"), (5, "5 min before"), (10, "10 min before"), (30, "30 min before"), (60, "1 hour before")]; if (minds.All(m => m.Item1 != S.RemindBy)) minds = [.. minds, (S.RemindBy, $"{S.RemindBy} min before")];
        var alerts = Part("alerts", Group(Item("task reminders", Remind.Blocked ? "windows has them switched off for AppleDHD, in its own notification settings" : "windows shows them even while AppleDHD is closed", Kit.Switch(S.Notifications, "task reminders", v => { Store.Set(s => s with { Notifications = v }); Remind.Sync(); })), S.Notifications ? Item("usual reminder", "what a new task with a time starts with", Choice("usual reminder", S.RemindBy, minds, v => Store.Set(s => s with { RemindBy = v }))) : null));
        var hot = armed == "erase"; var erase = Big(hot ? Cloud.In ? "press again to erase it on every device" : "press again to erase it all" : "erase everything", hot ? Danger.Ink : Danger.Soft, hot ? "#ffffff" : Danger.Ink, () => Sure("erase", true, () => { Store.Replace(new Planner { Settings = S with { PinnedNote = null } }, "everything erased"); selected = null; turned = null; }), 52, 15, "trash", key: "erase");
        var safe = Part("your data", Hand(Cloud.In ? "AppleDHD keeps everything on this computer, and a copy in your own google drive. nobody else gets it." : "AppleDHD keeps everything on this computer and sends it nowhere. keep a backup somewhere safe."), Group(Does("back up to a file", "saves every task, goal, note and record", RowBadge("download", Green.Soft, Green.Ink), BackUp), Asks("restore", "restore from a backup", "from this app, the website or your phone", RowBadge("upload", Plum.Soft, Plum.Ink), Restore), Asks("sample", "load sample data", "fills the app with an example week to explore", RowBadge("refresh", Gold.Soft, Gold.Ink), () => { Store.Replace(Sample.Make(S, today), "sample data loaded"); selected = null; turned = null; }),
            Does("go back to an earlier day", "a copy is kept of each of the last ten days you used it", RowBadge("undo", Pale, Said), GoBack), Does("where it is kept", "opens the folder with your planner in it", RowBadge("search", Pale, Said), () => { Store.Flush(); var f = Path.Combine(Store.Home, "planner.json"); if (File.Exists(f)) Show(f); else Tell("nothing has been saved yet"); })), erase.At(0, 13), Aside($"AppleDHD {Version} · your planner, on your computer", 15).Mid().At(0, 13));
        var fresh = !Updates.Can ? null : Part("new versions", Group(NewVersion(), Item("get them automatically", "fetched quietly from github, put in when you close AppleDHD. it asks for the newest version and sends nothing about you", Kit.Switch(Updates.Auto, "get new versions by itself", v => { Updates.Auto = v; Draw(); })), Updates.Lines(false).Count > 0 ? Does($"what is new in {Updates.Here}", "the changes, in a few lines", RowBadge("note", Pale, Said), () => News(null)) : null));
        var devices = Cloud.Can ? Part("your devices", Hand(Cloud.In ? "what you change on one is on the others a moment later. it goes through your own google drive, in a folder only AppleDHD can open." : "sign in with google on each of them, and they share one planner. it is kept in your own google drive, in a folder only AppleDHD can open."), Together()) : null;
        return Screen("settings", Card, Header("settings", null, Plain, BackIf, HeadArt("settings")), Side ? Side2(28, 1040, (1, Stack(20, devices, use, help, fresh, safe)), (1, Stack(20, day, look, ahead, money, alerts))) : Stack(20, devices, use, help, day, menu, look, ahead, money, alerts, fresh, safe));
    }
    /// Whether the devices share a planner, and what can be done about it.
    UIElement Together()
    {
        static string Ago(DateTime t) { var m = (int)(DateTime.UtcNow - t).TotalMinutes; return m < 1 ? "just now" : m < 60 ? $"{m} min ago" : m < 1440 ? $"{Many(m / 60, "hour")} ago" : $"{Many(m / 1440, "day")} ago"; } Button Do(string text, Action act, bool main = false) => ChipBtn(text, main ? Red : Pale, main ? OnRed : Said, act, key: "sync");
        if (Cloud.State == Cloud.At.Asking) return Group(Item("finish in your browser", "google asks there whether AppleDHD may keep your planner in its own folder", Do("never mind", Cloud.Never)));
        if (!Cloud.In) return Group(Item("not signed in", Cloud.Why == "" ? "your planner is only on this computer" : Cloud.Why, Do("sign in with google", () => _ = Cloud.SignIn(), true)));
        return Group([Item(Cloud.Email, Cloud.State switch { Cloud.At.Busy => "syncing now", Cloud.At.Failed => Cloud.Why, _ => Cloud.Last is { } l ? $"up to date, {Ago(l)}" : "up to date" }, Do("sync now", Cloud.Look), RowBadge("check", Cloud.State == Cloud.At.Failed ? Pale : Green.Soft, Cloud.State == Cloud.At.Failed ? Said : Green.Ink)),
            .. Cloud.Devices.Select(d => Item(d.Name, d.Here ? "this computer" : $"last wrote something {Ago(d.Seen)}", null, tall: 52)),
            Does("sign out on this computer", "your planner stays here, and on your other devices", RowBadge("undo", Pale, Said), () => _ = Cloud.SignOut(), "signout"),
            Does(armed == "uncloud" ? "press again to delete it" : "delete the copy in google drive", armed == "uncloud" ? "all your devices stop syncing. each keeps the planner it has" : "for when you want to stop syncing altogether", RowBadge("trash", Danger.Soft, Danger.Ink), () => Sure("uncloud", true, () => _ = Cloud.Delete()), "uncloud")]);
    }
    /// Where a new version stands, with the one thing that can be done about it.
    FrameworkElement NewVersion()
    {
        var n = Updates.Next; Button Do(string text, Action act, bool main = false) => ChipBtn(text, main ? Red : Pale, main ? OnRed : Said, act, key: "version"); void Look() => _ = Updates.Look(true);
        return Updates.State switch
        {
            Updates.At.Looking => Item($"you have version {Updates.Here}", "looking for a newer one", null),
            Updates.At.Coming => Stack(8, Row(10, Fill(T($"version {n} is on its way", F.Heavy, 15, Word)), Aside($"{Updates.Part * 100:0}%")), Bar((int)(Updates.Part * 100), Green.Color, 13, Green.Soft)).At(14, 12, 14, 14),
            Updates.At.Ready => Item($"version {n} is ready", Updates.Stuck ? "it did not go in last time. the installer will say why" : "it goes in when you close AppleDHD, or now", Row(7, Updates.Lines(true).Count > 0 ? Do("what is new", () => News(n)) : null, Updates.Stuck ? Do("install it", Updates.ByHand, true) : Do("restart now", Updates.Restart, true))),
            Updates.At.Found => Item($"version {n} is out", "you have " + Updates.Here, Do("get it", Look, true)),
            Updates.At.Failed => Item($"you have version {Updates.Here}", $"{Updates.Why}. it is tried again later", Do("try now", Look)),
            Updates.At.None => Item($"you have version {Updates.Here}", "that is the newest one", Do("look again", Look)),
            _ => Item($"you have version {Updates.Here}", null, Do("look for a newer one", Look)),
        };
    }
    public void News(Version? waiting) { Sheet s = null!; s = Open("news", $"what is new in {waiting ?? Updates.Here}", SheetArt("logo"), _ => Stack(14, Stack(10, [.. Updates.Lines(waiting is not null).Select(l => Row(10, new Border { Width = 8, Height = 8, CornerRadius = new(4), Background = B(Red), VerticalAlignment = VerticalAlignment.Top, Margin = new(0, 7, 0, 0) }, Fill(T(l, F.Bold, 15, Word, true, tall: 1.45))))]), Foot(null, null, First("nice", () => s.Close())))); }
    /// The planner as it was on one of the last ten days. What is there now can be had back with undo.
    void GoBack()
    {
        var l = Store.Earlier(); Sheet s = null!; if (l.Count == 0) { Tell("no copies yet. the first one is made tomorrow"); return; }
        s = Open("earlier", "go back to an earlier day", SheetArt("calendar"), _ => Stack(12, Hint("your planner becomes what it was at the end of that day. you can undo it right after."), Stack(8, [.. l.Select(x => Lay(Row(10, Fill(Stack(0, T(Days.Word(x.Date, today), F.Heavy, 15, Word), Aside($"{Many(x.Was.Tasks.Count, "task")}, {Many(x.Was.Lists.Count, "note")}", 15)).Middle()), ChipBtn("go back", Pale, Said, () => { s.Close(); selected = null; turned = null; Store.Replace(x.Was, $"back to {Days.Word(x.Date, today)}"); Remind.Sync(); }, key: "back " + x.Date, name: $"go back to {Days.Word(x.Date, today)}")), radius: 16, pad: new(13, 6, 9, 7), lift: false))]), Foot(null, null, Cancel("never mind", () => s.Close()))));
    }
    static Grid Table2(List<Button> l) { var g = new Grid { ColumnSpacing = 8, RowSpacing = 8, ColumnDefinitions = { new() { Width = new(1, GridUnitType.Star) }, new() { Width = new(1, GridUnitType.Star) } } }; for (var i = 0; i < l.Count; i++) { if (i % 2 == 0) g.RowDefinitions.Add(new() { Height = GridLength.Auto }); Grid.SetColumn(l[i], i % 2); Grid.SetRow(l[i], i / 2); g.Children.Add(l[i]); } return g; }

    // ------------------------------------------------------------ files
    async Task<string?> Target(string name, string kind, string ext, PickerLocationId where)
    {
        if (Store.Test) return Path.Combine(Store.Home, name + ext); var p = new FileSavePicker(AppWindow.Id) { SuggestedFileName = name, DefaultFileExtension = ext, SuggestedStartLocation = where }; p.FileTypeChoices.Add(kind, [ext]); return (await p.PickSaveFileAsync())?.Path;
    }
    async void BackUp()
    {
        try { if (await Target($"appledhd-backup-{today}", "AppleDHD backup", ".json", PickerLocationId.DocumentsLibrary) is not { } file) return; await File.WriteAllTextAsync(file, Saved.Write(D, true)); Tell("backup saved", "show it", () => Show(file)); }
        catch (Exception e) { App.Log(e.ToString()); Tell("the backup could not be saved there. try another folder?"); }
    }
    async void Restore()
    {
        try
        {
            string? file; if (Store.Test) file = Path.Combine(Store.Home, "restore.json"); else { var p = new FileOpenPicker(AppWindow.Id) { SuggestedStartLocation = PickerLocationId.Downloads }; p.FileTypeFilter.Add(".json"); file = (await p.PickSingleFileAsync())?.Path; }
            if (file is null) return; if (new FileInfo(file).Length > 50_000_000 || Saved.Read(await File.ReadAllTextAsync(file)) is not { } d) { Tell("that file is not an AppleDHD backup, so nothing was changed"); return; } selected = null; turned = null; Store.Replace(d, "restored from backup"); Remind.Sync();
        }
        catch (Exception e) { App.Log(e.ToString()); Tell("that file could not be read, so nothing was changed"); }
    }
    /// The page as a picture, in the note's own colour, drawn clean and not as a copy of the screen.
    async void SaveNote(Note n)
    {
        var tint = Tint[n.Color % 6]; var lines = Stack(0, [.. Lines.Of(n.Text, n.Checked).Select(l => new Border { MinHeight = 44, BorderBrush = B(Ink, 0.14), BorderThickness = new(0, 0, 0, 2), Child = T(l.Raw, F.Bold, 30, l.Item && l.Checked ? Said : Word, true, tall: 1.4).Struck(l.Item && l.Checked) })]); var name = Row(16, Dot(30, tint, 4), Fill(T(n.Title, F.Show, 40, Kit.Title, true, tall: 1.15)));
        var sheet = new Grid { Width = 840, Background = B(Mix(tint, 0.55, Wall)), Children = { new Border { Margin = new(26), Padding = new(48, 36, 48, 46), CornerRadius = new(40), BorderBrush = B(Ink), BorderThickness = new(5), Background = B(Mix(tint, 0.3, "#ffffff")), Child = Stack(0, name, T($"AppleDHD · {Days.PrettyFull(today)}", F.Bold, 24, Said).At(46, 2, 0, 22), new Microsoft.UI.Xaml.Shapes.Line { X2 = 690, Stroke = B(Ink, 0.35), StrokeThickness = 4, StrokeDashArray = [1.5, 2] }.At(0, 0, 0, 16), lines) } } };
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
