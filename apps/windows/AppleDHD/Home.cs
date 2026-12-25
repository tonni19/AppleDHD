using Microsoft.UI.Xaml;
using Microsoft.UI.Xaml.Automation;
using Microsoft.UI.Xaml.Controls;
using Microsoft.UI.Xaml.Media;
using Microsoft.UI.Xaml.Shapes;
using static AppleDHD.Kit;

namespace AppleDHD;

/// Home, arranged for the room there is: what to do now and then the rest of today in a narrow window, the month over its cards with the day beside it in a wide one.
public sealed partial class MainWindow
{
    string? selected; (int Y, int M)? turned; bool weekly;
    string ShownDay => selected ?? today; (int Y, int M) View => turned ?? MonthOf(today);
    static (int Y, int M) MonthOf(string d) => (int.Parse(d[..4]), int.Parse(d[5..7]));
    Dictionary<string, bool> cycleDays = [];

    void Chose(string? date) { selected = date == today && DayBeside ? null : date; if (date is not null) turned = MonthOf(date) == MonthOf(today) ? null : MonthOf(date); }
    void Pick(string? date) { Chose(date); Draw(); }
    void OpenDay(string date) { Chose(date); if (!DayBeside) Go("day", date); else if (Here.Name != "home") { stack = [new("home")]; Fresh(); } else Draw(); }
    void ToToday() { selected = null; turned = null; if (DayBeside && Here.Name != "home") Select("home"); else Draw(); }
    void CountCycle() { cycleDays = []; if (!S.Shows("cycle")) return; var v = View; var one = $"{v.Y:0000}-{v.M:00}-01"; string from = Days.Add(one, -7), to = Days.Add(Days.MonthTo(one), 14); if (Days.Before(Days.Add(ShownDay, -7), from)) from = Days.Add(ShownDay, -7); if (Days.After(Days.Add(ShownDay, 7), to)) to = Days.Add(ShownDay, 7); cycleDays = Rules.CycleDays(D.Periods, Rules.Cycle(D.Periods, S.CycleLength, today), today, from, to); }

    // ------------------------------------------------------------ what changes a task
    void Toggle(PlanTask t) => Store.Do(d => Halted(d, t.Id).ToggleTask(t.Id, t.Date));
    /// Deleting one row of a repeating task takes only that day. The series goes from its own form, where it says so.
    void Remove(PlanTask t) { if (t.Repeat is not null) Store.Do(d => d.SkipOccurrence(t.Id, t.Date), "just this one removed"); else Store.Do(d => d.DeleteTask(t.Id), t.Session is not null ? "planned time removed" : "task deleted"); }
    void Carry(string id, string from, string to) { if (from != to) Store.Do(d => d.MoveTaskToDay(id, from, to, Saved.NewId()), $"moved to {Days.Relative(to, today)}"); }
    void Bring(params string[] ids) => Store.Do(d => d.BringTasksTo(ids, today), ids.Length == 1 ? "moved to today" : $"{ids.Length} moved to today");

