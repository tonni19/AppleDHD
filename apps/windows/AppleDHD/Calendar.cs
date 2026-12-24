using Microsoft.UI.Input;
using Microsoft.UI.Xaml;
using Microsoft.UI.Xaml.Automation;
using Microsoft.UI.Xaml.Controls;
using Microsoft.UI.Xaml.Media;
using Microsoft.UI.Xaml.Shapes;
using Windows.ApplicationModel.DataTransfer;
using static AppleDHD.Kit;

namespace AppleDHD;

/// The month and the week: tasks by name where there is room for it, by dot where there is not, and any of them can be carried to another day.
public sealed partial class MainWindow
{
    static string MonthName((int Y, int M) v, string today) => Days.Months[v.M - 1] + (int.Parse(today[..4]) == v.Y ? "" : $" {v.Y}");
    void Turn(int by) { var v = View; var d = new DateOnly(v.Y, v.M, 1).AddMonths(by); turned = MonthOf(today) == (d.Year, d.Month) ? null : (d.Year, d.Month); Draw(); }
    string Says(string date, int n) => $"{Days.PrettyFull(date)}, {(n > 0 ? Many(n, "thing") : "nothing planned")}{(cycleDays.TryGetValue(date, out var c) ? c ? ", cycle day" : ", cycle day expected" : "")}{(date == today ? ", today" : "")}";

    // ------------------------------------------------------------ carrying a task
    bool carrying; const string Carried = "appledhd/task";
    void Draggable(UIElement el, PlanTask t, string date)
    {
        el.CanDrag = true; el.DragStarting += (_, e) => { carrying = true; e.Data.SetData(Carried, $"{t.Id}|{date}"); e.Data.RequestedOperation = DataPackageOperation.Move; e.AllowedOperations = DataPackageOperation.Move; }; el.DropCompleted += (_, _) => carrying = false;
    }
    /// A day that takes what is dropped on it, and turns yellow while something is held over it.
    void Takes(Grid cell, Border face, string date)
    {
        var bg = face.Background; var line = face.BorderBrush; var thick = face.BorderThickness; void Over(bool on) { face.Background = on ? B("#ffe9a8") : bg; face.BorderBrush = on ? B(Ink) : line; face.BorderThickness = on ? new(3) : thick; }
        cell.AllowDrop = true; cell.DragOver += (_, e) => { if (!e.DataView.Contains(Carried)) return; e.AcceptedOperation = DataPackageOperation.Move; e.DragUIOverride.Caption = $"move to {Days.Relative(date, today)}"; e.DragUIOverride.IsGlyphVisible = false; Over(true); e.Handled = true; }; cell.DragLeave += (_, _) => Over(false);
        cell.Drop += async (_, e) => { Over(false); if (!e.DataView.Contains(Carried)) return; e.Handled = true; var wait = e.GetDeferral(); try { if (await e.DataView.GetDataAsync(Carried) is string s && s.Split('|') is [var id, var from]) { carrying = false; Carry(id, from, date); } } catch (Exception x) { App.Log(x.Message); } finally { wait.Complete(); } };
    }

