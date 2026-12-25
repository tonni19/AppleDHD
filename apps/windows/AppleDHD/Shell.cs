using Microsoft.UI.Input;
using Microsoft.UI.Windowing;
using Microsoft.UI.Xaml;
using Microsoft.UI.Xaml.Automation;
using Microsoft.UI.Xaml.Controls;
using Microsoft.UI.Xaml.Input;
using Microsoft.UI.Xaml.Media;
using Windows.Graphics;
using Windows.System;
using static AppleDHD.Kit;

namespace AppleDHD;

/// The arrangements, decided by the room there is: a narrow window gets the phone's one column, a wide one the side bar, the month and the day.
public enum Mode { Phone, Low, Tablet, TabletWide, Desk, Wide }

/// The window: where you are, what is on top of it, and the keys that work everywhere. Each screen is in a file of its own.
public sealed partial class MainWindow : Window
{
    public static MainWindow Now = null!;
    /// What the caption buttons take at the top.
    const double Top = 36;
    /// The strip along the foot of the window that the café stands on. Pages end at its line: what is further down waits behind it.
    const double FloorTall = 32;
    readonly ContentControl host = new() { IsTabStop = true, UseSystemFocusVisuals = false, HorizontalContentAlignment = HorizontalAlignment.Stretch, VerticalContentAlignment = VerticalAlignment.Stretch };
    readonly Grid root = new(), room = new() { IsHitTestVisible = false }, frame = new(), floor = new() { IsHitTestVisible = false }, menu = new() { HorizontalAlignment = HorizontalAlignment.Left }, over = new(), said = new(), guide = new(), drag = new() { Height = Top, VerticalAlignment = VerticalAlignment.Top, Background = None };
    RectInt32 spot;

    Mode mode = Mode.Desk;
    bool Side => mode != Mode.Phone; bool Floored => Side && mode != Mode.Low && S.ArtworkEnabled; bool Roomy => mode is Mode.Desk or Mode.Wide; bool Labels => Roomy && !S.SlimSide; bool DayBeside => mode >= Mode.Tablet; bool NoteBeside => mode >= Mode.TabletWide;
    static Planner D => Store.Data; static Settings S => Store.Data.Settings;
    string today = Days.Today(); double now = Days.Now(); string shownAt = "";

    // ------------------------------------------------------------ where you are
    sealed record Place(string Name, string? Param = null);
    List<Place> stack = [new("home")];
    Place Here => stack[^1];
    static readonly string[] Tabs = ["home", "goals", "cycle", "budget", "notes"];
    /// Down the side there is room for every page. The bar of a narrow window has today and the calendar, two pages of one's own choosing, and a way to the rest.
    List<string> ShownTabs => Side ? [.. Tabs.Where(t => t == "home" || S.Shows(t))] : ["home", .. S.Shows("calendar") ? (string[])["calendar"] : [], .. S.Tabs.Concat(Settings.Pickable).Where(S.Shows).Distinct().Take(2), "more"];
    static string Called(string tab) => tab == "home" ? "today" : tab;
    string Tab => stack.AsEnumerable().Reverse().Select(p => p.Name == "note" ? "notes" : p.Name).FirstOrDefault(n => Tabs.Contains(n) || !Side && n is "calendar" or "more") ?? "home";
    /// Pages only a narrow window has. With a side bar, what they hold is on home already.
    bool AtHome => Here.Name == "home" || Side && Here.Name is "calendar" or "more";
    void Go(string name, string? param = null) { var p = new Place(name, param); if (Here == p) return; stack.Add(p); Fresh(); }
    void Swap(string name, string? param = null) { stack[^1] = new(name, param); Fresh(name == "note" ? "notes-list" : null); }
    void Pop() { if (stack.Count < 2) return; stack.RemoveAt(stack.Count - 1); Fresh(); }
    void Select(string tab) { if (stack.Count == 1 && Here.Name == tab) return; stack = [new(tab)]; Fresh(); }
    /// Another page starts at its top, with nothing left over from the last one.
    void Fresh(string? but = null) { foreach (var k in scrolls.Keys.Where(k => k != but).ToList()) scrolls.Remove(k); kept.Clear(); placed.Clear(); sorting = false; armed = ""; writing = null; Draw(); }

    // ------------------------------------------------------------ what stays while the page around it is made again
    readonly Dictionary<string, ScrollViewer> scrolls = []; readonly Dictionary<string, FrameworkElement> kept = []; readonly Dictionary<string, FrameworkElement> marks = [];
    /// A place that scrolls. It outlives the drawing, so ticking something off never throws you back to the top.
    Border Scroll(string key, UIElement body, Thickness pad)
    {
        if (!scrolls.TryGetValue(key, out var s)) scrolls[key] = s = new() { Content = new Border(), HorizontalScrollMode = ScrollMode.Disabled, HorizontalScrollBarVisibility = ScrollBarVisibility.Disabled, VerticalScrollBarVisibility = ScrollBarVisibility.Auto, IsTabStop = false, BringIntoViewOnFocusChange = true };
        var b = (Border)s.Content; b.Child = null; b.Padding = pad; b.Child = body; return Seat(s);
    }
    /// A field that keeps its text and its cursor while the page is drawn again. It goes on the page in a `Seat`.
    T Kept<T>(string key, Func<T> make) where T : FrameworkElement { if (kept.TryGetValue(key, out var el) && el is T t) return t; var n = make(); kept[key] = n; return n; }
    T Mark<T>(string name, T el) where T : FrameworkElement { marks[name] = el; return el; }

