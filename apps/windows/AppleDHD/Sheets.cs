using Microsoft.UI.Xaml;
using Microsoft.UI.Xaml.Automation;
using Microsoft.UI.Xaml.Controls;
using Microsoft.UI.Xaml.Controls.Primitives;
using Microsoft.UI.Xaml.Input;
using Microsoft.UI.Xaml.Media;
using Windows.System;
using static AppleDHD.Kit;

namespace AppleDHD;

/// The dialogs: how one opens and closes, the pickers for a day and a time, the smaller forms and search. The task form is in Task.cs, planning and closing the day in Planning.cs.
public sealed partial class MainWindow
{
    /// A dialog in the middle of a wide window, a sheet along the foot of a narrow one. Escape and a press beside it close it, and Tab stays inside.
    sealed class Sheet
    {
        public required string Name; public Grid Layer = new(); public Border Body = new(), Under = new(); public Action Close = () => { }; public Func<UIElement> Make = () => new Grid(); public Control? Before; public readonly Dictionary<string, FrameworkElement> Kept = [];
        public T Keep<T>(string key, Func<T> make) where T : FrameworkElement { if (Kept.TryGetValue(key, out var el) && el is T t) return Loose(t); var n = make(); Kept[key] = n; return n; }
        /// The buttons that end a dialog stay in sight under it, however long it is.
        public void Lay() { var made = Make(); Under.Child = null; if (made is StackPanel p && p.Children.Count > 1 && p.Children[^1] is Grid { Tag: "foot" } foot) { p.Children.RemoveAt(p.Children.Count - 1); Under.Child = foot; } Under.Visibility = Under.Child is null ? Visibility.Collapsed : Visibility.Visible; Body.Child = made; }
        /// Draws it again with what it now holds. Fields stay as they are, with the cursor in them.
        public void Redraw() { var at = FocusManager.GetFocusedElement(Layer.XamlRoot) as Control; var how = at?.FocusState ?? FocusState.Programmatic; var key = at?.Tag as string; Lay(); if (at is null) return; var to = Kept.Values.Contains(at) ? at : key is null ? null : Find(Body.Child, key) ?? Find(Under.Child, key); to?.Focus(how == FocusState.Unfocused ? FocusState.Programmatic : how); }
    }
    readonly List<Sheet> sheets = [];

