using System.Runtime.InteropServices;
using Microsoft.UI.Xaml;
using Microsoft.UI.Xaml.Automation;
using Microsoft.UI.Xaml.Controls;
using Microsoft.UI.Xaml.Media;
using Microsoft.UI.Xaml.Shapes;
using static AppleDHD.Kit;

namespace AppleDHD;

/// What to do now. A list asks for a decision before anything can start; this makes the decision and leaves the way out open: start it, put it off without fuss, or see another.
public sealed partial class MainWindow
{
    /// Rows waved away today, so the card offers something else.
    HashSet<string> passed = [];
    /// The row the "not now" choices are open for.
    string puttingOff = "";
    NowState OnNow => Plan.Now(D.Tasks, today, now, D.Timer, passed);

    // ------------------------------------------------------------ what can be done with the task in hand
    /// Ticking what the timer runs for ends the timer too, with its time kept.
    static Planner Halted(Planner d, string id) => d.Timer?.TaskId == id ? d.StopTimer(Days.Now()) : d;
    void Finished(PlanTask t) { Store.Do(d => Halted(d, t.Id).ToggleTask(t.Id, t.Date), "done. nicely done."); if (Here.Name == "focus") Pop(); }
    void StopTimer() { Store.Do(d => d.StopTimer(Days.Now()), "time logged"); if (Here.Name == "focus") Pop(); }
    void Longer() => Store.Do(d => d.ExtendTimer(5, Days.Now()));
    void Begin(PlanTask t) { puttingOff = ""; Store.Do(d => d.StartWork(t.Id, t.Date, Plan.TimerLength(t), Days.Now())); if (!DayBeside) Go("focus"); }
    void Another(PlanTask t) { puttingOff = ""; WaveAway(t.Id); Draw(); }
    void WaveAway(string id)
    {
        // Everything has been waved away once: start again from the top, with anything but this one.
        HashSet<string> all = [.. passed, id]; var again = Plan.Now(D.Tasks, today, now, null, all); passed = again is { Kind: "pick", Task: { } n } && !all.Contains(n.Id) ? all : [id];
    }
    void PutOff(PlanTask t, string when)
    {
        puttingOff = "";
        if (when == "tomorrow") { Store.Do(d => Halted(d, t.Id).MoveTaskToDay(t.Id, t.Date, Days.Add(today, 1), Saved.NewId()), "moved to tomorrow"); return; }
        if (when == "someday") { Store.Do(d => t.Session is not null ? Halted(d, t.Id).DeleteTask(t.Id) : Halted(d, t.Id).KeepForSomeday(t.Id, t.Date), t.Session is not null ? "planned time removed" : t.Repeat is not null ? "skipped for today" : "kept for some day"); return; }
        // Something with a time moves to the next free stretch from now; anything else simply waits further down.
        if (t.Time is { } at && !t.Due)
        {
            var own = Rules.RowId(t.Id).Task; var length = Shape.Length(t) ?? Plan.Point; var from = Math.Max(Days.Now(), Days.At(today, at) + length * 60000.0);
            if (Plan.NextFree([.. D.Tasks.Where(x => x.Id != own)], length, S, from) is { } free && free.Date == today) { Store.Do(d => Halted(d, t.Id).MoveTaskToDay(t.Id, t.Date, today, Saved.NewId(), free.Time), $"moved to {Days.Clock(free.Time)}"); return; }
        }
        WaveAway(t.Id); Draw(); Tell("fine. it waits further down.");
    }

    // ------------------------------------------------------------ the card
    static TextBlock Low1(string text, double size = 14) => T(text, F.Bold, size, Said, true, tall: 1.35);
    static string HourOf(int min) => Days.Clock(Shape.ToClock(min));

    /// The first thing on the page and the only card with a colour of its own: wherever you look first, this is what to do.
    FrameworkElement NowCard()
    {
        var n = OnNow; var busy = n.Task is { Fixed: false }; var body = n.Kind == "timing" && n.Task is not null && D.Timer is { } timer ? Timing(n.Task, timer) : busy && n.Kind != "soon" ? Offer(n, n.Task!) : Resting(n);
        var card = Stand(body, new(14, 12, 14, 12), busy ? Lit : Card); AutomationProperties.SetName(card, "right now"); return Mark("now", card);
    }

