using Microsoft.UI.Xaml;
using Microsoft.UI.Xaml.Automation;
using Microsoft.UI.Xaml.Controls;
using Microsoft.UI.Xaml.Media;
using Microsoft.UI.Xaml.Shapes;
using static AppleDHD.Kit;
using Path = Microsoft.UI.Xaml.Shapes.Path;

namespace AppleDHD;

/// Home, arranged for the room there is: one folding column in a narrow window, the month over its cards with the day beside it in a wide one.
public sealed partial class MainWindow
{
    string? selected; (int Y, int M)? turned; bool weekly;
    string ShownDay => selected ?? today; (int Y, int M) View => turned ?? MonthOf(today);
    static (int Y, int M) MonthOf(string d) => (int.Parse(d[..4]), int.Parse(d[5..7]));
    Dictionary<string, bool> cycleDays = [];

    void Pick(string? date) { selected = date == today && DayBeside ? null : date; if (date is not null) turned = date[..7] == today[..7] ? null : MonthOf(date); Draw(); }
    void OpenDay(string date) { if (DayBeside) { selected = date == today ? null : date; turned = date[..7] == today[..7] ? null : MonthOf(date); if (Here.Name != "home") { stack = [new("home")]; Fresh(); } else Draw(); } else { selected = date; turned = date[..7] == today[..7] ? null : MonthOf(date); Go("day", date); } }
    void ToToday() { selected = null; turned = null; if (Here.Name != "home") Select("home"); else Draw(); }
    void CountCycle() { cycleDays = []; if (!S.Shows("cycle")) return; var v = View; var one = $"{v.Y:0000}-{v.M:00}-01"; string from = Days.Add(one, -7), to = Days.Add(Days.MonthTo(one), 14); if (Days.Before(Days.Add(ShownDay, -7), from)) from = Days.Add(ShownDay, -7); if (Days.After(Days.Add(ShownDay, 7), to)) to = Days.Add(ShownDay, 7); cycleDays = Rules.CycleDays(D.Periods, Rules.Cycle(D.Periods, S.CycleLength, today), today, from, to); }

    // ------------------------------------------------------------ what changes a task
    void Toggle(PlanTask t) => Store.Do(d => d.ToggleTask(t.Id, t.Date));
    /// Deleting one row of a repeating task takes only that day. The series goes from its own form, where it says so.
    void Remove(PlanTask t) { if (t.Repeat is not null) Store.Do(d => d.SkipOccurrence(t.Id, t.Date), "occurrence removed"); else Store.Do(d => d.DeleteTask(t.Id), "task deleted"); }
    void Carry(string id, string from, string to) { if (from != to) Store.Do(d => d.MoveTaskToDay(id, from, to, Saved.NewId()), $"moved to {Days.Relative(to, today)}"); }

    // ------------------------------------------------------------ the arrangements
    FrameworkElement Home()
    {
        CountCycle(); switch (mode)
        {
            case Mode.Phone: return Scroll("home", Stack(14, PhoneHead(), Slipped(false), TodayCard(false), SmallCalendar(), Pinned(false), Ahead(false), GoalsCard(false), CycleCard(false), BudgetCard(false), NotesCard(false)), new(14, Top + 6, 19, 122));
            case Mode.Low:
                var rest = Column("home-rest", Slipped(false), TodayCard(false), Pinned(false), Ahead(false), GoalsCard(false), CycleCard(false), BudgetCard(false), NotesCard(false)); return S.Shows("calendar") ? Cols(6, (1, Column("home", SmallCalendar())), (1, rest)) : rest;
            case Mode.Tablet:
                var cards = Cols(16, (1.15, DayCard()), (1, Stack(14, Pinned(true), Ahead(true), GoalsCard(true), CycleCard(true), BudgetCard(true), NotesCard(true)))); foreach (var c in cards.Children) ((FrameworkElement)c).VerticalAlignment = VerticalAlignment.Top;
                var all = Stack(14, Greeting(), Slipped(true), Board(3), cards); if (S.ArtworkEnabled) { var cafe = Cafe(); cafe.MaxWidth = 560; all.Children.Add(cafe); } return Scroll("home", all, new(6, Top + 4, 26, S.ArtworkEnabled ? 0 : 28));
        }
        var wide = mode == Mode.Wide; var aside = wide && (S.Shows("upcoming") || S.Shows("goals") || Pinnable is not null);
        var left = wide ? Stack(14, CycleCard(true)) : Stack(14, Ahead(true), CycleCard(true)); var right = wide ? Stack(14, BudgetCard(true), NotesCard(true)) : Stack(14, Pinned(true), GoalsCard(true), BudgetCard(true), NotesCard(true)); left.VerticalAlignment = right.VerticalAlignment = VerticalAlignment.Top;
        var under = left.Children.Count == 0 ? right : right.Children.Count == 0 ? (UIElement)left : Cols(16, (1, left), (1, right));
        var middle = Column("home", mode == Mode.TabletWide ? Greeting() : null, Slipped(true), Board(mode == Mode.TabletWide ? 2 : wide ? 4 : 3), under); var day = Column("home-day", DayCard()); day.Width = mode == Mode.TabletWide ? 366 : wide ? 434 : 406;
        FrameworkElement beside = day; if (mode == Mode.TabletWide && S.ArtworkEnabled) { var cafe = Cafe(); cafe.Width = 366; beside = new Grid { Children = { cafe, day } }; }
        return aside ? Row(2, Fill(middle), beside, Wider(Column("home-aside", Ahead(true), Pinned(true), GoalsCard(true)), 374)) : Row(2, Fill(middle), beside);
    }
    static FrameworkElement Wider(FrameworkElement el, double w) { el.Width = w; return el; }
    /// A column that scrolls on its own, with room for the hard shadows its cards throw.
    Border Column(string key, params UIElement?[] all) => Scroll(key, Stack(14, all), new(5, Top + 4, 14, 28));