    Sheet Open(string name, string title, UIElement? badge, Func<Sheet, UIElement> make, string? bg = null, string? ink = null, double width = 520, bool high = false, string? focus = null, Action? gone = null)
    {
        var side = Side; bg ??= Card; var s = new Sheet { Name = name, Before = FocusManager.GetFocusedElement(root.XamlRoot) as Control }; s.Make = () => make(s); var beforeKey = s.Before?.Tag as string;
        s.Close = () => { if (!sheets.Remove(s)) return; over.Children.Remove(s.Layer); gone?.Invoke(); var to = s.Before is { IsLoaded: true } ? s.Before : beforeKey is null ? null : Find(sheets.Count > 0 ? sheets[^1].Body : frame, beforeKey); (to ?? host).Focus(FocusState.Programmatic); };
        var shade = new Border { Background = B(Kit.On.Veil, Kit.On.Veiled + 0.1) }; shade.Tapped += (_, _) => s.Close(); s.Layer.Children.Add(shade); s.Lay();
        var head = Row(10, badge, Fill(T(title, F.Show, 20, ink, true, tall: 1.15).Head(2)), IconBtn("close", "close", () => s.Close(), 42, 16, Sunk)); var inside = Stack(14, head, s.Body); inside.Margin = side ? new(22, 18, 22, 20) : new(17, 15, 17, 17);
        s.Under.Padding = side ? new(22, 12, 22, 20) : new(17, 11, 17, 17); s.Under.BorderBrush = B(Hair); s.Under.BorderThickness = new(0, 2, 0, 0);
        var roll = new ScrollViewer { Content = inside, HorizontalScrollMode = ScrollMode.Disabled, HorizontalScrollBarVisibility = ScrollBarVisibility.Disabled, VerticalScrollBarVisibility = ScrollBarVisibility.Auto, IsTabStop = false }; Grid.SetRow(s.Under, 1); var whole = new Grid { RowDefinitions = { new() { Height = new(1, GridUnitType.Star) }, new() { Height = GridLength.Auto } }, Children = { roll, s.Under } };
        // The outline goes over what is inside, so nothing that scrolls ever runs across it.
        var card = new Grid { Children = { new Border { Background = Shade, CornerRadius = new(30), Margin = new(5, 7, -5, -7) }, new Border { Background = B(bg), CornerRadius = new(30), Padding = new(2.5), Child = whole }, new Border { CornerRadius = new(30), BorderBrush = B(Ink), BorderThickness = new(2.5), IsHitTestVisible = false } }, TabFocusNavigation = KeyboardNavigationMode.Cycle };
        if (side) { card.MaxWidth = width; card.VerticalAlignment = high ? VerticalAlignment.Top : VerticalAlignment.Center; card.Margin = new(20, high ? Math.Min(root.ActualHeight * 0.1, 96) : Top + 8, 24, 24); } else { card.MaxWidth = 560; card.VerticalAlignment = VerticalAlignment.Bottom; card.Margin = new(8, Top + 8, 13, 16); }
        AutomationProperties.SetName(card, title); s.Layer.Children.Add(card); sheets.Add(s); over.Children.Add(s.Layer); Motion.Fade(shade); Motion.Enter(card, side ? 14 : 60, 240);
        card.Loaded += (_, _) => { var to = focus is not null && s.Kept.TryGetValue(focus, out var el) ? el as Control : Find(head, "close"); to?.Focus(focus is null ? FocusState.Pointer : FocusState.Programmatic); if (to is TextBox t) t.Select(t.Text.Length, 0); }; return s;
    }
    static Grid SheetArt(string slot) => Art(slot, 32);
    static FrameworkElement Foot(FrameworkElement? bin, UIElement? cancel, UIElement save) => Row(10, bin, cancel, Fill(save)).Keyed("foot");
    static FrameworkElement Titled(string label, UIElement el) => Stack(0, Label(label), el);
    static TextBlock Hint(string text, string? ink = null) => Aside(text, color: ink, wrap: true);
    /// What the numbers above it come to.
    static Border Sums(Tone t, string small, FrameworkElement big) => new() { Padding = new(14, 9, 14, 11), CornerRadius = new(20), Background = B(t.Bg), BorderBrush = B(Edge), BorderThickness = new(2), Child = Row(11, Icon("check", 17, t.Ink, 3), Fill(Stack(0, Aside(small, 16, t.Ink), big))) };
    static Button Save(string text, Cat c, Action act) => Big(text, c.Color, c.OnSolid, act);

    // ------------------------------------------------------------ a day, a time, one of a list
    static Border Face(UIElement child, double tall) => new() { Height = tall, CornerRadius = new(16), Background = B(Paper), BorderBrush = B(Edge), BorderThickness = new(2), Padding = new(13, 0, 11, 0), Child = child };
    static Flyout Drop(FrameworkElement content, double pad = 14) => new() { Content = new Border { Background = B(Card), BorderBrush = B(Ink), BorderThickness = new(2.5), CornerRadius = new(24), Padding = new(pad), Child = content }, FlyoutPresenterStyle = Kit.Style("Pop"), Placement = FlyoutPlacementMode.BottomEdgeAlignedLeft, AreOpenCloseAnimationsEnabled = !Store.Test };
    static Button Quick(string text, bool on, Action act) => ChipBtn(text, on ? RedSoft : Paper, on ? RedInk : Kit.Title, act, 40, 13, wide: true).Chosen(on);
    static Button Opens(string? says, string empty, string icon, string name, double tall, Flyout fly) { Button b = null!; b = Btn(Face(Row(6, Fill(T(says ?? empty, says is null ? F.Bold : F.Heavy, 15, says is null ? Said : Word)), Icon(icon, 16, Said)), tall), $"{name}: {says ?? empty}", () => fly.ShowAt(b), "Still", name, radius: 16); return b; }