    public MainWindow()
    {
        Now = this; Title = "AppleDHD"; Store.Open();
        ExtendsContentIntoTitleBar = true; host.Content = root; Content = host; foreach (var l in (Grid[])[room, frame, floor, menu, over, drag, said, guide]) root.Children.Add(l); SetTitleBar(drag);
        AppWindow.TitleBar.PreferredHeightOption = TitleBarHeightOption.Standard; Dress();
        AppWindow.SetIcon(Path.Combine(AppContext.BaseDirectory, "Assets", "appledhd.ico")); Settle();
        root.SizeChanged += (_, e) => { var m = Fit(e.NewSize.Width, e.NewSize.Height - Top); if (m != mode || first) { mode = m; if (DayBeside && Here.Name == "day") { var d = Here.Param; stack.RemoveAt(stack.Count - 1); if (stack.Count == 0 || !stack.Any(p => p.Name == "home")) stack = [new("home")]; selected = d; } if (Side && Here.Name is "calendar" or "more") stack = [new("home")]; Fresh(); if (touring) DispatcherQueue.TryEnqueue(ShowStop); } else { if (Math.Abs(e.NewSize.Height - e.PreviousSize.Height) > 2) Fitted(); if (touring) DispatcherQueue.TryEnqueue(ShowStop); } if (first) { first = false; Begin(); } };
        host.KeyDown += Key; host.CharacterReceived += Char; host.PointerPressed += (_, e) => { if (e.GetCurrentPoint(root).Properties.IsXButton1Pressed) { e.Handled = true; Back(); } };
        Store.Changed += Draw; Store.Changed += Watch; var t = DispatcherQueue.CreateTimer(); t.Interval = TimeSpan.FromSeconds(20); t.Tick += (_, _) => Clock(); t.Start(); Activated += (_, e) => { var front = e.WindowActivationState != WindowActivationState.Deactivated; if (front) { Clock(); Asked(); } Cloud.Front(front); }; host.PreviewKeyDown += (_, _) => typed = DateTime.UtcNow;
        AppWindow.Closing += async (_, e) => { if (leaving) return; Store.Place(spot.X, spot.Y, spot.Width, spot.Height, AppWindow.Presenter is OverlappedPresenter { State: OverlappedPresenterState.Maximized } ? 1 : 0); Store.Flush(); if (Cloud.Leaving) { leaving = true; e.Cancel = true; AppWindow.Hide(); await Cloud.Leave(); Updates.Leaving(); Close(); } else Updates.Leaving(); };
    }
    bool first = true, fitting, leaving; DateTime typed;
    /// Somebody is in the middle of something that must not change under their hands.
    public bool Working => carrying || DateTime.UtcNow - typed < TimeSpan.FromSeconds(2.5) && FocusManager.GetFocusedElement(root.XamlRoot) is TextBox;
    /// Back from the browser.
    public void Forward() { if (!Store.Test) { Activate(); App.Front(); } }
    /// The month, the hours and the café are as tall as the window leaves them, so they are laid out again once a drag of its edge pauses.
    void Fitted() { if (fitting) return; fitting = true; Later(90, () => { fitting = false; if (!carrying) Draw(); }); }
    /// The window in the colours of the look that is on.
    void Dress()
    {
        Kit.On = Look.Of(S.Look); kept.Clear(); root.Background = B(Wall); var bar = AppWindow.TitleBar; bar.ButtonBackgroundColor = bar.ButtonInactiveBackgroundColor = C(Wall, 0); bar.ButtonForegroundColor = bar.ButtonHoverForegroundColor = bar.ButtonPressedForegroundColor = C(Kit.Title); bar.ButtonInactiveForegroundColor = C(Kit.Said); bar.ButtonHoverBackgroundColor = C(Ink, 0.12); bar.ButtonPressedBackgroundColor = C(Ink, 0.2);
    }
    void Begin() { Remind.Start(); Updates.Changed += () => { if (Here.Name == "settings" && !carrying) Draw(); }; Updates.Start(); Cloud.Changed += () => { if (Here.Name == "settings" && !carrying) Draw(); }; Cloud.Start(); Watch(); Asked(); if (!S.GuideSeen && Here.Name == "home") StartTour(); }