    // ------------------------------------------------------------ the arrangements
    FrameworkElement Home()
    {
        CountCycle(); var art = S.ArtworkEnabled; switch (mode)
        {
            case Mode.Phone:
                var page = Stack(14, PhoneHead(), NowCard(), Evening(), MissedCard(), SlippedLine(), TodayFlow(), Pinned(), Ahead(false), Someday(false)); page.Margin = new(14, Top + 2, 18, art ? 8 : 122);
                return Scroll("home", art ? Under(page, CafeRoom(), root.ActualHeight) : page, new(0));
            case Mode.Low:
                var rest = Column("home-rest", Evening(), MissedCard(), SlippedLine(), TodayFlow(), Pinned(), Ahead(false), Someday(false), GoalsCard(false), CycleCard(false), BudgetCard(false), NotesCard(false)); return Cols(4, (1, Column("home", NowCard(), SmallCalendar())), (1, rest));
            case Mode.Tablet:
                var cards = Pair(1.15, DayCard(), Evening(), MissedCard(), SlippedCard(), Pinned(), Someday(true), Ahead(true), GoalsCard(true), CycleCard(true), BudgetCard(true), NotesCard(true));
                var all = Stack(16, Greeting(), NowCard(), Board(3), cards); all.Margin = new(6, Top + 2, 24, art ? 22 : 26); var foot = Cafe(384); foot.MaxWidth = 560; return Scroll("home", art ? Under(all, foot, 0) : all, new(0));
        }
        var wide = mode == Mode.Wide; var narrow = mode == Mode.TabletWide; var aside = wide && (S.Shows("upcoming") || S.Shows("goals") || Pinnable is not null);
        var under = Pair(1, wide ? null : Ahead(true), wide ? null : Pinned(), wide ? null : GoalsCard(true), Someday(true), CycleCard(true), BudgetCard(true), NotesCard(true));
        var middle = Column("home", narrow ? Greeting() : null, Board(null), under); double w = narrow ? 350 : wide ? 420 : 392; UIElement?[] day = [NowCard(), Evening(), MissedCard(), SlippedCard(), DayCard()];
        FrameworkElement beside; if (narrow && art) { var stack = Stack(16, day); stack.Margin = new(5, Top + 2, 11, 18); beside = Scroll("home-day", Under(stack, Cafe(232), root.ActualHeight - FloorTall), new(0)); } else beside = Column("home-day", day); beside.Width = w;
        return (aside ? Row(4, Fill(middle), beside, Column("home-aside", Ahead(true), Pinned(), GoalsCard(true)).Wide(360)) : Row(4, Fill(middle), beside)).At(0, 0, 8);
    }
    readonly Dictionary<string, int[]> placed = [];
    /// Two columns of cards, balanced for the ones that are there. The first is [part] times as wide as the second.
    Heap? Pair(double part, params UIElement?[] all) { var h = new Heap { Part = part, Put = placed, Key = $"{mode} {string.Concat(all.Select(e => e is null ? '-' : '+'))}" }; foreach (var e in all) if (e is not null) h.Children.Add(e); return h.Children.Count > 0 ? h : null; }
    /// A column that scrolls on its own, with room for the hard shadows its cards throw.
    Border Column(string key, params UIElement?[] all) => Scroll(key, Stack(16, all), new(5, Top + 2, 11, 26));
    /// Something at the very end of a page, or at the foot of the window when the page is short.
    static Grid Under(FrameworkElement page, FrameworkElement foot, double least) { page.VerticalAlignment = VerticalAlignment.Top; foot.VerticalAlignment = VerticalAlignment.Bottom; Grid.SetRow(foot, 1); return new() { MinHeight = least, RowDefinitions = { new() { Height = GridLength.Auto }, new() { Height = new(1, GridUnitType.Star) } }, Children = { page, foot } }; }
    /// The whole café with its own wall and floor, behind the bar of a narrow window and after the last card.
    FrameworkElement CafeRoom()
    {
        var wide = Math.Min(root.ActualWidth, 560); var high = wide * 760 / 1080; const double under = 96; var cafe = Cafe(high); cafe.Margin = new(0, 34, 0, under); var g = new Grid { Background = Fades(0.46), Children = { Ground(under + high * 0.0633, 3.4), cafe } }; ((TranslateTransform)cafe.RenderTransform).Y = 0; return g;
    }

    /// The day's name is the title: knowing where in the week you are is half of planning it.
    FrameworkElement PhoneHead()
    {
        var d = Days.Of(today); return Row(6, Fill(Stack(0, T(Days.Long[(int)d.DayOfWeek], F.Show, 27, Word, tall: 1.1).Head(1), Aside($"{d.Day} {Days.Months[d.Month - 1]}", 18, Kit.Title))), S.Streak ? Mark("streak", Streak()).At(0, 0, 6) : null, ArtBtn("search", "search", () => Go("search"))).At(4, 0, 0, -2);
    }
    /// What day it is and how much of it is left, for the arrangements whose side bar has no words.
    FrameworkElement Greeting()
    {
        var l = Rules.On(D.Tasks, today); var left = l.Count(Rules.Open); var d = Days.Of(today);
        return Row(14, Fill(Stack(0, T($"{Days.Long[(int)d.DayOfWeek]}, {d.Day} {Days.Months[d.Month - 1]}", F.Show, 30, Word, tall: 1.1).Head(1), Aside(l.Count == 0 ? "nothing planned today" : left > 0 ? $"{Many(left, "thing")} to go today" : "everything for today is done", 19, Kit.Title))), S.Streak ? Mark("streak", Streak()) : null).At(4, 0, 4, -2).Tall(56);
    }