    // ------------------------------------------------------------ the large one
    FrameworkElement? Board(int rows)
    {
        if (!S.Shows("calendar")) return null; var v = View; string from = Days.WeekFrom(ShownDay, S.WeekStart), to = Days.Add(from, 6); DateOnly a = Days.Of(from), b = Days.Of(to);
        var title = !weekly ? $"{Days.Months[v.M - 1]} {v.Y}" : a.Month == b.Month ? $"{a.Day} – {b.Day} {Days.Months[b.Month - 1]}" : $"{Days.Pretty(from)} – {Days.Pretty(to)}"; var atToday = ShownDay == today && (weekly || v == MonthOf(today)); void Step(int by) { if (weekly) Pick(Days.Add(ShownDay, 7 * by)); else Turn(by); }
        Button Half(string word, bool week) { var on = weekly == week; var h = Btn(new Border { Background = on ? B("#ffc9bf") : None, Padding = new(13, 0, 13, 0), Child = T(word, F.Soft, 14, on ? "#8f2c20" : "#7d4a41") }, word, () => { weekly = week; Draw(); }, "Still", "view " + word).Chosen(on); h.Height = 38; return h; }
        var pick = new Border { CornerRadius = new(15), BorderBrush = B(Ink), BorderThickness = new(3), Background = B(Paper), VerticalAlignment = VerticalAlignment.Center, Child = Row(0, Half("month", false), Half("week", true)) }; var what = weekly ? "week" : "month";
        var head = Row(10, Art("calendar", 38), Fill(T(title, F.Show, 24, tall: 1.15).Head(2)), atToday ? null : ChipBtn("today", "#ffd2cb", "#8f2c20", ToToday, 42, 14, key: "to today"), pick, IconBtn("chevronLeft", $"previous {what}", () => Step(-1), key: "step back"), IconBtn("chevronRight", $"next {what}", () => Step(1), key: "step on"));
        var card = Card(Stack(11, head, weekly ? Week(from) : Month(rows), Legend()), Brand.Bg, new(17, 13, 17, 14)); AutomationProperties.SetName(card, "calendar"); return Mark("calendar", card);
    }

    static Grid Seven(double gap) { var g = new Grid { ColumnSpacing = gap, RowSpacing = gap }; for (var i = 0; i < 7; i++) g.ColumnDefinitions.Add(new() { Width = new(1, GridUnitType.Star) }); return g; }
    static void Put(Grid g, FrameworkElement el, int i) { while (g.RowDefinitions.Count <= i / 7) g.RowDefinitions.Add(new() { Height = GridLength.Auto }); Grid.SetColumn(el, i % 7); Grid.SetRow(el, i / 7); g.Children.Add(el); }
    (string Date, long At) pressed;
    /// Two presses in a row on a day add to it. The page is drawn again after the first, so Windows' own double press never gets there.
    void Press(string date) { var t = Environment.TickCount64; var twice = pressed.Date == date && t - pressed.At < 450; pressed = (date, t); if (twice) EditTask(null, date); else Pick(date); }

    (Grid Cell, Border Face) Day(string date, string bg, bool chosen, bool? cycle, double inside, double radius)
    {
        var face = new Border { Background = B(bg, inside < 0.2 ? 0.42 : 1), CornerRadius = new(radius), BorderThickness = new(chosen ? 3 : 2), BorderBrush = chosen ? B(Ink) : cycle == false ? null : B(Ink, inside) }; var cell = new Grid(); if (chosen) cell.Children.Add(new Border { Background = B("#501a12", 0.4), CornerRadius = new(radius), Margin = new(3, 3, -3, -3) });
        cell.Children.Add(face); if (cycle == false && !chosen) cell.Children.Add(new Rectangle { RadiusX = radius - 1, RadiusY = radius - 1, Stroke = B("#e58aa7"), StrokeThickness = 2, StrokeDashArray = [3, 2], IsHitTestVisible = false }); Takes(cell, face, date); return (cell, face);
    }
    static FrameworkElement CycleDot(bool logged) => new Ellipse { Width = 9, Height = 9, Fill = logged ? B("#ef7a9b") : None, Stroke = B(logged ? Ink : "#d9648a"), StrokeThickness = 2, HorizontalAlignment = HorizontalAlignment.Right, VerticalAlignment = VerticalAlignment.Center, Margin = new(0, 0, 3, 0) };

