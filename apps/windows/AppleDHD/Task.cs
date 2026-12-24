using Microsoft.UI.Xaml;
using Microsoft.UI.Xaml.Automation;
using Microsoft.UI.Xaml.Controls;
using Microsoft.UI.Xaml.Input;
using static AppleDHD.Kit;

namespace AppleDHD;

/// Adding or changing a task. Three questions are on the form: what, when, how urgent. Everything else waits behind a button that also says what it holds, so the form is short to look at and still has it all.
/// What the title says about the time fills the form in as it is typed, and anything set by hand is never overruled.
public sealed partial class MainWindow
{
    static readonly (int? Value, string Label)[] Reminds = [(null, "none"), (0, "on time"), (10, "10 min"), (30, "30 min"), (60, "1 hour"), (1440, "1 day")];
    static readonly (string? Every, string Label)[] Repeats = [(null, "never"), ("day", "daily"), ("week", "weekly"), ("month", "monthly")];
    static readonly (string Key, string Name, string Says)[] Kinds = [("time", "at a time", "it starts and ends"), ("any", "any time", "just that day"), ("due", "due by", "finished before then"), ("someday", "some day", "no date yet")];
    static readonly int[] Lengths = [15, 30, 60, 120], Efforts = [5, 15, 30, 60, 120], Works = [60, 120, 240];
    static string KindOf(Draft d) => d.Someday ? "someday" : d.Due ? "due" : d.Time is not null ? "time" : "any";
    /// Where something ends that lasts this long, past midnight if need be.
    static Draft Lasting(Draft d, int minutes) { var end = Shape.ToMin(d.Time ?? "09:00") + minutes; return d with { EndTime = Shape.ToClock(end), EndDate = end >= 1440 ? Days.Add(d.Date, end / 1440) : null }; }
    static Draft DraftOf(PlanTask t) => new() { Id = t.Id, Title = t.Title, Cat = t.Cat, Date = t.Date, Time = t.Time, Note = t.Note ?? "", Remind = t.Remind, Repeat = t.Repeat, EndDate = t.EndDate, EndTime = t.EndTime, Due = t.Due, Effort = t.Effort, Fixed = t.Fixed, Someday = t.Someday, Steps = t.Steps };