    /// A day, picked from a small month of the app's own, with the answers people give most above it. With `blank` it can be taken off again.
    FrameworkElement DateField(string? date, string name, Action<string?> to, string? min = null, string? max = null, bool blank = false, double tall = 50, string empty = "pick a day")
    {
        var v = MonthOf(date ?? (min is not null && Days.Before(today, min) ? min : today)); var box = new Border { Width = 300 }; var fly = Drop(box); bool Free(string d) => !(min is not null && Days.Before(d, min)) && !(max is not null && Days.After(d, max)); void Take(string? d) { fly.Hide(); to(d); }
        void Make()
        {
            var g = Seven(0); g.TabFocusNavigation = KeyboardNavigationMode.Once; var n = 0; foreach (var w in Days.WeekNames(S.WeekStart)) Put(g, Aside(w, 14.5).Mid(), n++); var all = new List<Button>();
            foreach (var c in Rules.Month(v.Y, v.M, S.WeekStart)) { var mark = DayMark(c.Day, c.Key == date, c.Key == today, 34, 14.5, c.InMonth ? F.Heavy : F.Bold, c.InMonth ? Word : Said); var d = Btn(new Grid { Height = 40, Children = { mark } }, Days.PrettyFull(c.Key), () => Take(c.Key), "Quiet", radius: 14).Off(!Free(c.Key)).Chosen(c.Key == date); all.Add(d); Put(g, d, n++); }
            void Turn2(int by) { var d = new DateOnly(v.Y, v.M, 1).AddMonths(by); v = (d.Year, d.Month); Make(); }
            // The arrows walk the days, as they do on the page.
            g.KeyDown += (_, e) => { var by = e.Key switch { VirtualKey.Left => -1, VirtualKey.Right => 1, VirtualKey.Up => -7, VirtualKey.Down => 7, _ => 0 }; var at = all.FindIndex(b => b.FocusState != FocusState.Unfocused); if (by == 0 || at < 0) return; e.Handled = true; if (at + by >= 0 && at + by < all.Count) all[at + by].Focus(FocusState.Keyboard); };
            var offers = new[] { ("today", today), ("tomorrow", Days.Add(today, 1)), ("next monday", Days.Add(Days.WeekFrom(today, 1), 7)) }.Where(o => Free(o.Item2)).DistinctBy(o => o.Item2).ToList();
            box.Child = Stack(9, offers.Count == 0 ? null : Cols(6, [.. offers.Select(o => (o.Item1.Length > 9 ? 1.45 : o.Item1.Length > 6 ? 1.15 : 0.8, (UIElement?)Quick(o.Item1, o.Item2 == date, () => Take(o.Item2))))]), Row(6, Fill(T($"{Days.Months[v.M - 1]} {v.Y}", F.Show, 18).At(5)), IconBtn("chevronLeft", "previous month", () => Turn2(-1), 38, 15), IconBtn("chevronRight", "next month", () => Turn2(1), 38, 15)), g, blank && date is not null ? Link("take the date off", null, () => Take(null)) : null);
            if (box.Child is Panel p && p.Children[^1] is Button { Tag: "take the date off" } off) off.HorizontalAlignment = HorizontalAlignment.Center;
        }
        Make(); var says = date is null ? null : $"{(date == today ? "today" : Days.Short[Days.Dow(date)])}, {Days.Pretty(date)}{(date[..4] == today[..4] ? "" : $" {date[..4]}")}"; return Opens(says, empty, "calendar", name, tall, fly);
    }