    static Mode Fit(double w, double h) => w < 600 ? Mode.Phone : h < 464 && w < 1100 ? Mode.Low : w < 700 ? Mode.Phone : w < 1000 ? Mode.Tablet : w < 1280 ? Mode.TabletWide : w < 1680 ? Mode.Desk : Mode.Wide;
    /// Where it was last time, if that is still on a screen; otherwise a good size in the middle.
    void Settle()
    {
        var k = GetDpiForWindow(WinRT.Interop.WindowNative.GetWindowHandle(this)) / 96.0; if (k <= 0) k = 1; var area = DisplayArea.GetFromWindowId(AppWindow.Id, DisplayAreaFallback.Primary).WorkArea; var was = Store.Place();
        int w = Math.Min((int)(1420 * k), area.Width - 40), h = Math.Min((int)(900 * k), area.Height - 40); spot = new(area.X + (area.Width - w) / 2, area.Y + (area.Height - h) / 2, w, h);
        if (was is not null) { var r = new RectInt32(was[0], was[1], was[2], was[3]); var a = DisplayArea.GetFromRect(r, DisplayAreaFallback.None)?.WorkArea; if (a is { } x && r.Width >= 380 * k && r.Height >= 400 * k && r.Y >= x.Y - 8) spot = r; }
        AppWindow.MoveAndResize(spot); if (AppWindow.Presenter is OverlappedPresenter p) { p.PreferredMinimumWidth = (int)(420 * k); p.PreferredMinimumHeight = (int)(430 * k); if (was?[4] == 1) p.Maximize(); }
        AppWindow.Changed += (_, e) => { if ((e.DidPositionChange || e.DidSizeChange) && AppWindow.Presenter is OverlappedPresenter { State: OverlappedPresenterState.Restored }) spot = new(AppWindow.Position.X, AppWindow.Position.Y, AppWindow.Size.Width, AppWindow.Size.Height); };
    }
    [System.Runtime.InteropServices.LibraryImport("user32.dll")] private static partial uint GetDpiForWindow(nint h);

    /// Midnight, and the minutes that home counts: the page is only drawn again when something on it would read differently.
    void Clock()
    {
        now = Days.Now(); var t = Days.Today(); if (t != today) { if (selected == today) selected = null; today = t; passed.Clear(); Remind.Sync(); }
        var s = $"{today} {(Here.Name is "home" or "day" or "calendar" ? Days.MinuteOf(now) : 0)}"; if (s != shownAt && shownAt != "" && !carrying && sheets.Count == 0) Draw(); shownAt = s;
    }
    Microsoft.UI.Dispatching.DispatcherQueueTimer? up;
    /// When the time that was set is up somebody may be on another page, so it is said there too.
    void Watch()
    {
        up?.Stop(); up = null; if (D.Timer is not { TaskId: not null, Minutes: { } m } timer) return; var left = timer.StartedAt + m * 60000 - Days.Now(); if (left <= 0) return;
        up = DispatcherQueue.CreateTimer(); up.Interval = TimeSpan.FromMilliseconds(left); up.IsRepeating = false; up.Tick += (_, _) => { Draw(); Tell("the time is up. carry on, or call it done?", "open", () => { if (Here.Name != "focus") Go("focus"); }); }; up.Start();
    }
    /// A reminder was clicked: its day opens, with the task marked for a few seconds.
    void Asked()
    {
        var (date, task) = Remind.Take(); if (date is null) return; focused = task; Finish(); OpenDay(date); Later(6000, () => { if (focused == task) { focused = null; Draw(); } });
    }
    void Later(int ms, Action act) { var t = DispatcherQueue.CreateTimer(); t.Interval = TimeSpan.FromMilliseconds(ms); t.IsRepeating = false; t.Tick += (_, _) => act(); t.Start(); }