    FrameworkElement PhoneHead()
    {
        var name = Box(Row(9, Art("logo", 32, deep: 0).At(0, -4, 0, -4), T("appledhd", F.Show, 18, tall: 1.1).Head(1)), Mix("#fff6f0", Math.Max(0.82, S.CardOpacity), Wall), 24, new(7, 6, 14, 6), 3, new(3, 4, 0.45)); name.HorizontalAlignment = HorizontalAlignment.Left;
        Button Drawn(string slot, Action go) => Btn(Art(slot, 42, 2, 3, 0.35), slot, go, tip: slot, radius: 16).Sized(48, 48);
        return Row(7, Fill(name), S.Streak ? Mark("streak", Streak()) : null, Drawn("search", () => Go("search")), Mark("settings", Drawn("settings", () => Go("settings"))));
    }
    /// What day it is and how much of it is left, for the arrangements whose side bar has no words.
    FrameworkElement Greeting()
    {
        var l = Rules.On(D.Tasks, today); var left = l.Count(t => !t.Done); var d = Days.Of(today);
        return Row(14, Fill(Stack(0, T($"{Days.Long[(int)d.DayOfWeek]}, {d.Day} {Days.Months[d.Month - 1]}", F.Show, 29, "#4f271f", tall: 1.1).Head(1), T(l.Count == 0 ? "nothing planned today" : left > 0 ? $"{Many(left, "thing")} to go today" : "everything for today is done", F.Hand, 19, "#5e2f25"))), S.Streak ? Mark("streak", Streak()) : null).At(4);
    }

    // ------------------------------------------------------------ cards
    static string Seen(string hex) => S.CardOpacity >= 0.99 ? hex : Mix(hex, S.CardOpacity, Wall);
    static Grid Card(UIElement child, string bg, Thickness pad) => Box(child, Seen(bg), 28, pad, 3, ByCard);
    static Grid Line(UIElement child, string bg = Paper, double radius = 18, Thickness? pad = null, bool lift = true, double line = 3) => Box(child, Seen(bg), radius, pad ?? new(12, 9, 12, 9), line, lift ? ByRow : null);
    static TextBlock Aside(string text) => T(text, F.Hand, 15, Said);

