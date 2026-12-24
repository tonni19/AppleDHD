using Microsoft.UI.Xaml;
using Microsoft.UI.Xaml.Controls;
using static AppleDHD.Kit;

namespace AppleDHD;

/// One day in full: what is on it, a line to add to it in your own words, what it cost and whether the cycle touched it.
public sealed partial class MainWindow
{
    bool sorting; string? focused;

    FrameworkElement TaskRow(PlanTask t, bool delete = false, bool sort = false, bool up = false, bool down = false, bool small = false, bool carry = false)
    {
        var c = Of(t.Cat); var ink = t.Done ? DoneInk : c.Ink; var about = Flow(7, Row(4, t.Remind is not null ? Hinted(Icon("bell", 12, Faint, 2.8), "reminder set") : t.Time is not null ? Icon("clock", 12, Faint, 2.8) : null, T(t.Time is null ? "all day" : Days.Clock(t.Time), F.Bold, 12.5, Faint)), T(c.Name, F.Heavy, 12.5, ink),
            t.Repeat is { } r ? Hinted(Icon("refresh", 12, Faint, 2.8), $"repeats every {r.Every}") : null, t.Note is { Length: > 0 } note ? Hinted(Icon("note", 12, Faint, 2.8), note) : null);
        var words = new Tap(Stack(2, T(t.Title, F.Heavy, 15.5, t.Done ? DoneInk : Word, lines: small ? 2 : 0).Struck(t.Done), about), $"edit {t.Title}", () => EditTask(t.Id, t.Date), $"edit {t.Id} {t.Date}", hand: true);
        Button Move(int dir, bool on) => Btn(new Border { Background = B(Paper), BorderBrush = B(Ink), BorderThickness = new(2.5), CornerRadius = new(13), Child = Icon(dir < 0 ? "chevronUp" : "chevronDown", 16, "#7d4d41", 3) }, $"move {t.Title} {(dir < 0 ? "up" : "down")}", () => Store.Do(d => d.MoveTask(t.Id, dir, t.Date)), key: $"move {dir} {t.Id}", radius: 13).Sized(42, 42).Off(!on);
        var row = Box(Row(small ? 9 : 11, Tick(t.Done, $"mark {t.Title} as {(t.Done ? "not done" : "done")}", $"tick {t.Id} {t.Date}", () => Toggle(t), c.Color), Fill(words), sort ? Row(5, Move(-1, up), Move(1, down)) : null, delete && !sort ? Bin($"delete {t.Title}", () => Remove(t)) : null), Seen(t.Done ? DoneBg : c.Soft), 20, new(12, 9, 12, 10), 3, t.Done ? null : ByRow);
        if (carry) Draggable(row, t, t.Date); if (focused != t.Id) return row; row.Loaded += (_, _) => row.StartBringIntoView(new() { VerticalAlignmentRatio = 0.4 }); return new Border { BorderBrush = B("#ffd166"), BorderThickness = new(4), CornerRadius = new(24), Margin = new(-4), Child = row };
    }
    static FrameworkElement Hinted(FrameworkElement el, string says) { var g = new Grid { Background = None, Children = { el } }; ToolTipService.SetToolTip(g, says); Microsoft.UI.Xaml.Automation.AutomationProperties.SetName(g, says); return g; }

    FrameworkElement DayPage(string date) { CountCycle(); return Screen("day", Wash(Brand), Header(date == today ? $"today · {Days.PrettyFull(date)}" : Days.PrettyFull(date), "everything on this day", Brand, Pop, HeadArt("today")), DayBody(date, false), 720); }
    FrameworkElement DayCard() => Mark("today", Card(DayBody(ShownDay, true), Brand.Bg, new(15, 14, 15, 16)));