    // ------------------------------------------------------------ drawing
    public void Draw()
    {
        if (root.ActualWidth == 0) return; if (Kit.On.Name != S.Look) Dress(); var at = FocusManager.GetFocusedElement(root.XamlRoot) as Control; var state = at?.FocusState ?? FocusState.Unfocused; var key = at?.Tag as string; var inPage = at is not null && (Inside(at, frame) || Inside(at, menu));
        now = Days.Now(); marks.Clear(); foreach (var l in (Grid[])[room, frame, floor, menu]) l.Children.Clear();
        var name = Here.Name; if (Settings.Keys.Contains(name) && !S.Shows(name) || name == "day" && DayBeside || Side && name is "calendar" or "more" || name == "focus" && Timed is null) name = "home"; var on = name == "search" && Side && stack.Count > 1 ? stack[^2] : Here with { Name = name };
        frame.Margin = new(Side ? Labels ? 256 : mode == Mode.Low ? 68 : 96 : 0, 0, 0, Floored ? FloorTall : 0); if (Floored) Furnish(); frame.Children.Add(Page(on));
        drag.Margin = new(Side && Labels ? 256 : 0, 0, 0, 0);         // the name in the side bar is there to be pressed, not to move the window by
        if (Side) menu.Children.Add(SideBar()); else if (on.Name is not ("note" or "settings" or "focus")) frame.Children.Add(TabBar());
        if (Here.Name == "search" && Side) { if (!sheets.Any(s => s.Name == "search")) Search(); }
        // The home pages roll under the caption buttons. The wall comes down over them there, so the two are never read through each other.
        if (on.Name == "home") frame.Children.Add(new Border { Height = Top, VerticalAlignment = VerticalAlignment.Top, IsHitTestVisible = false, Background = new LinearGradientBrush { StartPoint = new(0, 0), EndPoint = new(0, 1), GradientStops = { new() { Color = C(Wall), Offset = 0 }, new() { Color = C(Wall), Offset = 0.86 }, new() { Color = C(Wall, 0), Offset = 1 } } } });
        Title = Here.Name switch { "home" => "AppleDHD", "day" => $"{Days.PrettyFull(Here.Param ?? today)} · AppleDHD", "note" => $"{D.Lists.FirstOrDefault(l => l.Id == Here.Param)?.Title ?? "note"} · AppleDHD", "focus" => "one thing · AppleDHD", var n => $"{(n == "notes" ? "notepad" : n)} · AppleDHD" };
        Awake(Here.Name == "focus" && Timed is not null); Speak();
        if (!inPage) { if (at is null) host.Focus(FocusState.Programmatic); return; }
        var back = kept.Values.Contains(at) ? at : key is null ? null : Find(frame, key) ?? Find(menu, key); (back is { IsEnabled: true } ? back : host).Focus(state == FocusState.Unfocused ? FocusState.Programmatic : state);
    }
    /// The café's wall behind the page, and its floor in front of it.
    void Furnish()
    {
        room.Children.Add(new Border { Height = Math.Min(root.ActualHeight * 0.56, 560), VerticalAlignment = VerticalAlignment.Bottom, Background = Fades(0.72) }); floor.Children.Add(Ground(FloorTall, 2.8)); floor.Height = FloorTall; floor.VerticalAlignment = VerticalAlignment.Bottom;
    }
    static LinearGradientBrush Fades(double by) => new() { StartPoint = new(0, 0), EndPoint = new(0, 1), GradientStops = { new() { Color = C(Kit.On.Room, 0), Offset = 0 }, new() { Color = C(Kit.On.Room), Offset = by } } };
    static Grid Ground(double tall, double line) => new() { Height = tall, VerticalAlignment = VerticalAlignment.Bottom, Background = B(Kit.On.Ground), Children = { new Microsoft.UI.Xaml.Shapes.Path { Data = Drawn("M -5 5.4 C 120 3.6 210 6.6 340 5 C 470 3.4 560 4 690 5.8 C 820 7.6 930 3.8 1040 5.2 C 1150 6.6 1160 6 1205 4.6"), Stroke = B(Kit.Line), StrokeThickness = line, Stretch = Stretch.Fill, Height = 3.2 + line, VerticalAlignment = VerticalAlignment.Top, Margin = new(-4, -1.6 - line / 2, -4, 0) } } };
    static Geometry Drawn(string d) => (Geometry)Microsoft.UI.Xaml.Markup.XamlBindingHelper.ConvertValue(typeof(Geometry), d);
    static bool Inside(DependencyObject? el, DependencyObject of) { for (; el is not null; el = VisualTreeHelper.GetParent(el)) if (el == of) return true; return false; }
    /// By key among what was just made. The new tree is not on screen yet, so it is walked by hand and not through the visual tree.
    static Control? Find(object? el, string key) => el switch
    {
        Control { Tag: string t } c when t == key => c, Panel p => p.Children.Select(x => Find(x, key)).FirstOrDefault(x => x is not null), Border b => Find(b.Child, key), ContentControl c => Find(c.Content, key), _ => null,
    };

    FrameworkElement Page(Place p) => p.Name switch
    {
        "goals" => Goals(), "cycle" => CyclePage(), "budget" => BudgetPage(), "notes" => Notebook(null), "note" => Notebook(p.Param), "settings" => SettingsPage(), "day" => DayPage(p.Param ?? today), "search" => SearchPage(), "calendar" => CalendarPage(), "more" => MorePage(), "focus" => FocusPage(), _ => Home(),
    };
    static string Wash(Tone t) => Mix(t.Bg, 0.38, Paper);
    Action? BackIf => stack.Count > 1 ? Pop : null;

    /// The bar at the top of a screen, in its section's own colour. Back is there whenever there is somewhere to go back to.
    FrameworkElement Header(string title, string? sub, Tone tone, Action? back, UIElement? badge = null, params UIElement?[] acts)
    {
        var names = Stack(0, T(title, F.Show, Side ? 22 : 20, tall: 1.15).Head(1), sub is null ? null : T(sub, F.Hand, 15.5, Said, tall: 1.2)); names.VerticalAlignment = VerticalAlignment.Center;
        var row = Row(10, back is null ? null : IconBtn("chevronLeft", "go back", back, 46, 20, ink: tone.Ink), badge, Fill(names), acts.Any(a => a is not null) ? Row(8, [.. acts.Where(a => a is not null).Select(a => new Spot(a, false))]) : null);
        if (Side) return new Border { Background = B(tone.Bg), BorderBrush = B(Ink), BorderThickness = new(0, 0, 0, 2.5), Padding = mode == Mode.Low ? new(14, 7, 14, 7) : new(20, 12, 20, 12), Child = row };
        return new Grid { Margin = new(0, 0, 0, 6), Children = { new Border { BorderBrush = Shade, BorderThickness = new(0, 0, 4, 5), CornerRadius = new(0, 0, 26, 26), Margin = new(4, 5, -4, -5) }, new Border { Background = B(tone.Bg), BorderBrush = B(Ink), BorderThickness = new(2.5, 0, 2.5, 2.5), CornerRadius = new(0, 0, 26, 26), Padding = new(14, Top + 4, 14, 14), Child = row } } };
    }
    static Grid HeadArt(string slot) => Art(slot, 32);
    static FrameworkElement Measure(UIElement el, double most) { ((FrameworkElement)el).MaxWidth = most; return (FrameworkElement)el; }

