namespace AppleDHD;

/// Something on a day with a start. Minutes since midnight. `Tail`: the morning after of something that began the evening before. `Guessed`: it has no end of its own.
public sealed record Block(string Key, PlanTask Task, int Start, int End, bool Tail, bool Guessed) { public int Lane { get; set; } public int Lanes { get; set; } = 1; }
public sealed record Gap(int Start, int End);
public sealed record Slot(string Date, string Time, int Minutes);
/// Times found for a piece of work, and the minutes that found no room.
public sealed record WorkPlan(IReadOnlyList<Slot> Slots, int Short);
/// The one thing to show first: "timing" the timer runs, "now" something is on, "pick" a good thing to do, "soon" wait for the next, "clear" all done, "free" nothing today.
public sealed record NowState(string Kind, PlanTask? Task, int? Until, Block? Next, int Others);
/// A line of what is ahead on a day: a "block", something "due", or "free" time.
public sealed record Entry(string Kind, string Key, int At, int End, Block? Block, PlanTask? Task);

/// Time as room rather than as a list: what fills a day, what is left of it, what to do now, and where work towards a deadline could go. It only ever suggests. As src/lib/plan.ts.
public static class Plan
{
    /// Something with a start and no end is drawn, and planned around, as this long.
    public const int Point = 30;
    const int Piece = 60, LongestPiece = 90, ShortestPiece = 25, Breather = 15, Quarter = 15, Day = 1440;

    // ------------------------------------------------------------ a day as blocks
    /// Everything on a day that has a start, side by side where it overlaps.
    public static List<Block> Blocks(IEnumerable<PlanTask> tasks, string date)
    {
        var all = tasks as IReadOnlyCollection<PlanTask> ?? [.. tasks]; var l = new List<Block>();
        void Put(PlanTask t, int start, int end, bool tail, bool guessed) => l.Add(new($"{t.Id}|{t.Date}{(tail ? "|tail" : "")}", t, start, end, tail, guessed));
        foreach (var t in Rules.On(all, date)) if (t.Time is { } at && !t.Due && Shape.DaysOf(t) == 1) { var start = Shape.ToMin(at); var length = Shape.Length(t); Put(t, start, Math.Min(Day, start + (length ?? Point)), false, length is null); }
        foreach (var t in Rules.On(all, Days.Add(date, -1))) if (Shape.Overnight(t) && t.EndTime is { } e && Shape.ToMin(e) > 0) Put(t, 0, Shape.ToMin(e), true, false);
        l = [.. l.OrderBy(b => b.Start).ThenByDescending(b => b.End).ThenBy(b => b.Task.CreatedAt)];

        // A group is everything that touches, directly or through something else; it shares one set of columns.
        var group = new List<Block>(); var until = -1; void Close() { var lanes = group.Select(b => b.Lane).DefaultIfEmpty(0).Max() + 1; foreach (var b in group) b.Lanes = lanes; group.Clear(); }
        foreach (var b in l)
        {
            if (b.Start >= until) { Close(); until = -1; }
            var taken = group.Where(x => x.End > b.Start).Select(x => x.Lane).ToHashSet(); while (taken.Contains(b.Lane)) b.Lane++;
            group.Add(b); until = Math.Max(until, b.End);
        }
        Close(); return l;
    }
    /// What belongs to a day without a place in its hours: all day, several days, due by some time.
    public static List<PlanTask> Loose(IEnumerable<PlanTask> tasks, string date) => [.. Rules.On(tasks, date).Where(t => t.Time is null || t.Due || Shape.DaysOf(t) > 1)];

    /// The free stretches of a day, from `from` on, of at least `least` minutes.
    public static List<Gap> Free(IEnumerable<PlanTask> tasks, string date, Settings s, int from = 0, int least = Quarter)
    {
        var l = new List<Gap>(); var at = Math.Max(from, Shape.ToMin(s.DayStart)); var end = Shape.ToMin(s.DayEnd);
        foreach (var b in Blocks(tasks, date)) { if (b.Task.Done) continue; if (b.Start - at >= least) l.Add(new(at, Math.Min(b.Start, end))); at = Math.Max(at, b.End); }
        if (end - at >= least) l.Add(new(at, end));
        return [.. l.Where(g => g.End - g.Start >= least)];
    }
    /// What else is going on at the time of this one.
    public static List<PlanTask> Overlapping(IEnumerable<PlanTask> tasks, PlanTask probe)
    {
        var own = Rules.RowId(probe.Id).Task; if (Blocks([probe], probe.Date).FirstOrDefault() is not { } mine) return [];
        return [.. Blocks([.. tasks.Where(t => t.Id != own)], probe.Date).Where(b => !b.Task.Done && b.Start < mine.End && b.End > mine.Start).Select(b => b.Task)];
    }
    static int Up(double n) => (int)Math.Ceiling(n / Quarter) * Quarter;
    static int Down(double n) => (int)Math.Floor(n / Quarter) * Quarter;
    /// The next stretch of free time long enough, from now on.
    public static (string Date, string Time)? NextFree(IReadOnlyCollection<PlanTask> tasks, int length, Settings s, double now, string? from = null)
    {
        var today = Days.Iso(Days.When(now)); var first = from is not null && Days.After(from, today) ? from : today;
        for (var i = 0; i < 21; i++)
        {
            var date = Days.Add(first, i); if (i > 0 && s.RestDays.Contains(Days.Dow(date))) continue;
            foreach (var g in Free(tasks, date, s, date == today ? Days.MinuteOf(now) + 5 : 0)) { var start = Up(g.Start); if (g.End - start >= length) return (date, Shape.ToClock(start)); }
        }
        return null;
    }

