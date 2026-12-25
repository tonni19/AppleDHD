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
    /// How much of the window is left under something that starts this far down the page.
    double RoomBelow(double above) => root.ActualHeight - (Floored ? FloorTall : 8) - Top - 2 - above - (mode == Mode.TabletWide ? 72 : 0);

    // ------------------------------------------------------------ carrying a task
    bool carrying; const string Carried = "appledhd/task";
    /// Picked up by the day it is shown on, which is not the day it began when it lasts for several.
    void Draggable(UIElement el, PlanTask t, string on)
    {
        el.CanDrag = true; el.DragStarting += (_, e) => { carrying = true; e.Data.SetData(Carried, $"{t.Id}|{t.Date}|{on}"); e.Data.RequestedOperation = DataPackageOperation.Move; e.AllowedOperations = DataPackageOperation.Move; }; el.DropCompleted += (_, _) => carrying = false;
    }
    /// Lets something be dropped here. `held` says when something hangs over it and where, `put` gets the task and the days it came from.
    void Accepts(UIElement el, string says, Action<bool> held, Action<string, string, string, Windows.Foundation.Point> put)
    {
        el.AllowDrop = true; el.DragOver += (_, e) => { if (!e.DataView.Contains(Carried)) return; e.AcceptedOperation = DataPackageOperation.Move; e.DragUIOverride.Caption = says; e.DragUIOverride.IsGlyphVisible = false; held(true); e.Handled = true; }; el.DragLeave += (_, _) => held(false);
        el.Drop += async (_, e) => { held(false); if (!e.DataView.Contains(Carried)) return; e.Handled = true; var at = e.GetPosition(el); var wait = e.GetDeferral(); try { if (await e.DataView.GetDataAsync(Carried) is string s && s.Split('|') is [var id, var from, var on]) { carrying = false; put(id, from, on, at); } } catch (Exception x) { App.Log(x.Message); } finally { wait.Complete(); } };
    }
    /// A day that takes what is dropped on it, and lights up while something is held over it.
    void Takes(Grid cell, Border face, string date)
    {
        var bg = face.Background; var line = face.BorderBrush; var thick = face.BorderThickness;
        Accepts(cell, $"move to {Days.Relative(date, today)}", on => { face.Background = on ? B(Glow) : bg; face.BorderBrush = on ? B(Ink) : line; face.BorderThickness = on ? new(2.5) : thick; }, (id, from, on, _) => { if (on != date) Carry(id, from, Days.Add(from, Days.Between(on, date))); });
    }

    // ------------------------------------------------------------ the large one
    /// `rows`: how many tasks a day of the month names; null for as many as fit above the floor.
    FrameworkElement? Board(int? rows)
    {
        if (!S.Shows("calendar")) return null; var v = View; string from = Days.WeekFrom(ShownDay, S.WeekStart), to = Days.Add(from, 6); DateOnly a = Days.Of(from), b = Days.Of(to);
        var atToday = ShownDay == today && (weekly || v == MonthOf(today)); var title = !weekly ? atToday || mode >= Mode.Desk ? $"{Days.Months[v.M - 1]} {v.Y}" : MonthName(v, today) : a.Month == b.Month ? $"{a.Day} – {b.Day} {Days.Months[b.Month - 1]}" : $"{Days.Pretty(from)} – {Days.Pretty(to)}"; void Step(int by) { if (weekly) Pick(Days.Add(ShownDay, 7 * by)); else Turn(by); }
        var what = weekly ? "week" : "month"; var head = Row(10, Art("calendar", 38), Fill(T(title, F.Show, 24, tall: 1.15).Head(2)), atToday ? null : ChipBtn("today", RedSoft, RedInk, ToToday, 42, 14, key: "to today"), Segments(weekly, [(false, "month", "month"), (true, "week", "week")], x => { weekly = x; Draw(); }), IconBtn("chevronLeft", $"previous {what}", () => Step(-1), key: "step back"), IconBtn("chevronRight", $"next {what}", () => Step(1), key: "step on"));
        var card = Stand(Stack(11, head, weekly ? WeekRows(from) : Month(rows), weekly ? null : Legend()), new(15, 12, 15, 13)); AutomationProperties.SetName(card, "calendar"); return Mark("calendar", card);
    }

    /// A week to read: every day with what is on it by its full name. What has an hour comes first with the hour in front, then whatever can be done at any time.
    FrameworkElement WeekRows(string from)
    {
        var by = Rules.InRange(D.Tasks, from, Days.Add(from, 6)); var min = Days.MinuteOf(now); var page = new StackPanel { Spacing = 5 };
        for (var i = 0; i < 7; i++)
        {
            var d = Days.Add(from, i); bool past = Days.Before(d, today), isToday = d == today, chosen = d == ShownDay; var every = by.GetValueOrDefault(d) ?? []; bool Over(PlanTask t) => t.Done || Plan.GoneBy(t, d, today, min);
            var l = every.OrderBy(t => t.Time is null || t.Due).ThenBy(t => t.Due ? "" : t.Time ?? "", StringComparer.Ordinal).OrderBy(Over).ToList(); var left = every.Count(t => !t.Done && !t.Fixed);
            var says = past ? every.Count > 0 ? "" : "nothing" : left > 0 ? $"{left} to do" : every.Any(t => t.Fixed) ? "" : "free"; var ink = past ? Said : Kit.Title;
            var number = isToday ? DayMark(int.Parse(d[8..]), true, true, 30, 17, F.Show) : new Border { MinWidth = 30, VerticalAlignment = VerticalAlignment.Center, Child = T($"{int.Parse(d[8..])}", F.Show, 17, ink).Mid() };
            var plate = Btn(Row(7, number, Fill(Stack(-1, T(isToday ? "today" : Days.Short[Days.Dow(d)], F.Show, 14.5, ink, tall: 1.15), says == "" ? null : Aside(says, 14)).Middle())), Days.PrettyFull(d) + (says == "" ? "" : $", {says}"), () => Pick(d), "Still", "week " + d, radius: 14).Chosen(chosen); plate.Width = 104; plate.Height = 42; plate.VerticalAlignment = VerticalAlignment.Top;
            var add = past ? null : Btn(Dashed(Mid(Icon("plus", 15, Said, 3)), 14, new(0), deep: 0.26, line: 2), $"add something on {Days.PrettyFull(d)}", () => EditTask(null, d), key: "add " + d, tip: "add something", radius: 14).Sized(42, 42).Highest();
            var face = new Border { CornerRadius = new(18), Background = isToday ? B(Kit.Of("important").Soft) : past ? None : B(Sunk), BorderBrush = chosen ? B(Ink) : None, BorderThickness = new(chosen ? 2.5 : 0) };
            var cell = new Grid { Children = { face, Row(8, plate, Fill(Flow(5, [.. l.Select(t => InWeek(t, d, Over(t)))])), add).At(8, past ? 2 : 6, 8, past ? 2 : 6) } }; Takes(cell, face, d); page.Children.Add(cell);
        }
        return Stack(10, page, Aside("press the circle when it is done, press the name to change it, or drag it to another day", wrap: true).Mid());
    }
    /// One thing on a day of the week. What cannot be moved stays quiet, and so does what is done or gone by.
    FrameworkElement InWeek(PlanTask t, string on, bool dim)
    {
        var c = Of(t.Cat); var many = Shape.DaysOf(t); var quiet = t.Fixed || dim; var ink = quiet ? Said : Word;
        var when = many > 1 ? $"day {Days.Between(t.Date, on) + 1} of {many}" : t.Time is { } at ? (t.Due ? "due " : "") + Days.Clock(at).Replace(":00", "") : t.Due ? "due" : "";
        FrameworkElement first; if (t.Fixed) first = new Grid { Width = 29, Height = 38, Children = { Icon("calendar", 15, Said, 2.6) } };
        else { var tick = Tick(t.Done, $"mark {t.Title} as {(t.Done ? "not done" : "done")}", $"week tick {t.Id} {on}", () => Toggle(t), t.Done ? c with { Color = Faint, OnSolid = Paper } : c, 21, line: 2.5); tick.Padding = new(8); tick.Margin = new(0, -1, -1, -1); first = tick; }
        var words = new Tap(Row(6, when == "" ? null : T(when, F.Heavy, 13.5, quiet ? Said : Kit.Title).Middle(), Fill(T(t.Title, t.Fixed ? F.Bold : F.Heavy, 13.5, ink, wrap: true).Struck(t.Done).Middle())).At(0, 0, 11), $"change {t.Title}", () => EditTask(t.Id, t.Date), $"week edit {t.Id} {on}", hand: true);
        var b = Box(Row(1, first, Fill(words)), quiet ? "" : Paper, 14, new(0), 2, quiet ? null : Lift); if (quiet) ((Border)b.Children[^1]).BorderBrush = None; b.MinHeight = 42; if (dim && !t.Done) b.Opacity = 0.72; if (!t.Fixed) Draggable(b, t, on); return b;
    }

    static Grid Seven(double gap) { var g = new Grid { ColumnSpacing = gap, RowSpacing = gap }; for (var i = 0; i < 7; i++) g.ColumnDefinitions.Add(new() { Width = new(1, GridUnitType.Star) }); return g; }
    static void Put(Grid g, FrameworkElement el, int i) { while (g.RowDefinitions.Count <= i / 7) g.RowDefinitions.Add(new() { Height = GridLength.Auto }); Grid.SetColumn(el, i % 7); Grid.SetRow(el, i / 7); g.Children.Add(el); }
    (string Date, long At) pressed;
    /// Two presses in a row on a day add to it. The page is drawn again after the first, so Windows' own double press never gets there.
    void Press(string date) { var t = Environment.TickCount64; var twice = pressed.Date == date && t - pressed.At < 450; pressed = (date, t); if (twice) EditTask(null, date); else Pick(date); }

    /// What a day needs for its number, for each task under it, and what stands below the month: the key to the colours, the card's edge and the top of the next card.
    const int CellTop = 36, CellLine = 21, UnderMonth = 84;
    FrameworkElement Month(int? asked)
    {
        var v = View; var cells = Rules.Month(v.Y, v.M, S.WeekStart); while (cells.Count > 7 && !cells.TakeLast(7).Any(c => c.InMonth)) cells = cells[..^7];      // a last row that is all next month says nothing
        var share = (RoomBelow(96) - UnderMonth) / (cells.Count / 7) - 5; var tall = asked is { } r ? CellTop + CellLine * r : Math.Round(Math.Clamp(share, CellTop + CellLine * 2, CellTop + CellLine * 5)); var rows = (int)((tall - CellTop) / CellLine);
        var by = Rules.InRange(D.Tasks, cells[0].Key, cells[^1].Key); var g = Seven(5); var n = 0; foreach (var w in Days.WeekNames(S.WeekStart)) Put(g, Aside(w, 16).Mid(), n++); var bars = Spans(cells, by);
        for (var i = 0; i < cells.Count; i++)
        {
            // What happens once is what a month is read for. Daily habits and weekly classes are a dot by the number: written out, they would fill every cell with the same words.
            var c = cells[i]; var all = by.GetValueOrDefault(c.Key) ?? []; var spans = bars.GetValueOrDefault(c.Key, []).Take(rows).ToList(); var l = Rules.OpenFirst([.. all.Where(t => !Rules.Routine(t) && Shape.DaysOf(t) == 1)]); var habits = all.Where(Rules.Routine).Take(4).ToList(); var room = rows - spans.Count;
            bool? mark = cycleDays.TryGetValue(c.Key, out var m) ? m : null; var chosen = c.Key == ShownDay; var some = l.Count > room ? l.Take(Math.Max(0, room - 1)).ToList() : l;
            var face = new Border { Background = mark == true ? B(RoseSlip) : chosen ? B(Paper) : c.InMonth ? B(Slip) : None, CornerRadius = new(14), BorderThickness = new(chosen ? 2.5 : 0), BorderBrush = B(Ink) }; var cell = new Grid { Height = tall }; if (chosen) cell.Children.Add(new Border { Background = Shade, CornerRadius = new(14), Margin = new(0, 2, 0, -2) }); cell.Children.Add(face);
            if (mark == false && !chosen) cell.Children.Add(new Rectangle { RadiusX = 13, RadiusY = 13, Stroke = B(Rose.Color), StrokeThickness = 2, StrokeDashArray = [3, 2], IsHitTestVisible = false });
            Takes(cell, face, c.Key); cell.Children.Add(new Tap(null, Says(c.Key, all.Count), () => Press(c.Key), "day " + c.Key, chosen));
            var top = new Grid { Height = 24, IsHitTestVisible = false, Children = { Row(5, chosen || c.Key == today ? DayMark(c.Day, chosen, c.Key == today, 24, 13) : T($"{c.Day}", F.Heavy, 13.5, c.InMonth ? Kit.Title : Said).At(5), habits.Count == 0 ? null : Row(3, [.. habits.Select(t => new Spot(new Ellipse { Width = 6, Height = 6, VerticalAlignment = VerticalAlignment.Center, Fill = B(t.Done ? Faint : Of(t.Cat).Color), Opacity = c.InMonth ? 1 : 0.5 }, false))])) } };
            if (mark is { } k) top.Children.Add(new Ellipse { Width = 9, Height = 9, Fill = k ? B(Rose.Color) : None, Stroke = B(k ? Ink : Rose.Color), StrokeThickness = 2, HorizontalAlignment = HorizontalAlignment.Right, VerticalAlignment = VerticalAlignment.Center, Margin = new(0, 0, 4, 0) });
            var inside = new StackPanel { Spacing = 2, Margin = new(5, 5, 5, 0), VerticalAlignment = VerticalAlignment.Top, Children = { top } };
            foreach (var t in spans) inside.Children.Add(t is null ? new Border { Height = 19 } : Span(t, c.Key, c.Key == t.Date || i % 7 == 0, Rules.LastDay(t) == c.Key || i % 7 == 6)); foreach (var t in some) inside.Children.Add(Named(t, c.Key));
            if (l.Count > some.Count && room > 0) { var more = T($"{l.Count - some.Count} more", F.Heavy, 11.5, Said).At(5); more.IsHitTestVisible = false; inside.Children.Add(more); }
            cell.Children.Add(inside); Put(g, cell, n++);
        }
        return g;
    }
    /// Which line each thing that takes several days sits on, week by week, so it runs straight across the days as one bar instead of being a new row in each.
    static Dictionary<string, List<PlanTask?>> Spans(List<Cell> cells, Dictionary<string, List<PlanTask>> by)
    {
        var all = new Dictionary<string, List<PlanTask?>>(); foreach (var week in cells.Chunk(7))
        {
            var lines = new Dictionary<string, int>(); foreach (var c in week)
            {
                var row = new List<PlanTask?>(); void Set(int at, PlanTask t) { while (row.Count <= at) row.Add(null); row[at] = t; }
                var here = (by.GetValueOrDefault(c.Key) ?? []).Where(t => Shape.DaysOf(t) > 1).ToList(); static string Id(PlanTask t) => $"{t.Id}|{t.Date}"; var old = here.Where(t => lines.ContainsKey(Id(t))).ToList(); foreach (var t in old) Set(lines[Id(t)], t);
                foreach (var t in here.Except(old)) { var at = 0; while (at < row.Count && row[at] is not null) at++; lines[Id(t)] = at; Set(at, t); }
                if (row.Count > 0) all[c.Key] = row;
            }
        }
        return all;
    }
    /// One day of something that takes several, reaching over the gap to meet itself in the next. The title is written once a week, where the bar begins.
    FrameworkElement Span(PlanTask t, string on, bool starts, bool ends)
    {
        var c = Of(t.Cat); const double reach = 7.6; double a = starts ? 7 : 0, z = ends ? 7 : 0; var b = new Border { Height = 19, CornerRadius = new(a, z, z, a), Margin = new(starts ? 0 : -reach, 0, ends ? 0 : -reach, 0), Padding = new(6, 0, 6, 0), Background = B(t.Done ? Hair : c.Solid), Child = new Tap(T(starts ? t.Title : "", F.Heavy, 12, t.Done ? Said : c.OnSolid, tall: 1.35).Struck(t.Done), $"edit {t.Title}", () => EditTask(t.Id, t.Date), stop: false, hand: true) };
        ToolTipService.SetToolTip(b, $"{t.Title} · {Say.When(t, on)}"); Draggable(b, t, on); return b;
    }
    /// One task on a day of the month. The day beside it lists the same ones, so the keyboard does not stop here.
    FrameworkElement Named(PlanTask t, string date)
    {
        var c = Of(t.Cat); var tap = new Tap(Row(4, new Ellipse { Width = 6, Height = 6, VerticalAlignment = VerticalAlignment.Center, Fill = B(t.Done ? Faint : c.Color) }, Fill(T(t.Title, F.Bold, 12, t.Done ? Said : c.Ink, tall: 1.35).Struck(t.Done))), $"edit {t.Title}", () => EditTask(t.Id, t.Date), stop: false, hand: true); var planned = t.Session is not null && !t.Done;
        var b = new Border { Height = 19, CornerRadius = new(6), Padding = new(planned ? 3.5 : 5, 0, 5, 0), Background = t.Done || planned ? None : B(t.Fixed ? Hair : c.Soft), BorderBrush = planned ? B(c.Color) : null, BorderThickness = new(planned ? 1.5 : 0), Child = tap }; ToolTipService.SetToolTip(b, $"{t.Title} · {Say.When(t)}{(t.Session is null ? "" : " · planned time")}"); if (!t.Fixed) Draggable(b, t, date); return b;
    }

    /// Only what the colours mean.
    FrameworkElement Legend()
    {
        var w = Flow(13, [.. new[] { Kit.Of("mild"), Kit.Of("important"), Kit.Of("vimp"), Rose }.Take(cycleDays.Count > 0 ? 4 : 3).Select(c => Row(6, Dot(10, c.Color), Aside(c.Name, 15)))]); w.Centred = true; return w;
    }

    // ------------------------------------------------------------ the small one
    FrameworkElement Arrows() => Row(7, IconBtn("chevronLeft", "previous month", () => Turn(-1), key: "step back"), IconBtn("chevronRight", "next month", () => Turn(1), key: "step on"));
    FrameworkElement? SmallCalendar()
    {
        if (!S.Shows("calendar")) return null; var v = View; return Mark("calendar", Stand(Stack(7, Row(8, Fill(T(MonthName(v, today), F.Show, 19).Head(2)), v == MonthOf(today) ? null : ChipBtn("back to today", RedSoft, RedInk, ToToday), Arrows()), Dots(37), selected is { } at ? Opened(at) : null, Legend()), new(11, 8, 11, 11)));
    }
    static FrameworkElement Centre(FrameworkElement el) { el.HorizontalAlignment = HorizontalAlignment.Center; return el; }
    FrameworkElement Dots(double tall)
    {
        var v = View; var cells = Rules.Month(v.Y, v.M, S.WeekStart); var by = Rules.InRange(D.Tasks, cells[0].Key, cells[^1].Key); var g = Seven(3); var n = 0; foreach (var w in Days.WeekNames(S.WeekStart)) Put(g, Aside(w, 15).Mid(), n++);
        foreach (var c in cells)
        {
            // Daily habits keep their dot but never paint a day: a month in one colour says nothing.
            var all = by.GetValueOrDefault(c.Key) ?? []; var once = all.Where(t => !Rules.Routine(t)).ToList(); var lead = Rules.Lead(once); var cat = lead is null ? null : Of(lead.Cat); bool? mark = cycleDays.TryGetValue(c.Key, out var m) ? m : null; var chosen = c.Key == (Side ? selected : ShownDay); var isToday = c.Key == today; var lasts = all.FirstOrDefault(t => Shape.DaysOf(t) > 1);
            var bg = !c.InMonth ? "" : cat is not null ? cat.Soft : mark == true ? RoseSlip : once.Count > 0 ? Sunk : ""; var ink = !c.InMonth ? Said : cat?.Ink ?? (mark == true ? Rose.Ink : Kit.Title);
            var dots = Row(2, [.. all.Where(t => Shape.DaysOf(t) == 1).Take(3).Select(t => new Spot(new Ellipse { Width = 6, Height = 6, Fill = t.Done ? B(Ink, 0.32) : B(Of(t.Cat).Color) }, false))]); dots.Height = 6; dots.HorizontalAlignment = HorizontalAlignment.Center; dots.Opacity = c.InMonth ? 1 : 0.5;
            FrameworkElement num = chosen || isToday ? DayMark(c.Day, chosen, isToday, 25, 13) : T($"{c.Day}", c.InMonth ? F.Heavy : F.Bold, c.InMonth ? 14.5 : 13.5, ink, tall: 1.3).Mid();
            var face = new Border { CornerRadius = new(13), Background = bg == "" ? None : B(bg), BorderBrush = chosen ? B(Ink) : None, BorderThickness = new(chosen ? 2.5 : 0), Child = Mid2(Stack(2, num, dots)) }; var cell = new Grid { Height = tall, Children = { face } };
            if (lasts is { } t0) { var c0 = Of(t0.Cat); cell.Children.Add(new Border { Height = 4, CornerRadius = new(2), VerticalAlignment = VerticalAlignment.Bottom, Background = t0.Done ? B(Ink, 0.32) : B(c0.Color), Margin = new(t0.Date == c.Key ? 6 : -2, 0, Rules.LastDay(t0) == c.Key ? 6 : -2, 1) }); }
            if (mark is { } k) cell.Children.Add(new Ellipse { Width = 8, Height = 8, Fill = k ? B(Rose.Color) : None, Stroke = B(k ? Ink : Rose.Color), StrokeThickness = k ? 1.5 : 2, HorizontalAlignment = HorizontalAlignment.Right, VerticalAlignment = VerticalAlignment.Top, Margin = new(0, 3, 4, 0) });
            Takes(cell, face, c.Key); Put(g, Btn(cell, Says(c.Key, all.Count), () => { selected = chosen && Side ? null : c.Key; Draw(); }, "Still", "day " + c.Key, radius: 13).Chosen(chosen), n++);
        }
        return g;
    }
    /// What opens under the small month for the day that was pressed.
    FrameworkElement Opened(string date)
    {
        var l = Rules.OpenFirst(Rules.On(D.Tasks, date)); var left = l.Count(Rules.Open); var says = (l.Count == 0 ? "nothing planned" : left > 0 ? $"{left} still to do" : "all done") + (cycleDays.TryGetValue(date, out var c) ? c ? " · cycle day" : " · cycle expected" : ""); var word = Days.Word(date, today);
        return Lay(Stack(9, [Row(9, Fill(Stack(0, T(Days.Between(today, date) is >= -1 and <= 1 ? $"{word} · {Days.Pretty(date)}" : $"{word}, {Days.Pretty(date)}", F.Show, 17, tall: 1.2), Aside(says, 15)).Middle()), date == today && !Side ? null : IconBtn("close", "close this day", () => { selected = null; Draw(); }, 42, 15, Sunk)), .. l.Take(4).Select(t => TaskRow(t, date, delete: true)), l.Count > 4 ? Aside($"+{l.Count - 4} more", 15).Mid() : null,
            Cols(8, (1, Big("add", Pale, Said, () => EditTask(null, date), 44, 14, "plus", 15)), (1, Big("open day", Paper, Said, () => { if (Side) OpenDay(date); else { selected = date; look = "day"; hourly = true; Draw(); } }, 44, 14, radius: 15)))]), radius: 22, pad: new(12, 10, 12, 12));
    }

    // ------------------------------------------------------------ the calendar as a page of its own, in a narrow window
    /// "month" to look around in, "week" to read, "day" by the hour.
    string look = "month";
    FrameworkElement CalendarPage()
    {
        CountCycle(); var day = ShownDay; var from = Days.WeekFrom(day, S.WeekStart); var here = look == "day" ? day == today : look == "week" ? from == Days.WeekFrom(today, S.WeekStart) : View == MonthOf(today) && day == today;
        var bar = Row(8, Segments(look, [("month", "month", "month"), ("week", "week", "week"), ("day", "day", "day")], x => { look = x; if (x == "day") hourly = true; Draw(); }), Fill(new Grid()), here ? null : ChipBtn("today", RedSoft, RedInk, ToToday, key: "to today"));
        FrameworkElement body = look switch { "month" => Stack(11, Dots(44), Opened(day), Legend()), "week" => WeekList(from), _ => Stack(14, WeekStrip(from, day), DayCard(true)) };
        var steps = look == "day" ? null : look == "month" ? Arrows() : Row(7, IconBtn("chevronLeft", "previous week", () => Pick(Days.Add(day, -7)), key: "step back"), IconBtn("chevronRight", "next week", () => Pick(Days.Add(day, 7)), key: "step on"));
        return Screen("calendar", Wash(Brand), Header(MonthName(look == "month" ? View : MonthOf(day), today), null, Brand, null, HeadArt("calendar"), steps), Stack(13, bar, body));
    }
    /// Seven days to press between, each with a mark for what is on it.
    FrameworkElement WeekStrip(string from, string day)
    {
        var by = Rules.InRange(D.Tasks, from, Days.Add(from, 6)); var g = Seven(4); for (var i = 0; i < 7; i++)
        {
            var d = Days.Add(from, i); var on = d == day; var l = (by.GetValueOrDefault(d) ?? []).Where(t => !t.Done && !Rules.Routine(t)).ToList(); var dots = Row(2, [.. l.Take(3).Select(t => new Spot(Dot(6, Of(t.Cat).Color), false))]); dots.Height = 6;
            var inside = Mid2(Stack(3, Aside(Days.Short[Days.Dow(d)], 14.5, Kit.Title), DayMark(int.Parse(d[8..]), on, d == today, 29, 15.5, F.Show), dots)); var b = Btn(on ? Box(inside, Paper, 18, new(0), 2.5, Lift, Ink) : inside, $"{Days.PrettyFull(d)}, {l.Count} to go", () => Pick(d), "Still", "day " + d, radius: 18).Chosen(on); b.Height = 70; Put(g, b, i);
        }
        return g;
    }
    /// Seven columns do not fit a narrow window, so a week reads down the page instead. This week starts at today; the days gone by are one press away.
    FrameworkElement WeekList(string from)
    {
        var all = Enumerable.Range(0, 7).Select(i => Days.Add(from, i)).ToList(); var by = Rules.InRange(D.Tasks, from, all[6]); var gone = Days.After(today, all[6]) ? [] : all.Where(d => Days.Before(d, today)).ToList(); var early = open.Contains("early"); var min = Days.MinuteOf(now);
        return Stack(12, [gone.Count == 0 ? null : Link(early ? "hide the days gone by" : "earlier this week", early ? "chevronDown" : "chevronUp", () => Unfold("early"), key: "early").At(-8, -6, 0, -6), .. all.Where(d => early || !gone.Contains(d)).Select(d =>
        {
            var past = Days.Before(d, today); var every = by.GetValueOrDefault(d) ?? []; bool Over(PlanTask t) => t.Done || Plan.GoneBy(t, d, today, min); var l = past ? Rules.OpenFirst(every) : [.. every.Where(t => !Over(t)), .. every.Where(Over)];
            var name = Btn(Row(6, T(Say.Day(d, today), F.Show, 17, d == today ? RedInk : past ? Said : Word).Head(2), Icon("chevronRight", 14, Said, 3)), $"open {Days.PrettyFull(d)}", () => { Chose(d); look = "day"; hourly = true; Draw(); }, "Still", "week " + d); name.MinHeight = 44; name.HorizontalAlignment = HorizontalAlignment.Left;
            return Stack(4, new Border { Height = 2.5, Background = d == today ? B(Red) : B(Ink, 0.25) }, Row(6, Fill(name), l.Count > 0 ? null : Aside(past ? "nothing" : "free"), past ? null : IconBtn("plus", $"add something on {Days.PrettyFull(d)}", () => EditTask(null, d), 42, 16)), l.Count == 0 ? null : Stack(7, [.. l.Select(t => TaskRow(t, d))]));
        })]);
    }
}
