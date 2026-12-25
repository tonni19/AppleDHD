using Microsoft.UI.Xaml;
using Microsoft.UI.Xaml.Automation;
using Microsoft.UI.Xaml.Controls;
using Microsoft.UI.Xaml.Input;
using Microsoft.UI.Xaml.Media;
using Microsoft.UI.Xaml.Shapes;
using Windows.Foundation;
using Windows.System;
using static AppleDHD.Kit;
using Path = Microsoft.UI.Xaml.Shapes.Path;

namespace AppleDHD;

/// The first walk around: one thing at a time, lifted out of the dimmed window with a sentence or two about it.
public sealed partial class MainWindow
{
    sealed record Stop(string? At, string Title, string Text, double Round = 24);
    bool touring; int step;
    List<Stop> Stops() => [.. new Stop[]
    {
        new(null, "hi, welcome to appledhd", "a planner that lives on your own computer. let's take a quick look around, one thing at a time. it takes less than a minute."),
        new("now", "start here", "one thing to do now, so there is nothing to choose. start it with a timer, put it off, or ask for another.", 32),
        new("calendar", "your month", DayBeside ? "pick any day and it opens next to the month. switch to a week when you want more detail, and drag a task to move it to another day." : "press any day to see what's on it. the dots are your tasks, and a day takes its colour from whatever sits at the top.", 32),
        new("today", DayBeside ? "the day" : "the rest of today", DayBeside ? "everything on the day you picked. add to it by typing the way you would say it, like “essay friday 5pm”." : "what is coming, by the clock, with the free time in between. press a circle when something is done.", 32),
        new("add", "add anything", Labels ? "add a task, an exam or a reminder from any page. the N key does the same." : "press the apple to add a task, an exam or a reminder. type it the way you would say it, like “essay due friday, takes 3 hours”.", Labels ? 26 : 40),
        new("tabs", "your other pages", Side ? "goals, cycle, budget and notes each have a page of their own. the one you're on stands out." : "the calendar, two pages you pick yourself, and everything else under more, settings too.", Side ? 24 : 32),
        new("streak", "your streak", "do one thing in the app each day, like adding or ticking something off, and your flame keeps growing. a day off does not put it out.", 32),
        new("settings", "make it yours", "hide what you don't use and change how it looks. " + (Cloud.Can ? "sign in there to have the same planner on your phone and tablet." : "everything stays on this computer, so back it up now and then from here.")),
        new(null, "you're all set", "a good first step: add one small thing for today."),
    }.Where(s => s.At is null || marks.ContainsKey(s.At))];

    void StartTour() { if (Here.Name != "home") Select("home"); touring = true; step = 0; Speak(); ShowStop(); }
    void Finish() { if (!touring) return; touring = false; guide.Children.Clear(); Store.Set(s => s with { GuideSeen = true }); host.Focus(FocusState.Programmatic); }
    void TourKey(KeyRoutedEventArgs e) { if (e.Key == VirtualKey.Right) Move(1); else if (e.Key == VirtualKey.Left) Move(-1); else return; e.Handled = true; }
    void Move(int by) { var to = step + by; if (to < 0 || to >= Stops().Count) return; step = to; ShowStop(); }

