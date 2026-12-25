using Microsoft.UI.Xaml;
using Microsoft.UI.Xaml.Automation;
using Microsoft.UI.Xaml.Controls;
using Windows.System;
using static AppleDHD.Kit;

namespace AppleDHD;

/// Goals, cycle and budget: each section's own page.
public sealed partial class MainWindow
{
    /// Two or three columns that share the width.
    static FrameworkElement Side2(double gap, double most, params (double Part, FrameworkElement El)[] all) { var g = Cols(gap, [.. all.Select(a => (a.Part, (UIElement?)a.El))]); foreach (var a in all) a.El.VerticalAlignment = VerticalAlignment.Top; g.MaxWidth = most; return g; }

    // ------------------------------------------------------------ goals
    FrameworkElement Goals()
    {
        var on = D.Goals.Where(g => !g.Archived).ToList(); var off = D.Goals.Where(g => g.Archived).ToList(); var cards = new Tiles { Least = 330 }; foreach (var g in on) cards.Children.Add(GoalCard(g));
        var done = new Tiles { Least = 330, Gap = 10 }; foreach (var g in off) done.Children.Add(Lay(Row(10, Fill(T(g.Name, F.Heavy, 14.5, Said).Struck()), IconBtn("refresh", $"restore {g.Name}", () => Store.Do(d => d.ArchiveGoal(g.Id, false)), bg: Green.Soft, ink: Green.Ink), Bin($"delete {g.Name}", () => Store.Do(d => d.DeleteGoal(g.Id), "goal deleted"))), Sunk, lift: false));
        return Screen("goals", Wash(Kit.Goals), Header("extra goals", "hours you want to put in", Kit.Goals, BackIf, HeadArt("goals")), Stack(14, D.Goals.Count == 0 ? Empty("no goals yet", "set something you want to chip away at: so many hours a day, over so many days.", Art("goals", 44)) : null, on.Count > 0 ? cards : null, Footer("new goal", "plus", Green.Ink, () => EditGoal(null)), off.Count > 0 ? T("finished", F.Show, 17, Said).Head(2).At(0, 8) : null, off.Count > 0 ? done : null));
    }
    FrameworkElement GoalCard(Goal g)
    {
        var s = Rules.Stats(g, today); var timing = D.Timer?.GoalId == g.Id ? D.Timer : null; var behind = !s.Complete && s.HoursDone < s.ExpectedByNow - 0.01; var tone = behind ? Gold : Green;
        // Behind is only a number that hurts. What it takes from here is one that helps.
        var says = s.Complete ? "target reached" : !behind ? "on track" : s.PaceFromHere is { } pace ? $"{Rules.Hrs(pace)} a day from here" : "keep going";
        var names = new Tap(Stack(0, T(g.Name, F.Show, 18, Word, true, tall: 1.2).Head(2), Aside($"{Rules.Hrs(g.PerDay)} a day for {Many(g.TargetD, "day")}")), $"edit {g.Name}", () => EditGoal(g.Id), hand: true); var art = Art("goals", 34).Highest();
        // What to do about it: work now, or write down what was done.
        var work = Btn(Box(Mid(Row(8, Icon("clock", 17, Green.OnSolid, 2.8), timing is null ? T("start working on it", F.Show, 16, Green.OnSolid) : Row(6, Elapsed(timing, F.Show, 16, Gold.OnSolid), T("· stop and log it", F.Soft, 16, Gold.OnSolid)))), timing is null ? Green.Color : Glow, 17, new(0), 2, Lift, Pressed(timing is null ? Green.Color : Gold.Color).Ink), timing is null ? $"start working on {g.Name}" : $"stop working on {g.Name} and log it", () => { if (timing is null) Store.Do(d => d.StartTimer(g.Id, Days.Now())); else StopTimer(); }, key: "work " + g.Id, radius: 17); work.Height = 48;
        Button Nudge(string icon, double by, string hint) => Btn(Icon(icon, 18, Green.Ink, 3), $"log {hint} on {g.Name}", () => Store.Do(d => d.AddGoalHours(g.Id, today, by)), "Quiet", tip: hint, radius: 14).Sized(48, 42);
        var exact = Btn(Centre(new Border { BorderBrush = B(Ink, 0.35), BorderThickness = new(0, 0, 0, 2), Child = T(s.TodayHours > 0 ? $"{Rules.Hrs(s.TodayHours)} today" : "nothing yet today", F.Heavy, 15, s.TodayHours > 0 ? Green.Ink : Said) }.Middle()), $"set the exact hours for {g.Name} today", () => SetHours(g), "Quiet", radius: 14); exact.Height = 42;
        var hours = new Border { CornerRadius = new(17), Padding = new(3), Background = B(s.TodayHours > 0 ? Green.Soft : Sunk), Child = Row(4, Nudge("minus", -0.5, "half an hour less").Off(s.TodayHours <= 0), Fill(exact), Nudge("plus", 0.5, "half an hour more")) };
        var week = Seven(5); for (var i = 0; i < 7; i++) { var d = Days.Add(today, i - 6); var h = g.Log.GetValueOrDefault(d); var part = g.PerDay > 0 ? Math.Min(1, h / g.PerDay) : 0; var cell = Stack(2, new Border { Height = 26, CornerRadius = new(8), Background = h > 0 ? B(Green.Color, Math.Round(0.35 + part * 0.65, 2)) : B(Sunk), Child = h > 0 ? T(Rules.Num(h), F.Heavy, 11, Green.OnSolid).Mid() : null }, Aside(d == today ? "today" : $"{Days.Of(d).Day}", 13.5, d == today ? RedInk : Said).Mid()); ToolTipService.SetToolTip(cell, $"{Days.Pretty(d)}: {Rules.Hrs(h)}"); Put(week, cell, i); }
        return Lay(Stack(0, Row(10, art, Fill(names)), Bar(s.Pct, behind ? Gold.Color : Green.Color, 16, Paper).At(0, 9), Row(8, Fill(T($"{Rules.Num(s.HoursDone)} of {Rules.Hrs(s.TargetHours)}", F.Heavy, 13.5, Green.Ink)), Aside($"finish by {Days.Pretty(s.FinishBy)}")).At(0, 6, 0, 10), Chip(says, tone.Soft, tone.Ink, icon: s.Complete ? "check" : null).At(0, 0, 0, 13), work, hours.At(0, 9, 0, 12), week,
            Row(0, Link("mark finished", "check", () => Store.Do(d => d.ArchiveGoal(g.Id, true), "goal finished"), key: "finish " + g.Id).At(-8), Fill(new Grid()), Bin($"delete {g.Name}", () => Store.Do(d => d.DeleteGoal(g.Id), "goal deleted"))).At(0, 8, 0, -6)), radius: 24, pad: new(14));
    }
    /// The running timer in the side bar: what is being timed, and a way to stop it from anywhere.
    FrameworkElement? TimerChip()
    {
        if (D.Timer is not { } timer) return null; var goal = D.Goals.FirstOrDefault(g => g.Id == timer.GoalId); var task = Timed; var name = goal?.Name ?? task?.Title; if (name is null) return null; void There() { if (goal is not null) Select("goals"); else if (DayBeside && Here.Name != "home") Select("home"); else if (Here.Name != "focus") Go("focus"); }
        if (!Labels) return Btn(Box(Mid2(Stack(1, Icon("clock", 15, Green.Ink, 2.8), Elapsed(timer, F.Show, 13, Green.Ink))), Green.Soft, 14, new(5, 5, 5, 5)), $"timing {name}, open it", There, tip: $"timing {name}", radius: 14);
        var stop = Btn(new Border { Background = B(Paper), BorderBrush = B(Edge), BorderThickness = new(2), CornerRadius = new(13), Padding = new(12, 0, 12, 0), Child = T("stop", F.Show, 14, Green.Ink) }, $"stop timing {name} and log it", StopTimer, radius: 13); stop.Height = 40; stop.VerticalAlignment = VerticalAlignment.Center;
        return Box(Row(8, Fill(new Tap(Stack(0, Elapsed(timer, F.Show, 19, Green.Ink), Aside(name, 15, Green.Ink)), $"timing {name}, open it", There)), stop), Green.Soft, 18, new(12, 6, 8, 6), 2, Lift);
    }

