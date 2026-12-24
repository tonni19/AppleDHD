using Microsoft.UI.Xaml;
using Microsoft.UI.Xaml.Automation;
using Microsoft.UI.Xaml.Controls;
using Microsoft.UI.Xaml.Media;
using Windows.System;
using static AppleDHD.Kit;

namespace AppleDHD;

/// Goals, cycle and budget: each section's own page.
public sealed partial class MainWindow
{
    /// Two or three columns that share the width, or one under the other where there is none.
    static FrameworkElement Side2(double gap, double most, params (double Part, FrameworkElement El)[] all) { var g = Cols(gap, [.. all.Select(a => (a.Part, (UIElement?)a.El))]); foreach (var a in all) a.El.VerticalAlignment = VerticalAlignment.Top; g.MaxWidth = most; return g; }

    // ------------------------------------------------------------ goals
    FrameworkElement Goals()
    {
        var on = D.Goals.Where(g => !g.Archived).ToList(); var off = D.Goals.Where(g => g.Archived).ToList(); var cards = new Tiles { Least = 330 }; foreach (var g in on) cards.Children.Add(GoalCard(g));
        var done = new Tiles { Least = 330, Gap = 10 }; foreach (var g in off) done.Children.Add(Box(Row(10, Fill(T(g.Name, F.Heavy, 14.5, DoneInk).Struck()), IconBtn("refresh", $"restore {g.Name}", () => Store.Do(d => d.ArchiveGoal(g.Id, false)), bg: "#dcecc9", ink: "#3a5a29"), Bin($"delete {g.Name}", () => Store.Do(d => d.DeleteGoal(g.Id), "goal deleted"))), "#f6efe8", 18, new(12, 7, 10, 7)));
        return Screen("goals", Wash(Kit.Goals), Header("extra goals", "hours you want to put in", Kit.Goals, BackIf, HeadArt("goals")), Stack(14, D.Goals.Count == 0 ? Empty("no goals yet", "set something you want to chip away at: so many hours a day, over so many days.", Art("goals", 44)) : null, on.Count > 0 ? cards : null, Footer("new goal", "plus", "#3a5a29", () => EditGoal(null)), off.Count > 0 ? T("finished", F.Show, 17, Faint).Head(2).At(0, 8) : null, off.Count > 0 ? done : null));
    }
    FrameworkElement GoalCard(Goal g)
    {
        var s = Rules.Stats(g, today); var timing = D.Timer?.GoalId == g.Id ? D.Timer : null; var behind = !s.Complete && s.HoursDone < s.ExpectedByNow - 0.01; var warm = behind;
        var state = Chip(s.Complete ? "target reached" : behind ? $"{Rules.Hrs(Rules.Round2(s.ExpectedByNow - s.HoursDone))} behind" : "on track", warm ? "#ffe6b3" : "#dcecc9", warm ? "#6b4710" : "#3a5a29", icon: s.Complete ? "check" : null); state.VerticalAlignment = VerticalAlignment.Top; state.Margin = new(0, 3, 0, 0);
        var names = new Tap(Stack(0, T(g.Name, F.Show, 18, Word, true, tall: 1.2).Head(2), T($"{Rules.Hrs(g.PerDay)} a day for {Many(g.TargetD, "day")}", F.Hand, 15.5, Faint)), $"edit {g.Name}", () => EditGoal(g.Id), hand: true); var art = Art("goals", 34); art.VerticalAlignment = VerticalAlignment.Top;
        // What to do about it: work now, or write down what was done.
        var ink = timing is null ? "#1f3514" : "#4a2c05"; var work = Btn(Box(Mid(Row(8, Icon("clock", 17, ink, 2.9), timing is null ? T("start working on it", F.Show, 16, ink) : Row(6, Elapsed(timing, F.Show, 16, ink), T("· stop and log it", F.Soft, 16, ink)))), timing is null ? "#8fae74" : "#ffd166", 17, new(0), 3, new(2, 3, 0.4)), timing is null ? $"start working on {g.Name}" : $"stop working on {g.Name} and log it", () => { if (timing is null) Store.Do(d => d.StartTimer(g.Id, Days.Now())); else StopTimer(); }, key: "work " + g.Id, radius: 17); work.Height = 48;
        Button Step(string icon, double by, string says) { var b = Btn(Icon(icon, 18, "#3a5a29", 3.1), $"log {says} on {g.Name}", () => Store.Do(d => d.AddGoalHours(g.Id, today, by)), "Quiet", tip: says, radius: 14).Sized(48, 42); return b; }
        var exact = Btn(Centre(new Border { BorderBrush = B(Ink, 0.4), BorderThickness = new(0, 0, 0, 2), Child = T(s.TodayHours > 0 ? $"{Rules.Hrs(s.TodayHours)} today" : "nothing yet today", F.Heavy, 15, s.TodayHours > 0 ? "#3a5a29" : DoneInk) }.Middle()), $"set the exact hours for {g.Name} today", () => SetHours(g), "Quiet", radius: 14); exact.Height = 42;
        var hours = new Border { CornerRadius = new(17), Padding = new(3), Background = B(s.TodayHours > 0 ? "#eef6e4" : "#f8efe8"), Child = Row(4, Step("minus", -0.5, "half an hour less").Off(s.TodayHours <= 0), Fill(exact), Step("plus", 0.5, "half an hour more")) };
        var week = Seven(5); for (var i = 0; i < 7; i++) { var d = Days.Add(today, i - 6); var h = g.Log.GetValueOrDefault(d); var part = g.PerDay > 0 ? Math.Min(1, h / g.PerDay) : 0; var cell = Stack(2, new Border { Height = 26, CornerRadius = new(8), Background = h > 0 ? B("#8fae74", Math.Round(0.35 + part * 0.65, 2)) : B("#f4e9e1"), Child = h > 0 ? T(Rules.Num(h), F.Heavy, 11, "#1f3514").Mid() : null }, T(d == today ? "today" : $"{Days.Of(d).Day}", F.Hand, 13.5, d == today ? "#8f2c20" : Said).Mid()); ToolTipService.SetToolTip(cell, $"{Days.Pretty(d)}: {Rules.Hrs(h)}"); Put(week, cell, i); }
        return Box(Stack(0, Row(10, art, Fill(names), state), Bar(s.Pct, s.Complete ? "#6ea45f" : behind ? "#e8b13a" : "#8fae74", 16).At(0, 9), Row(8, Fill(T($"{Rules.Num(s.HoursDone)} of {Rules.Hrs(s.TargetHours)}", F.Heavy, 13.5, "#3a5a29")), T($"finish by {Days.Pretty(s.FinishBy)}", F.Hand, 15.5, Said)).At(0, 6, 0, 11), work, hours.At(0, 10, 0, 12), week,
            Row(0, Link("mark finished", "check", () => Store.Do(d => d.ArchiveGoal(g.Id, true), "goal finished"), key: "finish " + g.Id).At(-8), Fill(new Grid()), Bin($"delete {g.Name}", () => Store.Do(d => d.DeleteGoal(g.Id), "goal deleted"))).At(0, 6, 0, -6)), Paper, 24, new(14), 3, new(3, 4, 0.3));
    }
    void StopTimer() => Store.Do(d => d.StopTimer(Days.Now()), "time logged");
    /// Worked out from the clock each second, so a sleeping computer cannot fall behind.
    TextBlock Elapsed(GoalTimer timer, F face, double size, string ink)
    {
        var t = T("", face, size, ink, tall: 1.15); void Say() { var s = Math.Max(0, (long)((Days.Now() - timer.StartedAt) / 1000)); t.Text = $"{(s >= 3600 ? $"{s / 3600}:" : "")}{s / 60 % 60:00}:{s % 60:00}"; }
        Say(); var tick = DispatcherQueue.CreateTimer(); tick.Interval = TimeSpan.FromSeconds(1); tick.Tick += (_, _) => Say(); t.Loaded += (_, _) => tick.Start(); t.Unloaded += (_, _) => tick.Stop(); return t;
    }
    /// The running timer in the side bar: what is being timed, and a way to stop it from anywhere.
    FrameworkElement TimerChip(GoalTimer timer, Goal g)
    {
        if (!Labels) return Btn(Box(Mid2(Stack(1, Icon("clock", 15, "#2f4a22", 2.9), Elapsed(timer, F.Show, 13, "#2f4a22"))), "#dcecc9", 14, new(6, 5, 6, 5)), $"timing {g.Name}, open goals", () => Select("goals"), tip: $"timing {g.Name}", radius: 14);
        var stop = Btn(new Border { Background = B(Paper), BorderBrush = B(Ink), BorderThickness = new(2.5), CornerRadius = new(13), Padding = new(12, 0, 12, 0), Child = T("stop", F.Show, 14, "#3a5a29") }, $"stop timing {g.Name} and log it", StopTimer, radius: 13); stop.Height = 40; stop.VerticalAlignment = VerticalAlignment.Center;
        return Box(Row(8, Fill(new Tap(Stack(0, Elapsed(timer, F.Show, 19, "#2f4a22"), T(g.Name, F.Hand, 15, "#3a5a29")), $"timing {g.Name}, open goals", () => Select("goals"))), stop), "#dcecc9", 18, new(12, 6, 8, 6), 3, new(3, 4, 0.35));
    }