    /// A section of Home. Where there is little room it folds shut and its heading still says the one number that matters.
    FrameworkElement Section(string key, string slot, Tone tone, string title, string? sum, bool still, Func<UIElement> body, string? open = null, UIElement? acts = null)
    {
        var shown = still || !S.Collapsed[key]; var names = Stack(0, T(title, F.Show, 18, tall: 1.2).Head(2), sum is null ? null : T(sum, F.Hand, 15.5, Said, tall: 1.25)); names.VerticalAlignment = VerticalAlignment.Center;
        FrameworkElement bar; if (still) { var g = Row(10, Art(slot, 32), Fill(names)); g.MinHeight = 42; bar = g; }
        else { var b = Btn(Row(10, Art(slot, 32), Fill(names), Icon(shown ? "chevronUp" : "chevronDown", 17, "#74483d", 2.8)), $"{title}, {(shown ? "fold" : "unfold")}", () => Store.Quiet(d => d.ToggleCollapsed(key)), "Still", "fold " + key); b.MinHeight = 42; bar = b; }
        var go = open is null || !shown ? null : Btn(new Border { Background = B(tone.Bg), BorderBrush = B(Ink), BorderThickness = new(2.5), CornerRadius = new(13), Child = Icon("chevronRight", 15, tone.Ink, 3) }, $"open {title}", () => { if (open == "day") OpenDay(today); else Go(open); }, tip: $"open {title}", radius: 13).Sized(40, 40);
        var head = Row(10, Fill(bar), shown ? acts : null, go); return Card(shown ? Stack(12, head, body()) : head, tone.Bg, shown ? new(14, 12, 14, 15) : new(14, 10, 14, 10));
    }

    /// One-off tasks whose day went by, said gently and one press away from being today's.
    FrameworkElement? Slipped(bool still)
    {
        var all = Rules.Slipped(D.Tasks, today); if (all.Count == 0) return null; var some = all.Take(still ? 2 : 3).ToList(); var more = all.Count - some.Count; var one = all.Count == 1;
        var head = Stack(0, T(one ? "one thing slipped past" : $"{all.Count} things slipped past", F.Show, 17, tall: 1.2).Head(2), T($"it happens. still want {(one ? "it" : "them")}?", F.Hand, 15.5, Said)); head.VerticalAlignment = VerticalAlignment.Center;
        UIElement Item(PlanTask t) => Line(Row(9, Tick(false, $"mark {t.Title} as done", "tick " + t.Id, () => Toggle(t), Of(t.Cat).Color, 28), Fill(new Tap(Stack(0, T(t.Title, F.Heavy, 14.5, Word), T(Days.Between(t.Date, today) == 1 ? "yesterday" : $"{Days.Between(t.Date, today)} days ago", F.Hand, 14.5, Said, tall: 1.2)), $"edit {t.Title}", () => EditTask(t.Id, t.Date))), Bin($"let {t.Title} go", () => Remove(t))), pad: new(10, 4, 7, 4), radius: 16, lift: false, line: 2.5);
        var bring = ChipBtn(one ? "bring it to today" : "bring all to today", "#ffe0c2", "#8a3f31", () => Store.Do(d => d.BringTasksTo([.. all.Select(t => t.Id)], today), one ? "moved to today" : $"{all.Count} moved to today"), 44, 14, "sun");
        if (still) { var tiles = new Tiles { Least = 210, Gap = 8 }; foreach (var t in some) tiles.Children.Add(Item(t)); return Card(Row(16, head, Fill(tiles), more > 0 ? Aside($"and {more} more") : null, bring), "#fff6f0", new(14, 9, 14, 9)); }
        bring.HorizontalAlignment = HorizontalAlignment.Stretch; return Card(Stack(9, [head, .. some.Select(Item), more > 0 ? Aside($"and {more} more") : null, bring]), "#fff6f0", new(14, 12, 14, 14));
    }

    FrameworkElement? TodayCard(bool still)
    {
        if (!S.Shows("today")) return null; var l = Rules.OpenFirst(Rules.On(D.Tasks, today)); var left = l.Count(t => !t.Done); var d = Days.Of(today);
        return Mark("today", Section("today", "today", Brand, "today", $"{Days.Long[(int)d.DayOfWeek]}, {d.Day} {Days.Months[d.Month - 1]} · {(l.Count == 0 ? "nothing planned" : left > 0 ? $"{left} to go" : "all done")}", still, () => l.Count == 0 ? Empty("nothing planned", "press the apple to add something") : Stack(9, [.. l.Select(t => TaskRow(t))]), "day"));
    }