    void ShowStop()
    {
        if (!touring) return; var all = Stops(); step = Math.Min(step, all.Count - 1); var s = all[step]; bool begin = step == 0, end = step == all.Count - 1; guide.Children.Clear(); double W = root.ActualWidth, H = root.ActualHeight; Rect? hole = null;
        if (s.At is not null) { var el = marks[s.At]; el.StartBringIntoView(new() { AnimationDesired = false }); root.UpdateLayout(); var r = el.TransformToVisual(root).TransformBounds(new(0, 0, el.ActualWidth, el.ActualHeight)); double x = Math.Max(4, r.X - 7), y = Math.Max(4, r.Y - 7); hole = new(x, y, Math.Max(10, Math.Min(W - 4, r.Right + 7) - x), Math.Max(10, Math.Min(H - 4, r.Bottom + 7) - y)); }
        var dim = new GeometryGroup { FillRule = FillRule.EvenOdd, Children = { new RectangleGeometry { Rect = new(0, 0, W, H) } } }; var shade = new Grid { Background = None }; guide.Children.Add(shade);
        if (hole is { } o) { var rr = Math.Min(s.Round, Math.Min(o.Width, o.Height) / 2); dim.Children.Add(Rounded(o, rr)); shade.Children.Add(new Path { Data = dim, Fill = B(Kit.On.Veil, 0.6) }); shade.Children.Add(new Rectangle { Width = o.Width + 6, Height = o.Height + 6, RadiusX = rr + 3, RadiusY = rr + 3, Stroke = B(Glow), StrokeThickness = 3, HorizontalAlignment = HorizontalAlignment.Left, VerticalAlignment = VerticalAlignment.Top, Margin = new(o.X - 3, o.Y - 3, 0, 0) }); }
        else shade.Children.Add(new Path { Data = dim, Fill = B(Kit.On.Veil, 0.6) });
        var skip = Btn(T("skip", F.Heavy, 14, Said).At(12, 0, 12, 0), "skip the tour", Finish, "Quiet", radius: 12); skip.Height = 40; Button Second(string text, Action act) => Big(text, Paper, Said, act, 44, 14.5, radius: 15).Pad(14); Button First(string text, Action act) => Big(text, Red, OnRed, act, 44, 15, radius: 15).Pad(18);
        var dots = Row(5, [.. Enumerable.Range(0, all.Count).Select(i => new Spot(new Border { Width = i == step ? 18 : 8, Height = 8, CornerRadius = new(4), Background = B(i <= step ? Red : Hair), VerticalAlignment = VerticalAlignment.Center }, false))]); dots.HorizontalAlignment = HorizontalAlignment.Left; AutomationProperties.SetName(dots, $"step {step + 1} of {all.Count}"); var next = end ? First("add something", () => { Finish(); EditTask(null, today); }) : First(begin ? "show me" : "next", () => Move(1));
        var card = Box(Stack(8, Row(10, begin || end ? Art("logo", 42) : null, Fill(T(s.Title, F.Show, 20, tall: 1.2).Head(2)), end ? null : skip), T(s.Text, F.Bold, 15, Word, true, tall: 1.45).At(0, 0, 0, 7), Row(9, Fill(begin && Cloud.Can && !Cloud.In ? Elsewhere() : begin || end ? new Grid() : dots), begin || end ? null : Second("back", () => Move(-1)), end ? Second("look around", Finish) : null, next)), Card, 26, new(16, 13, 16, 15), 2.5, new(4, 5), Ink);
        var w = Math.Min(430, W - 32); card.Width = w; card.HorizontalAlignment = HorizontalAlignment.Left; card.VerticalAlignment = VerticalAlignment.Top; card.TabFocusNavigation = KeyboardNavigationMode.Cycle; AutomationProperties.SetName(card, s.Title); card.Measure(new(w, double.PositiveInfinity)); var h = card.DesiredSize.Height; double left = (W - w) / 2, top = (H - h) / 2;
        if (hole is { } a)
        {
            // Beside a narrow thing, under or over what leaves room for it, and otherwise on whichever side has the space.
            double across = Math.Clamp(a.X + a.Width / 2 - w / 2, 14, Math.Max(14, W - w - 18)), down = Math.Clamp(a.Y + a.Height / 2 - h / 2, 14, Math.Max(14, H - h - 18)), rightOf = a.Right + 16, leftOf = a.X - 18 - w, below = a.Bottom + 16, above = a.Y - 18 - h;
            (left, top) = a.Width < W * 0.3 && rightOf + w < W - 12 ? (rightOf, down) : below + h < H - 12 ? (across, below) : above > 12 ? (across, above) : rightOf + w < W - 12 ? (rightOf, down) : leftOf > 12 ? (leftOf, down) : (across, H - h - 20);
        }
        card.Margin = new(left, top, 0, 0); guide.Children.Add(card); next.Loaded += (_, _) => next.Focus(FocusState.Programmatic); Motion.Enter(card, 10, 220);
    }
    /// Somebody who has a planner on another device wants that one here, not a tour.
    Button Elsewhere() { var b = Btn(T("i have it on another device", F.Heavy, 14, RedInk).At(6, 0, 6, 0), "i have it on another device, sign in with google", () => { Finish(); Go("settings"); _ = Cloud.SignIn(); }, "Quiet", radius: 12); b.Height = 44; b.HorizontalAlignment = HorizontalAlignment.Left; return b; }
    static PathGeometry Rounded(Rect r, double k)
    {
        var f = new PathFigure { StartPoint = new(r.X + k, r.Y), IsClosed = true }; void L(double x, double y) => f.Segments.Add(new LineSegment { Point = new(x, y) }); void A(double x, double y) => f.Segments.Add(new ArcSegment { Point = new(x, y), Size = new(k, k), SweepDirection = SweepDirection.Clockwise });
        L(r.Right - k, r.Y); A(r.Right, r.Y + k); L(r.Right, r.Bottom - k); A(r.Right - k, r.Bottom); L(r.X + k, r.Bottom); A(r.X, r.Bottom - k); L(r.X, r.Y + k); A(r.X + k, r.Y); return new PathGeometry { Figures = { f } };
    }
}
