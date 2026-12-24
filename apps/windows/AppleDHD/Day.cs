using Microsoft.UI.Xaml;
using Microsoft.UI.Xaml.Automation;
using Microsoft.UI.Xaml.Controls;
using static AppleDHD.Kit;

namespace AppleDHD;

/// One day in full: what is on it as a list or as hours, a line to add to it in your own words, what it cost and whether the cycle touched it.
public sealed partial class MainWindow
{
    bool sorting, hourly; string? focused;

    FrameworkElement TaskRow(PlanTask t, string on, bool delete = false, bool sort = false, bool up = false, bool down = false, bool small = false, bool carry = false)
    {
        var c = Of(t.Cat); var flat = t.Done || t.Fixed; var step = t.Done ? null : Rules.NextStep(t); var sign = t.Due ? "flag" : t.Time is not null ? "clock" : null;
        var about = Flow(7, Row(4, sign is null ? null : Icon(sign, 12, Said, 2.8), T(Say.When(t, on) + (t.Session is null ? "" : " · planned time"), F.Bold, 12.5, Said)), !t.Fixed && c != Green ? T(c.Name, F.Heavy, 12.5, t.Done ? Said : c.Ink) : null,
            t.Steps.Count == 0 ? null : Row(4, Icon("checklist", 12, Said, 2.8), T($"{t.Steps.Count(s => Rules.StepDone(t, s))} of {t.Steps.Count}", F.Bold, 12.5, Said)), t.Repeat is { } r ? Hinted("refresh", $"repeats {Say.Repeats(r, t.Date)}") : null, t.Note is { Length: > 0 } note ? Hinted("note", note) : null, t.Remind is not null ? Hinted("bell", "reminder set") : null);
        var words = new Tap(Stack(2, T(t.Title, F.Heavy, 15.5, t.Done ? Said : Word, lines: small ? 2 : 0).Struck(t.Done), about, step is null ? null : Aside($"next: {step.Text}", 15)).Middle(), $"edit {t.Title}", () => EditTask(t.Id, t.Date), $"edit {t.Id} {on}", hand: true);
        Button Move(int dir, bool can) => IconBtn(dir < 0 ? "chevronUp" : "chevronDown", $"move {t.Title} {(dir < 0 ? "up" : "down")}", () => Store.Do(d => d.MoveTask(t.Id, dir, on)), 42, 16, radius: 13, key: $"move {dir} {t.Id}").Off(!can);
        // What happens by itself has nothing to tick: a mark, not a ring waiting for one.
        FrameworkElement first = t.Fixed ? new Grid { Width = 34, Height = 34, Children = { Icon("calendar", 21, Said) } } : Tick(t.Done, $"mark {t.Title} as {(t.Done ? "not done" : "done")}", $"tick {t.Id} {on}", () => Toggle(t), c);
        var row = Box(Row(small ? 9 : 11, first, Fill(words), sort ? Row(5, Move(-1, up), Move(1, down)) : null, delete && !sort ? Bin($"delete {t.Title}", () => Remove(t)) : null), flat ? Sunk : Paper, 20, new(12, 10, 12, 11), flat ? 0 : 2, flat ? null : Lift);
        if (carry && !t.Fixed) Draggable(row, t, on); if (focused is null || Rules.RowId(t.Id).Task != Rules.RowId(focused).Task) return row; row.Loaded += (_, _) => row.StartBringIntoView(new() { VerticalAlignmentRatio = 0.4 }); return new Border { BorderBrush = B(Glow), BorderThickness = new(4), CornerRadius = new(24), Margin = new(-4), Child = row };
    }
    static FrameworkElement Hinted(string sign, string says) { var g = new Grid { Background = None, Children = { Icon(sign, 12, Said, 2.8) } }; ToolTipService.SetToolTip(g, says); AutomationProperties.SetName(g, says); return g; }

    FrameworkElement DayPage(string date) { CountCycle(); return Screen("day", Wash(Brand), Header(date == today ? $"today · {Days.PrettyFull(date)}" : Days.PrettyFull(date), "everything on this day", Brand, BackIf, HeadArt("today")), DayBody(date, false), 720); }
    FrameworkElement DayCard(bool headless = false) => Mark("today", Stand(DayBody(ShownDay, true, headless), new(13, 13, 13, 14)));

    /// A small heading between the rows of a day.
    static TextBlock Between(string text) => Aside(text, 17).Head(4).At(0, 5, 0, -3);