    FrameworkElement Offer(NowState n, PlanTask t)
    {
        var min = Days.MinuteOf(now); var step = Rules.NextStep(t); int? room = n.Until - min;
        var when = Say.When(t) + (n.Kind == "now" && room is { } l ? $" · {Days.HowLong(l)} left" : n.Kind == "pick" && n.Next is { } next && room is { } u ? $" · {Days.HowLong(u)} until {next.Task.Title}" : "");
        var words = Btn(Stack(3, T(t.Title, F.Show, 25, Word, true, tall: 1.15).Head(2), Low1(when)), $"edit {t.Title}", () => EditTask(t.Id, t.Date), "Still", "now words");
        var first = step is null ? null : Btn(Box(Row(10, Square(false), Fill(Stack(0, Aside(t.Steps[0].Id == step.Id ? "just the first step" : "the next step", 14.5), T(step.Text, F.Heavy, 15.5, Word, true)))), Paper, 16, new(12, 7, 12, 8)), $"tick off the step {step.Text}", () => Store.Do(d => d.ToggleStep(t.Id, step.Id, t.Date)), "Still", "now step");
        var act = Cols(10, (1.5, Big($"start · {Days.HowLong(Plan.TimerLength(t))}", Red, OnRed, () => Begin(t), 54, 17, "play", key: "now start")), (1, Big("done", Paper, Green.Ink, () => Finished(t), 54, 17, "check", key: "now done")));
        FrameworkElement ways; if (puttingOff == t.Id)
            ways = Flow(7, Way("later today", "today"), Way("tomorrow", "tomorrow"), Way("some day", "someday"), Quiet("close", "never mind", () => { puttingOff = ""; Draw(); }, 15));
        else
        {
            var g = Row(0, Link("not now", "clock", () => { puttingOff = t.Id; Draw(); }), Fill(new Grid()), n.Others > 0 ? Link("show me another", "refresh", () => Another(t)) : null); g.Margin = new(-6, -4, -6, -6); ways = g;
        }
        UIElement Way(string text, string to) => ChipBtn(text, Paper, Kit.Title, () => PutOff(t, to), size: 14, key: "off " + to);
        return Stack(12, Stack(0, Aside(n.Kind == "now" ? "right now" : n.Next is not null ? "a good one for now" : "when you are ready", 18), words), first, act, ways);
    }
    /// A small square to tick, for steps and lines.
    static Border Square(bool on, double size = 22) => new() { Width = size, Height = size, CornerRadius = new(size / 3), BorderBrush = B(on ? Kit.Pressed(Green.Color).Ink : Edge), BorderThickness = new(2), Background = B(on ? Green.Color : Paper), VerticalAlignment = VerticalAlignment.Center, Child = on ? Icon("check", size * 0.55, Green.OnSolid, 3.6) : null };

    // ------------------------------------------------------------ the timer
    static string Digits(double seconds) { var s = (long)Math.Max(0, seconds); return $"{(s >= 3600 ? $"{s / 3600}:" : "")}{s / 60 % 60:00}:{s % 60:00}"; }
    /// Where a running timer stands. Worked out from the clock, so a sleeping computer cannot fall behind.
    static (double Gone, bool Up, double Part, double Shown) Run(WorkTimer t)
    {
        var gone = Math.Max(0, (Days.Now() - t.StartedAt) / 1000); if (t.Minutes is not { } m) return (gone, false, 1, gone); var all = m * 60.0; var up = gone >= all; return (gone, up, Math.Max(0, 1 - gone / all), up ? gone : all - gone);
    }
    /// Keeps something true every second for as long as it is on the page.
    T Live<T>(T el, Action say) where T : FrameworkElement
    {
        say(); var tick = DispatcherQueue.CreateTimer(); tick.Interval = TimeSpan.FromSeconds(1); tick.Tick += (_, _) => say(); el.Loaded += (_, _) => tick.Start(); el.Unloaded += (_, _) => tick.Stop(); return el;
    }
    /// The time a timer shows, kept to one width so it does not jump about.
    TextBlock Elapsed(WorkTimer timer, F face, double size, string ink) { var t = T("", face, size, ink, tall: 1.15); return Live(t, () => t.Text = Digits(Run(timer).Shown)); }