    /// Tap the hour, tap the minutes. Anything in between can be typed.
    FrameworkElement TimeField(string? time, string name, Action<string?> to, bool blank = false, double tall = 50, string empty = "no time")
    {
        int? h = time is null ? null : int.Parse(time[..2]); var m = time is null ? 0 : int.Parse(time[3..5]); var late = h is null or >= 12; var gone = false; var box = new Border { Width = 270 }; var fly = Drop(box); string? Is() => gone || h is null ? null : $"{h:00}:{m:00}";
        void Set(int hour, int min, bool pm) { h = hour % 12 + (pm ? 12 : 0); m = min; gone = false; Make(); }
        void Make()
        {
            static Grid Table(int cols, IEnumerable<Button> l) { var g = new Grid { ColumnSpacing = 6, RowSpacing = 6 }; for (var i = 0; i < cols; i++) g.ColumnDefinitions.Add(new() { Width = new(1, GridUnitType.Star) }); var n = 0; foreach (var b in l) { while (g.RowDefinitions.Count <= n / cols) g.RowDefinitions.Add(new() { Height = GridLength.Auto }); Grid.SetColumn(b, n % cols); Grid.SetRow(b, n / cols); g.Children.Add(b); n++; } return g; }
            static Button Cell(string text, bool on, Action act) => Btn(new Border { Height = 42, CornerRadius = new(13), Background = B(on ? Ink : Sunk), Child = T(text, F.Heavy, 15, on ? OnRed : Kit.Title).Mid() }, text, act, "Still", "time " + text, radius: 13).Chosen(on);
            int? twelve = h is null ? null : h % 12 == 0 ? 12 : h % 12; var mins = new SortedSet<int> { 0, 15, 30, 45, m }; TextBox own = null!;
            void Exact() { if (own.Text.Trim() == "") return; if (Typed(own.Text, h >= 12) is not { } t) { own.BorderBrush = B(Red); return; } h = int.Parse(t[..2]); m = int.Parse(t[3..5]); late = h >= 12; gone = false; fly.Hide(); }
            own = Field("", "6:40", "exact time", _ => own.BorderBrush = B(Edge), 40, Exact, F.Bold, 15, 12); own.Width = 84; own.Padding = new(9, 0, 9, 0);
            box.Child = Stack(6, Row(8, Fill(T(h is null ? "what time?" : Days.Clock(Is()!), F.Show, 22, h is null ? Said : null).At(4)), Segments(late, [(false, "am", "morning"), (true, "pm", "afternoon")], pm => { late = pm; if (twelve is { } t) Set(t, m, pm); else Make(); })).At(0, 0, 0, 3),
                Aside("hour"), Table(4, new[] { 12, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11 }.Select(x => Cell($"{x}", x == twelve, () => Set(x, m, late)))), Aside("minutes"), Table(mins.Count, mins.Select(x => Cell($":{x:00}", twelve is not null && x == m, () => { m = x; fly.Hide(); }).Off(twelve is null))),
                Row(7, Aside("or exactly"), Fill(own), blank && h is not null ? Link("clear", null, () => { gone = true; fly.Hide(); }) : null, First("done", () => { Exact(); fly.Hide(); }, 42, 14.5).Wide(74)).At(0, 5)); own.HorizontalAlignment = HorizontalAlignment.Left;
        }
        // Handed over when it closes: the form behind it is drawn again then, and not while somebody is still choosing.
        Make(); fly.Closed += (_, _) => { if (Is() != time) to(Is()); }; return Opens(time is null ? null : Days.Clock(time), empty, "clock", name, tall, fly);
    }
    /// 6:40, 640pm, 18.40: a time however it is usually written. On its own, "6:40" means the half of the day already chosen.
    static string? Typed(string text, bool late)
    {
        if (System.Text.RegularExpressions.Regex.Match(text, @"^\s*(\d{1,2})(?:[:.\s]?(\d{2}))?\s*([ap])?m?\s*$", System.Text.RegularExpressions.RegexOptions.IgnoreCase) is not { Success: true } f) return null; int h = int.Parse(f.Groups[1].Value), m = f.Groups[2].Success ? int.Parse(f.Groups[2].Value) : 0;
        if (f.Groups[3].Success && h is >= 1 and <= 12) h = h % 12 + (f.Groups[3].Value is "p" or "P" ? 12 : 0); else if (!f.Groups[3].Success && h is >= 1 and < 12 && late) h += 12; return h > 23 || m > 59 ? null : $"{h:00}:{m:00}";
    }
    static Button Choice<V>(string name, V value, (V Value, string Label)[] all, Action<V> to)
    {
        Button b = null!; var box = new StackPanel { MinWidth = 150, Spacing = 2 }; var fly = Drop(box, 7); fly.Placement = FlyoutPlacementMode.BottomEdgeAlignedRight; bool Is(V v) => EqualityComparer<V>.Default.Equals(v, value);
        foreach (var (v, label) in all) box.Children.Add(Btn(new Border { Height = 42, CornerRadius = new(14), Padding = new(12, 0, 12, 0), Background = Is(v) ? B(RedSoft) : None, Child = Row(14, Fill(T(label, Is(v) ? F.Heavy : F.Bold, 14.5, Is(v) ? RedInk : Word)), Is(v) ? Icon("check", 13, RedInk, 3) : null) }, label, () => { fly.Hide(); to(v); }, "Quiet", radius: 14).Chosen(Is(v)));
        b = Btn(Face(Row(8, T(all.First(x => Is(x.Value)).Label, F.Heavy, 14, Word), Icon("chevronDown", 13, Said, 3)), 44), $"{name}: {all.First(x => Is(x.Value)).Label}", () => fly.ShowAt(b), "Still", name, radius: 16); b.VerticalAlignment = VerticalAlignment.Center; return b;
    }