    UIElement DayBody(string date, bool beside, bool headless = false)
    {
        void To(string d) { if (beside) Pick(d); else { stack[^1] = new("day", d); Pick(d); } }
        var all = Rules.On(D.Tasks, date); var min = date == today ? Days.MinuteOf(now) : 0; bool Past(PlanTask t) => t.Done || Plan.GoneBy(t, date, today, min); var open = all.Where(t => !Past(t)).ToList(); var loose = open.Where(t => t.Time is null || t.Due).ToList(); var timed = open.Where(t => t.Time is not null && !t.Due).OrderBy(t => t.Time, StringComparer.Ordinal).ToList(); var past = all.Where(Past).ToList();
        var left = all.Count(Rules.Open); var d = Days.Of(date); var dow = Days.Long[(int)d.DayOfWeek]; var word = Days.Word(date, today); var page = new List<UIElement?>(); Button Step(int by) => IconBtn(by > 0 ? "chevronRight" : "chevronLeft", by > 0 ? "next day" : "previous day", () => To(Days.Add(date, by)), 42, 18, Pale, key: $"day step {by}");
        if (!headless) page.Add(Row(8, Step(-1), Fill(beside ? Stack(0, T(word, F.Show, 25, tall: 1.12).Mid().Head(2), Aside($"{(word == dow ? "" : dow + ", ")}{d.Day} {Days.Months[d.Month - 1]}{(date[..4] == today[..4] ? "" : $" {d.Year}")}", 16.5).Mid()) : DateField(date, "jump to a date", x => { if (x is not null) To(x); }, tall: 44)), Step(1)));
        if (!beside && date != today) page.Add(ChipBtn("back to today", RedSoft, RedInk, () => To(today)));
        page.Add(QuickAdd(date));

        var sort = sorting && loose.Count > 1 && !hourly;
        page.Add(Row(8, Fill(T(left > 0 ? $"{left} to go" : all.Count > 0 ? "all done" : "nothing yet", F.Show, 17).Head(3)), !hourly && loose.Count > 1 ? sort ? IconBtn("check", "done sorting", () => { sorting = false; Draw(); }, 42, 17, Green.Soft, Green.Ink, 14, "sort") : Quiet("sort", "put them in another order", () => { sorting = true; Draw(); }, key: "sort") : null,
            Segments(hourly, [(false, "list", "show the day as a list"), (true, "hours", "show the day as hours")], x => { hourly = x; Draw(); })).At(0, -2, 0, -3));
        if (sort) page.Add(Aside("the one on top gives this day its colour in the calendar", wrap: true).At(0, -6, 0, -4));
        FrameworkElement One(PlanTask t, int i) => TaskRow(t, date, true, sort && i >= 0, i > 0, i < loose.Count - 1, beside, beside); IEnumerable<UIElement?> Rows(IEnumerable<PlanTask> l) => l.Select(t => One(t, -1));
        if (hourly) page.Add(Lay(Hours([date]), radius: 20, pad: new(4, 8, 10, 12), lift: false));
        else if (all.Count == 0) page.Add(Empty("nothing here yet", "type it above, or press + for every option"));
        else page.Add(Stack(9, [loose.Count > 0 && timed.Count > 0 ? Between("any time") : null, .. loose.Select(One), loose.Count > 0 && timed.Count > 0 ? Between("by the clock") : null, .. Rows(timed), past.Count > 0 && open.Count > 0 ? Between(past.Any(t => !t.Done) ? "done, or gone by" : $"{past.Count} done") : null, .. Rows(past)]));

        var pace = Rules.PerDay(D.Budget, date); string M(double n) => Rules.Money(n, S.Currency); var spends = D.Spends.Where(s => s.Date == date).ToList(); var spent = spends.Sum(s => s.Amount);
        if (S.Shows("budget") && pace > 0)
        {
            page.Add(Stack(8, [Section("spending", Plum.Ink, 3).At(0, 6), Lay(Stack(0, T(spent > 0 ? $"{M(spent)} spent" : "nothing logged", F.Heavy, 17, Plum.Ink), Aside(spent <= 0 ? $"daily pace is {M(pace)}" : spent > pace ? $"{M(spent - pace)} over your daily pace" : $"{M(pace - spent)} under your daily pace", 15, Plum.Ink)), radius: 22, pad: new(14, 11, 14, 12)),
                .. spends.Select(s => Lay(Row(10, Fill(T(M(s.Amount) + (s.Label is null ? "" : $" · {s.Label}"), F.Heavy, 14.5, Word)), Bin($"delete spend of {M(s.Amount)}", () => Store.Do(x => x.DeleteSpend(s.Id), "spend deleted"))), radius: 16, pad: new(12, 3, 12, 3), lift: false))]));
        }
        var notes = D.BudgetNotes.Where(n => n.Date == date).ToList(); if (notes.Count > 0) page.Add(Stack(7, [.. notes.Select(n => Lay(Row(9, Dot(13, n.Done ? Green.Color : Plum.Color), Fill(T(n.Text, F.Heavy, 14, n.Done ? Said : Word, true).Struck(n.Done))), radius: 16, lift: false))]));
        if (S.Shows("cycle"))
        {
            var future = Days.After(date, today); var starts = D.Periods.FirstOrDefault(p => p.Start == date); var ends = D.Periods.FirstOrDefault(p => p.End == date); var canEnd = ends is not null || !future && Rules.EndingOn(D.Periods, date) is not null;
            Button Pb(bool on, bool off, string slot, string text, Action act) { var ink = on ? Rose.OnSolid : Rose.Ink; var b = Btn(Box(Mid(Row(8, slot == "cycle" ? Art("cycle", 17, deep: 0) : Icon(slot, 14, ink, 3), T(text, F.Show, 14, ink))), on ? Rose.Color : Rose.Soft, 18, new(0), 2, off ? null : Lift), text, act, radius: 18).Chosen(on).Off(off); b.Height = 50; return b; }
            var says = starts is not null || ends is not null ? "press it again if that was not right" : cycleDays.TryGetValue(date, out var k) ? k ? "a cycle day" : "expected around now. log it when it starts" : null;
            page.Add(Stack(8, Section("cycle on this day", Rose.Ink, 3).At(0, 6), Cols(9, (1, Pb(starts is not null, future, "cycle", "started here", () => { if (starts is not null) Store.Do(x => x.DeletePeriod(starts.Id), "period removed"); else Store.Do(x => x.StartPeriod(Saved.NewId(), date, today), "period logged"); })), (1, Pb(ends is not null, !canEnd, "check", "ended here", () => { if (ends is not null) Store.Do(x => x.ReopenPeriod(ends.Id), "end taken back"); else Store.Do(x => x.EndPeriod(date), "period ended"); }))), says is null ? null : Aside(says, 15, Rose.Ink, true)));
        }
        return Stack(13, [.. page]);
    }