    // ------------------------------------------------------------ what every card is made of
    /// A card on the wall: the drawn outline, and as much of the wall showing through as was asked for.
    static Grid Stand(UIElement child, Thickness pad, string? bg = null) => Box(child, bg ?? Card, 30, pad, 2.5, ByCard, Ink, S.CardOpacity);
    /// A row or a panel inside a card.
    static Grid Lay(UIElement child, string? bg = null, double radius = 18, Thickness? pad = null, bool lift = true) => Box(child, bg ?? Paper, radius, pad ?? new(12, 9, 12, 9), 2, lift ? Lift : null);
    /// What was unfolded here, for as long as this page is open.
    readonly HashSet<string> open = [];
    void Unfold(string key) { if (!open.Remove(key)) open.Add(key); Draw(); }

    /// A section of Home. Where there is little room it folds shut and its heading still says the one number that matters.
    FrameworkElement Part(string slot, Tone tone, string title, string? sum, bool still, bool shown, Action? fold, Func<UIElement> body, Action? go = null)
    {
        shown |= still; var names = Stack(0, T(title, F.Show, 18, tall: 1.2).Head(2), sum is null ? null : Aside(sum, 15)); names.VerticalAlignment = VerticalAlignment.Center; FrameworkElement bar = Row(10, Art(slot, 32), Fill(names), still ? null : Icon(shown ? "chevronUp" : "chevronDown", 17, Said, 2.8));
        if (!still) bar = Btn(bar, $"{title}, {(shown ? "fold" : "unfold")}", fold!, "Still", "fold " + title); bar.MinHeight = 42;
        var into = go is null || !shown ? null : Btn(new Border { Background = B(tone.Bg), BorderBrush = B(Edge), BorderThickness = new(2), CornerRadius = new(12), Child = Icon("chevronRight", 15, tone.Ink, 3) }, $"open {title}", go, tip: $"open {title}", radius: 12).Sized(38, 38);
        var head = Row(10, Fill(bar), into); return Stand(shown ? Stack(12, head, body()) : head, shown ? new(14, 12, 14, 14) : new(14, 9, 14, 9));
    }
    FrameworkElement Fold(string key, string slot, Tone tone, string title, string? sum, bool still, Func<UIElement> body, string? go = null) => Part(slot, tone, title, sum, still, !S.Collapsed[key], () => Store.Quiet(d => d.ToggleCollapsed(key)), body, go is null ? null : () => Go(go));

    // ------------------------------------------------------------ gentle offers
    FrameworkElement Suggest(string title, string says, string act, Action run) => Stand(Row(11, Fill(Stack(0, T(title, F.Show, 16, wrap: true, tall: 1.2).Head(2), Aside(says, wrap: true)).Middle()), ChipBtn(act, Pale, Said, run, 44, 14)), new(14, 9, 10, 9));
    /// Planned work that went by unused gets a new time in one press instead of a red mark.
    FrameworkElement? MissedCard() => Plan.Missed(D.Tasks, today, Days.MinuteOf(now), D.Timer).FirstOrDefault() is { } t ? Suggest($"time for {t.Title} went by", "plans move. want a new time for it?", "find one", () => FindTime(t.Id)) : null;
    /// In the evening, once, an offer to close the day.
    FrameworkElement? Evening() => Days.MinuteOf(now) >= 19 * 60 && S.Wrapped != today && Rules.On(D.Tasks, today).Count > 0 ? Suggest("close the day?", "see what you did, and give the rest a place", "have a look", CloseDay) : null;

