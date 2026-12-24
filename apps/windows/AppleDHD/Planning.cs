using Microsoft.UI.Xaml;
using Microsoft.UI.Xaml.Automation;
using Microsoft.UI.Xaml.Controls;
using static AppleDHD.Kit;

namespace AppleDHD;

/// Finding time for what is due, and closing the day.
public sealed partial class MainWindow
{
    static readonly (string? Key, string Name)[] Times = [(null, "whenever"), ("morning", "mornings"), ("afternoon", "afternoons"), ("evening", "evenings")];

    /// A suggestion for when to do the work before a deadline. Nothing is on the calendar until it is accepted, any piece can be taken out, and when it does not all fit the form says so and offers ways to make it.
    void FindTime(string id)
    {
        if (sheets.Any(s => s.Name == "plan") || D.Tasks.All(t => t.Id != id)) return; var best = S.BestTime; var limit = S.DailyLimit; IReadOnlyList<int> rest = S.RestDays; var left = new HashSet<string>(); var at = Days.Now(); Sheet s = null!;       // the minute it opened: a plan that shifts while it is being read cannot be agreed to
        void Again(Action run) { left.Clear(); run(); s.Redraw(); } Settings By(int? most = null, IReadOnlyList<int>? off = null) => S with { BestTime = best, DailyLimit = most ?? limit, RestDays = off ?? rest };
        s = Open("plan", $"time for {D.Tasks.First(t => t.Id == id).Title}", SheetArt("calendar"), _ =>
        {
            if (D.Tasks.FirstOrDefault(t => t.Id == id) is not { } task) return new Grid(); var plan = Plan.Work(D.Tasks, task, By(), at); var slots = plan.Slots.Where(x => !left.Contains($"{x.Date} {x.Time}")).ToList(); var others = D.Tasks.Where(t => t.Id != id).ToList(); int Mine(string d) => slots.Where(x => x.Date == d).Sum(x => x.Minutes);
            var days = Enumerable.Range(0, 60).Select(i => Days.Add(today, i)).Where(d => !Days.After(d, task.Date)).Take(14).ToList(); var top = Math.Max(limit, days.Select(d => Plan.PlannedOn(others, d) + Mine(d)).DefaultIfEmpty(0).Max()); bool Helps(Settings how) => plan.Short > 0 && Plan.Work(D.Tasks, task, how, at).Short < plan.Short; var due = Say.When(task);
            Button Way(string text, Action run) => ChipBtn(text, Paper, Gold.Ink, () => Again(run)); FrameworkElement? chart = null;
            if (slots.Count > 0 && days.Count > 1)
            {
                const double tall = 62; var bars = new Grid { ColumnSpacing = 4, Height = tall }; var names = new Grid { ColumnSpacing = 4 }; for (var i = 0; i < days.Count; i++)
                {
                    var d = days[i]; double had = Plan.PlannedOn(others, d), more = Mine(d); bars.ColumnDefinitions.Add(new() { Width = new(1, GridUnitType.Star) }); names.ColumnDefinitions.Add(new() { Width = new(1, GridUnitType.Star) });
                    var bar = Stack(0, more > 0 ? new Border { Height = more / top * tall, Background = B(Red), BorderBrush = B(Ink), BorderThickness = new(2), CornerRadius = had > 0 ? new(6, 6, 0, 0) : new(6) } : null, had > 0 ? new Border { Height = had / top * tall, Background = B(Sunk), BorderBrush = B(Ink), BorderThickness = new(2, more > 0 ? 0 : 2, 2, 2), CornerRadius = more > 0 ? new(0, 0, 6, 6) : new(6) } : null, had + more == 0 ? new Border { Height = 4, CornerRadius = new(2), Background = B(Ink, 0.18) } : null);
                    bar.VerticalAlignment = VerticalAlignment.Bottom; var hold = new Grid { Background = None, Children = { bar } }; ToolTipService.SetToolTip(hold, $"{Days.Word(d, today)}: {Days.HowLong(had + more)}"); Grid.SetColumn(hold, i); bars.Children.Add(hold); var n = Aside(Days.Short[Days.Dow(d)][..(days.Count > 9 ? 2 : 3)], 13.5, rest.Contains(Days.Dow(d)) ? Faint : Said).Mid(); Grid.SetColumn(n, i); names.Children.Add(n);
                }
                var most = Dotted(); most.VerticalAlignment = VerticalAlignment.Bottom; most.Margin = new(0, 0, 0, (double)limit / top * tall); var all = new Grid { Children = { bars, most } }; AutomationProperties.SetName(all, $"planned work a day: {string.Join(", ", days.Select(d => $"{Days.Word(d, today)} {Days.HowLong(Plan.PlannedOn(others, d) + Mine(d))}"))}");
                chart = Stack(3, all, names, Hint($"why these? they are free, and no day goes past {Days.HowLong(limit)} of planned work{(rest.Count > 0 ? ". rest days are left alone" : "")}.").At(0, 4));
            }
            return Stack(14, Hint($"{Days.HowLong(Plan.WorkLeft(task))} of work, {(due == "due this day" ? "due" : due)} {Days.Word(task.Date, today)}. {(slots.Count > 0 ? "here is one way to do it. nothing is on your calendar yet." : "")}"),
                Titled("best time for you?", Cols(6, [.. Times.Select(t => (t.Key == "afternoon" ? 1.2 : 1.0, (UIElement?)Kit.Pill(t.Name, best == t.Key, () => Again(() => best = t.Key), size: 12.5, wide: true, bg: Green.Soft, ink: Green.Ink)))])),
                slots.Count == 0 ? Hint("there is no free time left before then.") : Stack(7, [.. slots.Select(x => Dashed(Row(10, Fill(Stack(0, T(Days.Word(x.Date, today), F.Heavy, 15, Word), T($"{Days.TimeRange(x.Time, Shape.ToClock(Shape.ToMin(x.Time) + x.Minutes))} · {Days.HowLong(x.Minutes)}", F.Bold, 13.5, Said)).Middle()), Quiet("close", $"leave out {Days.Word(x.Date, today)}", () => { left.Add($"{x.Date} {x.Time}"); s.Redraw(); }, 15, $"out {x.Date} {x.Time}")), 16, new(13, 5, 5, 5), Edge, 1, 2, Paper))]),
                plan.Short <= 0 ? null : new Border { CornerRadius = new(16), Background = B(Gold.Soft), BorderBrush = B(Edge), BorderThickness = new(2), Padding = new(13, 10, 13, 11), Child = Stack(9, T($"{Days.HowLong(plan.Short)} does not fit yet. some ways to make it fit:", F.Heavy, 14.5, Gold.Ink, true, tall: 1.35), Flow(7, Helps(By(limit + 60)) ? Way($"up to {Days.HowLong(limit + 60)} a day", () => limit += 60) : null, rest.Count > 0 && Helps(By(off: [])) ? Way("use rest days too", () => rest = []) : null, Way("give it two more days", () => Store.Do(d => d.MoveTaskToDay(id, task.Date, Days.Add(task.Date, 2), Saved.NewId()))))) },
                chart, Foot(null, Cancel("not now", () => s.Close()), First("use this plan", () => { s.Close(); Store.Do(d => d.PlanTask(id, slots.Select(x => new Session(Saved.NewId(), x.Date, x.Time, x.Minutes, false))), $"{Many(slots.Count, "time")} on your calendar"); }).Off(slots.Count == 0)));
        });
    }