    /// A page of its own: a sheet of paper on the wall where there is a side bar, the whole window where there is none.
    FrameworkElement Screen(string key, string paper, FrameworkElement head, UIElement body, double measure = 0, (double Width, UIElement List, FrameworkElement Head, string Color)? split = null)
    {
        if (measure > 0) Measure(body, measure); var g = new Grid { RowDefinitions = { new() { Height = GridLength.Auto }, new() { Height = new(1, GridUnitType.Star) } } }; Canvas.SetZIndex(head, 1); g.Children.Add(head); FrameworkElement below;
        if (split is { } s)
        {
            Measure(body, 860); var right = new Grid { Background = B(s.Color), RowDefinitions = { new() { Height = GridLength.Auto }, new() { Height = new(1, GridUnitType.Star) } }, Children = { s.Head } }; var words = Scroll(key, body, new(24, 18, 24, 28)); Grid.SetRow(words, 1); right.Children.Add(words); Grid.SetColumn(right, 1);
            var list = new Border { BorderBrush = B(Edge), BorderThickness = new(0, 0, 2, 0), Child = Scroll("notes-list", s.List, new(14, 16, 14, 24)) }; below = new Grid { ColumnDefinitions = { new() { Width = new(s.Width) }, new() { Width = new(1, GridUnitType.Star) } }, Children = { list, right } };
        }
        else below = Scroll(key, body, Side ? mode == Mode.Low ? new(16, 14, 16, 20) : new(22, 20, 22, 28) : new(16, 14, 18, Here.Name is "note" or "settings" or "focus" ? 28 : 122));
        Grid.SetRow(below, 1); g.Children.Add(below); if (!Side) { g.Background = B(paper); return g; }
        // With a floor in the room the page stands behind it. Without one it hangs clear of the edge.
        var low = mode == Mode.Low; double r = low ? 22 : 30; CornerRadius round = Floored ? new(r, r, 0, 0) : new(r);
        return new Grid { Margin = low ? new(2, Top + 2, 14, 10) : new(4, Top + 2, 22, Floored ? -8 : 20), Children = { new Border { BorderBrush = Shade, BorderThickness = new(0, 0, 3, 4), CornerRadius = round, Margin = new(3, 4, -3, -4) }, new Border { Background = B(paper), CornerRadius = round, Child = g }, new Border { BorderBrush = B(Ink), BorderThickness = new(2.5), CornerRadius = round, IsHitTestVisible = false } } };
    }

    // ------------------------------------------------------------ getting around
    static readonly Dictionary<string, string> TabArt = new() { ["home"] = "today", ["calendar"] = "calendar", ["goals"] = "goals", ["cycle"] = "cycle", ["budget"] = "budget", ["notes"] = "notes", ["more"] = "apples" };
    /// The café, with its feet over the edge of the floor it stands on.
    static Image Cafe(double tall)
    {
        var by = new TranslateTransform(); var i = new Image { Source = Picture("cafe", Math.Max(180, tall)), Stretch = Stretch.Uniform, MaxHeight = tall, VerticalAlignment = VerticalAlignment.Bottom, HorizontalAlignment = HorizontalAlignment.Center, IsHitTestVisible = false, RenderTransform = by }; i.SizeChanged += (_, e) => by.Y = e.NewSize.Height * 0.0633; return i;
    }
    static Border Cap(string text, bool dark = false) => new() { MinWidth = 24, Height = 24, Padding = new(5, 0, 5, 0), CornerRadius = new(8), BorderThickness = new(2), BorderBrush = dark ? B(OnRed, 0.75) : B(Ink, 0.5), VerticalAlignment = VerticalAlignment.Center, Child = T(text, F.Heavy, 12.5, dark ? OnRed : Kit.Title, tall: 1.2).Mid() };

    /// A word or two on how each page stands, beside its name. Silent where there is nothing to say.
    string? Stands(string tab)
    {
        switch (tab)
        {
            case "home": var l = Rules.On(D.Tasks, today); var go = l.Count(Rules.Open); return go > 0 ? $"{go} to go" : l.Count > 0 ? "all done" : null;
            case "goals": var g = D.Goals.Where(x => !x.Archived).ToList(); return g.Count == 0 ? null : $"{g.Count(x => x.Log.GetValueOrDefault(today) > 0)} of {g.Count}";
            case "cycle": var c = Rules.Cycle(D.Periods, S.CycleLength, today); return c.Ongoing is not null ? $"day {c.DayOfCycle}" : c.DaysUntilNext > 0 ? $"in {Many(c.DaysUntilNext.Value, "day")}" : null;
            case "budget": if (D.Budget.Amount <= 0) return null; var r = Rules.Range(D.Budget.Scope, today, S.WeekStart); var left = Rules.Round(Rules.PerDay(D.Budget, today) * r.Days - Rules.SpentIn(D.Spends, r)); return $"{Rules.Money(Math.Abs(left), S.Currency)} {(left < 0 ? "over" : "left")}";
            default: return D.Lists.Count > 0 ? $"{D.Lists.Count}" : null;
        }
    }