    // ------------------------------------------------------------ slipped past
    string Ago(PlanTask t) { var n = Days.Between(Rules.LastDay(t), today); return n == 1 ? "yesterday" : $"{n} days ago"; }
    static string Slid(int n) => n == 1 ? "one thing slipped past" : $"{n} things slipped past";
    static string Wanted(int n) => $"it happens. still want {(n == 1 ? "it" : "them")}?";
    UIElement SlippedRow(PlanTask t, bool acts) => Lay(Row(7, acts ? null : Tick(false, $"mark {t.Title} as done", "tick " + t.Id, () => Toggle(t), Of(t.Cat), 28), Fill(new Tap(Stack(0, T(t.Title, F.Heavy, 14.5, Word), Aside(Ago(t), 14.5)).Middle(), $"edit {t.Title}", () => EditTask(t.Id, t.Date), $"edit {t.Id}") { MinHeight = 42 }), acts ? ChipBtn("did it", Green.Soft, Green.Ink, () => Toggle(t), 40, 13, name: $"did {t.Title}", key: "did " + t.Id) : null, acts ? ChipBtn("today", Pale, Said, () => Bring(t.Id), 40, 13, name: $"do {t.Title} today", key: "today " + t.Id) : null, Bin($"let {t.Title} go", () => Remove(t))), radius: 16, pad: new(acts ? 12 : 10, 3, 9, 3), lift: false);
    /// One-off tasks whose day went by, said gently and one press away from being today's.
    FrameworkElement? SlippedCard()
    {
        var all = Rules.Slipped(D.Tasks, today); var n = all.Count; if (n == 0) return null;
        return Stand(Stack(8, [Row(10, Fill(Stack(0, T(Slid(n), F.Show, 17, wrap: true, tall: 1.2).Head(2), Aside(Wanted(n), wrap: true)).Middle()), ChipBtn(n == 1 ? "bring it back" : "all to today", Pale, Said, () => Bring([.. all.Select(t => t.Id)]), 44, 14, "sun")), .. all.Take(2).Select(t => SlippedRow(t, false)), n > 2 ? Aside($"and {n - 2} more", 15).Mid() : null]), new(14, 10, 12, 12));
    }
    /// The same offer folded to one line: old things must never push today off a short page.
    FrameworkElement? SlippedLine()
    {
        var all = Rules.Slipped(D.Tasks, today); var n = all.Count; if (n == 0) return null; var on = open.Contains("slipped");
        var bar = Btn(Row(8, Stack(0, T(Slid(n), F.Show, 16, tall: 1.2).Head(2), Aside(Wanted(n))).Middle(), Icon(on ? "chevronUp" : "chevronDown", 15, Said, 2.8)), $"{Slid(n)}, {(on ? "fold" : "unfold")}", () => Unfold("slipped"), "Still", "fold slipped"); bar.MinHeight = 46; bar.HorizontalAlignment = HorizontalAlignment.Left;
        return Stand(Stack(8, [Row(9, Fill(bar), ChipBtn(n == 1 ? "today" : "all today", Pale, Said, () => Bring([.. all.Select(t => t.Id)]), 44, 14, key: "all today")), .. on ? all.Take(12).Select(t => SlippedRow(t, true)) : [], on && n > 12 ? Aside($"and {n - 12} more", 15).Mid() : null]), new(14, 7, 10, on ? 12 : 7));
    }

