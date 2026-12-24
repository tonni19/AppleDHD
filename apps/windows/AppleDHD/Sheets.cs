using Microsoft.UI.Xaml;
using Microsoft.UI.Xaml.Automation;
using Microsoft.UI.Xaml.Controls;
using Microsoft.UI.Xaml.Input;
using Microsoft.UI.Xaml.Media;
using Windows.System;
using static AppleDHD.Kit;

namespace AppleDHD;

/// The dialogs, each with what is typed in it, and the fields for a day and a time.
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

    Sheet Open(string name, string title, UIElement? badge, Func<Sheet, UIElement> make, string bg = "#fff7f2", string ink = Title_, double width = 520, bool high = false, string? focus = null, Action? gone = null)
    {
        var side = Side; var s = new Sheet { Name = name, Before = FocusManager.GetFocusedElement(root.XamlRoot) as Control }; s.Make = () => make(s); var beforeKey = s.Before?.Tag as string;
        s.Close = () => { if (!sheets.Remove(s)) return; over.Children.Remove(s.Layer); gone?.Invoke(); var to = s.Before is { IsLoaded: true } ? s.Before : beforeKey is null ? null : Find(sheets.Count > 0 ? sheets[^1].Body : frame, beforeKey); (to ?? host).Focus(FocusState.Programmatic); };
        var shade = new Border { Background = B("#46100a", 0.45) }; shade.Tapped += (_, _) => s.Close(); s.Layer.Children.Add(shade); s.Lay();
        var head = Row(10, badge, Fill(T(title, F.Show, 20, ink, true, tall: 1.15).Head(2)), IconBtn("close", "close", () => s.Close(), 42, 16, "#f1e2d8")); var inside = Stack(12, head, s.Body); inside.Margin = side ? new(20, 16, 20, 18) : new(16, 14, 16, 16); s.Under.Padding = side ? new(20, 10, 20, 18) : new(16, 10, 16, 16);
        var roll = new ScrollViewer { Content = inside, HorizontalScrollMode = ScrollMode.Disabled, HorizontalScrollBarVisibility = ScrollBarVisibility.Disabled, VerticalScrollBarVisibility = ScrollBarVisibility.Auto, IsTabStop = false }; var r = side ? 30 : 32.0; Grid.SetRow(s.Under, 1); var whole = new Grid { RowDefinitions = { new() { Height = new(1, GridUnitType.Star) }, new() { Height = GridLength.Auto } }, Children = { roll, s.Under } };
        var card = new Grid { Children = { new Border { Background = B("#46100a", 0.4), CornerRadius = new(r), Margin = new(8, 10, -8, -10) }, new Border { Background = B(bg), CornerRadius = new(r), BorderBrush = B(Ink), BorderThickness = new(4), Child = whole } }, TabFocusNavigation = KeyboardNavigationMode.Cycle };
        if (side) { card.MaxWidth = width; card.VerticalAlignment = high ? VerticalAlignment.Top : VerticalAlignment.Center; card.Margin = new(20, high ? Math.Min(root.ActualHeight * 0.1, 96) : Top + 8, 28, 26); } else { card.MaxWidth = 560; card.VerticalAlignment = VerticalAlignment.Bottom; card.Margin = new(8, Top + 8, 16, 18); }
        AutomationProperties.SetName(card, title); s.Layer.Children.Add(card); sheets.Add(s); over.Children.Add(s.Layer); Motion.Fade(shade); Motion.Enter(card, side ? 14 : 60, 240);
        card.Loaded += (_, _) => { var to = focus is not null && s.Kept.TryGetValue(focus, out var el) ? el as Control : Find(head, "close"); to?.Focus(focus is null ? FocusState.Pointer : FocusState.Programmatic); if (to is TextBox t) t.Select(t.Text.Length, 0); }; return s;
    }
    static Border Note2(string icon, Tone t, string small, FrameworkElement big, string bg) => new() { Padding = new(14, 10, 14, 12), CornerRadius = new(20), Background = B(bg), BorderBrush = B(Ink), BorderThickness = new(3), Child = Row(11, Badge(icon, t, Paper), Fill(Stack(0, T(small, F.Hand, 16, t.Ink), big))) };
    static FrameworkElement Foot(FrameworkElement? bin, UIElement cancel, UIElement save) => Row(10, bin, cancel, Fill(save)).Keyed("foot");
    static Button Cancel(string text, Action act) => Big(text, "#f1e2d8", "#7d4d41", act, 54, 16, deep: 0.4).Wide(112);
    static FrameworkElement Titled(string label, UIElement el) => Stack(0, Label(label), el);
    static TextBlock Hint(string text, string ink = "#8f2c20") => T(text, F.Hand, 15.5, ink, true, tall: 1.3);

    // ------------------------------------------------------------ a day, a time, one of a list
    static Border Face(UIElement child, double tall) => new() { Height = tall, CornerRadius = new(tall < 48 ? 15 : 18), Background = B(Paper), BorderBrush = B(Ink), BorderThickness = new(3), Padding = new(13, 0, 11, 0), Child = child };
    static Flyout Drop(UIElement content) => new() { Content = content, FlyoutPresenterStyle = Kit.Style("Pop"), Placement = Microsoft.UI.Xaml.Controls.Primitives.FlyoutPlacementMode.BottomEdgeAlignedLeft, AreOpenCloseAnimationsEnabled = !Store.Test };
    /// A day, picked from a small month of the app's own. With `blank` it can be left open.
    FrameworkElement DateField(string? date, string name, Action<string?> to, string? min = null, string? max = null, bool blank = false, double tall = 54, string empty = "no end")
    {
        var says = date is null ? T(empty, F.Bold, 15.5, "#8c6a5f") : T(Days.PrettyFull(date), F.Heavy, 15.5, Word); if (tall < 48) says.Mid(); Button b = null!; var v = MonthOf(date ?? min ?? today); var box = new Border { Width = 296 }; var fly = Drop(box);
        void Fill2()
        {
            var g = Seven(3); var n = 0; foreach (var w in Days.WeekNames(S.WeekStart)) Put(g, T(w, F.Hand, 14.5, Said).Mid(), n++);
            foreach (var c in Rules.Month(v.Y, v.M, S.WeekStart))
            {
                var on = c.Key == date; var off = min is not null && Days.Before(c.Key, min) || max is not null && Days.After(c.Key, max); var isToday = c.Key == today; var d = Btn(new Border { Height = 36, CornerRadius = new(12), Background = on ? B(Red) : isToday ? B("#ffe0c2") : None, Child = T($"{c.Day}", F.Heavy, 14, on ? OnRed : c.InMonth ? "#5a3229" : "#8c6a5f").Mid() }, Days.PrettyFull(c.Key), () => { fly.Hide(); to(c.Key); }, "Quiet", radius: 12).Off(off); Put(g, d, n++);
            }
            void Turn2(int by) { var d = new DateOnly(v.Y, v.M, 1).AddMonths(by); v = (d.Year, d.Month); Fill2(); }
            Button Quick(string text, string day) => ChipBtn(text, "#ffe0c2", "#8a3f31", () => { fly.Hide(); to(day); }, 36, 13).Off(min is not null && Days.Before(day, min) || max is not null && Days.After(day, max));
            box.Child = Stack(9, Row(6, Fill(T($"{Days.Months[v.M - 1]} {v.Y}", F.Show, 17)), IconBtn("chevronLeft", "previous month", () => Turn2(-1), 36, 14), IconBtn("chevronRight", "next month", () => Turn2(1), 36, 14)), g, Flow(6, Quick("today", today), max is null ? Quick("tomorrow", Days.Add(today, 1)) : null, blank && date is not null ? ChipBtn("clear", "#f1e2d8", "#7d4d41", () => { fly.Hide(); to(null); }, 36, 13) : null));
        }
        Fill2(); b = Btn(Face(tall < 48 ? says : Row(6, Fill(says), Icon("calendar", 17, "#8a3f31", 2.5)), tall), $"{name}, {(date is null ? empty : Days.PrettyFull(date))}", () => fly.ShowAt(b), "Still", name, radius: 18); return b;
    }
    /// The hour, the minutes and which half of the day: three rows to press, no typing.
    FrameworkElement TimeField(string? time, Action<string> to, double tall = 54)
    {
        var off = time is null; int h = off ? 9 : int.Parse(time![..2]), m = off ? 0 : int.Parse(time![3..5]); Button b = null!; var box = new Border { Width = 290 }; var fly = Drop(box); void Set(int hour, int min) { h = hour; m = min; Fill2(); }
        void Fill2()
        {
            Grid Of(int cols, IEnumerable<(string Text, bool On, Action Act)> l) { var g = new Grid { ColumnSpacing = 5, RowSpacing = 5 }; for (var i = 0; i < cols; i++) g.ColumnDefinitions.Add(new() { Width = new(1, GridUnitType.Star) }); var n = 0; foreach (var (text, on, act) in l) { while (g.RowDefinitions.Count <= n / cols) g.RowDefinitions.Add(new() { Height = GridLength.Auto }); var x = Btn(new Border { Height = 36, CornerRadius = new(12), Background = B(on ? Red : "#f8ece4"), Child = T(text, F.Heavy, 14, on ? OnRed : "#5a3229").Mid() }, text, act, "Still", "time " + text, radius: 12).Chosen(on); Grid.SetColumn(x, n % cols); Grid.SetRow(x, n / cols); g.Children.Add(x); n++; } return g; }
            var pm = h >= 12; var mins = Enumerable.Range(0, 12).Select(i => i * 5).ToList(); if (m % 5 != 0) mins.Add(m);
            box.Child = Stack(8, Row(8, Fill(T(Days.Clock($"{h:00}:{m:00}"), F.Show, 21)), Big("set", Red, OnRed, () => fly.Hide(), 40, 14, radius: 14).Wide(72)), Aside("hour"), Of(6, Enumerable.Range(1, 12).Select(i => ($"{i}", h % 12 == i % 12, (Action)(() => Set(i % 12 + (pm ? 12 : 0), m))))), Aside("minutes"), Of(6, mins.Select(i => ($":{i:00}", m == i, (Action)(() => Set(h, i))))), Of(2, [("AM", !pm, () => Set(h % 12, m)), ("PM", pm, () => Set(h % 12 + 12, m))]));
        }
        Fill2(); fly.Closed += (_, _) => { var t = $"{h:00}:{m:00}"; if (t != time) to(t); }; b = Btn(Face(Row(6, Fill(T(off ? "all day" : Days.Clock(time!), off ? F.Bold : F.Heavy, 15.5, off ? "#8c6a5f" : Word)), Icon("clock", 17, "#8a3f31", 2.5)), tall), $"time, {(off ? "all day" : Days.Clock(time!))}", () => fly.ShowAt(b), "Still", "time", radius: 18); return b;
    }
    static Button Choice(string name, int value, (int Value, string Label)[] all, Action<int> to)
    {
        Button b = null!; var box = new StackPanel { MinWidth = 150 }; var fly = Drop(box); fly.Placement = Microsoft.UI.Xaml.Controls.Primitives.FlyoutPlacementMode.BottomEdgeAlignedRight;
        foreach (var (v, label) in all) { var on = v == value; var x = Btn(new Border { Height = 40, CornerRadius = new(12), Padding = new(11, 0, 11, 0), Background = on ? B("#ffd2cb") : None, Child = Row(14, Fill(T(label, on ? F.Heavy : F.Bold, 14, on ? "#8f2c20" : "#5a3229")), on ? Icon("check", 13, "#8f2c20", 3) : null) }, label, () => { fly.Hide(); to(v); }, "Quiet", radius: 12); box.Children.Add(x); }
        b = Btn(Face(Row(8, T(all.First(x => x.Value == value).Label, F.Heavy, 14, Word), Icon("chevronDown", 13, Word, 3)), 44), name, () => fly.ShowAt(b), "Still", name, radius: 15); b.VerticalAlignment = VerticalAlignment.Center; return b;
    }

    // ------------------------------------------------------------ a task
    static readonly (int? Value, string Label)[] Reminds = [(null, "none"), (0, "on time"), (10, "10 min"), (30, "30 min"), (60, "1 hour"), (1440, "1 day")];
    static readonly (string? Every, string Label)[] Repeats = [(null, "never"), ("day", "daily"), ("week", "weekly"), ("month", "monthly")];
    /// A new one lands on the next full hour today, and at nine on any other day.
    Draft Blank(string date) { var h = DateTime.Now.Hour + 1; return new() { Date = date, Time = date != today ? "09:00" : h > 23 ? null : $"{h:00}:00" }; }

    void EditTask(string? id, string date)
    {
        if (sheets.Any(s => s.Name == "task")) return; var old = id is null ? null : D.Tasks.FirstOrDefault(t => t.Id == id); if (id is not null && old is null) return;
        var x = old is null ? Blank(date) : new Draft { Id = old.Id, Title = old.Title, Cat = old.Cat, Date = old.Date, Time = old.Time, Note = old.Note ?? "", Remind = old.Remind, Repeat = old.Repeat }; Button save = null!; var heardNow = ""; Sheet s = null!;
        void Set(Func<Draft, Draft> f) { x = f(x); s.Redraw(); }
        void Save()
        {
            if (x.Title.Trim() == "" || x.Date == "") return; if (old is null) Store.Do(d => d.AddTask(Saved.NewId(), x, today), draw: false); else Store.Do(d => d.UpdateTask(old.Id, x), draw: false); s.Close();
            // Show where it went, unless it never moved: a series is kept at its first day, and changing one turn of it must not throw the calendar back to there.
            if (old is null || old.Date != x.Date && x.Repeat is null) { selected = x.Date == today && DayBeside ? null : Here.Name == "home" || DayBeside ? x.Date : selected; turned = x.Date[..7] == today[..7] ? null : MonthOf(x.Date); } Draw();
        }
        string Chips(Heard h) => $"{h.Date}|{h.Time}|{h.Cat}|{h.Repeat}|{h.Found}";
        s = Open("task", old is null ? "what is it?" : "edit this", Art("today", 32), o =>
        {
            var title = o.Keep("title", () => Field(x.Title, "e.g. dsa exam", "what is it", t => { x = x with { Title = t }; save.IsEnabled = t.Trim() != ""; if (old is null && Chips(AppleDHD.Words.Read(t, today)) != heardNow) s.Redraw(); }, 54, Save)); if (title.Text != x.Title) title.Text = x.Title;
            var h = old is null ? AppleDHD.Words.Read(x.Title, today) : null; heardNow = h is null ? "" : Chips(h);
            // What the title itself says about when is offered, not applied: every field is on screen here, so nothing changes without being asked.
            var use = h is not { Found: true } ? null : Btn(Dashed(Flow(6, [T("use", F.Hand, 16.5), .. HeardChips(h)]), 15, new(12, 6, 12, 6), line: 2.5), "use what the title says", () => Set(d => d with { Title = h.Title, Date = h.Date ?? d.Date, Time = h.Time ?? (h.Date is not null ? null : d.Time), Cat = h.Cat ?? d.Cat, Repeat = h.Repeat ?? d.Repeat }), radius: 15); if (use is not null) use.HorizontalAlignment = HorizontalAlignment.Left;
            Button Cat(string k) { var c = Of(k); var on = Of(x.Cat) == c; var b = Btn(Box(Mid(Row(7, Dot(12, on ? OnRed : c.Color, 2), T(c.Name, F.Heavy, 13, on ? c.OnSolid : c.Ink))), on ? c.Solid : c.Soft, 16, new(0), 3, on ? ByButton : null), c.Name, () => Set(d => d with { Cat = k }), radius: 16).Chosen(on); b.Height = 46; return b; }
            var allDay = x.Time is null; var each = x.Repeat; var dom = x.Date == "" ? 0 : Days.Of(x.Date).Day;
            var whole = ChipBtn("all day", allDay ? "#dcecc9" : Paper, allDay ? "#3a5a29" : Faint, () => Set(d => d with { Time = allDay ? "09:00" : null }), 30, 12.5, allDay ? "check" : null).Chosen(allDay); save = Big(old is null ? "add it" : "save", Red, OnRed, Save, 54, 17, deep: 0.5).Off(x.Title.Trim() == "");
            var note = o.Keep("note", () => { var n = Field(x.Note, "room 302 · bring the calculator", "notes for this task", t => x = x with { Note = t.Replace("\r\n", "\n").Replace('\r', '\n') }, 92, face: F.Bold, size: 15); n.AcceptsReturn = true; n.TextWrapping = TextWrapping.Wrap; n.VerticalContentAlignment = VerticalAlignment.Top; n.Padding = new(13, 9, 13, 9); return n; });
            var chips = Flow(7, [.. Reminds.Select(r => { var on = x.Remind == r.Value; return ChipBtn(r.Label, on ? "#ffe6b3" : Paper, on ? "#7a5312" : Faint, () => Set(d => d with { Remind = r.Value }), 42, 13, r.Value is null ? null : "bell", "remind " + r.Label, "remind me: " + r.Label).Chosen(on); })]);
            var repeat = Cols(7, [.. Repeats.Select(r => { var on = each?.Every == r.Every; var b = ChipBtn(r.Label, on ? "#dcecc9" : Paper, on ? "#3a5a29" : Faint, () => Set(d => d with { Repeat = r.Every is null ? null : new(r.Every, d.Repeat?.Until) }), 44, 13.5, key: "repeat " + r.Label, name: "repeats: " + r.Label).Chosen(on); b.HorizontalAlignment = HorizontalAlignment.Stretch; return (1.0, (UIElement?)b); })]);
            return Stack(13, title, use, Titled("how urgent is it?", Cols(7, (1, Cat("mild")), (1.3, Cat("important")), (1.75, Cat("vimp")))),
                Cols(10, (1, Titled(each is null ? "date" : "first day", DateField(x.Date == "" ? null : x.Date, each is null ? "date" : "first day", d => { if (d is not null) Set(v => v with { Date = d }); }, empty: "pick a day"))), (0.85, Stack(0, Row(6, Fill(Label("time")), whole.At(0, -6, 0, 0)), TimeField(x.Time, t => Set(d => d with { Time = t }))))),
                Titled("remind me", chips), Titled("does it repeat?", repeat), each is null ? null : Stack(5, Titled("until (leave it open to keep going)", DateField(each.Until, "repeat until", d => Set(v => v with { Repeat = v.Repeat! with { Until = d } }), min: x.Date == "" ? null : x.Date, blank: true, empty: "keeps going")),
                    each.Until is { } u && Days.Before(u, x.Date) ? Hint("that is before the first day, so it would only happen once") : null, each.Every == "month" && dom > 28 ? Hint($"months without a {dom}{(dom == 31 ? "st" : "th")} are skipped") : null),
                Titled("anything to remember?", note), Foot(old is null ? null : Bin(each is null ? "delete this task" : "delete the whole series", () => { s.Close(); Store.Do(d => d.DeleteTask(old.Id), "task deleted"); }), Cancel("cancel", () => s.Close()), save));
        }, focus: old is null ? "title" : null);
    }

    // ------------------------------------------------------------ the smaller ones
    static double Number(string t) => double.TryParse(t.Trim().Replace(',', '.'), System.Globalization.NumberStyles.Float, System.Globalization.CultureInfo.InvariantCulture, out var n) && double.IsFinite(n) ? n : 0;
    void EditGoal(string? id)
    {
        var g = D.Goals.FirstOrDefault(x => x.Id == id); string name = g?.Name ?? "", hours = Rules.Num(g?.PerDay ?? 2), days = $"{g?.TargetD ?? 10}"; Button save = null!; TextBlock sum = null!; Sheet s = null!;
        double Per() => Number(hours) is > 0 and var h ? Math.Clamp(h, 0.25, 24) : 1; int Over() => (int)Math.Clamp(Rules.Round(Number(days)), 1, 3650); string Sum() => $"{Rules.Hrs(Rules.Round(Per() * Over() * 10) / 10)} · finish by {Days.Pretty(Days.Add(g is null || g.StartDate == "" ? today : g.StartDate, Over() - 1))}";
        void Save() { if (name.Trim() == "") return; s.Close(); if (g is null) Store.Do(d => d.AddGoal(Saved.NewId(), name, Per(), Over(), today)); else Store.Do(d => d.UpdateGoal(g.Id, name, Per(), Over())); }
        s = Open("goal", g is null ? "what do you want to work on?" : "edit this goal", Art("goals", 32), o => { sum = T(Sum(), F.Heavy, 15, "#2f4a22", true); save = Big(g is null ? "start it" : "save", "#8fae74", "#1f3514", Save, 54, 17, deep: 0.5).Off(name.Trim() == ""); return Stack(13, o.Keep("name", () => Field(name, "e.g. animation practice", "goal name", t => { name = t; save.IsEnabled = t.Trim() != ""; }, 54, Save)),
            Cols(10, (1, Titled("hours a day", o.Keep("hours", () => Field(hours, "2", "hours a day", t => { hours = t; sum.Text = Sum(); }, 54, Save)))), (1, Titled("over days", o.Keep("days", () => Field(days, "10", "over days", t => { days = t; sum.Text = Sum(); }, 54, Save))))), Note2("check", Kit.Goals, "that adds up to", sum, "#dcecc9"),
            Foot(g is null ? null : Bin("delete this goal", () => { s.Close(); Store.Do(d => d.DeleteGoal(g.Id), "goal deleted"); }), Cancel("cancel", () => s.Close()), save)); }, "#fcfbf2", focus: g is null ? "name" : null);
    }
    void SetHours(Goal g)
    {
        var text = Rules.Num(g.Log.TryGetValue(today, out var had) ? had : g.PerDay); Sheet s = null!; void Save(double h) { s.Close(); Store.Do(d => d.SetGoalHours(g.Id, today, h)); }
        s = Open("hours", $"hours on {g.Name}", Badge("clock", Kit.Goals), o => { var box = o.Keep("hours", () => Field(text, "0", "hours today", t => text = t, 54, () => Save(Number(text)))); return Stack(13, Titled("how many hours today?", box), Flow(7, [.. new[] { 0.5, 1, 1.5, 2, 3, 4 }.Select(h => ChipBtn(Rules.Hrs(h), Paper, "#3a5a29", () => box.Text = Rules.Num(h)))]), Foot(null, Cancel("clear", () => Save(0)), Big("save", "#8fae74", "#1f3514", () => Save(Number(text)), 54, 17, deep: 0.5))); }, "#fcfbf2", focus: "hours");
    }
    static Button Scope(string text, bool on, Action act) { var ink = on ? "#2f2350" : "#5b4a80"; var b = Btn(Box(T(text, F.Show, 14, ink).Mid(), on ? "#b9a9e0" : Paper, 15, new(0), 3, new(2, 3, on ? 0.45 : 0.2)), text, act, key: "scope " + text, radius: 15).Chosen(on); b.Height = 44; return b; }
    void EditBudget()
    {
        string scope = D.Budget.Scope, amount = D.Budget.Amount > 0 ? Rules.Num(D.Budget.Amount) : "", saving = D.Budget.Saving > 0 ? Rules.Num(D.Budget.Saving) : ""; TextBlock sum = null!; Sheet s = null!; string M(double n) => Rules.Money(n, S.Currency);
        string Sum() { var a = Number(amount); var m = Days.InMonth(today); var per = scope == "day" ? a : scope == "week" ? a / 7 : a / m; return $"{M(per)} a day · {M(per * 7)} a week · {M(per * m)} this month"; }
        void Save() { s.Close(); budgetView = scope; Store.Do(d => d.SetBudget(scope, Number(amount), Number(saving))); Draw(); }
        s = Open("budget", "how do you budget?", Art("budget", 32), o => { sum = T(Sum(), F.Heavy, 14.5, "#2f2350", true); return Stack(13, Titled("i plan by", Cols(8, [.. new[] { "day", "week", "month" }.Select(k => (1.0, (UIElement?)Scope(k, scope == k, () => { scope = k; s.Redraw(); })))])),
            Cols(10, (1, Titled($"amount a {scope}", o.Keep("amount", () => Field(amount, "0", "amount", t => { amount = t; sum.Text = Sum(); }, 54, Save)))), (1, Titled("saving goal", o.Keep("saving", () => Field(saving, "0", "saving goal", t => saving = t, 54, Save))))), Note2("check", Kit.Budget, "that works out to", sum, "#e2dcf2"), Foot(null, Cancel("cancel", () => s.Close()), Big("save it", "#b9a9e0", "#2f2350", Save, 54, 17, deep: 0.5))); }, "#f9f7ff", "#463668", focus: "amount");
    }
    void NameNote(Note? n)
    {
        var name = n?.Title ?? ""; var kind = "page"; Button save = null!; Sheet s = null!;
        void Save() { if (name.Trim() == "") return; s.Close(); if (n is not null) { Store.Do(d => d.RenameList(n.Id, name)); return; } var id = Saved.NewId(); Store.Do(d => d.AddList(id, name, kind, d.Lists.Count % 6), draw: false); if (Here.Name == "note" && NoteBeside) Swap("note", id); else Go("note", id); }
        Button Kind(string k, string icon, string says) { var on = kind == k; var ink = on ? "#7a5312" : Said; var b = Btn(Box(Row(10, Icon(icon, 18, ink, 2.7), Fill(Stack(0, T(k, F.Show, 14.5, ink), T(says, F.Hand, 14.5, ink)))), on ? "#ffe6b3" : Paper, 16, new(12, 7, 12, 8), 3, on ? new(2, 3, 0.4) : null), k, () => { kind = k; s.Redraw(); }, radius: 16).Chosen(on); return b; }
        s = Open("name", n is null ? "name the note" : "rename this note", Art("notes", 32), o => { save = Big(n is null ? "make it" : "save", "#e8b13a", Title_, Save, 54, 17, deep: 0.5).Off(name.Trim() == ""); return Stack(13, o.Keep("name", () => Field(name, "e.g. monthly rent · resolutions", "note name", t => { name = t; save.IsEnabled = t.Trim() != ""; }, 54, Save)), n is null ? Titled("what kind?", Cols(9, (1, Kind("page", "note", "write and tick")), (1, Kind("board", "board", "sticky notes")))) : null, Foot(null, Cancel("cancel", () => s.Close()), save)); }, "#fffdf7", focus: "name");
    }
    void EditPeriod(Period? p)
    {
        var start = p?.Start ?? today; var end = p?.End; Sheet s = null!;
        s = Open("period", p is null ? "log a period" : "edit this period", Art("cycle", 32), o =>
        {
            var wrong = Days.After(start, today) ? "the start is still to come" : end is not null && Days.Before(end, start) ? "the end is before the start" : end is not null && Days.After(end, today) ? "the end is still to come. leave it blank for now" : null; var ask = end is not null && wrong is null && Days.Between(start, end) > 20 ? "that is over three weeks. are the dates right?" : null;
            return Stack(13, Cols(10, (1, Titled("started", DateField(start, "start date", d => { if (d is not null) { start = d; s.Redraw(); } }, max: today))), (1, Titled("ended", DateField(end, "end date", d => { end = d; s.Redraw(); }, min: start, max: today, blank: true, empty: "still going")))), Hint(wrong ?? ask ?? (end is null ? "leave the end open if it is still going" : $"{Days.PrettyFull(start)} → {Days.PrettyFull(end)}"), "#a34269"),
                Foot(p is null ? null : Bin("delete this period", () => { s.Close(); Store.Do(d => d.DeletePeriod(p.Id), "period deleted"); }), Cancel("cancel", () => s.Close()), Big("save", "#ef7a9b", "#4d112c", () => { s.Close(); Store.Do(d => d.LogPeriod(p?.Id ?? Saved.NewId(), start, end, today)); }, 54, 17, deep: 0.5).Off(wrong is not null)));
        }, "#fff6f9", "#98305a");
    }

    static readonly (string[] Keys, string Does)[] Shortcuts = [(["N"], "add a task"), (["/"], "search"), (["T"], "go to today"), (["←", "→"], "day before, day after"), (["↑", "↓"], "week before, week after"), (["M", "W"], "month view, week view"), (["1", "–", "5"], "jump to a page"), (["Ctrl", "Z"], "undo the last removal"), (["Esc"], "close, or go back"), (["?"], "show this list")];
    void Keys() => Open("keys", "keyboard shortcuts", null, _ => Stack(0, [.. Shortcuts.Select((k, i) => new Border { MinHeight = 41, BorderBrush = B(Ink, 0.2), BorderThickness = new(0, 0, 0, i < Shortcuts.Length - 1 ? 1.5 : 0), Child = Row(12, Fill(T(k.Does, F.Bold, 15, Word)), Row(5, [.. k.Keys.Select(x => new Slot(x == "–" ? T(x, F.Bold, 14, Said) : Cap(x), false))])) })]), width: 440);

    // ------------------------------------------------------------ search
    sealed record Hit(string Slot, string Kind, string Title, string Sub, string Bg, string Ink, Action Open);
    string term = "";
    List<Hit> Hits(string q)
    {
        q = q.Trim(); var l = new List<Hit>(); if (q == "") return l; bool In(string? s) => s is not null && s.Contains(q, StringComparison.CurrentCultureIgnoreCase);
        foreach (var t in D.Tasks.Where(t => In(t.Title) || In(t.Note)).OrderByDescending(t => t.Date, StringComparer.Ordinal).Take(20))
        {
            var c = Of(t.Cat); var when = t.Repeat is null ? t.Date : Rules.Next(t, Days.At(today, "00:00") - 1, 1, 400).FirstOrDefault()?.Date ?? t.Date;     // a repeating task is found at its next turn, not at the day it began
            l.Add(new("today", t.Done ? "done" : "task", t.Title, t.Repeat is { } r ? $"every {r.Every} · next {Days.Relative(when, today)}" : $"{Days.Word(t.Date, today)} · {Days.PrettyFull(t.Date)}", c.Soft, c.Ink, () => EditTask(t.Id, when)));
        }
        foreach (var n in D.Lists.Where(n => In(n.Title) || In(n.Text) || n.Stickies.Any(s => In(s.Text))).Take(12)) l.Add(new("notes", n.Kind == "board" ? "board" : "note", n.Title, n.Text.Split('\n').Concat(n.Stickies.Select(s => s.Text)).FirstOrDefault(In)?.Trim() ?? "matches the title", "#ffe6b3", "#7a5312", () => { Unsearch(); Go("note", n.Id); }));
        foreach (var g in D.Goals.Where(g => In(g.Name)).Take(8)) l.Add(new("goals", "goal", g.Name, $"{Rules.Hrs(g.PerDay)} a day for {Many(g.TargetD, "day")}", "#dcecc9", "#3a5a29", () => { Unsearch(); Go("goals"); }));
        foreach (var n in D.BudgetNotes.Where(n => In(n.Text)).Take(8)) l.Add(new("budget", "budget note", n.Text, Days.Relative(n.Date, today), "#e2dcf2", "#463668", () => { Unsearch(); OpenDay(n.Date); }));
        foreach (var x in D.Spends.Where(x => In(x.Label)).Reverse().Take(8)) l.Add(new("budget", "spent", $"{x.Label} · {Rules.Money(x.Amount, S.Currency)}", Days.Relative(x.Date, today), "#e2dcf2", "#463668", () => { Unsearch(); OpenDay(x.Date); }));
        return l;
    }
    void Unsearch() { foreach (var s in sheets.Where(s => s.Name == "search").ToList()) s.Close(); if (Here.Name == "search") stack.RemoveAt(stack.Count - 1); if (stack.Count == 0) stack = [new("home")]; }
    /// The field, and under it what it finds. The field is made once; only the list below follows the typing.
    FrameworkElement Finder()
    {
        var below = new Border(); TextBox box = null!; List<Hit> hits = [];
        void Look()
        {
            term = box.Text; hits = Hits(term); var q = term.Trim(); below.Child = q == "" ? Empty("search everything", "tasks, notes, stickies, goals and spending, all at once.", Art("search", 92, 2, 3, 0.25)) : hits.Count == 0 ? Empty("nothing found", $"no match for “{q}”")
                : Stack(9, [T(Many(hits.Count, "result"), F.Hand, 16, Said), .. hits.Select((h, i) => Btn(Line(Row(11, Art(h.Slot, 30, 1, 1), Fill(Stack(0, T(h.Title, F.Heavy, 15, Word), T(h.Sub, F.Hand, 14.5, Said))), Chip(h.Kind, h.Bg, h.Ink))), $"{h.Title}, {h.Kind}", h.Open, key: $"hit {i}", radius: 18))]);
        }
        box = Field(term, "search tasks, notes, goals, spending", "search", _ => Look(), 52, () => { if (hits.Count > 0) hits[0].Open(); }); box.Padding = new(43, 0, 13, 0); Look();
        var all = Stack(14, new Grid { Children = { box, new Grid { HorizontalAlignment = HorizontalAlignment.Left, Margin = new(16, 0, 0, 0), IsHitTestVisible = false, Children = { Icon("search", 19, Said, 2.7) } } } }, below);
        // The arrows walk the results, so finding something never needs the mouse.
        all.KeyDown += (_, e) => { if (e.Key is not (VirtualKey.Down or VirtualKey.Up)) return; var stops = new List<Control> { box }; if (below.Child is Panel p) stops.AddRange(p.Children.OfType<Button>()); var at = stops.IndexOf((FocusManager.GetFocusedElement(root.XamlRoot) as Control)!) + (e.Key == VirtualKey.Down ? 1 : -1); e.Handled = true; stops[Math.Clamp(at, 0, stops.Count - 1)].Focus(FocusState.Keyboard); }; all.Tag = box; return all;
    }
    void Search() { term = ""; var s = Open("search", "search", Art("search", 32), o => o.Keep("all", Finder), width: 620, high: true, gone: () => { if (Here.Name == "search") { stack.RemoveAt(stack.Count - 1); Draw(); } }); if (s.Kept["all"].Tag is TextBox t) t.Loaded += (_, _) => t.Focus(FocusState.Programmatic); }
    FrameworkElement SearchPage() => Screen("search", "#fffdf7", Header("search", null, Plain, BackIf, HeadArt("search")), Seat(Kept("finder", () => { term = ""; var f = Finder(); if (f.Tag is TextBox t) t.Loaded += (_, _) => t.Focus(FocusState.Programmatic); return f; })));
}