    // ------------------------------------------------------------ cycle
    FrameworkElement CyclePage()
    {
        var c = Rules.Cycle(D.Periods, S.CycleLength, today); var until = c.DaysUntilNext; var late = until < 0; var ink = Rose.Ink; void Length(int? n) => Store.Set(s => s with { CycleLength = n }); Border Fact(string text, double size = 11.5) => Chip(text, Paper, ink, size);
        FrameworkElement state = c.LastStart is null ? Aside("log your first period and AppleDHD will predict the next one. after two or more it averages your own cycle instead of guessing.", 17, ink, true) : Stack(0,
            Aside(c.Ongoing is not null ? "period ongoing" : late ? "was expected" : until <= 1 ? "next expected" : $"next expected in {until} days", 17, ink), T(c.Ongoing is { } o ? $"day {Math.Max(1, Days.Between(o.Start, today) + 1)}" : until < -1 ? $"{-until} days ago" : Days.Relative(c.NextStart!, today), F.Show, 30, ink, tall: 1.2),
            Flow(6, Fact($"{c.Length} day cycle"), Fact($"~{c.Duration} day period")).At(0, 8), c.Ongoing is null ? null : ChipBtn("mark it ended today", Rose.Color, Rose.OnSolid, () => Store.Do(d => d.EndPeriod(today), "period ended"), 44, 14, "check").At(0, 11));
        var coming = c.NextStart is null ? [] : new[] { 1, 2, 3 }.Select(i => Days.Add(c.NextStart, c.Length * i)).Where(d => Days.After(d, today)).ToList();
        var left = Stack(14, Lay(state, Rose.Soft, 22, new(15, 12, 15, 14)), Footer("log a period", "plus", ink, () => EditPeriod(null)), coming.Count == 0 ? null : Stack(0, Kit.Section("and after that, roughly", ink), Flow(7, [.. coming.Select(d => Chip(Days.PrettyFull(d), Rose.Soft, ink, 13))])),
            Stack(0, Kit.Section("cycle length", ink), Lay(Row(10, IconBtn("minus", "shorter cycle", () => Length(Math.Max(15, c.Length - 1)), bg: Rose.Soft, ink: ink), Fill(Stack(0, T($"{c.Length} days", F.Show, 19, ink).Mid(), Aside(S.CycleLength is not null ? "set by you" : c.Estimated ? "averaged from your history" : "default estimate", 15).Mid())), IconBtn("plus", "longer cycle", () => Length(Math.Min(60, c.Length + 1)), bg: Rose.Soft, ink: ink)), lift: false), S.CycleLength is null ? null : ChipBtn("go back to averaging my history", Sunk, Said, () => Length(null), 42, 13, "refresh").At(0, 9)),
            Aside("these dates are an average of what you logged, not medical advice or birth control.", wrap: true));
        var l = D.Periods.OrderByDescending(p => p.Start, StringComparer.Ordinal).ToList(); var right = Stack(9, [Kit.Section("history", ink).At(0, 2, 0, 0), l.Count == 0 ? Empty("nothing logged yet", art: Art("cycle", 40)) : null, .. l.Select((p, i) =>
        {
            int? gap = i + 1 < l.Count ? Days.Between(l[i + 1].Start, p.Start) : null; var says = (p.End is null ? "not ended yet" : Many(Days.Between(p.Start, p.End) + 1, "day")) + (gap is null ? "" : $" · {gap} days after the last");
            return Lay(Row(10, Art("cycle", 30, 1, 1), Fill(new Tap(Stack(0, T(Range(p.Start, p.End), F.Heavy, 14.5, Word), Aside(says, 15)), $"edit the period from {Days.PrettyFull(p.Start)}", () => EditPeriod(p), hand: true)), Bin($"delete the period from {Days.PrettyFull(p.Start)}", () => Store.Do(d => d.DeletePeriod(p.Id), "period deleted"))));
        })]);
        return Screen("cycle", Wash(Kit.Cycle), Header("menstrual cycle", c.Estimated ? $"averaging {c.Length} days" : c.LastStart is not null ? $"counting on {c.Length} days" : "log a period to start", Kit.Cycle, BackIf, HeadArt("cycle")), Side ? Side2(26, 1080, (1, left), (1.1, right)) : Stack(20, left, right));
    }