    // ------------------------------------------------------------ today, in order
    /// What is left of today as the day will go: what has a time in its place, the free time between, then what can be done whenever. Whatever the card above is about is left out, so nothing is on the page twice.
    FrameworkElement? TodayFlow()
    {
        if (!S.Shows("today")) return null; var n = OnNow; var taken = n.Kind is "clear" or "free" ? null : n.Task?.Id; var min = Days.MinuteOf(now); var on = Rules.On(D.Tasks, today);
        var ahead = Plan.Agenda(D.Tasks, today, S, min).Where(e => e.Kind == "free" || e.Task!.Id != taken).ToList(); var any = Plan.Loose(D.Tasks, today).Where(t => !t.Done && t.Id != taken && !(t.Due && t.Time is not null)).ToList();
        // Its time went by and it was not ticked: still today's, and nothing to be sorry about.
        var listed = ahead.Select(e => e.Task?.Id).ToHashSet(); var earlier = on.Where(t => t is { Done: false, Fixed: false, Time: not null, Due: false } && t.Id != taken && !listed.Contains(t.Id) && !any.Any(x => x.Id == t.Id)).ToList(); var done = on.Where(t => t.Done).ToList(); var real = ahead.Any(e => e.Kind != "free");
        if (!real && any.Count + earlier.Count + done.Count == 0) return null; UIElement Whole() => Link("whole day", "chevronRight", () => OpenDay(today), Kit.Title, after: true); FrameworkElement Head(string text, bool link) => Row(6, Fill(T(text, F.Show, 18, Word).Head(2)), link ? Whole() : null).At(4).Tall(44);
        var all = new StackPanel(); if (real) { all.Children.Add(Head("the rest of today", true)); for (var i = 0; i < ahead.Count; i++) all.Children.Add(Moment(ahead[i], min, i == ahead.Count - 1)); }
        if (any.Count + earlier.Count > 0) { all.Children.Add(Head(earlier.Count > 0 ? "still open today" : taken is not null || real ? "any time today" : "today", !real)); all.Children.Add(Stack(9, [.. earlier.Concat(any).Select(t => TaskRow(t, today))]).At(0, 0, 0, 8)); }
        if (done.Count > 0)
        {
            var shown = open.Contains("done"); var b = Btn(Row(8, Icon("check", 16, Kit.Title, 3), Fill(T($"{done.Count} done today", F.Soft, 15.5)), Icon(shown ? "chevronUp" : "chevronDown", 16, Said, 2.8)), $"{done.Count} done today, {(shown ? "fold" : "unfold")}", () => Unfold("done"), "Still", "fold done"); b.MinHeight = 44; b.Padding = new(6, 0, 6, 0); all.Children.Add(b);
            if (shown) all.Children.Add(Stack(9, [.. done.Select(t => TaskRow(t, today))]).At(0, 4, 0, 6));
        }
        return Mark("today", Stand(all, new(11, 5, 13, 7)));
    }
    /// One moment of the day: the hour on the left, a line running down to the next one.
    FrameworkElement Moment(Entry e, int min, bool last)
    {
        var free = e.Kind == "free"; var current = e.Kind == "block" && e.At <= min; FrameworkElement what;
        if (free) { var b = Btn(Dashed(Row(7, Fill(Aside($"free for {Days.HowLong(e.End - e.At)}", 16.5, Kit.Title)), Icon("plus", 14, Said, 3)), 15, new(12, 0, 12, 0), deep: 0.4, line: 2.5), $"free for {Days.HowLong(e.End - e.At)}, add something", () => EditTask(null, today, Shape.ToClock(Math.Ceiling(e.At / 15.0) * 15)), "Still", e.Key, radius: 15); b.Height = 42; what = b; }
        else
        {
            var t = e.Task!; var step = Rules.NextStep(t); var says = (e.Kind == "due" ? $"due {HourOf(e.At)}" : e.Block!.Guessed ? Say.When(t) : $"{Say.When(t)} · {Days.HowLong(e.End - e.At)}") + (t.Session is null ? "" : " · planned time");
            var words = new Tap(Stack(0, T(t.Title, F.Heavy, 15.5, Word, true), T(says, F.Bold, 12.5, Said, true, tall: 1.35), step is null ? null : Aside($"next: {step.Text}", 15, wrap: true)).Middle(), $"edit {t.Title}", () => EditTask(t.Id, t.Date), "edit " + e.Key, hand: true) { MinHeight = 46 };
            what = Box(Row(8, Fill(words), t.Fixed ? null : Tick(false, $"mark {t.Title} as done", "tick " + e.Key, () => Toggle(t), Of(t.Cat), 28)), t.Fixed ? Sunk : Paper, 17, new(12, 5, 10, 6), t.Fixed ? 0 : 2, t.Fixed ? null : Lift);
        }
        var line = new Grid(); if (!last) line.Children.Add(new Rectangle { Width = 2.5, Fill = B(Ink, 0.35), HorizontalAlignment = HorizontalAlignment.Center, Margin = new(0, 24, 0, -22) }); var dot = free ? Dot(8, Faint) : Dot(12, current ? Red : Paper, 2, current ? Red : Edge); dot.VerticalAlignment = VerticalAlignment.Top; dot.Margin = new(0, free ? 17 : 18, 0, 0); line.Children.Add(dot);
        var hour = T(current ? "now" : HourOf(e.At), F.Heavy, 12.5, current ? RedInk : free ? Said : Kit.Title); hour.VerticalAlignment = VerticalAlignment.Top; hour.HorizontalAlignment = HorizontalAlignment.Right; hour.Margin = new(0, free ? 13 : 15, 0, 0); what.Margin = new(0, 0, 0, 9);
        var g = new Grid { ColumnSpacing = 5, ColumnDefinitions = { new() { Width = new(60) }, new() { Width = new(16) }, new() { Width = new(1, GridUnitType.Star) } }, Children = { hour, line, what } }; Grid.SetColumn(line, 1); Grid.SetColumn(what, 2); return g;
    }

    // ------------------------------------------------------------ some day
    /// Things without a date. They ask for nothing; each can be brought to today in one press.
    FrameworkElement? Someday(bool still)
    {
        var all = Rules.SomeDay(D.Tasks); if (all.Count == 0) return null; var most = still ? 6 : 30;
        return Part("moon", Plain, "some day", $"{(all.Count == 1 ? "one thing" : $"{all.Count} things")}, no hurry", still, open.Contains("someday"), () => Unfold("someday"), () => Stack(8, [.. all.Take(most).Select(t => Lay(Row(7, Fill(new Tap(T(t.Title, F.Heavy, 14.5, Word, true).Middle(), $"edit {t.Title}", () => EditTask(t.Id, t.Date), "edit " + t.Id, hand: true) { MinHeight = 42 }), ChipBtn("today", Pale, Said, () => Bring(t.Id), 40, name: $"do {t.Title} today", key: "today " + t.Id)), radius: 16, pad: new(12, 3, 7, 3), lift: false)), all.Count > most ? Aside($"and {all.Count - most} more", 15).Mid() : null]));
    }