    // ------------------------------------------------------------ work before a deadline
    /// Minutes of planned work on a day, whatever it is for.
    public static int PlannedOn(IEnumerable<PlanTask> tasks, string date) => tasks.Where(t => !t.Done).Sum(t => t.Sessions.Where(s => s.Date == date).Sum(s => s.Minutes));
    /// How much work is still to do on something due.
    public static int WorkLeft(PlanTask t) => Math.Max(0, (t.Effort ?? 0) - Math.Max(t.Worked ?? 0, t.Sessions.Where(s => s.Done).Sum(s => s.Minutes)));

    /// Finds time for something due: pieces of about an hour, one a day from today, in time that is free, never more a day than was asked for, and nothing on a rest day.
    /// The day it is due is kept in reserve and only used when the days before it are not enough. What found no room is said, not hidden.
    public static WorkPlan Work(IReadOnlyCollection<PlanTask> tasks, PlanTask task, Settings s, double now)
    {
        var today = Days.Iso(Days.When(now)); var left = WorkLeft(task); if (!task.Due || Days.Before(task.Date, today) || left == 0) return new([], left);
        // Its own unfinished sessions are being planned again, so they are not in the way.
        List<PlanTask> around = [.. tasks.Select(t => t.Id == task.Id ? t with { Sessions = [.. t.Sessions.Where(x => x.Done)] } : t)]; var slots = new List<Slot>();
        var days = new List<string>(); for (var d = today; !Days.After(d, task.Date) && days.Count < 120; d = Days.Add(d, 1)) if (!s.RestDays.Contains(Days.Dow(d))) days.Add(d);
        var prefer = s.BestTime switch { "morning" => 540, "afternoon" => 840, "evening" => 1110, _ => 600 };

        int? Place(string date, int length)
        {
            var mine = slots.Where(x => x.Date == date).Select((x, i) => task with { Id = $"-{i}", Due = false, Sessions = [], Date = date, Time = x.Time, EndTime = Shape.ToClock(Shape.ToMin(x.Time) + x.Minutes) });
            var dayEnd = Shape.ToMin(s.DayEnd); if (date == task.Date && task.Time is { } by) dayEnd = Math.Min(dayEnd, Shape.ToMin(by));
            var from = date == today ? Days.MinuteOf(now) + Quarter : 0; int? best = null; var cost = int.MaxValue;
            foreach (var g in Free([.. around, .. mine], date, s, from))
            {
                var end = Math.Min(g.End, dayEnd); var roomy = end - g.Start >= length + 2 * Breather;
                var first = Up(g.Start + (roomy && g.Start > Shape.ToMin(s.DayStart) && g.Start != from ? Breather : 0)); var last = Down(end - length - (roomy && end < dayEnd ? Breather : 0));
                if (last < first) continue;
                // Squeezed in against something else only when nowhere better is left.
                var at = Math.Max(first, Math.Min(last, prefer)); var here = Math.Abs(at - prefer) + (roomy ? 0 : 600); if (here < cost) { best = at; cost = here; }
            }
            return best;
        }
        foreach (var round in (List<string>[])[[.. days.Where(d => Days.Before(d, task.Date))], days])
            for (var found = true; left > 0 && found;)
            {
                found = false;
                foreach (var date in round)
                {
                    if (left <= 0) break; var room = s.DailyLimit - PlannedOn(around, date) - slots.Where(x => x.Date == date).Sum(x => x.Minutes);
                    // The end of the work joins the piece before it rather than being a scrap of its own.
                    var want = left <= LongestPiece && left - Piece < ShortestPiece ? left : Math.Min(left, Piece);
                    foreach (var length in (int[])[want, 45, ShortestPiece + 5]) { if (length > want || length > room || Place(date, length) is not { } at) continue; slots.Add(new(date, Shape.ToClock(at), length)); left -= length; found = true; break; }
                }
            }
        return new([.. slots.OrderBy(x => x.Date, StringComparer.Ordinal).ThenBy(x => x.Time, StringComparer.Ordinal)], left);
    }
    /// Due later, still open, with planned time that went by unused.
    public static List<PlanTask> Missed(IEnumerable<PlanTask> tasks, string today, int nowMin, WorkTimer? timer = null) => [.. tasks.Where(t => t.Due && !t.Done && !Days.Before(t.Date, today)
        && t.Sessions.Any(s => !s.Done && timer?.TaskId != $"{t.Id}#{s.Id}" && (Days.Before(s.Date, today) || s.Date == today && Shape.ToMin(s.Time) + s.Minutes <= nowMin)))];