    FrameworkElement SideBar()
    {
        var slim = mode == Mode.Low; var at = Here.Name is "search" or "settings" ? Here.Name : Side && Tab is "calendar" or "more" ? "home" : Tab; var chip = TimerChip(); var tall = root.ActualHeight; var pair = Labels && tall < 780; var each = Labels ? Math.Round(pair ? Math.Clamp((tall - 418 - (chip is null ? 0 : 62)) / 6, 38, 48) : Math.Clamp((tall - 370 - (chip is null ? 0 : 62)) / 7, 38, 50)) : slim ? 44 : Math.Clamp(Math.Round((tall - 292) / 7), 50, 64);
        var all = new StackPanel { Spacing = Labels ? 5 : slim ? 3 : 6, HorizontalAlignment = Labels ? HorizontalAlignment.Stretch : HorizontalAlignment.Center, VerticalAlignment = VerticalAlignment.Top };
        Button Item(string key, string slot, string label, Action go, string? hint = null, string? says = null, bool half = false)
        {
            var on = at == key; UIElement inner; FrameworkElement? cap = hint is null || !Labels || half || !S.ShowKeys ? null : Cap(hint), word = says is null || !Labels ? null : T(says, F.Hand, 15, Said); if (word is not null) { word.MaxWidth = 96; if (cap is not null) cap.Visibility = Visibility.Collapsed; }
            if (Labels) inner = Row(half ? 6 : 11, Art(slot, 32, deep: 0), Fill(T(label, F.Soft, half ? 14.5 : 16)), word, cap); else inner = Mid2(Stack(2, Art(slot, slim ? 28 : 32, deep: 0), slim ? null : T(label, F.Soft, 12.5, tall: 1.1).Mid()));
            double r = Labels ? 17 : slim ? 15 : 20; var b = Btn(on ? Box(inner, Card, r, Labels ? new(half ? 3.5 : 9.5, 0, half ? 3.5 : 9.5, 0) : new(0), 2.5, Lift, Ink) : new Border { Padding = Labels ? new(half ? 6 : 12, 0, half ? 6 : 12, 0) : new(0), Child = inner }, label, go, on ? "Press" : "Quiet", key, Labels ? null : label, r).Chosen(on);
            // Under the mouse the words make room for the key that does the same.
            if (word is not null && cap is not null) { b.PointerEntered += (_, _) => (word.Visibility, cap.Visibility) = (Visibility.Collapsed, Visibility.Visible); b.PointerExited += (_, _) => (word.Visibility, cap.Visibility) = (Visibility.Visible, Visibility.Collapsed); }
            b.Height = each; if (!Labels) b.Width = slim ? 48 : 72; return b;
        }
        if (Labels) { var name = Btn(new Border { Padding = new(8, 6, 8, 6), Child = T("AppleDHD", F.Show, 25, tall: 1.1) }, "AppleDHD, go to today", Homeward, "Quiet", "home name", radius: 14); name.HorizontalAlignment = HorizontalAlignment.Left; var head = Row(4, Fill(name.At(-8, 0, 0, 0)), S.Streak ? Mark("streak", Streak()) : null, Quiet("chevronLeft", "fold the side bar", Fold, 17, "fold", 36).At(0, 0, -10, 0)); head.Height = 56; all.Children.Add(head.At(0, 0, 0, 8)); }
        else if (Roomy) all.Children.Add(Quiet("chevronRight", "open the side bar", Fold, 18, "fold"));
        all.Children.Add(Mark("add", AddButton(slim, Math.Clamp(tall - 640, 52, 62)))); var tabs = Stack(all.Spacing, [.. ShownTabs.Select((t, i) => Item(t, TabArt[t], Called(t), () => Select(t), $"{i + 1}", Stands(t)))]); all.Children.Add(Mark("tabs", tabs));
        all.Children.Add(new Microsoft.UI.Xaml.Shapes.Line { X2 = Labels ? 204 : slim ? 32 : 56, Stroke = B(Ink, 0.45), StrokeThickness = 3, StrokeDashArray = [0, 2], StrokeDashCap = PenLineCap.Round, Margin = Labels ? new(6, 6, 6, 6) : new(8, 4, 8, 4) });
        // In a low window these two share a line, and the café keeps its full size.
        FrameworkElement find = Item("search", "search", "search", () => Go("search"), "/", half: pair), set = Mark("settings", Item("settings", "settings", "settings", () => { if (Here.Name != "settings") Go("settings"); }, ",", half: pair));
        if (pair) { var two = new Grid { ColumnSpacing = 4, ColumnDefinitions = { new() { Width = new(1, GridUnitType.Star) }, new() { Width = new(1, GridUnitType.Star) } }, Children = { find, set } }; Grid.SetColumn(set, 1); all.Children.Add(two); } else { all.Children.Add(find); all.Children.Add(set); }
         if (chip is not null) all.Children.Add(chip.At(0, 8));
        var cafe = Labels && S.ArtworkEnabled; var room = tall - (Floored ? FloorTall : 0); var bar = new Grid { Width = Labels ? 256 : slim ? 68 : 96, Height = room, VerticalAlignment = VerticalAlignment.Top, RowDefinitions = { new() { Height = GridLength.Auto }, new() { Height = new(1, GridUnitType.Star) } } };
        var roll = Scroll("side", all, Labels ? new(22, 14, 18, 6) : new(10, Top + (slim ? 2 : 8), 8, 14)); roll.MaxHeight = Math.Max(120, room - (cafe && chip is null ? 120 : 0)); bar.Children.Add(roll);
        // As big as the room left under the menu, and never so small that it stops being a café.
        if (cafe) { var stand = new Grid { VerticalAlignment = VerticalAlignment.Bottom, Children = { Cafe(172) } }; Grid.SetRow(stand, 1); bar.Children.Add(stand); }
        AutomationProperties.SetName(bar, "sections"); return bar;
    }
    void Fold() => Store.Set(s => s with { SlimSide = !s.SlimSide });
    void Homeward() { selected = null; turned = null; if (stack.Count == 1 && Here.Name == "home") Draw(); else Select("home"); }
    static Grid Mid2(UIElement el) { ((FrameworkElement)el).VerticalAlignment = VerticalAlignment.Center; ((FrameworkElement)el).HorizontalAlignment = HorizontalAlignment.Center; if (el is Panel p) foreach (var c in p.Children) ((FrameworkElement)c).HorizontalAlignment = HorizontalAlignment.Center; return new() { Children = { el } }; }