    // ------------------------------------------------------------ the smaller ones
    static double Number(string t) => double.TryParse(t.Trim().Replace(',', '.'), System.Globalization.NumberStyles.Float, System.Globalization.CultureInfo.InvariantCulture, out var n) && double.IsFinite(n) ? n : 0;
    void EditGoal(string? id)
    {
        var g = D.Goals.FirstOrDefault(x => x.Id == id); string name = g?.Name ?? "", hours = Rules.Num(g?.PerDay ?? 2), days = $"{g?.TargetD ?? 10}"; Button save = null!; TextBlock sum = null!; Sheet s = null!;
        double Per() => Number(hours) is > 0 and var h ? Math.Clamp(h, 0.25, 24) : 1; int Over() => (int)Math.Clamp(Rules.Round(Number(days)), 1, 3650); string Sum() => $"{Rules.Hrs(Rules.Round(Per() * Over() * 10) / 10)} · finish by {Days.Pretty(Days.Add(g is null || g.StartDate == "" ? today : g.StartDate, Over() - 1))}";
        void Done() { if (name.Trim() == "") return; s.Close(); if (g is null) Store.Do(d => d.AddGoal(Saved.NewId(), name, Per(), Over(), today)); else Store.Do(d => d.UpdateGoal(g.Id, name, Per(), Over())); }
        s = Open("goal", g is null ? "what do you want to work on?" : "edit this goal", SheetArt("goals"), o => { sum = T(Sum(), F.Heavy, 15, Green.Ink, true); save = Save(g is null ? "start it" : "save", Green, Done).Off(name.Trim() == ""); return Stack(14, o.Keep("name", () => Field(name, "e.g. animation practice", "goal name", t => { name = t; save.IsEnabled = t.Trim() != ""; }, 54, Done)),
            Cols(10, (1, Titled("hours a day", o.Keep("hours", () => Field(hours, "2", "hours a day", t => { hours = t; sum.Text = Sum(); }, 50, Done)))), (1, Titled("over days", o.Keep("days", () => Field(days, "10", "over days", t => { days = t; sum.Text = Sum(); }, 50, Done))))), Sums(Kit.Goals, "that adds up to", sum),
            Foot(g is null ? null : Bin("delete this goal", () => { s.Close(); Store.Do(d => d.DeleteGoal(g.Id), "goal deleted"); }), Cancel("cancel", () => s.Close()), save)); }, focus: g is null ? "name" : null);
    }
    void SetHours(Goal g)
    {
        var text = Rules.Num(g.Log.TryGetValue(today, out var had) ? had : g.PerDay); Sheet s = null!; void Done(double h) { s.Close(); Store.Do(d => d.SetGoalHours(g.Id, today, h)); }
        s = Open("hours", $"hours on {g.Name}", SheetArt("goals"), o => { var box = o.Keep("hours", () => Field(text, "0", "hours today", t => text = t, 54, () => Done(Number(text)))); return Stack(14, Titled("how many hours today?", box), Flow(7, [.. new[] { 0.5, 1, 1.5, 2, 3, 4 }.Select(h => ChipBtn(Rules.Hrs(h), Paper, Green.Ink, () => box.Text = Rules.Num(h)))]), Foot(null, Cancel("clear", () => Done(0)), Save("save", Green, () => Done(Number(text))))); }, focus: "hours");
    }
    static Button Scope(string text, bool on, Action act) => Big(text, on ? Plum.Color : Paper, on ? Plum.OnSolid : Plum.Ink, act, 44, 14, radius: 15, key: "scope " + text).Chosen(on);
    void EditBudget()
    {
        string scope = D.Budget.Scope, amount = D.Budget.Amount > 0 ? Rules.Num(D.Budget.Amount) : "", saving = D.Budget.Saving > 0 ? Rules.Num(D.Budget.Saving) : ""; TextBlock sum = null!; Sheet s = null!; string M(double n) => Rules.Money(n, S.Currency);
        string Sum() { var a = Number(amount); var m = Days.InMonth(today); var per = scope == "day" ? a : scope == "week" ? a / 7 : a / m; return $"{M(per)} a day · {M(per * 7)} a week · {M(per * m)} this month"; }
        void Done() { s.Close(); budgetView = scope; Store.Do(d => d.SetBudget(scope, Number(amount), Number(saving))); Draw(); }
        s = Open("budget", "how do you budget?", SheetArt("budget"), o => { sum = T(Sum(), F.Heavy, 14.5, Plum.Ink, true); return Stack(14, Titled("i plan by", Cols(8, [.. new[] { "day", "week", "month" }.Select(k => (1.0, (UIElement?)Scope(k, scope == k, () => { scope = k; s.Redraw(); })))])),
            Cols(10, (1, Titled($"amount a {scope}", o.Keep("amount", () => Field(amount, "0", "amount", t => { amount = t; sum.Text = Sum(); }, 50, Done)))), (1, Titled("saving goal", o.Keep("saving", () => Field(saving, "0", "saving goal", t => saving = t, 50, Done))))), Sums(Kit.Budget, "that works out to", sum), Foot(null, Cancel("cancel", () => s.Close()), Save("save it", Plum, Done))); }, ink: Plum.Ink, focus: "amount");
    }
    void NameNote(Note? n)
    {
        var name = n?.Title ?? ""; var kind = "page"; Button save = null!; Sheet s = null!;
        void Done() { if (name.Trim() == "") return; s.Close(); if (n is not null) { Store.Do(d => d.RenameList(n.Id, name)); return; } var id = Saved.NewId(); Store.Do(d => d.AddList(id, name, kind, d.Lists.Count % 6), draw: false); if (Here.Name == "note" && NoteBeside) Swap("note", id); else Go("note", id); }
        Button Kind(string k, string icon, string says) { var on = kind == k; var ink = on ? Gold.Ink : Said; return Btn(Box(Row(10, Icon(icon, 18, ink, 2.6), Fill(Stack(0, T(k, F.Show, 14.5, ink), Aside(says, 14.5, ink)))), on ? Gold.Soft : Paper, 16, new(12, 7, 12, 8), 2, on ? Lift : null), k, () => { kind = k; s.Redraw(); }, radius: 16).Chosen(on); }
        s = Open("name", n is null ? "name the note" : "rename this note", SheetArt("notes"), o => { save = Save(n is null ? "make it" : "save", Gold, Done).Off(name.Trim() == ""); return Stack(14, o.Keep("name", () => Field(name, "e.g. monthly rent · resolutions", "note name", t => { name = t; save.IsEnabled = t.Trim() != ""; }, 54, Done)), n is null ? Titled("what kind?", Cols(9, (1, Kind("page", "note", "write and tick")), (1, Kind("board", "board", "sticky notes")))) : null, Foot(null, Cancel("cancel", () => s.Close()), save)); }, focus: "name");
    }
    void EditPeriod(Period? p)
    {
        var start = p?.Start ?? today; var end = p?.End; Sheet s = null!;
        s = Open("period", p is null ? "log a period" : "edit this period", SheetArt("cycle"), o =>
        {
            var wrong = Days.After(start, today) ? "the start is still to come" : end is not null && Days.Before(end, start) ? "the end is before the start" : end is not null && Days.After(end, today) ? "the end is still to come. leave it open for now" : null; var ask = end is not null && wrong is null && Days.Between(start, end) > 20 ? "that is over three weeks. are the dates right?" : null;
            return Stack(14, Cols(10, (1, Titled("started", DateField(start, "start date", d => { if (d is not null) { start = d; s.Redraw(); } }, max: today))), (1, Titled("ended", DateField(end, "end date", d => { end = d; s.Redraw(); }, min: start, max: today, blank: true, empty: "still going")))), Hint(wrong ?? ask ?? (end is null ? "leave the end open if it is still going" : Range(start, end)), Rose.Ink),
                Foot(p is null ? null : Bin("delete this period", () => { s.Close(); Store.Do(d => d.DeletePeriod(p.Id), "period deleted"); }), Cancel("cancel", () => s.Close()), Save("save", Rose, () => { s.Close(); Store.Do(d => d.LogPeriod(p?.Id ?? Saved.NewId(), start, end, today)); }).Off(wrong is not null)));
        }, ink: Rose.Ink);
    }