    Note? Pinnable => S.PinnedNote is { } id && S.Shows("notes") ? D.Lists.FirstOrDefault(l => l.Id == id) : null;
    FrameworkElement? Pinned(bool _)
    {
        if (Pinnable is not { } n) return null; var (total, done) = Lines.Progress(n.Text, n.Checked); var items = Lines.Of(n.Text, n.Checked).Where(l => l.Item).Take(5).ToList();
        var head = new Tap(Row(10, Badge("pin", Kit.Notes), Fill(Stack(0, T(n.Title, F.Show, 17, tall: 1.2), total > 0 ? T($"{done} of {total} ticked", F.Hand, 15, Said) : null)), Icon("chevronRight", 16, "#a37b67", 2.8)), $"open {n.Title}", () => Go("note", n.Id)) { MinHeight = 42 }; UIElement body;
        if (n.Kind == "board") body = n.Stickies.Count == 0 ? Aside("empty board") : Flow(6, [.. n.Stickies.OrderBy(s => s.Order).Take(4).Select(s => new Border { MaxWidth = 280, Padding = new(10, 5, 10, 6), CornerRadius = new(12), Background = B(Tint[s.Color % 6]), BorderBrush = B(Ink), BorderThickness = new(2.5), Child = T(s.Text, F.Bold, 12.5, TintInk[s.Color % 6]) })]);
        else if (items.Count > 0) body = Stack(7, [.. items.Select(l => Btn(Line(Row(9, new Border { Width = 22, Height = 22, CornerRadius = new(7), BorderBrush = B(Ink), BorderThickness = new(2.5), Background = B(l.Checked ? "#8fae74" : Paper), Child = l.Checked ? Icon("check", 11, Paper, 3.6) : null }, Fill(T(l.Label == "" ? "—" : l.Label, F.Bold, 14, l.Checked ? DoneInk : "#4a3a26").Struck(l.Checked))), l.Checked ? "#f4ece4" : Paper, 14, new(10, 8, 10, 8), false, 2.5), $"{l.Label}, {(l.Checked ? "ticked" : "not ticked")}", () => Store.Do(d => d.SetListContent(n.Id, n.Text, Lines.Toggle(n.Checked, l.Index))), "Still", $"pin {l.Index}", radius: 14))]);
        else body = Aside(n.Text.Trim() is { Length: > 0 } t ? t.Split('\n')[0] : "empty page");
        return Card(Stack(10, head, body), Kit.Notes.Bg, new(14, 12, 14, 14));
    }
    static Border Badge(string icon, Tone t, string? bg = null) => new() { Width = 32, Height = 32, CornerRadius = new(11), Background = B(bg ?? t.Bg), BorderBrush = B(Ink), BorderThickness = new(3), VerticalAlignment = VerticalAlignment.Center, Child = Icon(icon, 15, t.Ink, 2.7) };

    FrameworkElement? Ahead(bool still)
    {
        if (!S.Shows("upcoming")) return null; var all = Rules.Upcoming(D.Tasks, now, S.UpcomingDays).Where(t => !S.Shows("today") || Days.After(t.Date, today)).ToList(); var some = all.Take(6).ToList(); var open = still || !S.Collapsed["upcoming"];
        UIElement Item(PlanTask t)
        {
            var soon = Days.Between(today, t.Date) <= 1;        // red is kept for what is nearly here; when everything is red nothing is
            return Btn(Line(Row(11, Dot(13, Of(t.Cat).Color, 3), Fill(Stack(0, T(t.Title, F.Heavy, 15, Word), T(Days.Relative(t.Date, today), F.Hand, 15, Said))), Chip(Days.DueIn(t.Date, t.Time, now, today), soon ? "#ffd2cb" : "#f1e2d8", soon ? "#8f2c20" : "#6d4136"))), $"edit {t.Title}, {Days.Relative(t.Date, today)}", () => EditTask(t.Id, t.Date), key: $"ahead {t.Id} {t.Date}", radius: 18);
        }
        return Section("upcoming", "upcoming", Kit.Notes, "upcoming", open ? null : some.Count > 0 ? $"next: {some[0].Title}" : "nothing ahead", still, () => some.Count == 0 ? Empty("nothing ahead", $"the next {S.UpcomingDays} days are clear") : Stack(9, [.. some.Select(Item), all.Count > 6 ? Aside($"+{all.Count - 6} more in the next {S.UpcomingDays} days").Mid() : null]));
    }

    FrameworkElement? GoalsCard(bool still)
    {
        if (!S.Shows("goals")) return null; var l = D.Goals.Where(g => !g.Archived).ToList(); var worked = l.Count(g => g.Log.GetValueOrDefault(today) > 0);
        return Section("goals", "goals", Kit.Goals, "extra goals", l.Count > 0 ? $"{worked} of {l.Count} logged today" : "none yet", still, () => l.Count == 0 ? Empty("no goals yet", "open goals to set one") : Stack(9, [.. l.Take(4).Select(g =>
        {
            var s = Rules.Stats(g, today); return Btn(Line(Row(10, Art("goals", 28, 1, 1), Fill(Stack(5, T(g.Name, F.Heavy, 14.5, Word), Bar(s.Pct, s.Complete ? "#6ea45f" : "#8fae74", 10, 2))), Chip(s.TodayHours > 0 ? $"{Rules.Num(s.TodayHours)}h" : "—", s.TodayHours > 0 ? "#dcecc9" : "#f1e2d8", s.TodayHours > 0 ? "#3a5a29" : "#7d4d41"))), $"{g.Name}, {s.Pct} percent", () => Go("goals"), key: "goal " + g.Id, radius: 18);
        })]), "goals");
    }