    static Grid Plus(double size, double drawn, double right, double bottom, double line) => new() { Width = size, Height = size, HorizontalAlignment = HorizontalAlignment.Right, VerticalAlignment = VerticalAlignment.Bottom, Margin = new(0, 0, right, bottom), Children = { Dot(size, Red, line), Icon("plus", drawn, OnRed, 3.4) } };
    Button AddButton(bool slim, double tall)
    {
        void Add() => EditTask(null, AddTo);
        if (Labels) { var b = Btn(Box(Row(10, Art("logo", Math.Min(46, tall - 6), 2, 2), Fill(T("add a task", F.Show, 17, OnRed)), S.ShowKeys ? Cap("N", true) : null), Red, 22, new(7, 0, 12, 0), 2.5, ByCard, Ink), "add a task", Add, key: "add", radius: 22); b.Height = tall; return b.At(0, 0, 0, 8); }
        double size = slim ? 46 : 68; return Btn(new Grid { Children = { Art("logo", size, 3, 4), Plus(slim ? 20 : 26, slim ? 11 : 14, -4, -2, slim ? 2.5 : 3) } }, "add a task", Add, key: "add", tip: "add a task", radius: size / 2).Sized(size, size).At(0, 0, 0, slim ? 4 : 10);
    }
    string AddTo => Here.Name == "day" ? Here.Param ?? today : AtHome || Here.Name == "calendar" ? selected ?? today : today;

    FrameworkElement TabBar()
    {
        var row = new Grid { ColumnSpacing = 1 }; var n = 0; foreach (var t in ShownTabs)
        {
            var on = Tab == t; var b = Btn(new Border { CornerRadius = new(19), Background = on ? B(RedSoft) : None, Child = Mid2(Stack(2, Art(TabArt[t], 30, deep: 0), T(Called(t), on ? F.Show : F.Soft, 12, on ? RedInk : Said, tall: 1.1).Mid())) }, Called(t), () => Select(t), "Still", radius: 19).Chosen(on);
            b.Height = 58; row.ColumnDefinitions.Add(new() { Width = new(1, GridUnitType.Star) }); Grid.SetColumn(b, n++); row.Children.Add(b);
        }
        row.ColumnDefinitions.Add(new() { Width = new(76) });
        var apple = Mark("add", Btn(new Grid { Children = { Art("logo", 72, 0, 3), Plus(28, 15, -3, -1, 2.5) } }, "add a task", () => EditTask(null, AddTo), key: "add", tip: "add a task", radius: 36).Sized(72, 72).At(0, 0, 5, 20)); apple.HorizontalAlignment = HorizontalAlignment.Right; apple.VerticalAlignment = VerticalAlignment.Bottom; AutomationProperties.SetName(row, "sections");
        var bar = Box(row, Paper, 27, new(5, 0, 3, 0), 2.5, ByCard, Ink); bar.Height = 70; bar.VerticalAlignment = VerticalAlignment.Bottom; Mark("tabs", bar); return new Grid { Children = { bar, apple }, VerticalAlignment = VerticalAlignment.Bottom, MaxWidth = 620, Margin = new(10, 0, 12, 12) };
    }