    /// What was understood from the words, as chips, so nothing is filed somewhere surprising.
    IEnumerable<UIElement> HeardChips(Heard h)
    {
        static Border One(string text, string bg, string ink) => Chip(text, bg, ink, 12.5); var day = h.Date is null ? "" : Days.Relative(h.Date, today) + (h.EndDate is null ? "" : $" to {Days.Pretty(h.EndDate)}");
        if (h.Due) yield return One($"due {day}{(h.Time is null ? "" : $" {Days.Clock(h.Time)}")}".Replace("  ", " ").Trim(), Danger.Soft, Danger.Ink);
        else { if (day != "") yield return One(day, Pale, Said); if (h.Time is not null) yield return One(h.EndTime is null ? Days.Clock(h.Time) : Days.TimeRange(h.Time, h.EndTime), Pale, Said); }
        if (h.Effort is { } e) yield return One($"about {Days.HowLong(e)}", Paper, Said); if (h.Repeat is { } r) yield return One(Say.Repeats(r, h.Date ?? today), Green.Soft, Green.Ink); if (h.Someday) yield return One("some day", Plum.Soft, Plum.Ink); if (h.Cat is not null) yield return One(Of(h.Cat).Name, Of(h.Cat).Soft, Of(h.Cat).Ink);
    }
    string addingTo = "";
    void AddHeard(Heard h, string on)
    {
        var date = h.Date ?? on; var id = Saved.NewId(); int? remind = h.Time is not null && !h.Someday ? S.RemindBy : null;
        Store.Do(d => d.AddTask(id, new Draft { Title = h.Title, Cat = h.Cat ?? "mild", Date = date, Time = h.Time, Repeat = h.Repeat, EndDate = h.EndDate, EndTime = h.EndTime, Due = h.Due, Effort = h.Effort, Someday = h.Someday, Remind = remind }, date));
        if (h.Someday) Tell("kept for some day"); else if (h.Due && h.Effort is not null) Tell($"added, due {Days.Relative(date, today)}", "find time", () => FindTime(id)); else if (date != on) Tell($"added to {Days.Relative(date, today)}", "show me", () => OpenDay(date));
    }
    /// One line to add a task the way you would say it. With nothing typed, the button opens the whole form.
    FrameworkElement QuickAdd(string date)
    {
        addingTo = date; return Seat(Kept("quick", () =>
        {
            var heard = new Wrap { Gap = 6, Margin = new(0, 8, 0, 0), Visibility = Visibility.Collapsed }; TextBox box = null!;
            void Read() { var h = AppleDHD.Words.Read(box.Text, today); heard.Children.Clear(); heard.Visibility = h.Found ? Visibility.Visible : Visibility.Collapsed; if (!h.Found) return; heard.Children.Add(Icon("calendar", 15, Said)); foreach (var c in HeardChips(h)) heard.Children.Add(c); }
            void Add() { if (box.Text.Trim() == "") { EditTask(null, addingTo); return; } var h = AppleDHD.Words.Read(box.Text, today); if (h.Title == "") return; box.Text = ""; AddHeard(h, addingTo); }
            box = Field("", "try “gym friday 5-6pm”", "add a task in your own words", _ => Read(), 46, Add, F.Bold, 15, 16); box.KeyDown += (_, e) => { if (e.Key == Windows.System.VirtualKey.Escape && box.Text != "") { e.Handled = true; box.Text = ""; } };
            return Stack(0, Row(8, Fill(box), IconBtn("plus", "add it, or press with nothing typed for all the options", Add, 46, 19, Red, OnRed, 16)), heard);
        }));
    }
}