    /// Closing the day. It begins with what did happen, because that is what a list of leftovers hides, and then gives each leftover somewhere to go, so tomorrow does not start with a pile.
    void CloseDay()
    {
        if (sheets.Any(s => s.Name == "wrap")) return; Sheet s = null!; void Then(Action run) { run(); s.Redraw(); }
        s = Open("wrap", "how did today go?", SheetArt("today"), _ =>
        {
            var l = Rules.On(D.Tasks, today); var done = l.Where(t => t.Done).ToList(); var left = l.Where(Rules.Open).ToList(); var single = left.Where(t => t.Repeat is null).ToList(); var first = Plan.Blocks(D.Tasks, Days.Add(today, 1)).FirstOrDefault(b => !b.Tail && !b.Task.Done); var spent = done.Sum(t => t.Worked ?? 0);
            Button Small(string text, string key, Action act, string? icon = null) => ChipBtn(text, Paper, icon is null ? Kit.Title : Green.Ink, () => Then(act), icon: icon, key: key);
            return Stack(15, new Border { CornerRadius = new(18), Background = B(Green.Soft), BorderBrush = B(Edge), BorderThickness = new(2), Padding = new(14, 11, 14, 12), Child = Stack(1, T(done.Count == 0 ? "some days are for getting through" : $"you did {Many(done.Count, "thing")}{(spent >= 5 ? $", with {Days.HowLong(spent)} on the timer" : "")}", F.Show, 17, Green.Ink, true), Aside(done.Count == 0 ? "tomorrow is a new page." : string.Join(" · ", done.Take(6).Select(t => t.Title)), 16, Green.Ink, true)) },
                left.Count == 0 ? null : Stack(8, [Row(10, Fill(T("still open", F.Show, 17).Head(3)), single.Count > 1 ? ChipBtn("all to tomorrow", Pale, Said, () => Then(() => Store.Do(d => single.Aggregate(d, (a, t) => Halted(a, t.Id).MoveTaskToDay(t.Id, t.Date, Days.Add(today, 1), Saved.NewId())), $"{single.Count} moved to tomorrow"))) : null).Tall(42),
                    .. left.Select(t => Box(Stack(8, Stack(0, T(t.Title, F.Heavy, 15, Word, true), T(Say.When(t, today), F.Bold, 12.5, Said)), Flow(6, Small("i did it", "did " + t.Id, () => Toggle(t), "check"), t.Repeat is not null ? Small("skip today", "skip " + t.Id, () => PutOff(t, "someday")) : Small("tomorrow", "tomorrow " + t.Id, () => PutOff(t, "tomorrow")), t.Repeat is null && t.Session is null ? Small("some day", "someday " + t.Id, () => PutOff(t, "someday")) : null)), Paper, 17, new(12, 9, 12, 11)))]),
                first is null ? null : Hint($"tomorrow starts with {first.Task.Title}, {Say.When(first.Task)}."), Foot(null, null, First(left.Count > 0 ? "that will do for today" : "good night", () => { s.Close(); Store.Set(x => x with { Wrapped = today }); })));
        });
    }
}