    UIElement DayBody(string date, bool beside)
    {
        void To(string d) { if (beside) Pick(d); else { stack[^1] = new("day", d); selected = d; turned = d[..7] == today[..7] ? null : MonthOf(d); Draw(); } }
        var l = Rules.OpenFirst(Rules.On(D.Tasks, date)); var left = l.Count(t => !t.Done); var d = Days.Of(date); var dow = Days.Long[(int)d.DayOfWeek]; var word = Days.Word(date, today); var all = new List<UIElement?>(); Button Step(int by) => IconBtn(by > 0 ? "chevronRight" : "chevronLeft", by > 0 ? "next day" : "previous day", () => To(Days.Add(date, by)), bg: "#ffe0c2", key: $"day step {by}");
        all.Add(Row(8, Step(-1), Fill(beside ? Stack(0, T(word, F.Show, 25, tall: 1.15).Mid().Head(2), T($"{(word == dow ? "" : dow + ", ")}{d.Day} {Days.Months[d.Month - 1]}{(date[..4] == today[..4] ? "" : $" {d.Year}")}", F.Hand, 16.5, Said).Mid()) : DateField(date, "jump to a date", x => { if (x is not null) To(x); }, tall: 44)), Step(1)));
        if (!beside && date != today) all.Add(ChipBtn("back to today", "#ffd2cb", "#8f2c20", () => To(today)));
        all.Add(QuickAdd(date));
        if (l.Count > 0) all.Add(Stack(0, Row(8, Fill(T(left > 0 ? $"{left} to go" : "all done", F.Show, 17).Head(3)), left > 1 ? Link(sorting ? "done sorting" : "reorder", sorting ? "check" : "sort", () => { sorting = !sorting; Draw(); }, sorting ? "#3a5a29" : "#7a3a2e", sorting ? "#dcecc9" : "", "sort") : null).Tall(42), sorting && left > 1 ? T("the one on top gives this day its colour in the calendar", F.Hand, 15.5, Said, true) : null).At(0, 0, 0, -6));
        FrameworkElement One(PlanTask t, int i) => TaskRow(t, true, sorting && left > 1 && !t.Done, i > 0, i < left - 1, beside, beside);
        if (l.Count == 0) all.Add(Empty("nothing here yet", "type it above, or press + for every option")); else all.Add(Stack(9, [.. l.Take(left).Select(One), left > 0 && left < l.Count ? T($"{l.Count - left} done", F.Soft, 15, Said).Head(3).At(0, 5) : null, .. l.Skip(left).Select(One)]));

        var pace = Rules.PerDay(D.Budget, date); string M(double n) => Rules.Money(n, S.Currency); var spends = D.Spends.Where(s => s.Date == date).ToList(); var spent = spends.Sum(s => s.Amount);
        if (S.Shows("budget") && pace > 0)
        {
            all.Add(Stack(8, [Kit.Section("spending", "#403060", 3).At(0, 6), Line(Stack(0, T(spent > 0 ? $"{M(spent)} spent" : "nothing logged", F.Heavy, 17, "#403060"), T(spent <= 0 ? $"daily pace is {M(pace)}" : spent > pace ? $"{M(spent - pace)} over your daily pace" : $"{M(pace - spent)} under your daily pace", F.Hand, 15, "#64548a")), "#f7f5ff", 22, new(14, 11, 14, 12)),
                .. spends.Select(s => Line(Row(10, Fill(T(M(s.Amount) + (s.Label is null ? "" : $" · {s.Label}"), F.Heavy, 14.5, "#4a3a26")), Bin($"delete spend of {M(s.Amount)}", () => Store.Do(x => x.DeleteSpend(s.Id), "spend deleted"))), radius: 16, pad: new(12, 3, 12, 3), lift: false))]));
        }
        var notes = D.BudgetNotes.Where(n => n.Date == date).ToList(); if (notes.Count > 0) all.Add(Stack(7, [.. notes.Select(n => Line(Row(9, Dot(15, n.Done ? "#8fae74" : "#b9a9e0", 2.5), Fill(T(n.Text, F.Heavy, 14, "#4a3a26", true).Struck(n.Done))), radius: 16, lift: false))]));
        if (S.Shows("cycle"))
        {
            var future = Days.After(date, today); var starts = D.Periods.FirstOrDefault(p => p.Start == date); var ends = D.Periods.FirstOrDefault(p => p.End == date); var canEnd = ends is not null || !future && Rules.EndingOn(D.Periods, date) is not null;
            Button Pb(bool on, bool off, string slot, string text, Action act) { var ink = on ? "#4d112c" : "#98305a"; var b = Btn(Box(Mid(Row(8, slot == "cycle" ? Art("cycle", 17, deep: 0) : Icon(slot, 14, ink, 3), T(text, F.Show, 14, ink))), on ? "#ef7a9b" : "#fff6f9", 18, new(0), 3, off ? null : new(3, 4, 0.4)), text, act, radius: 18).Chosen(on).Off(off); b.Height = 50; return b; }
            var says = starts is not null || ends is not null ? "press it again if that was not right" : cycleDays.TryGetValue(date, out var k) ? k ? "a cycle day" : "expected around now. log it when it starts" : null;
            all.Add(Stack(8, Kit.Section("cycle on this day", "#98305a", 3).At(0, 6), Cols(9, (1, Pb(starts is not null, future, "cycle", "started here", () => { if (starts is not null) Store.Do(x => x.DeletePeriod(starts.Id), "period removed"); else Store.Do(x => x.StartPeriod(Saved.NewId(), date, today), "period logged"); })), (1, Pb(ends is not null, !canEnd, "check", "ended here", () => { if (ends is not null) Store.Do(x => x.ReopenPeriod(ends.Id), "end taken back"); else Store.Do(x => x.EndPeriod(date), "period ended"); }))), says is null ? null : T(says, F.Hand, 15, "#a34269", true)));
        }
        return Stack(13, [.. all]);
    }