    // ------------------------------------------------------------ the note that was pinned
    Note? Pinnable => S.PinnedNote is { } id && S.Shows("notes") ? D.Lists.FirstOrDefault(l => l.Id == id) : null;
    FrameworkElement? Pinned()
    {
        if (Pinnable is not { } n) return null; var (total, done) = Lines.Progress(n.Text, n.Checked); var items = Lines.Of(n.Text, n.Checked).Where(l => l.Item).Take(5).ToList();
        var badge = new Border { Width = 32, Height = 32, CornerRadius = new(11), Background = B(Kit.Notes.Bg), BorderBrush = B(Edge), BorderThickness = new(2), VerticalAlignment = VerticalAlignment.Center, Child = Icon("pin", 15, Kit.Notes.Ink, 2.7) };
        var head = Btn(Row(10, badge, Fill(Stack(0, T(n.Title, F.Show, 17, tall: 1.2).Head(2), total > 0 ? Aside($"{done} of {total} ticked", 15) : null).Middle()), Icon("chevronRight", 16, Said, 2.8)), $"open {n.Title}", () => Go("note", n.Id), "Still"); head.MinHeight = 42; UIElement body;
        if (n.Kind == "board") body = n.Stickies.Count == 0 ? Aside("empty board") : Flow(6, [.. n.Stickies.OrderBy(s => s.Order).Take(4).Select(s => new Border { MaxWidth = 280, Padding = new(10, 5, 10, 6), CornerRadius = new(12), Background = B(Tint[s.Color % 6]), BorderBrush = B(Edge), BorderThickness = new(2), Child = T(s.Text, F.Bold, 12.5, TintInk[s.Color % 6]) })]);
        else if (items.Count > 0) body = Stack(7, [.. items.Select(l => Btn(Box(Row(9, Square(l.Checked), Fill(T(l.Label == "" ? "—" : l.Label, F.Bold, 14, l.Checked ? Said : Word).Struck(l.Checked))), l.Checked ? Sunk : Paper, 14, new(10, 8, 10, 8), l.Checked ? 0 : 2), $"{l.Label}, {(l.Checked ? "ticked" : "not ticked")}", () => Store.Do(d => d.SetListContent(n.Id, n.Text, Lines.Toggle(n.Checked, l.Index))), "Still", $"pin {l.Index}", radius: 14))]);
        else body = Aside(n.Text.Trim() is { Length: > 0 } t ? t.Split('\n')[0] : "empty page");
        return Stand(Stack(10, head, body), new(14, 11, 14, 14));
    }

    // ------------------------------------------------------------ what is coming
    FrameworkElement? Ahead(bool still)
    {
        if (!S.Shows("upcoming")) return null; var most = still ? 6 : 4;
        // Today has a list of its own. And the next turn of something is news; the ones after it are not.
        var all = Rules.Upcoming(D.Tasks, now, S.UpcomingDays).Where(t => !S.Shows("today") || Days.After(t.Date, today)).DistinctBy(t => t.Id).ToList(); if (!still && all.Count == 0) return null; var shown = still || !S.Collapsed["upcoming"];
        UIElement Item(PlanTask t)
        {
            var soon = Days.Between(today, t.Date) <= 1;        // the strong colour is kept for what is nearly here; when everything has it nothing does
            return Btn(Lay(Row(11, Dot(13, Of(t.Cat).Color), Fill(Stack(0, T(t.Title, F.Heavy, 15, Word), Aside(Days.Relative(t.Date, today), 15))), Chip(Days.DueIn(t.Date, t.Time, now, today), soon ? Danger.Soft : Sunk, soon ? Danger.Ink : Said))), $"edit {t.Title}, {Days.Relative(t.Date, today)}", () => EditTask(t.Id, t.Date), key: $"ahead {t.Id} {t.Date}", radius: 18);
        }
        return Fold("upcoming", "upcoming", Kit.Notes, "upcoming", shown ? null : $"next: {all[0].Title}", still, () => all.Count == 0 ? Empty("nothing ahead", $"the next {S.UpcomingDays} days are clear") : Stack(9, [.. all.Take(most).Select(Item), all.Count > most ? Aside($"+{all.Count - most} more in the next {S.UpcomingDays} days", 15).Mid() : null]));
    }