    FrameworkElement Month(int rows)
    {
        var v = View; var cells = Rules.Month(v.Y, v.M, S.WeekStart); while (cells.Count > 7 && !cells.TakeLast(7).Any(c => c.InMonth)) cells = cells[..^7];      // a last row that is all next month says nothing
        var by = Rules.InRange(D.Tasks, cells[0].Key, cells[^1].Key); var g = Seven(5); var n = 0; foreach (var w in Days.WeekNames(S.WeekStart)) Put(g, T(w, F.Hand, 16, Said).Mid(), n++);
        foreach (var c in cells)
        {
            // What happens once is what a month is read for. Daily habits are a dot by the number: written out, they would fill every cell with the same words.
            var all = by.GetValueOrDefault(c.Key) ?? []; var l = Rules.OpenFirst([.. all.Where(t => !Rules.Daily(t))]); var habits = all.Where(Rules.Daily).Take(4).ToList(); bool? mark = cycleDays.TryGetValue(c.Key, out var m) ? m : null; var chosen = c.Key == ShownDay; var some = l.Count > rows ? l.Take(rows - 1).ToList() : l;
            var (cell, _) = Day(c.Key, mark == true ? "#ffe1ea" : "#fffaf5", chosen, mark, c.InMonth ? 0.28 : 0.13, 14); cell.Height = 36 + rows * 21; cell.Children.Add(new Tap(null, Says(c.Key, all.Count), () => Press(c.Key), "day " + c.Key, chosen));
            var top = new Grid { Height = 23, IsHitTestVisible = false, Children = { Row(6, c.Key == today ? new Border { MinWidth = 24, Height = 23, CornerRadius = new(12), Background = B(Red), Child = T($"{c.Day}", F.Heavy, 13.5, OnRed, tall: 1.2).Mid() } : T($"{c.Day}", F.Heavy, 14, c.InMonth ? "#5a3229" : Said).At(4), habits.Count == 0 ? null : Row(3, [.. habits.Select(t => new Slot(new Ellipse { Width = 6, Height = 6, VerticalAlignment = VerticalAlignment.Center, Fill = B(t.Done ? "#cdb3a8" : Of(t.Cat).Color), Opacity = c.InMonth ? 1 : 0.5 }, false))])) } }; if (mark is { } k) top.Children.Add(CycleDot(k));
            var inside = new StackPanel { Spacing = 2, Margin = new(5, 5, 5, 0), VerticalAlignment = VerticalAlignment.Top, Children = { top } }; foreach (var t in some) inside.Children.Add(Named(t, c.Key)); if (l.Count > some.Count) { var more = T($"{l.Count - some.Count} more", F.Heavy, 11.5, Said).At(5); more.IsHitTestVisible = false; inside.Children.Add(more); }
            cell.Children.Add(inside); Put(g, cell, n++);
        }
        return g;
    }
    /// One task on a day of the month. The day beside it lists the same ones, so the keyboard does not stop here.
    FrameworkElement Named(PlanTask t, string date)
    {
        var c = Of(t.Cat); var tap = new Tap(Row(4, new Ellipse { Width = 6, Height = 6, VerticalAlignment = VerticalAlignment.Center, Fill = B(t.Done ? "#b89a8e" : c.Color) }, Fill(T(t.Title, F.Bold, 12, t.Done ? DoneInk : c.Ink, tall: 1.35).Struck(t.Done))), $"edit {t.Title}", () => EditTask(t.Id, date), stop: false, hand: true);
        var b = new Border { Height = 19, CornerRadius = new(6), Padding = new(5, 0, 5, 0), Background = t.Done ? None : B(c.Soft), Child = tap }; ToolTipService.SetToolTip(b, t.Time is null ? t.Title : $"{t.Title} · {Days.Clock(t.Time)}"); Draggable(b, t, date); return b;
    }