    FrameworkElement? CycleCard(bool still)
    {
        if (!S.Shows("cycle")) return null; var c = Rules.Cycle(D.Periods, S.CycleLength, today); var until = c.DaysUntilNext; var late = until < 0 ? -until.Value : 0;
        return Section("cycle", "cycle", Kit.Cycle, "menstrual cycle", c.Ongoing is not null ? $"day {c.DayOfCycle} · ongoing" : until is null ? "nothing logged" : until == 0 ? "expected today" : late > 0 ? $"{Many(late, "day")} late" : $"{Many(until.Value, "day")} to next", still,
            () => c.LastStart is null ? Empty("nothing logged", "open cycle to log your first period") : Line(Stack(0, T(c.Ongoing is not null ? "period ongoing" : late > 0 ? $"expected {Days.Relative(c.NextStart!, today)}" : "next expected", F.Hand, 16, "#a34269"), T(c.Ongoing is not null ? $"day {c.DayOfCycle}" : late > 0 ? $"{Many(late, "day")} late" : Days.Relative(c.NextStart!, today), F.Show, 22, "#98305a"), Flow(6, Chip($"{c.Length} day cycle", "#ffd6e3", "#98305a"), Chip($"~{c.Duration} day period", "#fff0f5", "#a34269")).At(0, 7)), "#fff6f9", lift: false, pad: new(12, 10, 12, 12)), "cycle");
    }

    FrameworkElement? BudgetCard(bool still)
    {
        if (!S.Shows("budget")) return null; var r = Rules.Range(D.Budget.Scope, today, S.WeekStart); double set = Rules.PerDay(D.Budget, today) * r.Days, spent = Rules.SpentIn(D.Spends, r), left = set - spent; var pct = set > 0 ? (int)Math.Min(100, Rules.Round(spent / set * 100)) : 0; string M(double n) => Rules.Money(n, S.Currency); var over = left < 0;
        return Section("budget", "budget", Kit.Budget, "budget", set > 0 ? $"{M(Math.Abs(left))} {(over ? "over" : "left")} this {D.Budget.Scope}" : "not set up", still,
            () => set <= 0 ? Empty("no budget set", "open budget to set one up") : Line(Stack(0, T($"{(over ? "over budget" : "left")} this {D.Budget.Scope}", F.Hand, 15.5, "#6b5a8f"), T(M(Math.Abs(left)), F.Show, 24, over ? "#8f2c20" : "#403060"), Bar(pct, over ? "#e0503a" : pct > 80 ? "#e8b13a" : "#8fae74", 13, 2.5, "#f1edfa").At(0, 7, 0, 6), T($"spent {M(spent)} of {M(set)}", F.Heavy, 12.5, "#5b4a80")), lift: false, pad: new(12, 10, 12, 11)), "budget");
    }

    static readonly string[] Pins = ["#e8b13a", "#f4aec0", "#8fae74", "#b9a9e0"];
    FrameworkElement? NotesCard(bool still)
    {
        if (!S.Shows("notes")) return null; return Section("notes", "notes", Kit.Notes, "notepad", D.Lists.Count > 0 ? Many(D.Lists.Count, "note") : "none yet", still, () => D.Lists.Count == 0 ? Empty("no notes yet", "open the notepad to start one") : Stack(8, [.. D.Lists.OrderByDescending(l => l.UpdatedAt).Take(4).Select((l, i) =>
        {
            var lines = l.Text.Split('\n').Count(x => x.Trim() != ""); var says = l.Kind == "board" ? l.Stickies.Count > 0 ? Many(l.Stickies.Count, "sticky", "stickies") : "empty board" : lines > 0 ? Many(lines, "line") : "empty page";
            return Btn(Line(Row(10, Dot(16, Pins[i % 4], 2.5), Fill(Stack(0, T(l.Title, F.Show, 15), T(says, F.Hand, 14.5, Said))), Icon("chevronRight", 15, "#a37b67", 2.8)), "#fffdf7"), $"open {l.Title}", () => Go("note", l.Id), key: "note " + l.Id, radius: 18);
        })]), "notes");
    }