    // ------------------------------------------------------------ cycle
    FrameworkElement CyclePage()
    {
        var c = Rules.Cycle(D.Periods, S.CycleLength, today); var until = c.DaysUntilNext; var late = until < 0 ? -until.Value : 0; const string ink = "#98305a", soft = "#a34269"; void Length(int? n) => Store.Set(s => s with { CycleLength = n });
        FrameworkElement now = c.LastStart is null ? T("log your first period and appledhd will predict the next one. after two or more it averages your own cycle instead of guessing.", F.Hand, 17, soft, true, tall: 1.35) : Stack(0,
            T(c.Ongoing is not null ? "period ongoing" : late > 0 ? $"was expected {Days.Relative(c.NextStart!, today)}" : $"next expected{(until <= 1 ? "" : $" in {until} days")}", F.Hand, 17, soft), T(c.Ongoing is { } o ? $"day {Math.Max(1, Days.Between(o.Start, today) + 1)}" : late > 0 ? $"{Many(late, "day")} late" : Days.Relative(c.NextStart!, today), F.Show, 30, ink, tall: 1.2),
            Flow(6, Chip($"{c.Length} day cycle", "#fff0f5", soft), Chip($"~{c.Duration} day period", "#fff0f5", soft)).At(0, 8), c.Ongoing is null ? null : ChipBtn("mark it ended today", "#ef7a9b", "#4d112c", () => Store.Do(d => d.EndPeriod(today), "period ended"), 44, 14, "check").At(0, 11));
        var coming = c.NextStart is null ? [] : new[] { 1, 2, 3 }.Select(i => Days.Add(c.NextStart, c.Length * i)).Where(d => Days.After(d, today)).ToList();
        var left = Stack(14, Box(now, "#fff6f9", 22, new(14, 11, 14, 14), 3, ByRow), Footer("log a period", "plus", ink, () => EditPeriod(null)), coming.Count == 0 ? null : Stack(0, Kit.Section("and after that, roughly", ink), Flow(7, [.. coming.Select(d => Chip(Days.PrettyFull(d), "#fff0f5", ink, 13))])),
            Stack(0, Kit.Section("cycle length", ink), Box(Row(10, IconBtn("minus", "shorter cycle", () => Length(Math.Max(15, c.Length - 1)), bg: "#fff0f5", ink: ink), Fill(Stack(0, T($"{c.Length} days", F.Show, 19, ink).Mid(), T(S.CycleLength is not null ? "set by you" : c.Estimated ? "averaged from your history" : "default estimate", F.Hand, 15, Said, true).Mid())), IconBtn("plus", "longer cycle", () => Length(Math.Min(60, c.Length + 1)), bg: "#ffd6e3", ink: ink)), Paper, 18, new(12, 9, 12, 10)), S.CycleLength is null ? null : ChipBtn("go back to averaging my history", "#f1e2d8", "#7d4d41", () => Length(null), 42, 13, "refresh").At(0, 9)),
            T("these dates are an average of what you logged, not medical advice or birth control.", F.Hand, 15.5, Said, true, tall: 1.35));
        var l = D.Periods.OrderByDescending(p => p.Start, StringComparer.Ordinal).ToList(); var right = Stack(9, [Kit.Section("history", ink).At(0, 2, 0, 0), l.Count == 0 ? Empty("nothing logged yet", art: Art("cycle", 40)) : null, .. l.Select((p, i) =>
        {
            int? gap = i + 1 < l.Count ? Days.Between(l[i + 1].Start, p.Start) : null; var says = (p.End is null ? "not ended yet" : Many(Days.Between(p.Start, p.End) + 1, "day")) + (gap is null ? "" : $" · {gap} days after the last");
            return Box(Row(10, Art("cycle", 30, 1, 1), Fill(new Tap(Stack(0, T(Range(p.Start, p.End), F.Heavy, 14.5, Word), T(says, F.Hand, 15, Said)), $"edit the period from {Days.PrettyFull(p.Start)}", () => EditPeriod(p), hand: true)), Bin($"delete the period from {Days.PrettyFull(p.Start)}", () => Store.Do(d => d.DeletePeriod(p.Id), "period deleted"))), Paper, 18, new(12, 7, 10, 8), 3, ByPanel);
        })]);
        return Screen("cycle", Wash(Kit.Cycle), Header("menstrual cycle", c.Estimated ? $"averaging {c.Length} days" : c.LastStart is not null ? $"counting on {c.Length} days" : "log a period to start", Kit.Cycle, BackIf, HeadArt("cycle")), Side ? Side2(26, 1080, (1, left), (1.1, right)) : Stack(20, left, right));
    }