    /// Time as a shape: the coloured part is what is left, and it shrinks, so how much remains can be seen without a sum.
    Grid Ring(WorkTimer timer, double size, UIElement inside)
    {
        double thick = size * 0.09, wide = size * 0.93, around = Math.PI * (wide - thick) / thick; Ellipse Round(double d, string? fill, string? line = null) => new() { Width = d, Height = d, Fill = fill is null ? null : B(fill), Stroke = line is null ? null : B(line), StrokeThickness = line is null ? 0 : thick, HorizontalAlignment = HorizontalAlignment.Center, VerticalAlignment = VerticalAlignment.Center };
        var left = Round(wide, null, Red); left.RenderTransformOrigin = new(0.5, 0.5); left.RenderTransform = new RotateTransform { Angle = -90 };
        Live(left, () => { var s = Run(timer); var part = s.Up ? 0 : s.Part; left.Opacity = part <= 0 ? 0 : 1; left.StrokeDashArray = [Math.Max(0.01, around * part), around * 2]; });
        var g = new Grid { Width = size, Height = size, Children = { Round(size * 0.99, Ink), Round(size * 0.71, Paper), Round(wide, null, Sunk), left, inside } }; ((FrameworkElement)inside).HorizontalAlignment = HorizontalAlignment.Center; ((FrameworkElement)inside).VerticalAlignment = VerticalAlignment.Center; return g;
    }

    FrameworkElement Timing(PlanTask t, WorkTimer timer)
    {
        var s = Run(timer); var step = Rules.NextStep(t); void Open() => Go("focus");
        var ring = Btn(Ring(timer, 104, Elapsed(timer, F.Show, 20, Word)), "open the timer by itself", Open, "Still", "now ring", radius: 52).Sized(104, 104);
        var words = Btn(Stack(0, Aside(s.Up ? "time is up. how is it going?" : "you are on it", 18, wrap: true), T(t.Title, F.Show, 21, Word, true, tall: 1.15).Head(2), step is null ? null : Low1(step.Text).At(0, 3)), $"{t.Title}, open the timer", Open, "Still", "now words"); words.VerticalAlignment = VerticalAlignment.Center;
        return Stack(13, Row(14, ring, Fill(words)), Cols(9, (1.2, Big("done", Green.Solid, Green.OnSolid, () => Finished(t), 54, 17, "check", key: "now done")), (1, Big("5 more", Paper, Kit.Title, Longer, 54, 15.5, key: "now more")), (1, Big("stop here", Paper, Kit.Title, StopTimer, 54, 15.5, key: "now stop"))));
    }

    /// A class, a wait, or an empty day: nothing is asked, so nothing shouts.
    FrameworkElement Resting(NowState n)
    {
        var min = Days.MinuteOf(now); var t = n.Task; var until = n.Until ?? min; var wait = until - min;
        var over = n.Kind switch { "now" => "right now", "soon" => wait <= 10 ? $"in {Days.HowLong(wait)}. time to get ready" : $"free for {Days.HowLong(wait)}, then", "clear" => "all done", _ => "a clear day" };
        var line = n.Kind switch { "now" => $"until {HourOf(until)} · {Days.HowLong(wait)} left{(n.Next is { } x ? $", then {x.Task.Title}" : "")}", "soon" => $"starts at {HourOf(until)}", "clear" => "nothing is waiting for you today. rest counts too.", _ => "nothing planned today. add something small, or leave it free." };
        var words = Btn(Stack(1, Aside(over, 18, wrap: true), t is null ? null : T(t.Title, F.Show, 22, Word, true, tall: 1.15).Head(2), Low1(line)), t is null ? $"{over}. {line}" : $"{over}: {t.Title}", () => { if (t is null) EditTask(null, today); else EditTask(t.Id, t.Date); }, "Still", "now words"); words.VerticalAlignment = VerticalAlignment.Center;
        return Row(13, Art(n.Kind == "clear" ? "logo" : "today", 54, 2, 2), Fill(words)).Tall(54);
    }