    // ------------------------------------------------------------ the streak
    const string FlameOut = "M30 2 C26 11 35 15 37 21 C40 16 40 12 39 8 C49 15 57 26 57 39 C57 53 46 62 32 62 C18 62 7 53 7 40 C7 29 14 21 21 15 C21 22 24 26 27 27 C24 19 24 9 30 2 Z", FlameIn = "M32 17 C37 26 49 32 49 45 C49 54 41 60 32 60 C23 60 15 54 15 46 C15 37 22 33 26 30 C26 36 28 39 31 39 C28 32 28 24 32 17 Z", FlameGloss = "M44 25 C49 29 52 34 52 40";
    static Geometry Shape(string d) => (Geometry)Microsoft.UI.Xaml.Markup.XamlBindingHelper.ConvertValue(typeof(Geometry), d);
    /// Lit when today counts, pale while it still could, grey when there is none.
    static Grid Flame(double size, bool lit, bool running, double line = 3.4)
    {
        (string a, string b, string c, string i, string j, double gloss) = lit ? ("#ffe872", "#ffb81f", "#f27d10", "#fff9d6", "#ffd23a", 0.6) : running ? ("#fbe9c2", "#f3cf93", "#dcaa70", "#fff8e6", "#f7e0b0", 0.6) : ("#ece4df", "#d3c6be", "#b5a399", "#f5f0ed", "#e0d6cf", 0.35);
        var body = new LinearGradientBrush { StartPoint = new(0, 0), EndPoint = new(0, 1), GradientStops = { new() { Color = C(a), Offset = 0 }, new() { Color = C(b), Offset = 0.5 }, new() { Color = C(c), Offset = 1 } } }; var core = new RadialGradientBrush { Center = new(0.5, 0.75), RadiusX = 0.7, RadiusY = 0.7, GradientOrigin = new(0.5, 0.75) }; core.GradientStops.Add(new() { Color = C(i), Offset = 0 }); core.GradientStops.Add(new() { Color = C(j), Offset = 1 });
        var sheet = new Canvas { RenderTransform = new ScaleTransform { ScaleX = size / 64, ScaleY = size / 64 }, Children = { new Path { Data = Shape(FlameOut), Fill = body, Stroke = B(Ink), StrokeThickness = line, StrokeLineJoin = PenLineJoin.Round }, new Path { Data = Shape(FlameIn), Fill = core }, new Path { Data = Shape(FlameGloss), Stroke = B("#ffffff", gloss), StrokeThickness = 3, StrokeStartLineCap = PenLineCap.Round, StrokeEndLineCap = PenLineCap.Round } } };
        return new Grid { Width = size, Height = size, IsHitTestVisible = false, VerticalAlignment = VerticalAlignment.Center, Children = { new Canvas { HorizontalAlignment = HorizontalAlignment.Left, VerticalAlignment = VerticalAlignment.Top, Children = { sheet } } } };
    }
    static int? streakShown;
    /// Still, except for the one moment the count goes up.
    FrameworkElement Streak()
    {
        var s = Rules.Streak(D.ActiveDays, today); var says = s.Current == 1 ? "1 day streak" : $"{s.Current} day streak"; var grew = streakShown is { } was && s.Current > was; streakShown = s.Current; var flame = Flame(50, s.ActiveToday, s.Current > 0);
        var pill = new Border { MinWidth = 22, Height = 21, CornerRadius = new(10.5), Padding = new(5, 0, 5, 0), Background = B(s.ActiveToday ? "#5a2410" : s.Current > 0 ? "#8a5a34" : "#7d6a60"), BorderBrush = B("#fff3d6"), BorderThickness = new(2), HorizontalAlignment = HorizontalAlignment.Center, VerticalAlignment = VerticalAlignment.Bottom, Margin = new(0, 0, 0, -3), Child = T($"{s.Current}", F.Show, s.Current > 99 ? 11.5 : 13, Paper, tall: 1.2).Mid() };
        var g = new Grid { Width = 50, Height = 50, Background = None, VerticalAlignment = VerticalAlignment.Center, Children = { flame, pill } }; ToolTipService.SetToolTip(g, says); AutomationProperties.SetName(g, says); if (grew) flame.Loaded += (_, _) => Motion.Swell(flame); return g;
    }
}