    // ------------------------------------------------------------ budget
    string budgetView = ""; string sum = ""; bool allSpends;
    FrameworkElement BudgetPage()
    {
        const string ink = "#403060", soft = "#64548a"; if (budgetView == "") budgetView = D.Budget.Scope; var scope = budgetView; string M(double n) => Rules.Money(n, S.Currency); var word = scope == "day" ? "today" : $"this {scope}";
        var per = Rules.PerDay(D.Budget, today); var r = Rules.Range(scope, today, S.WeekStart); double set = per * r.Days, spent = Rules.SpentIn(D.Spends, r), left = set - spent; var over = left < 0; var pct = set > 0 ? (int)Math.Min(100, Rules.Round(spent / set * 100)) : 0; var gone = Rules.Elapsed(r, today); var under = per * gone - spent; var good = under >= 0;
        FrameworkElement overview = set <= 0 ? Empty("no budget set", "say how much you plan to spend and appledhd tracks the rest. you can log spending without one too.", Art("budget", 44), ChipBtn("set a budget", "#b9a9e0", "#2f2350", EditBudget, 44, 15, "plus")) : Stack(13, Cols(7, [.. new[] { ("day", "today"), ("week", "this week"), ("month", "this month") }.Select(x => (1.0, (UIElement?)Scope(x.Item2, scope == x.Item1, () => { budgetView = x.Item1; Draw(); })))]),
            Box(Stack(0, T($"{(over ? "over budget" : "left")} {word}", F.Hand, 16.5, "#6b5a8f"), T(M(Math.Abs(left)), F.Show, 30, over ? "#8f2c20" : ink, tall: 1.18), Bar(pct, over ? "#e0503a" : pct > 80 ? "#e8b13a" : "#8fae74", 15, bg: "#f1edfa").At(0, 9, 0, 8), Row(8, Fill(T($"spent {M(spent)}", F.Heavy, 12.5, "#5b4a80")), T($"of {M(set)}", F.Hand, 15, soft)),
                new Border { Margin = new(-4, 11, -4, -4), Padding = new(10, 8, 10, 9), CornerRadius = new(14), Background = B(good ? "#dcecc9" : "#ffe6b3"), Child = Row(8, Icon(good ? "leaf" : "info", 16, good ? "#2f4a22" : "#6b4710", 2.7), Fill(T($"{M(Math.Abs(under))} {(good ? "under" : "ahead of")} your pace", F.Heavy, 13.5, good ? "#2f4a22" : "#6b4710", true)), r.Days > 1 ? T($"day {gone} of {r.Days}", F.Hand, 15, good ? "#2f4a22" : "#6b4710") : null) },
                D.Budget.Saving > 0 ? T($"saving goal {M(D.Budget.Saving)}", F.Hand, 15.5, soft).At(0, 13, 0, -3) : null), Paper, 22, new(14, 10, 14, 14), 3, ByRow));

        var l = D.Spends.Reverse().OrderByDescending(s => s.Date, StringComparer.Ordinal).ToList(); var recent = Stack(8, [Kit.Section("recent spending", ink).At(0, 2, 0, 1), l.Count == 0 ? Empty("nothing logged yet") : null, .. (allSpends ? l : l.Take(6)).Select(s =>
        {
            var part = per > 0 ? s.Amount / per : 0; return Box(Row(10, Dot(15, part <= 0.7 ? "#6ea45f" : part <= 1 ? "#e8b13a" : "#e0503a", 2.5), Fill(Stack(0, T(M(s.Amount), F.Heavy, 14.5, "#4a3a26"), T(Days.Relative(s.Date, today) + (s.Label is null ? "" : $" · {s.Label}"), F.Hand, 14.5, Said))), Bin($"delete spend of {M(s.Amount)}", () => Store.Do(d => d.DeleteSpend(s.Id), "spend deleted"))), Paper, 18, new(12, 6, 10, 7), 3, ByPanel);
        }), l.Count > 6 ? ChipBtn(allSpends ? "show fewer" : $"show all {l.Count}", "#e2dcf2", "#463668", () => { allSpends = !allSpends; Draw(); }) : null]);

        var line = Kept("budget-note", () => { TextBox box = null!; void Add() { if (box.Text.Trim() == "") return; var t = box.Text; box.Text = ""; Store.Do(d => d.AddBudgetNote(Saved.NewId(), t, today)); } box = Field("", "e.g. bought bazar", "new budget note", null, 50, Add, F.Bold, 15); return Row(8, Fill(box), IconBtn("plus", "add note", Add, 50, 20, "#b9a9e0", "#2f2350", 18)); });
        var notes = D.BudgetNotes.OrderByDescending(n => n.Date, StringComparer.Ordinal).ToList(); var done = notes.Count(n => n.Done); var list = Stack(8, [Kit.Section("notes · to buy, bought, remember", ink).At(0, 2, 0, 1), Seat(line), .. notes.Select(n => Box(Row(10, Tick(n.Done, $"mark {n.Text} as {(n.Done ? "not done" : "done")}", "note " + n.Id, () => Store.Do(d => d.ToggleBudgetNote(n.Id)), "#8f7cc4", 30, 10), Fill(Stack(0, T(n.Text, F.Heavy, 14.5, "#4a3a26", true).Struck(n.Done), T(Days.Relative(n.Date, today), F.Hand, 14.5, Said))), Bin($"delete note {n.Text}", () => Store.Do(d => d.DeleteBudgetNote(n.Id), "note deleted"))), n.Done ? "#f1edfa" : Paper, 18, new(12, 6, 10, 7), 3, ByPanel)),
            notes.Count == 0 ? Empty("nothing noted yet") : null, done > 0 ? ChipBtn(done == 1 ? "clear the finished one" : $"clear the {done} finished", "#f1e2d8", "#7d4d41", () => Store.Do(d => d.ClearDoneBudgetNotes(), "finished notes cleared"), icon: "trash", key: "clear notes") : null]);
        var foot = Stack(10, Footer("budget & saving goal", "pencil", "#5c4a80", EditBudget), spent > 0 ? Footer($"clear {(scope == "day" ? "today's" : $"this {scope}'s")} spending", "refresh", "#8f2c20", () => Store.Do(d => d.ClearSpends(r.From, r.To), "spending cleared")) : null);
        var pad = Seat(Pad()); var body = !Side ? Stack(18, overview, pad, recent, list, foot) : mode < Mode.Desk ? Side2(26, 1320, (1, Stack(18, overview, pad)), (1, Stack(18, recent, list, foot))) : Side2(26, 1320, (1, Stack(18, overview, foot)), (1, pad), (1, Stack(18, recent, list)));
        return Screen("budget", Wash(Kit.Budget), Header("budget planner", "spend within what you set", Kit.Budget, BackIf, HeadArt("budget"), IconBtn("gear", "budget settings", EditBudget, 42, 18, ink: "#463668")), body);
    }
    /// The year is said once when both ends share it.
    static string Range(string from, string? to) => to is null ? $"{Days.PrettyFull(from)} → ongoing" : $"{(from[..4] == to[..4] ? Days.Pretty(from) : Days.PrettyFull(from))} → {Days.PrettyFull(to)}";
    /// Adds up what was spent. With a keyboard, digits typed anywhere in here go to the sum.
    FrameworkElement Pad() => Kept("pad", () =>
    {
        const string ink = "#403060"; var typed = T("", F.Hand, 15.5, "#64548a"); var total = T("", F.Show, 26, ink, tall: 1.2); Button log = null!; TextBox what = null!; var foot = new Border(); string M(double n) => Rules.Money(n, S.Currency);
        void Say() { var v = Rules.Total(sum); typed.Text = sum == "" ? "tap the numbers, like 40+25+15" : sum.Replace("-", " − ").Replace("+", " + "); total.Says(M(v)); log = Big(v > 0 ? $"log {M(v)} for today" : "log spending", v > 0 ? "#b9a9e0" : "#ece7f6", v > 0 ? "#2f2350" : "#64548a", Log, 52, 16).Off(v <= 0); foot.Child = log; }
        void Press(string k) { sum = k switch { "C" => "", "⌫" => sum.Length > 0 ? sum[..^1] : "", "−" => sum + "-", _ => sum + k }; if (sum.Length > 40) sum = sum[..40]; Say(); }
        void Log() { var v = Rules.Total(sum); if (v <= 0) return; var label = what.Text; sum = ""; what.Text = ""; Say(); Store.Do(d => d.LogSpend(Saved.NewId(), today, v, label)); }
        var keys = new Grid { ColumnSpacing = 7, RowSpacing = 8 }; for (var i = 0; i < 4; i++) { keys.ColumnDefinitions.Add(new() { Width = new(1, GridUnitType.Star) }); keys.RowDefinitions.Add(new() { Height = GridLength.Auto }); } var n = 0;
        foreach (var k in new[] { "7", "8", "9", "C", "4", "5", "6", "+", "1", "2", "3", "−", "0", ".", "00", "⌫" })
        {
            var clear = k == "C"; var op = k is "+" or "−"; var c = clear ? "#8f2c20" : ink; var b = Btn(Box(k == "⌫" ? Icon("backspace", 19, c, 2.7) : T(k, F.Heavy, 18, c).Mid(), op ? "#e2dcf2" : clear ? "#ffd2cb" : Paper, 15, new(0), 3, ByPanel), k switch { "⌫" => "backspace", "C" => "clear", "−" => "minus", "+" => "plus", _ => k }, () => Press(k), key: "key " + k, radius: 15); b.Height = 52; Grid.SetColumn(b, n % 4); Grid.SetRow(b, n / 4); keys.Children.Add(b); n++;
        }
        what = Field("", "what was it for? (optional)", "what the spending was for", null, 48, Log, F.Bold, 15); Say(); var all = Stack(10, Kit.Section("what did you spend?", ink).At(0, 2, 0, 0), Box(Stack(0, typed, total), Paper, 20, new(14, 9, 14, 11)), keys, what, foot);
        all.KeyDown += (_, e) => { if (Typing) return; if (e.Key == VirtualKey.Back) Press("⌫"); else if (e.Key == VirtualKey.Delete) Press("C"); else return; e.Handled = true; }; all.CharacterReceived += (_, e) => { if (Typing || Down(VirtualKey.Control)) return; if (char.IsAsciiDigit(e.Character) || e.Character is '.' or '+') Press($"{e.Character}"); else if (e.Character == '-') Press("−"); else return; e.Handled = true; }; AutomationProperties.SetName(all, "log spending"); return all;
    });
}