    static readonly (string[] Keys, string Does)[] Shortcuts = [(["N"], "add a task"), (["/"], "search"), (["T"], "go to today"), (["←", "→"], "day before, day after"), (["↑", "↓"], "week before, week after"), (["Shift", "arrows"], "move a task in the hours"), (["M", "W"], "month view, week view"), (["1", "–", "5"], "jump to a page"), ([","], "settings"), (["Ctrl", "Z"], "undo the last removal"), (["Esc"], "close, or go back"), (["?"], "show this list")];
    void Keys() => Open("keys", "keyboard shortcuts", null, _ => Stack(0, [.. Shortcuts.Select((k, i) => new Border { MinHeight = 40, BorderBrush = B(Hair), BorderThickness = new(0, 0, 0, i < Shortcuts.Length - 1 ? 2 : 0), Child = Row(12, Fill(T(k.Does, F.Bold, 15, Word)), Row(5, [.. k.Keys.Select(x => new Spot(x == "–" ? T(x, F.Bold, 14, Said) : Cap(x), false))])) })]), width: 440);

    // ------------------------------------------------------------ search
    sealed record Hit(string Slot, string Kind, string Title, string Sub, string Bg, string Ink, Action Open);
    string term = "";
    List<Hit> Hits(string q)
    {
        q = q.Trim(); var l = new List<Hit>(); if (q == "") return l; bool In(string? s) => s is not null && s.Contains(q, StringComparison.CurrentCultureIgnoreCase);
        foreach (var t in D.Tasks.Where(t => In(t.Title) || In(t.Note) || t.Steps.Any(s => In(s.Text))).OrderByDescending(t => t.Date, StringComparer.Ordinal).Take(20))
        {
            var c = Of(t.Cat); var when = t.Repeat is null ? t.Date : Rules.Next(t, Days.At(today, "00:00") - 1, 1, 400).FirstOrDefault()?.Date ?? t.Date;     // a repeating task is found at its next turn, not at the day it began
            l.Add(new("today", t.Done ? "done" : "task", t.Title, t.Someday ? "some day" : t.Repeat is { } r ? $"{Say.Repeats(r, t.Date)} · next {Days.Relative(when, today)}" : $"{(t.Due ? "due " : "")}{Days.Word(t.Date, today)} · {Days.PrettyFull(t.Date)}", c.Soft, c.Ink, () => EditTask(t.Id, when)));
        }
        foreach (var n in D.Lists.Where(n => In(n.Title) || In(n.Text) || n.Stickies.Any(s => In(s.Text))).Take(12)) l.Add(new("notes", n.Kind == "board" ? "board" : "note", n.Title, n.Text.Split('\n').Concat(n.Stickies.Select(s => s.Text)).FirstOrDefault(In)?.Trim() ?? "matches the title", Gold.Soft, Gold.Ink, () => { Unsearch(); Go("note", n.Id); }));
        foreach (var g in D.Goals.Where(g => In(g.Name)).Take(8)) l.Add(new("goals", "goal", g.Name, $"{Rules.Hrs(g.PerDay)} a day for {Many(g.TargetD, "day")}", Green.Soft, Green.Ink, () => { Unsearch(); Go("goals"); }));
        foreach (var n in D.BudgetNotes.Where(n => In(n.Text)).Take(8)) l.Add(new("budget", "budget note", n.Text, Days.Relative(n.Date, today), Plum.Soft, Plum.Ink, () => { Unsearch(); OpenDay(n.Date); }));
        foreach (var x in D.Spends.Where(x => In(x.Label)).Reverse().Take(8)) l.Add(new("budget", "spent", $"{x.Label} · {Rules.Money(x.Amount, S.Currency)}", Days.Relative(x.Date, today), Plum.Soft, Plum.Ink, () => { Unsearch(); OpenDay(x.Date); }));
        return l;
    }
    void Unsearch() { foreach (var s in sheets.Where(s => s.Name == "search").ToList()) s.Close(); if (Here.Name == "search") stack.RemoveAt(stack.Count - 1); if (stack.Count == 0) stack = [new("home")]; }
    /// The field, and under it what it finds. The field is made once; only the list below follows the typing.
    FrameworkElement Finder()
    {
        var below = new Border(); TextBox box = null!; List<Hit> hits = [];
        void Look()
        {
            term = box.Text; hits = Hits(term); var q = term.Trim(); below.Child = q == "" ? Empty("search everything", "tasks, notes, stickies, goals and spending, all at once.", Art("search", 92, 2, 3, 0.2)) : hits.Count == 0 ? Empty("nothing found", $"no match for “{q}”")
                : Stack(8, [Aside(Many(hits.Count, "result"), 16), .. hits.Select((h, i) => Btn(Lay(Row(11, Art(h.Slot, 30, 1, 1), Fill(Stack(0, T(h.Title, F.Heavy, 15, Word), Aside(h.Sub, 14.5))), Chip(h.Kind, h.Bg, h.Ink))), $"{h.Title}, {h.Kind}", h.Open, key: $"hit {i}", radius: 18))]);
        }
        box = Field(term, "search tasks, notes, goals, spending", "search", _ => Look(), 52, () => { if (hits.Count > 0) hits[0].Open(); }); box.Padding = new(43, 0, 13, 0); Look();
        var all = Stack(14, new Grid { Children = { box, new Grid { HorizontalAlignment = HorizontalAlignment.Left, Margin = new(16, 0, 0, 0), IsHitTestVisible = false, Children = { Icon("search", 19, Said) } } } }, below);
        // The arrows walk the results, so finding something never needs the mouse.
        all.KeyDown += (_, e) => { if (e.Key is not (VirtualKey.Down or VirtualKey.Up)) return; var stops = new List<Control> { box }; if (below.Child is Panel p) stops.AddRange(p.Children.OfType<Button>()); var at = stops.IndexOf((FocusManager.GetFocusedElement(root.XamlRoot) as Control)!) + (e.Key == VirtualKey.Down ? 1 : -1); e.Handled = true; stops[Math.Clamp(at, 0, stops.Count - 1)].Focus(FocusState.Keyboard); }; all.Tag = box; return all;
    }
    void Search() { term = ""; var s = Open("search", "search", SheetArt("search"), o => o.Keep("all", Finder), width: 620, high: true, gone: () => { if (Here.Name == "search") { stack.RemoveAt(stack.Count - 1); Draw(); } }); if (s.Kept["all"].Tag is TextBox t) t.Loaded += (_, _) => t.Focus(FocusState.Programmatic); }
    FrameworkElement SearchPage() => Screen("search", Card, Header("search", null, Plain, BackIf, HeadArt("search")), Seat(Kept("finder", () => { term = ""; var f = Finder(); if (f.Tag is TextBox t) t.Loaded += (_, _) => t.Focus(FocusState.Programmatic); return f; })));
}