    // ------------------------------------------------------------ keys
    bool Typing => FocusManager.GetFocusedElement(root.XamlRoot) is TextBox;
    static bool Down(VirtualKey k) => InputKeyboardSource.GetKeyStateForCurrentThread(k).HasFlag(Windows.UI.Core.CoreVirtualKeyStates.Down);
    void Back() { if (touring) Finish(); else if (sheets.Count > 0) sheets[^1].Close(); else if (stack.Count > 1) Pop(); else if (Here.Name != "home") Select("home"); }
    void Key(object _, KeyRoutedEventArgs e)
    {
        if (e.Handled) return; var ctrl = Down(VirtualKey.Control); if (Down(VirtualKey.Menu)) { if (e.Key == VirtualKey.Left) { e.Handled = true; Back(); } return; }
        if (e.Key == VirtualKey.Escape) { e.Handled = true; if (letGo is not null) letGo(); else Back(); return; } if (touring) { TourKey(e); return; } if (sheets.Count > 0) return;
        if (ctrl) { if (e.Key is VirtualKey.K or VirtualKey.F) { e.Handled = true; Go("search"); } else if (e.Key == VirtualKey.N) { e.Handled = true; EditTask(null, AddTo); } else if (e.Key == VirtualKey.Z && !Typing && Store.Last is not null) { e.Handled = true; Store.TakeBack(); } return; }
        if (Typing) return; var by = e.Key switch { VirtualKey.Left => -1, VirtualKey.Right => 1, VirtualKey.Up => -7, VirtualKey.Down => 7, _ => 0 }; if (by == 0 || !OnCalendar) return; e.Handled = true; Pick(Days.Add(ShownDay, by));
    }
    bool OnCalendar => DayBeside && Here.Name is "home" or "day" && S.Shows("calendar");
    /// By the letter and not by the key, so a slash is a slash on every keyboard.
    void Char(UIElement _, CharacterReceivedRoutedEventArgs e)
    {
        if (e.Handled || Typing || touring || sheets.Count > 0 || Down(VirtualKey.Control) || Down(VirtualKey.Menu)) return; e.Handled = true;
        switch (char.ToLowerInvariant(e.Character))
        {
            case 'n': EditTask(null, AddTo); break; case '/': Go("search"); break; case '?': Keys(); break; case ',': if (Here.Name != "settings") Go("settings"); break; case 't': ToToday(); break;
            case 'm' or 'w' when OnCalendar: weekly = char.ToLowerInvariant(e.Character) == 'w'; Draw(); break;
            case >= '1' and <= '9' when e.Character - '1' < ShownTabs.Count: Select(ShownTabs[e.Character - '1']); break; default: e.Handled = false; break;
        }
    }

    // ------------------------------------------------------------ one message at a time, the most pressing first
    (string Text, string? Act, Action? Run)? notice; int noticed;
    public void Tell(string text, string? act = null, Action? run = null, int stay = 0) { notice = (text, act, run); var n = ++noticed; Speak(); Later(stay > 0 ? stay : act is null ? 4500 : 7000, () => { if (n == noticed) { notice = null; Speak(); } }); }
    string? saidNow, saidIn;
    void Speak()
    {
        if (Store.Last is not null) notice = null;      // what was said before it is old news by now
        (string Text, string? Act, Action? Run, Action Close)? m = Store.Last is { } l ? (l.Label, "undo", Store.TakeBack, Store.Settled)
            : Store.Problem is { Kind: "broken" } b ? ("your saved planner could not be read, so this one is empty. the old copy is kept and may still be rescued.", b.File is null ? null : "show it", () => { Show(b.File!); Store.Known(); }, Store.Known)
            : Store.Problem is { Kind: "spare" } ? ("your planner could not be read, so this is the copy from the day it was last fine.", null, null, Store.Known)
            : Store.Problem is { Kind: "unsaved" } ? ("your last change could not be saved. the disk may be full.", "back up", BackUp, Store.Known)
            : notice is { } n ? (n.Text, n.Act, () => { notice = null; n.Run?.Invoke(); Speak(); }, () => { notice = null; Speak(); }) : null;
        if (m?.Text == saidNow && saidIn == Kit.On.Name && said.Children.Count > 0) return; saidIn = Kit.On.Name; said.Children.Clear(); saidNow = m?.Text; if (m is not { } x || touring) return;
        var act = x.Act is null || x.Run is null ? null : ChipBtn(x.Act, Green.Soft, Green.Ink, x.Run, size: 14, icon: x.Act == "undo" ? "undo" : null, face: F.Show);
        var box = Box(Row(10, Fill(T(x.Text, F.Heavy, 14, wrap: true, tall: 1.35)), act, IconBtn("close", "dismiss", x.Close, 42, 15, Sunk)), OnRed, 20, new(14, 9, 10, 9), 2, new(4, 5)); box.MaxWidth = 520; box.VerticalAlignment = VerticalAlignment.Bottom; box.Margin = new(16, 0, 20, Side ? (Floored ? FloorTall : 8) + 14 : 98);
        AutomationProperties.SetLiveSetting(box, Microsoft.UI.Xaml.Automation.Peers.AutomationLiveSetting.Polite); AutomationProperties.SetName(box, x.Text); said.Children.Add(box); Motion.Enter(box, 14, 220);
    }
    static void Show(string file) { try { System.Diagnostics.Process.Start(new System.Diagnostics.ProcessStartInfo("explorer.exe", $"/select,\"{file}\"") { UseShellExecute = false }); } catch (Exception e) { App.Log(e.Message); } }
}