    /// Opens a task from any row that stands for it: one turn of a repeating one, or a session planned for it.
    void EditTask(string? id, string date, string? time = null)
    {
        if (sheets.Any(s => s.Name == "task")) return; var old = id is null ? null : D.Tasks.FirstOrDefault(t => t.Id == Rules.RowId(id).Task); if (id is not null && old is null) return; var editing = old is not null;
        var turn = old?.Repeat is null ? null : Rules.StartOf(old, date); var b = old is not null ? DraftOf(old) : new Draft { Date = date, Time = time }; if (time is not null && !editing) b = Lasting(b, 60) is { EndDate: null } hour ? hour : b with { EndTime = "23:59" };
        var hand = new HashSet<string>(); if (time is not null) { hand.Add("Time"); hand.Add("Date"); } var words = !editing; var folds = new HashSet<string>(); string? unfolded = null; if (b.Steps.Count > 0) folds.Add("steps"); if (b.Note != "") folds.Add("note"); var step = ""; var was = ""; Sheet s = null!; Button save = null!; Button? other = null;

        Heard? Hears() => editing ? null : AppleDHD.Words.Read(b.Title, today) is { Found: true } h ? h : null; string Mark0(Heard? h) => $"{h is null}{(h is null ? "" : string.Join('|', h.Date, h.Time, h.Cat, h.EndDate, h.EndTime, h.Due, h.Effort, h.Someday, h.Repeat is { } r ? Say.Repeats(r, today) : ""))}{b.Title.Trim() == ""}";
        /// The form as it stands: what was set, and what the words say about the fields nobody has set by hand.
        Draft Now0()
        {
            var x = b; bool Free(string k) => !hand.Contains(k);
            if (words && Hears() is { } h)
            {
                void Clock(string? a, string? z) { if (Free("Time")) x = x with { Time = a }; if (Free("EndTime")) x = x with { EndTime = z }; }
                if (h.Someday) { if (Free("Someday")) x = x with { Someday = true }; Clock(null, null); if (Free("EndDate")) x = x with { EndDate = null }; }
                if (h.Date is not null) { if (Free("Date")) x = x with { Date = h.Date }; if (Free("EndDate")) x = x with { EndDate = h.EndDate }; Clock(h.Time, h.EndTime); } else if (h.Time is not null) Clock(h.Time, h.EndTime);
                if (h.Due) { if (Free("Due")) x = x with { Due = true }; if (Free("EndDate")) x = x with { EndDate = null }; if (Free("EndTime")) x = x with { EndTime = null }; }
                if (h.Effort is not null) { if (Free("Effort")) x = x with { Effort = h.Effort }; if (!h.Due && h.Date is null && h.Time is null) Clock(null, null); } if (h.Repeat is not null && Free("Repeat")) x = x with { Repeat = h.Repeat }; if (h.Cat is not null && Free("Cat")) x = x with { Cat = h.Cat };
            }
            // Something with a time gets the usual reminder unless it was given another.
            return editing || !Free("Remind") ? x : x with { Remind = x.Time is not null && !x.Someday ? S.RemindBy : null };
        }
        /// Once a field is set by hand the rest stay as they were shown, so nothing else jumps.
        void Set(string keys, Func<Draft, Draft> f) { var n = f(Now0()); var set = keys.Split(' '); b = n with { Title = b.Title, Remind = set.Contains("Remind") || hand.Contains("Remind") ? n.Remind : b.Remind }; hand.UnionWith(set); s.Redraw(); }
        void Pick(string k)
        {
            if (k == KindOf(Now0())) return; const string all = "Someday Due Time EndTime EndDate Repeat Fixed";
            if (k == "someday") Set(all, d => d with { Someday = true, Due = false, Time = null, EndTime = null, EndDate = null, Repeat = null }); else if (k == "any") Set("Someday Due Time EndTime", d => d with { Someday = false, Due = false, Time = null, EndTime = null });
            else if (k == "due") Set(all, d => d with { Someday = false, Due = true, Time = null, EndTime = null, EndDate = null, Repeat = null, Fixed = false }); else Set("Someday Due Time EndTime EndDate", d => { var n = d with { Someday = false, Due = false, Time = d.Time ?? "09:00", EndDate = null, EndTime = null }; return d.Effort is { } e ? Lasting(n, e) : n; });
        }
        void AddStep() { if (step.Trim() == "") return; b = b with { Steps = [.. b.Steps, new Step(Saved.NewId(), step.Trim(), null)] }; step = ""; if (s.Kept.TryGetValue("new step", out var f)) ((TextBox)f).Text = ""; s.Redraw(); }
        void Done(bool plan)
        {
            var h = words ? Hears() : null; var x = Now0() with { Title = h?.Title ?? b.Title }; if (x.Title.Trim() == "") return; if (step.Trim() != "") x = x with { Steps = [.. x.Steps, new Step(Saved.NewId(), step.Trim(), null)] }; var id2 = Saved.NewId();
            if (old is null) Store.Do(d => d.AddTask(id2, x, today), draw: false); else Store.Do(d => d.UpdateTask(old.Id, x, id2), draw: false); s.Close();
            // Show where it went, unless it never moved: a series is kept at its first day, and changing one turn of it must not throw the calendar back to there.
            if (!x.Someday && (old is null || old.Date != x.Date && x.Repeat is null)) Chose(x.Date); Draw(); if (plan) FindTime(old?.Id ?? id2); else if (old is null && x.Someday) Tell("kept for some day"); else if (old is null && x.Date != today && !DayBeside) Tell($"added to {Days.Relative(x.Date, today)}");
        }

        FrameworkElement Fold0(string key, string icon, string name, string says, Func<UIElement> body)
        {
            var on = folds.Contains(key); var head = Btn(Row(10, Icon(icon, 17, Said), T(name, F.Heavy, 15, Word), Fill(Right(Aside(says))), Icon(on ? "chevronUp" : "chevronDown", 14, Said, 3)), $"{name}: {says}", () => { if (!folds.Remove(key)) { folds.Add(key); unfolded = key; } s.Redraw(); }, "Quiet", "fold " + key); head.MinHeight = 48; head.Padding = new(12, 0, 12, 0); AutomationProperties.SetItemStatus(head, on ? "open" : "closed");
            var all = Stack(0, head, on ? ((FrameworkElement)body()).At(12, 2, 12, 13) : null);
            // What was just opened may lie under the buttons at the foot: it comes into sight by itself.
            if (unfolded == key) { unfolded = null; all.Loaded += (_, _) => DispatcherQueue.TryEnqueue(Microsoft.UI.Dispatching.DispatcherQueuePriority.Low, () => all.StartBringIntoView(new() { AnimationDesired = false })); }
            return all;
        }
        FrameworkElement Effort(string label, int[] all, Draft x, bool own)
        {
            var e = x.Effort; if (e is { } v0 && !own && !all.Contains(v0)) all = [.. all[..^1].Append(v0).Order()]; var factor = Plan.GuessFactor(D.Tasks); int? longer = factor >= 1.2 && e is { } g ? (int)(Rules.Round(g * factor.Value / 5) * 5) : null; TextBox? box = null;
            if (own) { box = o0.Keep("own", () => { TextBox t = null!; t = Field(e is { } n && !all.Contains(n) ? Rules.Num(n / 60.0) : "", "or", "hours it will take", v => { if (quietOwn) return; var m = Number(v); Set("Effort", d => d with { Effort = m > 0 ? (int)Rules.Round(Math.Clamp(m, 0.25, 200) * 60) : null }); }, 42, face: F.Bold, size: 15, radius: 13); t.Width = 66; t.Padding = new(10, 0, 8, 0); return t; }); }
            return Stack(8, Titled(label, Flow(7, [.. all.Select(m => Kit.Pill(Days.HowLong(m), e == m, () => { if (box is not null) { quietOwn = true; box.Text = ""; quietOwn = false; } Set("Effort", d => d with { Effort = e == m ? null : m }); }, bg: Green.Soft, ink: Green.Ink, key: $"effort {m}")), box, own ? Aside("hours") : null])),
                longer is { } l && l > e ? Btn(Dashed(Aside($"things usually take you {Rules.Num(factor!.Value)} times your guess. make it {Days.HowLong(l)}?", color: Kit.Title, wrap: true), 15, new(12, 8, 12, 8), line: 2.5), $"make it {Days.HowLong(l)}", () => Set("Effort", d => d with { Effort = l }), radius: 15) : null);
        }

        s = Open("task", editing ? "change this" : "what is it?", SheetArt("today"), o =>
        {
            o0 = o; var heard = Hears(); was = Mark0(heard); var use = words ? heard : null; var x = Now0(); var kind = KindOf(x); var alone = x.Only is not null; var ready = (use?.Title ?? b.Title).Trim() != ""; var plan = kind == "due" && x.Effort is not null;
            /// The task as it would really be saved, which is what the hints are about.
            var probe = Shape.Settle(new PlanTask { Id = old?.Id ?? "new", Title = "x", Cat = x.Cat, Date = x.Date, Time = x.Time, EndDate = x.EndDate, EndTime = x.EndTime, Due = x.Due, Repeat = alone ? null : x.Repeat, Someday = x.Someday }); var length = Shape.Length(probe);
            var title = o.Keep("title", () => Field(b.Title, "e.g. gym friday 5-6pm", "what is it", t => { b = b with { Title = t }; if (Mark0(Hears()) != was) s.Redraw(); }, 54, () => Done(false)));
            var says = heard is null ? null : Row(8, Fill(use is not null ? Flow(6, [.. HeardChips(use)]) : Aside("kept as the name")), Link(use is not null ? "keep my words" : "use the time in it", null, () => { words = !words; s.Redraw(); }, key: "words"));
            void Day0(string? d) { if (d is null) return; Set("Date EndDate", v => v with { Date = d, EndDate = v.EndDate is { } e && Days.Between(v.Date, e) is > 0 and var n ? Days.Add(d, n) : null }); }

            FrameworkElement? when = null; if (kind == "time")
            {
                var clash = ready ? Plan.Overlapping(D.Tasks, probe) : []; var free = clash.Count == 0 ? null : Plan.NextFree([.. D.Tasks.Where(t => t.Id != old?.Id)], length ?? 30, S, now, probe.Date);
                when = Stack(13, Titled("starts", Cols(8, (1, DateField(x.Date, "start date", Day0)), (1, TimeField(x.Time, "start time", t => Set("Time EndTime EndDate", d => length is { } n && t is not null ? Lasting(d with { Time = t }, n) : d with { Time = t ?? "09:00" }))))),
                    Titled("ends", Cols(8, (1, DateField(probe.EndDate ?? x.Date, "end date", d => Set("EndDate EndTime", v => v with { EndDate = d is not null && Days.After(d, v.Date) ? d : null, EndTime = v.EndTime ?? "17:00" }), min: x.Date)), (1, TimeField(x.EndTime, "end time", t => Set("EndTime EndDate", v => v with { EndTime = t, EndDate = t is not null && v.EndDate is { } e && Days.After(e, Days.Add(v.Date, 1)) ? e : null }), blank: true, empty: "no end")))),
                    Stack(5, Flow(7, [.. Lengths.Select(m => Kit.Pill(Days.HowLong(m), length == m, () => Set("Time EndTime EndDate", d => Lasting(d, m)), bg: Green.Soft, ink: Green.Ink, key: $"lasts {m}")), Kit.Pill("no end", x.EndTime is null, () => Set("EndTime EndDate", d => d with { EndTime = null, EndDate = null }), bg: Green.Soft, ink: Green.Ink)]), length is { } l && !Lengths.Contains(l) ? Hint(l >= 1440 ? Say.When(probe) : $"that is {Days.HowLong(l)}") : null),
                    clash.Count == 0 ? null : new Border { CornerRadius = new(15), Background = B(Gold.Soft), BorderBrush = B(Edge), BorderThickness = new(2), Padding = new(12, 9, 12, 10), Child = Stack(8, T($"at the same time as {clash[0].Title} ({Say.When(clash[0])}){(clash.Count > 1 ? $" and {clash.Count - 1} more" : "")}", F.Bold, 14, Gold.Ink, true, tall: 1.35),
                        free is { } f ? ChipBtn($"free {Days.Word(f.Date, today)} at {(length is { } n0 ? Days.TimeRange(f.Time, Shape.ToClock(Shape.ToMin(f.Time) + n0)) : Days.Clock(f.Time))}", Paper, Gold.Ink, () => Set("Date Time EndTime EndDate", d => { var n = d with { Date = f.Date, Time = f.Time }; return length is { } m ? Lasting(n, m) : n; }), 40, key: "take the free time") : null) },
                    Row(12, Fill(Stack(0, T("it happens by itself", F.Heavy, 14.5, Word), Hint("a class or a meeting. nothing to tick off"))), Kit.Switch(x.Fixed, "it happens by itself", v => Set("Fixed", d => d with { Fixed = v }))));
            }
            else if (kind == "any") when = Stack(13, Titled("day", Cols(8, (1, DateField(x.Date, "day", Day0)), (1, DateField(x.EndDate, "last day, if it takes more than one", d => Set("EndDate", v => v with { EndDate = d is not null && Days.After(d, v.Date) ? d : null }), min: x.Date, blank: true, empty: "until (optional)")))), Effort("how long might it take?", Efforts, x, false));
            else if (kind == "due") when = Stack(13, Titled("finished by", Cols(8, (1, DateField(x.Date, "due date", Day0)), (1, TimeField(x.Time, "due time", t => Set("Time", d => d with { Time = t }), blank: true)))), Effort("how long will it take, all together?", Works, x, true), Hint(x.Effort is not null ? "it can look for free time before then. you see the plan first." : "a rough guess is enough. with one, it can find time for it.").At(0, -6));

            Button Cat0(string k) { var c = Of(k); var on = Of(x.Cat) == c; var bt = Btn(Box(Kit.Mid(Row(7, Dot(12, on ? OnRed : c.Color, 2), T(c.Name, F.Heavy, 13, on ? c.OnSolid : c.Ink))), on ? c.Solid : c.Soft, 16, new(0), 2, on ? Lift : null), c.Name, () => Set("Cat", d => d with { Cat = k }), radius: 16).Chosen(on); bt.Height = 46; return bt; }
            TextBox Small(string key, string text, string hint, string name, Action<string> typed, Action? enter) => o.Keep(key, () => Field(text, hint, name, typed, 42, enter, F.Bold, 15, 13)); static FrameworkElement Nth(int n) => T($"{n}", F.Show, 15, Said).Mid().Wide(24);
            var steps = Fold0("steps", "checklist", "small steps", b.Steps.Count > 0 ? Many(b.Steps.Count, "step") : "makes starting easier", () => { Button plus = null!; plus = IconBtn("plus", "add this step", AddStep, 42, 16, Green.Soft, Green.Ink, 13).Off(step.Trim() == ""); return Stack(6, [.. b.Steps.Select((p, i) => Row(8, Nth(i + 1), Fill(Small("step " + p.Id, p.Text, "", $"step {i + 1}", t => b = b with { Steps = [.. b.Steps.Select(q => q.Id == p.Id ? q with { Text = t } : q)] }, null)), Bin($"remove step {i + 1}", () => { b = b with { Steps = [.. b.Steps.Where(q => q.Id != p.Id)] }; s.Redraw(); }).At(0))),
                Row(8, Nth(b.Steps.Count + 1), Fill(Small("new step", step, b.Steps.Count > 0 ? "and then?" : "the first tiny thing, e.g. open the book", "a new step", t => { step = t; if (Find(s.Body.Child, "add this step") is { } p) p.IsEnabled = t.Trim() != ""; }, AddStep)), plus)]); });
            var each = x.Repeat; var dom = Days.Of(x.Date).Day; var repeat = kind is not ("time" or "any") || alone ? null : Fold0("repeat", "refresh", "repeat", each is null ? "only once" : Say.Repeats(each, x.Date), () => Stack(11, Cols(6, [.. Repeats.Select(r => (1.0, (UIElement?)Kit.Pill(r.Label, each?.Every == r.Every, () => Set("Repeat", d => d with { Repeat = r.Every is null ? null : new(r.Every, d.Repeat?.Until) }), 44, 13, "repeats " + r.Label, "repeat " + r.Label, true))) ]),
                each?.Every == "week" ? WeekDays(x, l => Set("Repeat", d => d with { Repeat = each with { Days = l } })) : null, each is null ? null : Titled("until", DateField(each.Until, "repeat until", d => Set("Repeat", v => v with { Repeat = each with { Until = d } }), min: x.Date, blank: true, empty: "keeps going")), each?.Every == "month" && dom > 28 ? Hint($"months without a {dom}{(dom == 31 ? "st" : "th")} are skipped") : null));
            var remind = kind == "someday" ? null : Fold0("remind", "bell", "reminder", Reminds.FirstOrDefault(r => r.Value == x.Remind).Label ?? "set", () => Flow(7, [.. Reminds.Select(r => Kit.Pill(r.Label, x.Remind == r.Value, () => Set("Remind", d => d with { Remind = r.Value }), name: "remind me: " + r.Label, key: "remind " + r.Label, bg: Green.Soft, ink: Green.Ink))]));
            var note = Fold0("note", "note", "note", b.Note.Trim().Split('\n')[0] is { Length: > 0 } first0 ? first0 : "anything to remember?", () => o.Keep("note", () => { var n = Field(b.Note, "room 302 · bring the calculator", "notes for this task", t => b = b with { Note = t.Replace("\r\n", "\n").Replace('\r', '\n') }, 92, face: F.Bold, size: 15, radius: 15); n.AcceptsReturn = true; n.TextWrapping = TextWrapping.Wrap; n.VerticalContentAlignment = VerticalAlignment.Top; n.Padding = new(12, 9, 12, 9); return n; }));
            var all = new List<UIElement>(); foreach (var f in new[] { steps, repeat, remind, note }) if (f is not null) { if (all.Count > 0) all.Add(new Border { Height = 2, Background = B(Hair) }); all.Add(f); }
            var open0 = old?.Sessions.Count(z => !z.Done) ?? 0; other = plan ? Cancel(editing ? "save" : "just add it", () => Done(false)).Off(!ready) : Cancel("cancel", () => s.Close()); save = First(plan ? "find time for it" : editing ? "save" : "add it", () => Done(plan)).Off(!ready);
            return Stack(14, turn is null ? null : Titled("which ones?", Cols(7, (1, Kit.Pill("every time", !alone, () => { b = b with { Only = null, Date = old!.Date, EndDate = old.EndDate, Repeat = old.Repeat }; s.Redraw(); }, 44, wide: true)), (1, Kit.Pill($"only {Days.Word(turn, today)}", alone, () => { b = b with { Only = turn, Date = turn, EndDate = null, Repeat = null }; s.Redraw(); }, 44, wide: true, key: "only this")))),
                Stack(7, title, says), Stack(5, Titled("when?", Cols(6, [.. Kinds.Select(k => (k.Key == "due" ? 0.85 : 1.0, (UIElement?)Kit.Pill(k.Name, kind == k.Key, () => Pick(k.Key), 44, 13, key: "kind " + k.Key, wide: true)))])), Hint(Kinds.First(k => k.Key == kind).Says)), when, Titled("how urgent is it?", Cols(7, (1, Cat0("mild")), (1.3, Cat0("important")), (1.75, Cat0("vimp")))),
                new Border { CornerRadius = new(18), Background = B(Paper), BorderBrush = B(Edge), BorderThickness = new(2), Child = Stack(0, [.. all]) }, old?.Sessions.Count > 0 ? Hint($"{Many(open0, "planned session")}{(old.Worked is > 0 and var w ? $" · {Days.HowLong(w)} worked" : "")}") : null, turn is not null && !alone ? Hint($"this changes every one of them, since {Days.PrettyFull(old!.Date)}") : null,
                Foot(old is null ? null : Bin(alone ? "delete only this one" : old.Repeat is not null ? "delete every one of these" : "delete this task", () => { s.Close(); if (alone) Store.Do(d => d.SkipOccurrence(old.Id, turn!), "just this one removed"); else Store.Do(d => d.DeleteTask(old.Id), "task deleted"); }), other, save));
        }, focus: old is null ? "title" : null);
    }
    Sheet o0 = null!; bool quietOwn;
    static TextBlock Right(TextBlock t) { t.HorizontalAlignment = HorizontalAlignment.Stretch; t.TextAlignment = TextAlignment.Right; return t; }
    FrameworkElement WeekDays(Draft d, Action<int[]> to)
    {
        var on = Shape.Weekdays(d.Date, d.Repeat); var g = Seven(5); for (var i = 0; i < 7; i++)
        {
            var day = (i + S.WeekStart) % 7; var is0 = on.Contains(day); var b = Btn(new Border { Height = 42, CornerRadius = new(13), Background = B(is0 ? Green.Solid : Paper), BorderBrush = B(Edge), BorderThickness = new(2), Child = T(Days.Short[day][..2], F.Show, 14, is0 ? Green.OnSolid : Said).Mid() }, Days.Long[day],
                // The last one cannot be taken off: a repeat on no day is not a repeat.
                () => { int[] next = is0 ? [.. on.Where(x => x != day)] : [.. on.Append(day).Order()]; if (next.Length > 0) to(next); }, radius: 13).Chosen(is0); Put(g, b, i);
        }
        return g;
    }
}