    /// What was understood from the words, as chips, so nothing is filed somewhere surprising.
    IEnumerable<UIElement> HeardChips(Heard h)
    {
        if (h.Date is not null) yield return Chip(Days.Relative(h.Date, today), "#ffe0c2", "#8a3f31", 12.5); if (h.Time is not null) yield return Chip(Days.Clock(h.Time), "#ffe0c2", "#8a3f31", 12.5);
        if (h.Repeat is { } r) yield return Chip($"every {r.Every}", "#dcecc9", "#3a5a29", 12.5); if (h.Cat is not null) yield return Chip(Of(h.Cat).Name, Of(h.Cat).Soft, Of(h.Cat).Ink, 12.5);
    }
    string addingTo = "";
    /// One line to add a task the way you would say it. With nothing typed, the button opens the whole form.
    FrameworkElement QuickAdd(string date)
    {
        addingTo = date; return Seat(Kept("quick", () =>
        {
            var heard = new Wrap { Gap = 6, Margin = new(0, 8, 0, 0), Visibility = Visibility.Collapsed }; TextBox box = null!;
            void Read() { var h = AppleDHD.Words.Read(box.Text, today); heard.Children.Clear(); heard.Visibility = h.Found ? Visibility.Visible : Visibility.Collapsed; if (!h.Found) return; heard.Children.Add(Icon("calendar", 15, Faint)); foreach (var c in HeardChips(h)) heard.Children.Add(c); }
            void Add()
            {
                if (box.Text.Trim() == "") { EditTask(null, addingTo); return; } var h = AppleDHD.Words.Read(box.Text, today); if (h.Title == "") return; var on = h.Date ?? addingTo; box.Text = "";
                Store.Do(d => d.AddTask(Saved.NewId(), new Draft { Title = h.Title, Cat = h.Cat ?? "mild", Date = on, Time = h.Time, Repeat = h.Repeat }, on)); if (on != addingTo) Tell($"added to {Days.Relative(on, today)}", "show me", () => OpenDay(on));
            }
            box = Field("", "try “essay friday 5pm”", "add a task in your own words", _ => Read(), 46, Add, F.Bold, 15, 16); box.KeyDown += (_, e) => { if (e.Key == Windows.System.VirtualKey.Escape && box.Text != "") { e.Handled = true; box.Text = ""; } };
            return Stack(0, Row(8, Fill(box), IconBtn("plus", "add it, or press with nothing typed for all the options", Add, 46, 19, Red, OnRed, 16)), heard);
        }));
    }
}
