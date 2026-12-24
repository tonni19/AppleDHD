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
    readonly ContentControl host = new() { IsTabStop = true, UseSystemFocusVisuals = false, HorizontalContentAlignment = HorizontalAlignment.Stretch, VerticalContentAlignment = VerticalAlignment.Stretch };
    readonly Grid root = new() { Background = B(Wall) }, frame = new(), over = new(), said = new(), guide = new(), drag = new() { Height = Top, VerticalAlignment = VerticalAlignment.Top, Background = None };
    RectInt32 spot;

    Mode mode = Mode.Desk;
    bool Side => mode != Mode.Phone; bool Labels => mode is Mode.Desk or Mode.Wide; bool DayBeside => mode >= Mode.Tablet; bool NoteBeside => mode >= Mode.TabletWide;
    static Planner D => Store.Data; static Settings S => Store.Data.Settings;
    string today = Days.Today(); double now = Days.Now(); string shownAt = "";

    // ------------------------------------------------------------ where you are
    sealed record Place(string Name, string? Param = null);
    List<Place> stack = [new("home")];
    Place Here => stack[^1];
    static readonly string[] Tabs = ["home", "goals", "cycle", "budget", "notes"];
    static List<string> ShownTabs => [.. Tabs.Where(t => t == "home" || S.Shows(t))];
    string Tab => stack.AsEnumerable().Reverse().Select(p => p.Name == "note" ? "notes" : p.Name).FirstOrDefault(Tabs.Contains) ?? "home";
    void Go(string name, string? param = null) { var p = new Place(name, param); if (Here == p) return; stack.Add(p); Fresh(); }
    void Swap(string name, string? param = null) { stack[^1] = new(name, param); Fresh(name == "note" ? "notes-list" : null); }
    void Pop() { if (stack.Count < 2) return; stack.RemoveAt(stack.Count - 1); Fresh(); }
    void Select(string tab) { if (stack.Count == 1 && Here.Name == tab) return; stack = [new(tab)]; Fresh(); }
    /// Another page starts at its top, with nothing left over from the last one.
    void Fresh(string? but = null) { foreach (var k in scrolls.Keys.Where(k => k != but).ToList()) scrolls.Remove(k); kept.Clear(); sorting = false; armed = ""; writing = null; Draw(); }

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
        Now = this; Title = "appledhd"; Store.Open();
        ExtendsContentIntoTitleBar = true; host.Content = root; Content = host; foreach (var l in (Grid[])[frame, over, drag, said, guide]) root.Children.Add(l); SetTitleBar(drag);
        var bar = AppWindow.TitleBar; bar.PreferredHeightOption = TitleBarHeightOption.Standard; bar.ButtonBackgroundColor = bar.ButtonInactiveBackgroundColor = C(Wall, 0); bar.ButtonForegroundColor = bar.ButtonHoverForegroundColor = bar.ButtonPressedForegroundColor = C("#5a2f28"); bar.ButtonInactiveForegroundColor = C("#8a5148"); bar.ButtonHoverBackgroundColor = C(Ink, 0.16); bar.ButtonPressedBackgroundColor = C(Ink, 0.26);
        AppWindow.SetIcon(Path.Combine(AppContext.BaseDirectory, "Assets", "appledhd.ico")); Settle();
        root.SizeChanged += (_, e) => { var m = Fit(e.NewSize.Width, e.NewSize.Height - Top); if (m != mode || first) { mode = m; if (DayBeside && Here.Name == "day") { var d = Here.Param; stack.RemoveAt(stack.Count - 1); if (stack.Count == 0 || !stack.Any(p => p.Name == "home")) stack = [new("home")]; selected = d; } Fresh(); if (touring) DispatcherQueue.TryEnqueue(ShowStop); } else if (touring) DispatcherQueue.TryEnqueue(ShowStop); if (first) { first = false; Begin(); } };
        host.KeyDown += Key; host.CharacterReceived += Char; host.PointerPressed += (_, e) => { if (e.GetCurrentPoint(root).Properties.IsXButton1Pressed) { e.Handled = true; Back(); } };
        Store.Changed += Draw; var t = DispatcherQueue.CreateTimer(); t.Interval = TimeSpan.FromSeconds(20); t.Tick += (_, _) => Clock(); t.Start(); Activated += (_, e) => { if (e.WindowActivationState != WindowActivationState.Deactivated) { Clock(); Asked(); } };
        AppWindow.Closing += (_, _) => { Store.Place(spot.X, spot.Y, spot.Width, spot.Height, AppWindow.Presenter is OverlappedPresenter { State: OverlappedPresenterState.Maximized } ? 1 : 0); Store.Flush(); };
    }
    bool first = true;
    void Begin() { Remind.Start(); Asked(); if (!S.GuideSeen && Here.Name == "home") StartTour(); }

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

    /// Midnight, and "in 5 min" turning into "now": the page is only drawn again when something on it would read differently.
    void Clock()
    {
        now = Days.Now(); var t = Days.Today(); if (t != today) { if (selected == today) selected = null; today = t; Remind.Sync(); }
        var s = today + string.Join('|', Rules.Upcoming(D.Tasks, now, S.UpcomingDays).Take(7).Select(x => Days.DueIn(x.Date, x.Time, now, today))); if (s != shownAt && !carrying && sheets.Count == 0) Draw(); shownAt = s;
    }
    /// A reminder was clicked: its day opens, with the task marked for a few seconds.
    void Asked()
    {
        var (date, task) = Remind.Take(); if (date is null) return; focused = task; Finish(); OpenDay(date); Later(6000, () => { if (focused == task) { focused = null; Draw(); } });
    }
    void Later(int ms, Action act) { var t = DispatcherQueue.CreateTimer(); t.Interval = TimeSpan.FromMilliseconds(ms); t.IsRepeating = false; t.Tick += (_, _) => act(); t.Start(); }

    // ------------------------------------------------------------ drawing
    /// The home pages roll under the caption buttons. The wall comes down over them there, so the two are never read through each other.
    static readonly LinearGradientBrush Strip = new() { StartPoint = new(0, 0), EndPoint = new(0, 1), GradientStops = { new() { Color = C(Wall), Offset = 0 }, new() { Color = C(Wall), Offset = 0.86 }, new() { Color = C(Wall, 0), Offset = 1 } } };
    public void Draw()
    {
        if (root.ActualWidth == 0) return; var at = FocusManager.GetFocusedElement(root.XamlRoot) as Control; var state = at?.FocusState ?? FocusState.Unfocused; var key = at?.Tag as string; var inPage = at is not null && Inside(at, frame);
        now = Days.Now(); marks.Clear(); frame.Children.Clear(); frame.ColumnDefinitions.Clear();
        var name = Here.Name; if (Array.IndexOf(Tabs, name) > 0 && !S.Shows(name) || name == "day" && DayBeside) name = "home"; var on = name == "search" && Side && stack.Count > 1 ? stack[^2] : Here with { Name = name };
        if (Side)
        {
            frame.ColumnDefinitions.Add(new() { Width = GridLength.Auto }); frame.ColumnDefinitions.Add(new() { Width = new(1, GridUnitType.Star) }); frame.Children.Add(SideBar()); var p = Page(on); Grid.SetColumn(p, 1); frame.Children.Add(p);
        }
        else
        {
            if (S.ArtworkEnabled) frame.Children.Add(Cafe()); frame.Children.Add(Page(on)); if (Here.Name is not ("note" or "settings")) frame.Children.Add(TabBar());
        }
        if (Here.Name == "search" && Side) { if (!sheets.Any(s => s.Name == "search")) Search(); }
        if (on.Name == "home") { var strip = new Border { Height = Top, VerticalAlignment = VerticalAlignment.Top, Background = Strip, IsHitTestVisible = false }; Grid.SetColumn(strip, Side ? 1 : 0); frame.Children.Add(strip); }
        Title = Here.Name switch { "home" => "appledhd", "day" => $"{Days.PrettyFull(Here.Param ?? today)} · appledhd", "note" => $"{D.Lists.FirstOrDefault(l => l.Id == Here.Param)?.Title ?? "note"} · appledhd", var n => $"{(n == "notes" ? "notepad" : n)} · appledhd" };
        Say();
        if (!inPage) { if (at is null) host.Focus(FocusState.Programmatic); return; }
        var back = kept.Values.Contains(at) ? at : key is null ? null : Find(frame, key); (back is { IsEnabled: true } ? back : host).Focus(state == FocusState.Unfocused ? FocusState.Programmatic : state);
    }
    static bool Inside(DependencyObject? el, DependencyObject of) { for (; el is not null; el = VisualTreeHelper.GetParent(el)) if (el == of) return true; return false; }
    /// By key among what was just made. The new tree is not on screen yet, so it is walked by hand and not through the visual tree.
    static Control? Find(object? el, string key) => el switch
    {
        Control { Tag: string t } c when t == key => c, Panel p => p.Children.Select(x => Find(x, key)).FirstOrDefault(x => x is not null), Border b => Find(b.Child, key), ContentControl c => Find(c.Content, key), _ => null,
    };

    FrameworkElement Page(Place p) => p.Name switch
    {
        "goals" => Goals(), "cycle" => CyclePage(), "budget" => BudgetPage(), "notes" => Notebook(null), "note" => Notebook(p.Param), "settings" => SettingsPage(), "day" => DayPage(p.Param ?? today), "search" => SearchPage(), _ => Home(),
    };
    static string Wash(Tone t) => Mix(t.Bg, 0.38, "#fffdf7");
    Action? BackIf => stack.Count > 1 ? Pop : null;

    /// The bar at the top of a screen, in its section's own colour. Back is there whenever there is somewhere to go back to.
    FrameworkElement Header(string title, string? sub, Tone tone, Action? back, UIElement? badge = null, params UIElement?[] acts)
    {
        var names = Stack(0, T(title, F.Show, Side ? 22 : 20, tall: 1.15).Head(1), sub is null ? null : T(sub, F.Hand, 15.5, Said, tall: 1.2)); names.VerticalAlignment = VerticalAlignment.Center;
        var row = Row(10, back is null ? null : IconBtn("chevronLeft", "go back", back, 46, 20, ink: tone.Ink), badge, Fill(names), acts.Any(a => a is not null) ? Row(8, [.. acts.Where(a => a is not null).Select(a => new Slot(a, false))]) : null);
        if (Side) return new Border { Background = B(tone.Bg), BorderBrush = B(Ink), BorderThickness = new(0, 0, 0, 3), Padding = mode == Mode.Low ? new(14, 7, 14, 7) : new(20, 12, 20, 12), Child = row };
        return new Grid { Margin = new(0, 0, 0, 6), Children = { new Border { Background = B("#501a12", 0.4), CornerRadius = new(0, 0, 26, 26), Margin = new(4, 5, -4, -5) }, new Border { Background = B(tone.Bg), BorderBrush = B(Ink), BorderThickness = new(3, 0, 3, 3), CornerRadius = new(0, 0, 26, 26), Padding = new(14, Top + 6, 14, 14), Child = row } } };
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
            var list = new Border { BorderBrush = B(Ink), BorderThickness = new(0, 0, 3, 0), Child = Scroll("notes-list", s.List, new(14, 16, 14, 24)) }; below = new Grid { ColumnDefinitions = { new() { Width = new(s.Width) }, new() { Width = new(1, GridUnitType.Star) } }, Children = { list, right } };
        }
        else below = Scroll(key, body, Side ? mode == Mode.Low ? new(16, 14, 16, 20) : new(22, 20, 22, 28) : new(16, 14, 18, Here.Name is "note" or "settings" ? 28 : 122));
        Grid.SetRow(below, 1); g.Children.Add(below); if (!Side) { g.Background = B(paper); return g; }
        var low = mode == Mode.Low; double r = low ? 22 : 30; return new Grid { Margin = low ? new(2, Top + 2, 14, 12) : new(4, Top + 4, 24, 24), Children = { new Border { Background = B("#501a12", 0.45), CornerRadius = new(r), Margin = new(5, 6, -5, -6) }, new Border { Background = B(paper), CornerRadius = new(r), Child = g }, new Border { BorderBrush = B(Ink), BorderThickness = new(3), CornerRadius = new(r), IsHitTestVisible = false } } };
    }

    // ------------------------------------------------------------ getting around
    static readonly Dictionary<string, string> TabArt = new() { ["home"] = "calendar", ["goals"] = "goals", ["cycle"] = "cycle", ["budget"] = "budget", ["notes"] = "notes" };
    static Image Cafe() => new() { Source = Picture("cafe"), Stretch = Stretch.Uniform, VerticalAlignment = VerticalAlignment.Bottom, IsHitTestVisible = false };
    static Border Cap(string text, bool dark = false) => new() { MinWidth = 24, Height = 24, Padding = new(6, 0, 6, 0), CornerRadius = new(8), BorderThickness = new(2), BorderBrush = dark ? B("#fff6f0", 0.75) : B(Ink, 0.5), VerticalAlignment = VerticalAlignment.Center, Child = T(text, F.Heavy, 12.5, dark ? OnRed : Title_, tall: 1.2).Mid() };
    const string Title_ = Kit.Title;

    FrameworkElement SideBar()
    {
        var slim = mode == Mode.Low; var at = Here.Name is "search" or "settings" ? Here.Name : Tab; var all = new StackPanel { Spacing = Labels ? 5 : slim ? 3 : 6, HorizontalAlignment = Labels ? HorizontalAlignment.Stretch : HorizontalAlignment.Center, VerticalAlignment = VerticalAlignment.Top };
        Button Item(string key, string slot, string label, Action go, string? hint = null)
        {
            var on = at == key; UIElement inner = Labels ? Row(11, Art(slot, 32, deep: 0), Fill(T(label, F.Soft, 16)), hint is null ? null : Cap(hint)) : Mid2(Stack(2, Art(slot, slim ? 28 : 32, deep: 0), slim ? null : T(label, F.Soft, 12.5, tall: 1.1).Mid()));
            var b = Btn(on ? Box(inner, "#ffc9bf", Labels ? 17 : 20, Labels ? new(9, 0, 9, 0) : new(0), 3, new(3, 4, 0.35)) : new Border { Padding = Labels ? new(12, 0, 12, 0) : new(0), Child = inner }, label, go, on ? "Press" : "Quiet", tip: Labels ? null : label, radius: Labels ? 17 : slim ? 15 : 20).Chosen(on);
            b.Height = Labels ? 50 : slim ? 44 : 64; if (!Labels) b.Width = slim ? 48 : 72; return b;
        }
        if (Labels) { var head = Row(10, Fill(T("appledhd", F.Show, 25, tall: 1.1)), S.Streak ? Mark("streak", Streak()) : null); head.Height = 56; all.Children.Add(head.At(0, 0, 0, 12)); }
        all.Children.Add(Mark("add", AddButton(slim)));
        var tabs = Stack(all.Spacing, [.. ShownTabs.Select((t, i) => Item(t, TabArt[t], t, () => Select(t), $"{i + 1}"))]); all.Children.Add(Mark("tabs", tabs));
        all.Children.Add(new Microsoft.UI.Xaml.Shapes.Line { X2 = Labels ? 204 : slim ? 32 : 56, Stroke = B(Ink, 0.45), StrokeThickness = 3, StrokeDashArray = [0, 2], StrokeDashCap = PenLineCap.Round, Margin = Labels ? new(6, 9, 6, 9) : new(8, 5, 8, 5) });
        all.Children.Add(Item("search", "search", "search", () => Go("search"), "/")); all.Children.Add(Mark("settings", Item("settings", "settings", "settings", () => { if (Here.Name != "settings") Go("settings"); })));
        if (D.Timer is { } timer && D.Goals.FirstOrDefault(g => g.Id == timer.GoalId) is { } goal) all.Children.Add(TimerChip(timer, goal).At(0, 8));
        var bar = new Grid { Width = Labels ? 256 : slim ? 68 : 96 }; var roll = Scroll("side", all, Labels ? new(22, 14, 18, 14) : new(8, Top + (slim ? 2 : 8), 8, 14)); bar.Children.Add(roll);
        if (Labels && S.ArtworkEnabled) { var cafe = Cafe(); cafe.Visibility = Visibility.Collapsed; bar.Children.Insert(0, cafe); void See() => cafe.Visibility = bar.ActualHeight >= all.ActualHeight + 28 + 176 ? Visibility.Visible : Visibility.Collapsed; bar.SizeChanged += (_, _) => See(); all.SizeChanged += (_, _) => See(); }
        AutomationProperties.SetName(bar, "sections"); return bar;
    }
    static Grid Mid2(UIElement el) { ((FrameworkElement)el).VerticalAlignment = VerticalAlignment.Center; ((FrameworkElement)el).HorizontalAlignment = HorizontalAlignment.Center; if (el is Panel p) foreach (var c in p.Children) ((FrameworkElement)c).HorizontalAlignment = HorizontalAlignment.Center; return new() { Children = { el } }; }

    Button AddButton(bool slim)
    {
        void Add() => EditTask(null, AddTo);
        if (Labels) { var b = Btn(Box(Row(10, Art("logo", 46, 2, 2, 0.45), Fill(T("add a task", F.Show, 17, OnRed)), Cap("N", true)), Red, 22, new(6, 0, 11, 0), 3, new(4, 5, 0.5)), "add a task", Add, key: "add", radius: 22); b.Height = 62; return b.At(0, 0, 0, 12); }
        double size = slim ? 46 : 68; var plus = new Grid { Width = slim ? 20 : 26, Height = slim ? 20 : 26, HorizontalAlignment = HorizontalAlignment.Right, VerticalAlignment = VerticalAlignment.Bottom, Margin = new(0, 0, -4, -2), Children = { Dot(slim ? 20 : 26, "#e0503a", 3), Icon("plus", slim ? 10 : 13, OnRed, 3.6) } };
        return Btn(new Grid { Children = { Art("logo", size, 3, 4, 0.45), plus } }, "add a task", Add, key: "add", tip: "add a task", radius: size / 2).Sized(size, size).At(0, 0, 0, slim ? 4 : 10);
    }
    string AddTo => Here.Name == "day" ? Here.Param ?? today : Here.Name == "home" ? (DayBeside ? selected ?? today : selected ?? today) : today;

    FrameworkElement TabBar()
    {
        var row = new Grid { ColumnSpacing = 1 }; var n = 0; foreach (var t in ShownTabs)
        {
            var on = Tab == t; var b = Btn(new Border { CornerRadius = new(19), Background = on ? B("#ffc9bf") : None, Child = Mid2(Stack(2, Art(TabArt[t], 30, deep: 0), T(t, on ? F.Show : F.Soft, 12, on ? "#6d2318" : "#6b4a3f", tall: 1.1).Mid())) }, t, () => Select(t), "Still", radius: 19).Chosen(on);
            b.Height = 58; row.ColumnDefinitions.Add(new() { Width = new(1, GridUnitType.Star) }); Grid.SetColumn(b, n++); row.Children.Add(b);
        }
        row.ColumnDefinitions.Add(new() { Width = new(76) }); var plus = new Grid { Width = 28, Height = 28, HorizontalAlignment = HorizontalAlignment.Right, VerticalAlignment = VerticalAlignment.Bottom, Margin = new(0, 0, -3, -1), Children = { Dot(28, Red, 3), Icon("plus", 14, OnRed, 3.6) } };
        var apple = Mark("add", Btn(new Grid { Children = { Art("logo", 72, 3, 4, 0.45), plus } }, "add a task", () => EditTask(null, AddTo), key: "add", tip: "add a task", radius: 36).Sized(72, 72).At(0, 0, 5, 20)); apple.HorizontalAlignment = HorizontalAlignment.Right; apple.VerticalAlignment = VerticalAlignment.Bottom; AutomationProperties.SetName(row, "sections");
        var bar = Box(row, "#fffaf5", 27, new(5, 0, 3, 0), 3, new(3, 5, 0.5)); bar.Height = 72; bar.VerticalAlignment = VerticalAlignment.Bottom; Mark("tabs", bar); return new Grid { Children = { bar, apple }, VerticalAlignment = VerticalAlignment.Bottom, MaxWidth = 620, Margin = new(12, 0, 15, 16) };
    }

    // ------------------------------------------------------------ keys
    bool Typing => FocusManager.GetFocusedElement(root.XamlRoot) is TextBox;
    static bool Down(VirtualKey k) => InputKeyboardSource.GetKeyStateForCurrentThread(k).HasFlag(Windows.UI.Core.CoreVirtualKeyStates.Down);
    void Back() { if (touring) Finish(); else if (sheets.Count > 0) sheets[^1].Close(); else if (stack.Count > 1) Pop(); else if (Here.Name != "home") Select("home"); }
    void Key(object _, KeyRoutedEventArgs e)
    {
        if (e.Handled) return; var ctrl = Down(VirtualKey.Control); if (Down(VirtualKey.Menu)) { if (e.Key == VirtualKey.Left) { e.Handled = true; Back(); } return; }
        if (e.Key == VirtualKey.Escape) { e.Handled = true; Back(); return; } if (touring) { TourKey(e); return; } if (sheets.Count > 0) return;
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
            case 'n': EditTask(null, AddTo); break; case '/': Go("search"); break; case '?': Keys(); break; case 't': ToToday(); break;
            case 'm' or 'w' when OnCalendar: weekly = char.ToLowerInvariant(e.Character) == 'w'; Draw(); break;
            case >= '1' and <= '9' when e.Character - '1' < ShownTabs.Count: Select(ShownTabs[e.Character - '1']); break; default: e.Handled = false; break;
        }
    }

    // ------------------------------------------------------------ one message at a time, the most pressing first
    (string Text, string? Act, Action? Run)? notice; int noticed;
    public void Tell(string text, string? act = null, Action? run = null) { notice = (text, act, run); var n = ++noticed; Say(); Later(act is null ? 4500 : 7000, () => { if (n == noticed) { notice = null; Say(); } }); }
    string? saidNow;
    void Say()
    {
        if (Store.Last is not null) notice = null;      // what was said before it is old news by now
        (string Text, string? Act, Action? Run, Action Close)? m = Store.Last is { } l ? (l.Label, "undo", Store.TakeBack, Store.Settled)
            : Store.Problem is { Kind: "broken" } b ? ("your saved planner could not be read, so this one is empty. the old copy is kept and may still be rescued.", b.File is null ? null : "show it", () => { Show(b.File!); Store.Known(); }, Store.Known)
            : Store.Problem is { Kind: "spare" } ? ("your planner could not be read, so this is the copy from the day it was last fine.", null, null, Store.Known)
            : Store.Problem is { Kind: "unsaved" } ? ("your last change could not be saved. the disk may be full.", "back up", BackUp, Store.Known)
            : notice is { } n ? (n.Text, n.Act, () => { notice = null; n.Run?.Invoke(); Say(); }, () => { notice = null; Say(); }) : null;
        if (m?.Text == saidNow && said.Children.Count > 0) return; said.Children.Clear(); saidNow = m?.Text; if (m is not { } x || touring) return;
        var act = x.Act is null || x.Run is null ? null : ChipBtn(x.Act, "#dcecc9", "#3a5a29", x.Run, size: 14, icon: x.Act == "undo" ? "undo" : null);
        var box = Box(Row(10, Fill(T(x.Text, F.Heavy, 14, wrap: true, tall: 1.35)), act, IconBtn("close", "dismiss", x.Close, 42, 15, "#f1e2d8")), "#fff6f0", 20, new(14, 9, 10, 9), 3, new(4, 5, 0.45)); box.MaxWidth = 520; box.VerticalAlignment = VerticalAlignment.Bottom; box.Margin = new(16, 0, 20, Side ? 24 : 102);
        AutomationProperties.SetLiveSetting(box, Microsoft.UI.Xaml.Automation.Peers.AutomationLiveSetting.Polite); AutomationProperties.SetName(box, x.Text); said.Children.Add(box); Motion.Enter(box, 14, 220);
    }
    static void Show(string file) { try { System.Diagnostics.Process.Start(new System.Diagnostics.ProcessStartInfo("explorer.exe", $"/select,\"{file}\"") { UseShellExecute = false }); } catch (Exception e) { App.Log(e.Message); } }
}