    FrameworkElement Week(string from)
    {
        var by = Rules.InRange(D.Tasks, from, Days.Add(from, 6)); var g = Seven(6); for (var i = 0; i < 7; i++)
        {
            var date = Days.Add(from, i); var l = Rules.OpenFirst(by.GetValueOrDefault(date) ?? []); bool? mark = cycleDays.TryGetValue(date, out var m) ? m : null; var chosen = date == ShownDay; var isToday = date == today; var d = Days.Of(date);
            var (cell, _) = Day(date, mark == true ? "#ffe1ea" : "#fffaf5", chosen, mark, 0.28, 18); cell.MinHeight = 440; cell.Children.Add(new Tap(null, Says(date, l.Count), () => Press(date), "day " + date));
            var head = Stack(1, T(Days.Short[(int)d.DayOfWeek], F.Hand, 16, Said, tall: 1.1).Mid(), new Border { MinWidth = 38, Height = 36, CornerRadius = new(18), Background = isToday ? B(Red) : None, HorizontalAlignment = HorizontalAlignment.Center, Child = T($"{d.Day}", F.Show, 21, isToday ? OnRed : Title_, tall: 1.15).Mid() }); head.IsHitTestVisible = false; head.Margin = new(0, 0, 0, 3);
            var add = Btn(Dashed(Icon("plus", 15, "#7d4a41", 3), 12, new(0), deep: 0.4, line: 2.5), $"add to {Days.PrettyFull(date)}", () => EditTask(null, date), tip: "add to this day", radius: 12); add.Height = 40; add.VerticalAlignment = VerticalAlignment.Bottom; add.Margin = new(7);
            cell.Children.Add(Stack(6, [head, .. l.Select(t => Slip(t, date))]).At(5, 9, 5, 54)); cell.Children.Add(add); Put(g, cell, i);
        }
        return g;
    }
    FrameworkElement Slip(PlanTask t, string date)
    {
        var c = Of(t.Cat); var hour = t.Time is null ? "all day" : Days.Clock(t.Time).Replace(":00", "").Replace(" ", "").ToLowerInvariant();
        var b = new Border { CornerRadius = new(13), Background = B(t.Done ? DoneBg : c.Soft), BorderBrush = B(Ink), BorderThickness = new(2.5), Child = Stack(0, new Tap(Stack(0, T(hour, F.Bold, 11.5, t.Done ? DoneInk : c.Ink), T(t.Title, F.Heavy, 13, t.Done ? DoneInk : Word, lines: 3).Struck(t.Done)).At(7, 5, 5, 1), $"edit {t.Title}", () => EditTask(t.Id, date), $"edit {t.Id} {date}", hand: true) { MinHeight = 36 }, Row(0, Fill(new Grid()), Tick(t.Done, $"mark {t.Title} as {(t.Done ? "not done" : "done")}", $"tick {t.Id} {date}", () => Toggle(t), c.Color, 23, line: 2.5)).At(0, 0, 5, 5)) }; Draggable(b, t, date); return b;
    }

    /// Only what the colours mean.
    FrameworkElement Legend()
    {
        var w = Flow(13, [.. new[] { ("#6ea45f", "mild"), ("#e8b13a", "important"), ("#e0503a", "very important"), ("#ef7a9b", "cycle") }.Take(cycleDays.Count > 0 ? 4 : 3).Select(x => Row(6, Dot(11, x.Item1, 1.5), T(x.Item2, F.Hand, 15, Faint)))]); w.Centred = true; return w;
    }