    FrameworkElement? GoalsCard(bool still)
    {
        if (!S.Shows("goals")) return null; var l = D.Goals.Where(g => !g.Archived).ToList(); var worked = l.Count(g => g.Log.GetValueOrDefault(today) > 0);
        return Fold("goals", "goals", Kit.Goals, "extra goals", l.Count > 0 ? $"{worked} of {l.Count} logged today" : "none yet", still, () => l.Count == 0 ? Empty("no goals yet", "open goals to set one") : Stack(9, [.. l.Take(4).Select(g =>
        {
            var s = Rules.Stats(g, today); var some = s.TodayHours > 0; return Btn(Lay(Row(10, Art("goals", 28), Fill(Stack(5, T(g.Name, F.Heavy, 14.5, Word), Bar(s.Pct, Green.Color, 10))), Chip(some ? $"{Rules.Num(s.TodayHours)}h" : "—", some ? Green.Soft : Sunk, some ? Green.Ink : Said))), $"{g.Name}, {s.Pct} percent", () => Go("goals"), key: "goal " + g.Id, radius: 18);
        })]), "goals");
    }

    /// Where the cycle stands, in the same few words everywhere.
    static string CycleSays(CycleInfo c, string otherwise = "nothing logged") => c.Ongoing is not null ? $"day {c.DayOfCycle}, ongoing" : c.DaysUntilNext is not { } n ? otherwise : n == 0 ? "expected today" : n < 0 ? $"expected {Many(-n, "day")} ago" : $"{Many(n, "day")} to next";
    FrameworkElement? CycleCard(bool still)
    {
        if (!S.Shows("cycle")) return null; var c = Rules.Cycle(D.Periods, S.CycleLength, today); var past = c.DaysUntilNext < 0;
        return Fold("cycle", "cycle", Kit.Cycle, "menstrual cycle", CycleSays(c), still,
            () => c.LastStart is null ? Empty("nothing logged", "open cycle to log your first period") : Lay(Stack(0, Aside(c.Ongoing is not null ? "period ongoing" : past ? "was expected" : "next expected", 16, Rose.Ink), T(c.Ongoing is not null ? $"day {c.DayOfCycle}" : Days.Relative(c.NextStart!, today), F.Show, 22, Rose.Ink), Flow(6, Chip($"{c.Length} day cycle", Rose.Soft, Rose.Ink), Chip($"~{c.Duration} day period", Rose.Soft, Rose.Ink)).At(0, 7)), lift: false, pad: new(12, 10, 12, 12)), "cycle");
    }

    FrameworkElement? BudgetCard(bool still)
    {
        if (!S.Shows("budget")) return null; var r = Rules.Range(D.Budget.Scope, today, S.WeekStart); double set = Rules.PerDay(D.Budget, today) * r.Days, spent = Rules.SpentIn(D.Spends, r), left = set - spent; var pct = set > 0 ? (int)Math.Min(100, Rules.Round(spent / set * 100)) : 0; string M(double n) => Rules.Money(n, S.Currency); var over = left < 0;
        return Fold("budget", "budget", Kit.Budget, "budget", set > 0 ? $"{M(Math.Abs(left))} {(over ? "over" : "left")} this {D.Budget.Scope}" : "not set up", still,
            () => set <= 0 ? Empty("no budget set", "open budget to set one up") : Lay(Stack(0, Aside($"{(over ? "over budget" : "left")} this {D.Budget.Scope}", color: Plum.Ink), T(M(Math.Abs(left)), F.Show, 24, over ? Danger.Ink : Plum.Ink), Bar(pct, over ? Danger.Color : pct > 80 ? Gold.Color : Green.Color, 13, Plum.Soft).At(0, 7, 0, 6), T($"spent {M(spent)} of {M(set)}", F.Heavy, 12.5, Plum.Ink)), lift: false, pad: new(12, 10, 12, 11)), "budget");
    }