    // ------------------------------------------------------------ one thing and nothing else
    PlanTask? Timed => D.Timer is { TaskId: { } id } t ? Rules.On(D.Tasks, t.Date ?? today).FirstOrDefault(x => x.Id == id) ?? D.Tasks.FirstOrDefault(x => x.Id == Rules.RowId(id).Task) : null;
    FrameworkElement FocusPage()
    {
        var t = Timed!; var timer = D.Timer!; var s = Run(timer); var flat = mode == Mode.Low; var size = flat ? 190.0 : 268.0; const string calm = "only this. everything else can wait.";
        var ring = Ring(timer, size, Stack(4, Elapsed(timer, F.Show, flat ? 36 : 50, Word).Mid(), Aside(s.Up ? "so far" : timer.Minutes is null ? "and counting" : "left", 17).Mid())); ring.HorizontalAlignment = HorizontalAlignment.Center;
        var title = T(t.Title, F.Show, 27, Word, true, tall: 1.15).Head(2); var says = Aside(s.Up ? $"that was {Days.HowLong(timer.Minutes ?? 0)}. carry on, or call it done?" : t.Note?.Split('\n')[0] ?? calm, 18, wrap: true); if (!flat) { title.Mid(); says.Mid(); }
        var steps = Stack(7, [.. t.Steps.Select(x => { var done = Rules.StepDone(t, x); return Btn(Box(Row(11, Square(done, 24), Fill(T(x.Text, F.Heavy, 15.5, done ? Said : Word, true).Struck(done))), done ? Sunk : Paper, 16, new(13, 9, 13, 10), done ? 0 : 2), $"{x.Text}, {(done ? "ticked" : "not ticked")}", () => Store.Do(d => d.ToggleStep(t.Id, x.Id, t.Date)), "Still", "step " + x.Id, radius: 16); })]);
        var add = Seat(Kept("step", () => { TextBox box = null!; void Put() { if (box.Text.Trim() is not { Length: > 0 } text || Timed is not { } on) return; box.Text = ""; Store.Do(d => d.AddStep(on.Id, new(Saved.NewId(), text, null))); } box = Field("", t.Steps.Count > 0 ? "another step" : "what is the first tiny step?", "add a step", null, 46, Put, F.Bold, 15, 15); return Row(8, Fill(box), IconBtn("plus", "add this step", Put, 46, 17, Green.Soft, Green.Ink, 15)); }));
        var act = Cols(10, (1.4, Big("done", Green.Solid, Green.OnSolid, () => Finished(t), 58, 17, "check", 19, "now done")), (1, Big("5 more", Paper, Kit.Title, Longer, 58, 16, radius: 19, key: "now more")), (1, Big("stop here", Paper, Kit.Title, StopTimer, 58, 16, radius: 19, key: "now stop")));
        // A low window has no room for the buttons under the steps: there they come first, so ending is never out of sight.
        var words = flat ? Stack(0, title, says.At(0, 3, 0, 12), act.At(0, 0, 0, 14), steps.At(0, 0, 0, t.Steps.Count > 0 ? 10 : 0), add) : Stack(0, title, says.At(0, 5, 0, 18), steps.At(0, 0, 0, t.Steps.Count > 0 ? 10 : 0), add, act.At(0, 20), Aside("stopping keeps the time you put in").Mid().At(0, 12)); words.VerticalAlignment = VerticalAlignment.Center; if (flat) ring.VerticalAlignment = VerticalAlignment.Top;
        FrameworkElement body = flat ? Row(30, ring, Fill(words)) : Stack(20, ring, words); body.VerticalAlignment = VerticalAlignment.Center; var hold = new Grid { MinHeight = Math.Max(0, root.ActualHeight - 190), Children = { body } };
        return Screen("focus", Paper, Header("one thing", null, Kit.Notes, Back1), hold, flat ? 760 : 460);
    }
    void Back1() { if (stack.Count > 1) Pop(); else Select("home"); }

    [LibraryImport("kernel32.dll")] private static partial uint SetThreadExecutionState(uint flags);
    bool awake;
    /// The screen stays on while the timer has the page to itself.
    void Awake(bool on) { if (on == awake) return; awake = on; _ = SetThreadExecutionState(on ? 0x80000002 : 0x80000000); }
}