    // ------------------------------------------------------------ the small one
    FrameworkElement? SmallCalendar()
    {
        if (!S.Shows("calendar")) return null; var v = View; var arrows = Row(7, IconBtn("chevronLeft", "previous month", () => Turn(-1), key: "step back"), IconBtn("chevronRight", "next month", () => Turn(1), key: "step on")); var open = !S.Collapsed["calendar"];
        if (mode == Mode.Low) return Mark("calendar", Card(Stack(8, Row(8, Fill(T(MonthName(v, today), F.Show, 19).Head(2)), v == MonthOf(today) ? null : ChipBtn("back to today", "#ffd2cb", "#8f2c20", ToToday), arrows), Dots(38), Legend()), Brand.Bg, new(13, 9, 13, 12)));
        return Mark("calendar", Section("calendar", "calendar", Brand, open ? MonthName(v, today) : "calendar", open ? null : Days.Pretty(today), false, () => Stack(8, Dots(46), selected is null && v != MonthOf(today) ? Centre(ChipBtn("back to today", "#ffd2cb", "#8f2c20", ToToday)) : null, Legend()), acts: arrows));
    }
    static FrameworkElement Centre(FrameworkElement el) { el.HorizontalAlignment = HorizontalAlignment.Center; return el; }
    FrameworkElement Dots(double tall)
    {
        var v = View; var cells = Rules.Month(v.Y, v.M, S.WeekStart); var by = Rules.InRange(D.Tasks, cells[0].Key, cells[^1].Key); var g = Seven(3); var n = 0; foreach (var w in Days.WeekNames(S.WeekStart)) Put(g, T(w, F.Hand, 15, Said).Mid(), n++);
        foreach (var c in cells)
        {
            var all = by.GetValueOrDefault(c.Key) ?? []; var once = all.Where(t => !Rules.Daily(t)).ToList(); var lead = Rules.Lead(once); var cat = lead is null ? null : Of(lead.Cat); bool? mark = cycleDays.TryGetValue(c.Key, out var m) ? m : null; var chosen = c.Key == selected; var isToday = c.Key == today;
            var bg = chosen ? Red : !c.InMonth ? "" : cat is not null ? cat.Soft : mark == true ? "#ffd6e3" : once.Count > 0 ? "#f0eae4" : ""; var ink = chosen ? OnRed : !c.InMonth ? Said : cat?.Ink ?? (mark == true ? "#98305a" : "#5a3229"); var lined = chosen || c.InMonth && (cat is not null || mark == true);
            var dots = Row(2, [.. all.Take(3).Select(t => new Slot(new Ellipse { Width = 6, Height = 6, Fill = chosen ? B(OnRed) : t.Done ? B(Ink, 0.32) : B(Of(t.Cat).Color) }, false))]); dots.Height = 6; dots.HorizontalAlignment = HorizontalAlignment.Center; dots.Opacity = c.InMonth ? 1 : 0.5;
            FrameworkElement num = isToday ? new Border { Width = 25, Height = 25, CornerRadius = new(12.5), Background = B(Paper), BorderBrush = B(chosen ? OnRed : "#e0503a"), BorderThickness = new(2.5), HorizontalAlignment = HorizontalAlignment.Center, Child = T($"{c.Day}", F.Heavy, 13, "#c0392b", tall: 1.2).Mid() } : T($"{c.Day}", c.InMonth ? F.Heavy : F.Bold, c.InMonth ? 14.5 : 13.5, ink).Mid();
            var face = new Border { CornerRadius = new(13), Background = bg == "" ? None : B(bg), BorderBrush = lined ? B(Ink) : None, BorderThickness = new(2.5), Child = Mid2(Stack(2, num, dots)) }; var cell = new Grid { Height = tall, Children = { face } }; if (mark is { } k) cell.Children.Add(new Ellipse { Width = 8, Height = 8, Fill = k ? B("#ef7a9b") : None, Stroke = B(chosen ? OnRed : k ? Ink : "#ef7a9b"), StrokeThickness = k ? 1.5 : 2, HorizontalAlignment = HorizontalAlignment.Right, VerticalAlignment = VerticalAlignment.Top, Margin = new(0, 4, 5, 0) });
            Takes(cell, face, c.Key); Put(g, Btn(cell, Says(c.Key, all.Count), () => { selected = chosen ? null : c.Key; Draw(); }, key: "day " + c.Key, radius: 13).Chosen(chosen), n++);
        }
        return selected is { } at ? Stack(11, g, Panel(at)) : g;
    }
    /// What opens under the small month for the day that was pressed.
    FrameworkElement Panel(string date)
    {
        var l = Rules.OpenFirst(Rules.On(D.Tasks, date)); var left = l.Count(t => !t.Done); var says = (l.Count == 0 ? "nothing planned" : left > 0 ? $"{left} still to do" : "all done") + (cycleDays.TryGetValue(date, out var c) ? c ? " · cycle day" : " · cycle expected" : "");
        return Box(Stack(9, [Row(9, Fill(Stack(0, T($"{Days.Word(date, today)} · {Days.PrettyFull(date)}", F.Show, 17, tall: 1.2), T(says, F.Hand, 15, Said))), IconBtn("close", "close this day", () => { selected = null; Draw(); }, 42, 15, "#f1e2d8")), .. l.Take(4).Select(t => TaskRow(t, delete: true)), l.Count > 4 ? Aside($"+{l.Count - 4} more").Mid() : null,
            Cols(8, (1, Big("add", "#ffe0c2", "#8a3f31", () => EditTask(null, date), 44, 14, "plus", 15, 0.35)), (1, Big("open day", Paper, "#7d4d41", () => OpenDay(date), 44, 14, "chevronRight", 15, 0.25)))]), Seen(Paper), 22, new(12, 10, 12, 12), 3, new(3, 4, 0.3));
    }
}
