using Microsoft.UI.Input;
using Microsoft.UI.Xaml;
using Microsoft.UI.Xaml.Automation;
using Microsoft.UI.Xaml.Controls;
using Microsoft.UI.Xaml.Input;
using Microsoft.UI.Xaml.Media;
using Microsoft.UI.Xaml.Shapes;
using Windows.Foundation;
using Windows.System;
using static AppleDHD.Kit;

namespace AppleDHD;

/// One day or several as hours, with everything drawn as long as it takes. Time you can see is time you can judge: an hour is always the same height, the line shows where the day has got to, and the gaps are as visible as the plans.
/// Blocks can be carried to another time or day and pulled longer or shorter: with a mouse, with a finger after a short hold, or with Shift and the arrow keys.
public sealed partial class MainWindow
{
    const int Snap = 15, Gutter = 46;
    /// Puts back what is being carried, while something is.
    Action? letGo;

    /// `above`: what stands over it on the page, for one that has to fit the window. Without it an hour has one fixed height.
    FrameworkElement Hours(string[] days, double? above = null)
    {
        var many = days.Length > 1; var min = Days.MinuteOf(now); var hasNow = days.Contains(today); var plan = days.Select(d => (Date: d, Blocks: Plan.Blocks(D.Tasks, d), Loose: Plan.Loose(D.Tasks, d))).ToList(); var every = plan.SelectMany(p => p.Blocks).ToList();
        // Your own day, and as much more as holds the plans outside it. Being up at three in the morning is no reason to draw five empty hours.
        var whole = every.Select(b => b.Start).Append(Shape.ToMin(S.DayStart)).Min() / 60; var last = (int)Math.Ceiling(every.Select(b => b.End).Append(Shape.ToMin(S.DayEnd)).Max() / 60.0);
        // Today on its own opens at the hour it is. What went before is one press up, not a page to scroll past.
        var lately = Math.Max(0, min / 60 - 1) * 60; var from = every.Where(b => b.End > lately).Select(b => b.Start).Append(lately).Min() / 60; var trim = !many && hasNow && from - whole >= 2 && last - from >= 3; var early = open.Contains("morning"); var first = trim && !early ? from : whole;
        var most = plan.Max(p => p.Loose.Count); var hour = above is { } h0 ? Math.Clamp(Math.Floor((RoomBelow(h0) - 66 - (most > 0 ? most * 32 + 13 : 0) - 34) / (last - first)), 28, 52) : 58; double Y(double m) => (m - first * 60) / 60 * hour; var tall = Y(last * 60); var inView = hasNow && min >= first * 60 && min <= last * 60;
        Grid Columns() { var g = new Grid { ColumnDefinitions = { new() { Width = new(Gutter) } } }; foreach (var _ in days) g.ColumnDefinitions.Add(new() { Width = new(1, GridUnitType.Star) }); return g; } var all = new StackPanel();

        if (many)
        {
            var heads = Columns(); for (var i = 0; i < days.Length; i++)
            {
                var d = days[i]; var on = d == ShownDay; var inside = Mid2(Stack(2, Aside(Days.Short[Days.Dow(d)], 15.5, on ? Kit.Title : Said), DayMark(int.Parse(d[8..]), on, d == today, 32, 16, F.Show))); var b = Btn(on ? Box(inside, Paper, 16, new(0), 2.5, Lift, Ink) : inside, Days.PrettyFull(d), () => Pick(d), "Still", "day " + d, radius: 16).Chosen(on); b.Height = 60; b.Margin = new(3, 0, 3, 6); Grid.SetColumn(b, i + 1); heads.Children.Add(b);
            }
            all.Children.Add(heads);
        }
        if (most > 0)
        {
            var row = Columns(); var says = Aside("any time", 14, wrap: true); says.VerticalAlignment = VerticalAlignment.Top; says.Margin = new(0, 6, 2, 0); row.Children.Add(says); for (var i = 0; i < days.Length; i++) { var l = Stack(4, [.. plan[i].Loose.Select(t => LooseRow(t, days[i], many))]).At(many ? 3 : 0, 0, many ? 3 : 0); Grid.SetColumn(l, i + 1); row.Children.Add(l); }
            all.Children.Add(Stack(6, row, Dotted(0.3).At(0, 2, 0, 6)));
        }
        if (trim) all.Children.Add(Link(early ? "hide what went by" : "earlier today", early ? "chevronDown" : "chevronUp", () => Unfold("morning"), key: "morning").At(Gutter - 8));

        var hours = new Canvas { Width = Gutter, Height = tall }; var area = new Grid { Height = tall, Background = None };
        for (var h = first; h <= last; h++)
        {
            var at = Y(h * 60); area.Children.Add(new Border { Height = 2, VerticalAlignment = VerticalAlignment.Top, Margin = new(0, at - 1, 0, 0), Background = B(Hair), IsHitTestVisible = false }); if (inView && Math.Abs(at - Y(min)) < 15) continue;
            var name = T(HourOf(h * 60).Replace(":00", ""), F.Bold, 11.5, Said); name.Width = Gutter - 8; name.TextAlignment = TextAlignment.Right; Canvas.SetTop(name, at - 8); hours.Children.Add(name);
        }
        if (inView) { var tag = new Border { CornerRadius = new(6), Background = B(Red), Padding = new(4, 1, 4, 2), Child = T(HourOf(min)[..^3], F.Heavy, 11, OnRed, tall: 1.3) }; tag.Measure(new(100, 100)); Canvas.SetLeft(tag, Gutter - 5 - tag.DesiredSize.Width); Canvas.SetTop(tag, Y(min) - 9); hours.Children.Add(tag); }

        var cols = new Grid(); foreach (var _ in days) cols.ColumnDefinitions.Add(new() { Width = new(1, GridUnitType.Star) }); var over = new Lanes { IsHitTestVisible = false }; double PerDay() => Math.Max(1, area.ActualWidth / days.Length); static int Rounded(double m, int by) => (int)Math.Round(m / by) * by;
        (int Col, double Min) At(Point p) => (Math.Clamp((int)(p.X / PerDay()), 0, days.Length - 1), first * 60 + p.Y / hour * 60);

        for (var i = 0; i < days.Length; i++)
        {
            var date = days[i]; var col = new Grid { BorderBrush = i > 0 ? B(Hair) : null, BorderThickness = new(i > 0 ? 2 : 0, 0, 0, 0), Background = many && date == ShownDay ? B(Paper, 0.7) : None }; Grid.SetColumn(col, i); cols.Children.Add(col);
            // An empty stretch: pressing it adds something there.
            double? spot = null; void Slot0() { var m = spot is { } y ? first * 60 + y / hour * 60 : Math.Max(min, first * 60); spot = null; EditTask(null, date, Shape.ToClock(Math.Min(1410, (int)(m / 30) * 30))); }
            var empty = new Tap(null, $"add something on {Days.PrettyFull(date)}", Slot0, "slot " + date, !many); empty.PointerPressed += (_, e) => spot = e.GetCurrentPoint(area).Position.Y; empty.KeyDown += (_, _) => spot = null; col.Children.Add(empty);
            Accepts(col, $"put it on {Days.Relative(date, today)}", _ => { }, (id, was, _, at) => PutAt(id, was, date, Math.Clamp((int)(At(at).Min / Snap) * Snap, 0, 1425)));
            var lanes = new Lanes(); col.Children.Add(lanes); foreach (var b in plan[i].Blocks.Where(b => b.End > first * 60)) lanes.Add(Held(b, date, i), Y(Math.Max(b.Start, first * 60)), Y(b.End), b.Lane, b.Lanes, many);
        }

        // ------------------------------------------------ carrying and pulling
        FrameworkElement Held(Block b, string date, int col)
        {
            var past = Days.Before(date, today) || date == today && b.End <= min; var el = BlockView(b, Y(b.End) - Y(Math.Max(b.Start, first * 60)), many, past, false, date); if (b.Tail) return el;
            Point? down = null; double grab = 0; var pull = false; var on = false; (int Col, int Start, int End) to = default; DispatcherTimer? rest = null; var length = b.End - b.Start; ScrollViewer? page = null;
            void Show()
            {
                over.Children.Clear(); over.Margin = new(PerDay() * to.Col, 0, area.ActualWidth - PerDay() * (to.Col + 1), 0); over.Add(BlockView(b with { Start = to.Start, End = to.End, Guessed = false }, Y(to.End) - Y(to.Start), many, false, true, date), Y(to.Start), Y(to.End), 0, 1, many);
            }
            void Take(Pointer p) { if (!el.CapturePointer(p)) return; on = true; carrying = true; to = (col, b.Start, b.End); el.Opacity = 0.35; letGo = End; for (DependencyObject? x = area; x is not null && page is null; x = VisualTreeHelper.GetParent(x)) page = x as ScrollViewer; Show(); }
            void End() { rest?.Stop(); down = null; if (!on) return; on = false; carrying = false; letGo = null; over.Children.Clear(); el.Opacity = 1; el.ReleasePointerCaptures(); }
            el.PointerPressed += (_, e) =>
            {
                var p = e.GetCurrentPoint(area); if (!p.Properties.IsLeftButtonPressed) return; down = p.Position; grab = At(p.Position).Min - b.Start; pull = el.ActualHeight > 26 && e.GetCurrentPoint(el).Position.Y > el.ActualHeight - (el.ActualHeight < 42 ? 7 : 11); if (e.Pointer.PointerDeviceType == PointerDeviceType.Mouse) return;
                var finger = e.Pointer; rest = new() { Interval = TimeSpan.FromMilliseconds(320) }; rest.Tick += (_, _) => { rest?.Stop(); if (down is null) return; el.CancelDirectManipulations(); Take(finger); }; rest.Start();
            };
            el.PointerMoved += (_, e) =>
            {
                if (down is not { } was) return; var p = e.GetCurrentPoint(area).Position; var far = Math.Abs(p.X - was.X) + Math.Abs(p.Y - was.Y); if (!on) { if (e.Pointer.PointerDeviceType != PointerDeviceType.Mouse) { if (far > 9) End(); return; } if (far < 5) return; Take(e.Pointer); if (!on) return; }
                var at = At(p); var next = pull ? (col, b.Start, Math.Clamp(Rounded(at.Min, Snap), b.Start + Snap, 1440)) : (at.Col, Math.Clamp(Rounded(at.Min - grab, Snap), first * 60, last * 60 - Snap), 0); if (!pull) next.Item3 = next.Item2 + length; if (next != to) { to = next; Show(); } e.Handled = true;
                // Near an edge the page follows, so a block can go further than what is on screen.
                if (page is null) return; var y = e.GetCurrentPoint(page).Position.Y; if (y > page.ActualHeight - 70) page.ChangeView(null, page.VerticalOffset + 14, null, true); else if (y < Top + 50) page.ChangeView(null, page.VerticalOffset - 14, null, true);
            };
            el.PointerReleased += (_, e) => { var was = on; var end = to; End(); if (!was) return; e.Handled = true; dropped = Environment.TickCount64; if (pull ? end.End != b.End : end != (col, b.Start, b.End)) { if (pull) Pull(b.Task, end.End - b.Start); else PutAt(b.Task.Id, b.Task.Date, days[end.Col], end.Start); } };
            el.PointerCaptureLost += (_, _) => End(); el.PointerCanceled += (_, _) => End();
            el.KeyDown += (_, e) => { if (!Down(VirtualKey.Shift) || e.Key is not (VirtualKey.Up or VirtualKey.Down or VirtualKey.Left or VirtualKey.Right)) return; e.Handled = true; PutAt(b.Task.Id, b.Task.Date, Days.Add(date, e.Key == VirtualKey.Left ? -1 : e.Key == VirtualKey.Right ? 1 : 0), Math.Clamp(b.Start + (e.Key == VirtualKey.Up ? -Snap : e.Key == VirtualKey.Down ? Snap : 0), 0, 1440 - Snap)); };
            return el;
        }

        area.Children.Add(cols); if (inView) { var line = Columns(); line.ColumnDefinitions.RemoveAt(0); line.IsHitTestVisible = false; var red = new Border { Height = 3, CornerRadius = new(2), Background = B(Red), VerticalAlignment = VerticalAlignment.Top, Margin = new(0, Y(min) - 1.5, 0, 0) }; Grid.SetColumn(red, Array.IndexOf(days, today)); line.Children.Add(red); area.Children.Add(line); }
        area.Children.Add(over); all.Children.Add(Row(0, hours, Fill(area)).At(0, 9)); return all;
    }
    /// The press that ends a carry is not a press on the block.
    long dropped;
    void PutAt(string id, string from, string to, int min) => Store.Do(d => d.MoveTaskToDay(id, from, to, Saved.NewId(), Shape.ToClock(min)), $"moved to {(to == today ? "" : Say.Day(to, today) + ", ")}{HourOf(min)}");
    void Pull(PlanTask t, int minutes) => Store.Do(d => d.SetTaskLength(t.Id, t.Date, minutes, Saved.NewId()), $"now {Days.HowLong(minutes)} long");