    // ------------------------------------------------------------ budget
    string budgetView = ""; string sum = ""; bool allSpends;
    FrameworkElement BudgetPage()
    {
        var ink = Plum.Ink; if (budgetView == "") budgetView = D.Budget.Scope; var scope = budgetView; string M(double n) => Rules.Money(n, S.Currency); var word = scope == "day" ? "today" : $"this {scope}";
        var per = Rules.PerDay(D.Budget, today); var r = Rules.Range(scope, today, S.WeekStart); double set = per * r.Days, spent = Rules.SpentIn(D.Spends, r), left = set - spent; var over = left < 0; var pct = set > 0 ? (int)Math.Min(100, Rules.Round(spent / set * 100)) : 0; var gone = Rules.Elapsed(r, today); var under = per * gone - spent; var tone = under >= 0 ? Green : Gold;
        FrameworkElement overview = set <= 0 ? Empty("no budget set", "say how much you plan to spend and AppleDHD tracks the rest. you can log spending without one too.", Art("budget", 44), ChipBtn("set a budget", Plum.Color, Plum.OnSolid, EditBudget, 44, 15, "plus")) : Stack(13, Cols(7, [.. new[] { ("day", "today"), ("week", "this week"), ("month", "this month") }.Select(x => (1.0, (UIElement?)Scope(x.Item2, scope == x.Item1, () => { budgetView = x.Item1; Draw(); })))]),
            Lay(Stack(0, Aside($"{(over ? "over budget" : "left")} {word}", 16.5, ink), T(M(Math.Abs(left)), F.Show, 30, over ? Danger.Ink : ink, tall: 1.18), Bar(pct, over ? Danger.Color : pct > 80 ? Gold.Color : Green.Color, 15, Plum.Soft).At(0, 9, 0, 8), Row(8, Fill(T($"spent {M(spent)}", F.Heavy, 12.5, ink)), Aside($"of {M(set)}", 15, ink)),
                new Border { Margin = new(-4, 11, -4, -4), Padding = new(10, 8, 10, 9), CornerRadius = new(14), Background = B(tone.Soft), Child = Row(8, Icon(under >= 0 ? "leaf" : "info", 16, tone.Ink, 2.6), Fill(T($"{M(Math.Abs(under))} {(under >= 0 ? "under" : "ahead of")} your pace", F.Heavy, 13.5, tone.Ink, true)), r.Days > 1 ? Aside($"day {gone} of {r.Days}", 15, tone.Ink) : null) },
                D.Budget.Saving > 0 ? Aside($"saving goal {M(D.Budget.Saving)}", 15.5, ink).At(0, 13, 0, -3) : null), radius: 22, pad: new(14, 11, 14, 14)));

        var l = D.Spends.Reverse().OrderByDescending(s => s.Date, StringComparer.Ordinal).ToList(); var recent = Stack(8, [Kit.Section("recent spending", ink).At(0, 2, 0, 1), l.Count == 0 ? Empty("nothing logged yet") : null, .. (allSpends ? l : l.Take(6)).Select(s =>
        {
            var part = per > 0 ? s.Amount / per : 0; return Lay(Row(10, Dot(13, part <= 0.7 ? Green.Color : part <= 1 ? Gold.Color : Danger.Color), Fill(Stack(0, T(M(s.Amount), F.Heavy, 14.5, Word), Aside(Days.Relative(s.Date, today) + (s.Label is null ? "" : $" · {s.Label}"), 14.5))), Bin($"delete spend of {M(s.Amount)}", () => Store.Do(d => d.DeleteSpend(s.Id), "spend deleted"))), pad: new(13, 5, 11, 6));
        }), l.Count > 6 ? ChipBtn(allSpends ? "show fewer" : $"show all {l.Count}", Plum.Soft, ink, () => { allSpends = !allSpends; Draw(); }) : null]);

        var line = Kept("budget-note", () => { TextBox box = null!; void Add() { if (box.Text.Trim() == "") return; var t = box.Text; box.Text = ""; Store.Do(d => d.AddBudgetNote(Saved.NewId(), t, today)); } box = Field("", "e.g. bought bazar", "new budget note", null, 50, Add, F.Bold, 15); return Row(8, Fill(box), IconBtn("plus", "add note", Add, 50, 20, Plum.Color, Plum.OnSolid, 18)); });
        var notes = D.BudgetNotes.OrderByDescending(n => n.Date, StringComparer.Ordinal).ToList(); var done = notes.Count(n => n.Done); var list = Stack(8, [Kit.Section("notes · to buy, bought, remember", ink).At(0, 2, 0, 1), Seat(line), .. notes.Select(n => Lay(Row(12, Tick(n.Done, $"mark {n.Text} as {(n.Done ? "not done" : "done")}", "note " + n.Id, () => Store.Do(d => d.ToggleBudgetNote(n.Id)), Plum, 28, 9), Fill(Stack(0, T(n.Text, F.Heavy, 14.5, n.Done ? Said : Word, true).Struck(n.Done), Aside(Days.Relative(n.Date, today), 14.5))), Bin($"delete note {n.Text}", () => Store.Do(d => d.DeleteBudgetNote(n.Id), "note deleted"))), n.Done ? Sunk : Paper, pad: new(13, 5, 11, 6), lift: !n.Done)),
            notes.Count == 0 ? Empty("nothing noted yet") : null, done > 0 ? ChipBtn(done == 1 ? "clear the finished one" : $"clear the {done} finished", Sunk, Said, () => Store.Do(d => d.ClearDoneBudgetNotes(), "finished notes cleared"), icon: "trash", key: "clear notes") : null]);
        var foot = Stack(10, Footer("budget & saving goal", "pencil", ink, EditBudget), spent > 0 ? Footer($"clear {(scope == "day" ? "today's" : $"this {scope}'s")} spending", "refresh", Danger.Ink, () => Store.Do(d => d.ClearSpends(r.From, r.To), "spending cleared")) : null);
        var pad = Seat(SumPad()); var body = !Side ? Stack(18, overview, pad, recent, list, foot) : mode < Mode.Desk ? Side2(26, 1320, (1, Stack(18, overview, pad)), (1, Stack(18, recent, list, foot))) : Side2(26, 1320, (1, Stack(18, overview, foot)), (1, pad), (1, Stack(18, recent, list)));
        return Screen("budget", Wash(Kit.Budget), Header("budget planner", "spend within what you set", Kit.Budget, BackIf, HeadArt("budget"), IconBtn("pencil", "budget settings", EditBudget, 42, 18, ink: ink)), body);
    }
    /// The year is said once when both ends share it.
    static string Range(string from, string? to) => to is null ? $"{Days.PrettyFull(from)} → ongoing" : $"{(from[..4] == to[..4] ? Days.Pretty(from) : Days.PrettyFull(from))} → {Days.PrettyFull(to)}";
    /// Adds up what was spent. With a keyboard, digits typed anywhere in here go to the sum.
    FrameworkElement SumPad() => Kept("pad", () =>
    {
        var ink = Plum.Ink; var typed = Aside("", 15.5, ink); var total = T("", F.Show, 26, ink, tall: 1.2); TextBox what = null!; var foot = new Border(); string M(double n) => Rules.Money(n, S.Currency);
        void Say() { var v = Rules.Total(sum); typed.Text = sum == "" ? "press the numbers, like 40+25+15" : sum.Replace("-", " − ").Replace("+", " + "); total.Text = M(v); foot.Child = Big(v > 0 ? $"log {M(v)} for today" : "log spending", v > 0 ? Plum.Color : Plum.Soft, v > 0 ? Plum.OnSolid : ink, Log, 52, 16).Off(v <= 0); }
        void Press(string k) { sum = k switch { "C" => "", "⌫" => sum.Length > 0 ? sum[..^1] : "", "−" => sum + "-", _ => sum + k }; if (sum.Length > 40) sum = sum[..40]; Say(); }
        void Log() { var v = Rules.Total(sum); if (v <= 0) return; var label = what.Text; sum = ""; what.Text = ""; Say(); Store.Do(d => d.LogSpend(Saved.NewId(), today, v, label)); }
        var keys = new Grid { ColumnSpacing = 7, RowSpacing = 8 }; for (var i = 0; i < 4; i++) { keys.ColumnDefinitions.Add(new() { Width = new(1, GridUnitType.Star) }); keys.RowDefinitions.Add(new() { Height = GridLength.Auto }); } var n = 0;
        foreach (var k in new[] { "7", "8", "9", "C", "4", "5", "6", "+", "1", "2", "3", "−", "0", ".", "00", "⌫" })
        {
            var clear = k == "C"; var op = k is "+" or "−"; var c = clear ? Danger.Ink : ink; var b = Btn(Box(k == "⌫" ? Icon("backspace", 19, c, 2.6) : T(k, F.Heavy, 18, c).Mid(), op ? Plum.Soft : clear ? Danger.Soft : Paper, 15, new(0), 2, Lift), k switch { "⌫" => "backspace", "C" => "clear", "−" => "minus", "+" => "plus", _ => k }, () => Press(k), key: "key " + k, radius: 15); b.Height = 52; Grid.SetColumn(b, n % 4); Grid.SetRow(b, n / 4); keys.Children.Add(b); n++;
        }
        what = Field("", "what was it for? (optional)", "what the spending was for", null, 48, Log, F.Bold, 15); Say(); var all = Stack(10, Kit.Section("what did you spend?", ink).At(0, 2, 0, 0), Lay(Stack(0, typed, total), radius: 20, pad: new(14, 9, 14, 11), lift: false), keys, what, foot);
        all.KeyDown += (_, e) => { if (Typing) return; if (e.Key == VirtualKey.Back) Press("⌫"); else if (e.Key == VirtualKey.Delete) Press("C"); else return; e.Handled = true; }; all.CharacterReceived += (_, e) => { if (Typing || Down(VirtualKey.Control)) return; if (char.IsAsciiDigit(e.Character) || e.Character is '.' or '+') Press($"{e.Character}"); else if (e.Character == '-') Press("−"); else return; e.Handled = true; }; AutomationProperties.SetName(all, "log spending"); return all;
    });
}