    static string NoteSays(Note l) { var n = l.Text.Split('\n').Count(x => x.Trim() != ""); return l.Kind == "board" ? l.Stickies.Count > 0 ? Many(l.Stickies.Count, "sticky", "stickies") : "empty board" : n > 0 ? Many(n, "line") : "empty page"; }
    FrameworkElement? NotesCard(bool still)
    {
        if (!S.Shows("notes")) return null; return Fold("notes", "notes", Kit.Notes, "notepad", D.Lists.Count > 0 ? Many(D.Lists.Count, "note") : "none yet", still, () => D.Lists.Count == 0 ? Empty("no notes yet", "open the notepad to start one") : Stack(8, [.. D.Lists.OrderByDescending(l => l.UpdatedAt).Take(4).Select((l, i) =>
            Btn(Lay(Row(10, Dot(14, Pins[i % 4]), Fill(Stack(0, T(l.Title, F.Show, 15), Aside(NoteSays(l), 14.5))), Icon("chevronRight", 15, Said, 2.8))), $"open {l.Title}", () => Go("note", l.Id), key: "note " + l.Id, radius: 18))]), "notes");
    }

    // ------------------------------------------------------------ the streak
    static int? streakShown;
    /// The flame: burning when today counts, low while it still could, a curl of smoke when there is none. Still, except for the one moment the count goes up.
    FrameworkElement Streak()
    {
        var s = Rules.Streak(D.ActiveDays, today); var says = s.Current == 1 ? "1 day streak" : $"{s.Current} day streak"; var grew = streakShown is { } was && s.Current > was; streakShown = s.Current; var flame = Art(s.ActiveToday ? "flame" : s.Current > 0 ? "flame-low" : "flame-out", 52);
        var pill = new Border { MinWidth = 22, Height = 21, CornerRadius = new(10.5), Padding = new(5, 0, 5, 0), Background = B(s.ActiveToday ? Ink : Said), BorderBrush = B(Paper), BorderThickness = new(2), HorizontalAlignment = HorizontalAlignment.Right, VerticalAlignment = VerticalAlignment.Bottom, Margin = new(0, 0, -5, -2), Child = T($"{s.Current}", F.Show, s.Current > 99 ? 11.5 : 13, OnRed, tall: 1.2).Mid() };
        var g = new Grid { Width = 52, Height = 52, Background = None, VerticalAlignment = VerticalAlignment.Center, Children = { flame, pill } }; ToolTipService.SetToolTip(g, says); AutomationProperties.SetName(g, says); if (grew) flame.Loaded += (_, _) => Motion.Swell(flame); return g;
    }

    // ------------------------------------------------------------ the rest, in a narrow window
    /// Everything without a place in the bar, each saying how it stands so it need not be opened to find out.
    FrameworkElement MorePage()
    {
        var all = new List<UIElement?>(); void Item(string slot, string title, string says, Action go) => all.Add(Btn(Lay(Row(13, Art(slot, 42), Fill(Stack(0, T(title, F.Show, 18.5, Word, tall: 1.2), Aside(says, 16)).Middle()), Icon("chevronRight", 17, Said, 2.8)), radius: 22, pad: new(14, 11, 14, 12)), $"{title}: {says}", go, key: "more " + title, radius: 22).Tall(72));
        var rest = Settings.Pickable.Where(k => S.Shows(k) && !ShownTabs.Contains(k)).ToList(); foreach (var k in rest) switch (k)
        {
            case "goals": var l = D.Goals.Where(g => !g.Archived).ToList(); Item("goals", "goals", l.Count > 0 ? $"{l.Count(g => g.Log.GetValueOrDefault(today) > 0)} of {l.Count} logged today" : "hours you want to put in", () => Go("goals")); break;
            case "notes": Item("notes", "notepad", D.Lists.Count > 0 ? Many(D.Lists.Count, "note") : "lists, boards and quick notes", () => Go("notes")); break;
            case "budget": Item("budget", "budget", Stands("budget") is { } b ? $"{b} this {D.Budget.Scope}" : "spend within what you set", () => Go("budget")); break;
            default: Item("cycle", "cycle", CycleSays(Rules.Cycle(D.Periods, S.CycleLength, today), "log a period to start"), () => Go("cycle")); break;
        }
        Item("today", "close the day", "what you did, and a place for the rest", CloseDay); Item("search", "search", "tasks, notes, goals and spending", () => Go("search")); Item("settings", "settings", "your day, reminders, look and backups", () => Go("settings"));
        return Screen("more", Card, Header("more", null, Brand, null, HeadArt("apples")), Stack(11, [.. all]));
    }
}