    /// One thing in the hours. What happens by itself is drawn as paper, what needs doing as a sticker.
    FrameworkElement BlockView(Block b, double height, bool narrow, bool past, bool held, string on)
    {
        var t = b.Task; var c = Of(t.Cat); var h = Math.Max(22, height - 3); var small = h < 42; var ink = t.Done ? Said : Word; string start = HourOf(b.Start), times = b.Tail ? $"until {Days.Clock(t.EndTime!)}" : b.Guessed ? start : Days.TimeRange(Shape.ToClock(b.Start), Shape.ToClock(b.End));
        var title = T(t.Title, F.Heavy, narrow ? 12.5 : 14.5, ink, lines: small ? 0 : Math.Max(1, (int)((h - 24) / 17)), tall: 1.2).Struck(t.Done); var says = small && narrow ? null : T(narrow ? b.Tail ? times : start : times + (!small && !b.Guessed && !b.Tail ? $" · {Days.HowLong(b.End - b.Start)}" : "") + (!small && t.Session is not null ? " · planned time" : ""), F.Bold, narrow ? 11 : 12.5, t.Done ? Said : Kit.Title);
        var steps = !narrow && t.Steps.Count > 0 && h > 74 ? Aside($"{t.Steps.Count(s => Rules.StepDone(t, s))} of {t.Steps.Count} steps", 14.5) : null; FrameworkElement words = small ? Row(7, Fill(title), says).Middle() : Stack(0, title, says, steps); words.Margin = small ? new(6, 0, 6, 0) : narrow ? new(5, 2, 5, 0) : new(9, 4, 9, 0); if (!small) words.VerticalAlignment = VerticalAlignment.Top;
        // A narrow column has room for a tick only under the title, beside the time.
        var ticks = !t.Fixed && !b.Tail && !held && (narrow ? h >= 40 && b.Lanes == 1 : h >= 26); Button? tick = null; if (ticks)
        {
            double s = narrow ? 17 : small ? 20 : 27; tick = Tick(t.Done, $"mark {t.Title} as {(t.Done ? "not done" : "done")}", $"tick {t.Id} {on}", () => Toggle(t), c, s, line: narrow ? 2 : 2.5); tick.VerticalAlignment = small ? VerticalAlignment.Center : narrow ? VerticalAlignment.Bottom : VerticalAlignment.Top; tick.HorizontalAlignment = HorizontalAlignment.Right; tick.Margin = narrow ? new(0, 0, -1, -1) : small ? new(0, 0, 2, 0) : new(0, 3, 4, 0); if (!narrow) words.Margin = new(words.Margin.Left, words.Margin.Top, s + 12, 0);
        }
        var tap = new Tap(words, $"edit {t.Title}, {times}", () => { if (Environment.TickCount64 - dropped > 250) EditTask(t.Id, t.Date); }, $"block {t.Id}{(t.Repeat is null ? "" : on)}", hand: true);
        var quiet = t.Done || t.Fixed; var color = quiet ? Faint : c.Color; double r = h < 34 ? 9 : 14; var g = new Grid { CornerRadius = new(r), Background = B(quiet ? Sunk : c.Soft), Opacity = past && t is { Done: false, Fixed: true } && !held ? 0.92 : 1, Children = { new Border { Width = narrow ? 4 : 6, HorizontalAlignment = HorizontalAlignment.Left, Background = B(color) }, tap.At(narrow ? 4 : 6) } }; if (tick is not null) g.Children.Add(tick);
        if (!b.Tail && h >= 42) g.Children.Add(new Border { Width = 22, Height = 3, CornerRadius = new(2), Background = B(Ink, 0.35), HorizontalAlignment = HorizontalAlignment.Center, VerticalAlignment = VerticalAlignment.Bottom, Margin = new(0, 0, 0, 3), IsHitTestVisible = false });
        var edge = quiet ? Hair : Mix(c.Color, 0.45, c.Soft); g.Children.Add(new Rectangle { RadiusX = r, RadiusY = r, Stroke = B(t.Session is null ? edge : c.Color), StrokeThickness = 2, StrokeDashArray = t.Session is null ? null : [3, 2], IsHitTestVisible = false }); FrameworkElement el = g;
        if (held) el = new Grid { Children = { new Border { Background = Shade, CornerRadius = new(r), Margin = new(4, 5, -4, -5) }, g } }; else if (focused is not null && Rules.RowId(focused).Task == Rules.RowId(t.Id).Task) { el = new Grid { Children = { new Border { Background = B(Glow), CornerRadius = new(r + 4), Margin = new(-4) }, g } }; el.Loaded += (_, _) => el.StartBringIntoView(new() { VerticalAlignmentRatio = 0.4 }); }
        ToolTipService.SetToolTip(tap, $"{t.Title} · {times}"); return el;
    }
    /// What has no place in the hours: whenever, all day, several days, or due.
    FrameworkElement LooseRow(PlanTask t, string date, bool narrow)
    {
        var c = Of(t.Cat); var quiet = t.Done || t.Fixed; var says = Say.When(t, date); says = says == "any time" ? "" : says.StartsWith("any time · about ") ? "about " + says["any time · about ".Length..] : says;
        var words = new Tap(Row(8, Fill(T(t.Title, F.Heavy, narrow ? 12 : 14, t.Done ? Said : Word).Struck(t.Done)), narrow || says == "" ? null : T(says, F.Bold, 12.5, Said)), $"edit {t.Title}", () => EditTask(t.Id, t.Date), $"loose {t.Id} {date}", hand: true) { MinHeight = narrow ? 24 : 40 };
        var row = Box(Row(narrow ? 4 : 8, t.Fixed || narrow ? null : Tick(t.Done, $"mark {t.Title} as {(t.Done ? "not done" : "done")}", $"tick {t.Id} {date}", () => Toggle(t), c, 22, line: 2.5), t.Due && narrow ? Icon("flag", 11, c.Ink, 3) : null, Fill(words)), quiet ? Sunk : c.Soft, narrow ? 9 : 13, narrow ? new(4, 0, 4, 0) : new(8, 0, 8, 0), 2, ink: quiet ? Hair : Mix(c.Color, 0.45, c.Soft));
        ToolTipService.SetToolTip(row, $"{t.Title} · {Say.When(t, date)}"); if (!t.Fixed) Draggable(row, t, date); return row;
    }
}

/// Blocks by the minute they start and end, side by side where they overlap.
public sealed partial class Lanes : Panel
{
    readonly Dictionary<UIElement, (double Top, double End, int Lane, int Of, bool Narrow)> at = [];
    public void Add(UIElement el, double top, double end, int lane, int of, bool narrow) { at[el] = (top, end, lane, of, narrow); Children.Add(el); }
    static Rect Spot((double Top, double End, int Lane, int Of, bool Narrow) p, double w) { var each = w / p.Of; double side = p.Narrow ? 2 : 4; return new(each * p.Lane + side, p.Top + 1, Math.Max(4, each - side * 2 + (p.Narrow ? 0 : 1)), Math.Max(22, p.End - p.Top - 3)); }
    protected override Size MeasureOverride(Size room) { var w = double.IsInfinity(room.Width) ? 300 : room.Width; foreach (var c in Children) { var r = Spot(at[c], w); c.Measure(new(r.Width, r.Height)); } return new(0, 0); }
    protected override Size ArrangeOverride(Size size) { foreach (var c in Children) c.Arrange(Spot(at[c], size.Width)); return size; }
}