    // ------------------------------------------------------------ now
    static int Weight(string cat) => cat switch { "vimp" => 0, "important" => 1, _ => 2 };
    /// Choosing where to begin is the hardest part of a list, so the app offers one answer, and another when asked. `passed` holds the rows already waved away.
    public static NowState Now(IReadOnlyCollection<PlanTask> tasks, string today, double nowMs, WorkTimer? timer, IReadOnlySet<string> passed)
    {
        var now = Days.MinuteOf(nowMs); var list = Rules.On(tasks, today); var blocks = Blocks(tasks, today).Where(b => !b.Task.Done).ToList(); var next = blocks.FirstOrDefault(b => b.Start > now);
        if (timer?.TaskId is { } id && (Rules.On(tasks, timer.Date ?? today).FirstOrDefault(t => t.Id == id) ?? tasks.FirstOrDefault(t => t.Id == Rules.RowId(id).Task)) is { } timed) return new("timing", timed, next?.Start, next, 0);

        var on = blocks.Where(b => b.Start <= now && now < b.End && !passed.Contains(b.Task.Id)).ToList();
        // Of two things at once, the one that needs doing, and of those the one that began last.
        var current = on.LastOrDefault(b => !b.Task.Fixed) ?? on.LastOrDefault();
        var soonest = next is null ? int.MaxValue : next.Start - now; int Fits(PlanTask t) => t.Due || t.Effort is null || t.Effort <= soonest ? 0 : 1;
        var candidates = list.Where(t => Rules.Open(t) && !blocks.Any(b => b.Task.Id == t.Id && !b.Tail && b.End > now))
            .OrderBy(Fits).ThenBy(t => t.Order == 0 ? 999 : t.Order).ThenBy(t => t.Due ? 0 : 1).ThenBy(t => Weight(t.Cat)).ThenBy(t => t.Time ?? "", StringComparer.Ordinal).ThenBy(t => t.CreatedAt).ToList();
        var open = candidates.Where(t => !passed.Contains(t.Id)).ToList();

        if (current is not null) return new("now", current.Task, current.End, next, current.Task.Fixed ? 0 : open.Count);
        // With ten minutes left before something, starting anything else only makes it late.
        if (open.Count > 0 && soonest > 10) return new("pick", open[0], next?.Start, next, candidates.Count - 1);
        if (next is not null) return new("soon", next.Task, next.Start, next, open.Count);
        return candidates.Count > 0 ? new("pick", candidates[0], null, next, 0) : new(list.Count > 0 ? "clear" : "free", null, null, next, 0);
    }
    /// What is ahead on a day, in order, with the free time between written out.
    public static List<Entry> Agenda(IReadOnlyCollection<PlanTask> tasks, string date, Settings s, int from)
    {
        var l = Blocks(tasks, date).Where(b => !b.Task.Done && !b.Tail && b.End > from).Select(b => new Entry("block", b.Key, b.Start, b.End, b, b.Task)).ToList();
        l.AddRange(Rules.On(tasks, date).Where(t => t is { Due: true, Time: not null, Done: false, Session: null }).Select(t => new Entry("due", $"due|{t.Id}", Shape.ToMin(t.Time!), Shape.ToMin(t.Time!), null, t)));
        if (l.Count > 0) l.AddRange(Free(tasks, date, s, from, Point).Select(g => new Entry("free", $"free|{g.Start}", g.Start, g.End, null, null)));
        return [.. l.OrderBy(e => e.At).ThenBy(e => e.Kind == "free" ? 1 : 0)];
    }
    /// A class or a meeting that is over. Nobody ticks it, so the clock says when it is behind you.
    public static bool GoneBy(PlanTask t, string date, string today, int nowMin) => t.Fixed && t.Time is { } at && Shape.DaysOf(t) == 1 && (Days.Before(date, today) || date == today && Shape.ToMin(at) + (Shape.Length(t) ?? Point) <= nowMin);

    // ------------------------------------------------------------ guesses
    /// How guesses compare with what things really took: 1.5 means half as long again. Null until a few finished, timed things can say anything at all.
    public static double? GuessFactor(IEnumerable<PlanTask> tasks)
    {
        var l = tasks.Where(t => t.Done && (t.Worked ?? 0) >= 5 && (t.Effort ?? Shape.Length(t) ?? 0) >= 5).Select(t => (double)t.Worked! / (double)(t.Effort ?? Shape.Length(t))!).Order().ToList();
        return l.Count < 3 ? null : Rules.Round(l[l.Count / 2] * 10) / 10;
    }
    /// How long to run the timer for: what is planned, or a short start when nothing says. With steps to go through, one round at a time is enough.
    public static int TimerLength(PlanTask t) => (Shape.Length(t) ?? (t.Due ? null : t.Effort)) is { } planned ? Math.Max(5, Math.Min(Rules.NextStep(t) is null ? 90 : 25, planned)) : 25;
}
