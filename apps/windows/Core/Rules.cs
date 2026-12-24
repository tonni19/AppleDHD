using System.Globalization;
using System.Text.RegularExpressions;

namespace AppleDHD;

public sealed record Reminder(string Key, string TaskId, string Date, string Title, string Body, double At);
public sealed record GoalStats(int DaysDone, double HoursDone, double TargetHours, int Pct, double TodayHours, string FinishBy, double ExpectedByNow, bool Complete, double? PaceFromHere);
public sealed record CycleInfo(int Length, int Duration, string? LastStart, Period? Ongoing, string? NextStart, int? DayOfCycle, int? DaysUntilNext, bool Estimated);
public sealed record DayRange(string From, string To, int Days);
public sealed record Cell(string Key, int Day, bool InMonth);
/// `Rested`: yesterday was the day off, and the run is still going.
public sealed record StreakInfo(int Current, int Best, bool ActiveToday, bool Rested);

/// Everything the planner works out from what is saved. The same rules as src/lib/logic.ts, checked against the same answers.
public static partial class Rules
{
    public static double Round(double n) => Math.Floor(n + 0.5);
    public static double Round2(double n) => Round(n * 100) / 100;

    // ------------------------------------------------------------ tasks
    /// Does one turn of this task begin on this date?
    static bool StartsOn(PlanTask t, string date)
    {
        if (t.Repeat is not { } r) return t.Date == date;
        if (Days.Before(date, t.Date) || r.Until is { } u && Days.After(date, u) || t.SkipDates.Contains(date)) return false;
        if (r.Every == "day") return true;
        if (r.Every == "week") return r.Days?.Contains(Days.Dow(date)) ?? Days.Between(t.Date, date) % 7 == 0;
        return date[8..] == t.Date[8..];                // the 31st does not come in shorter months, rather than sliding into the next one
    }
    /// The first day of the turn that covers this date, or null when none does.
    public static string? StartOf(PlanTask t, string date)
    {
        if (t.Someday) return null; var days = Shape.DaysOf(t);
        for (var back = 0; back < days; back++) { var start = Days.Add(date, -back); if (StartsOn(t, start)) return start; }
        return null;
    }
    public static bool OccursOn(PlanTask t, string date) => StartOf(t, date) is not null;
    /// One turn of a repeating task, shaped like any other task, so nothing else has to know what a repeat is. Its date is the day this turn began.
    public static PlanTask OccurrenceOn(PlanTask t, string date) => t.Repeat is null || StartOf(t, date) is not { } start ? t
        : t with { Date = start, EndDate = t.EndDate is null ? null : Days.Add(start, Shape.Span(t)), Done = t.DoneDates.Contains(start), Order = t.DayOrder?.GetValueOrDefault(date) ?? 0 };

    /// The rows for the time set aside for something due later. A finished task keeps only the ones that happened.
    public static IEnumerable<PlanTask> SessionRows(PlanTask t) => t.Sessions.Where(s => s.Done || !t.Done).Select(s =>
    {
        var end = Shape.ToMin(s.Time) + s.Minutes;
        return new PlanTask { Id = $"{t.Id}#{s.Id}", Title = t.Title, Cat = t.Cat, Date = s.Date, Time = s.Time, EndTime = Shape.ToClock(end), EndDate = end >= 1440 ? Days.Add(s.Date, 1) : null, Done = s.Done, Remind = t.Remind, CreatedAt = t.CreatedAt, Session = s.Id, Note = t.Note, Steps = t.Steps };
    });
    /// Which task, and which session of it, a row stands for.
    public static (string Task, string? Session) RowId(string id) => id.IndexOf('#') is >= 0 and var at ? (id[..at], id[(at + 1)..]) : (id, null);

    public static int Compare(PlanTask a, PlanTask b)
    {
        if (a.Order != b.Order) return a.Order == 0 ? 1 : b.Order == 0 ? -1 : a.Order.CompareTo(b.Order);
        if (a.Time is null != b.Time is null) return a.Time is null ? -1 : 1;
        if (a.Time != b.Time) return string.CompareOrdinal(a.Time, b.Time);
        return a.CreatedAt.CompareTo(b.CreatedAt);
    }
    static readonly Comparer<PlanTask> ByPlace = Comparer<PlanTask>.Create(Compare);
    static List<PlanTask> Sorted(IEnumerable<PlanTask> l) => [.. l.OrderBy(t => t, ByPlace)];

    public static List<PlanTask> On(IEnumerable<PlanTask> tasks, string date) => Sorted(tasks.SelectMany(t => (IEnumerable<PlanTask>)[.. OccursOn(t, date) ? [OccurrenceOn(t, date)] : (PlanTask[])[], .. SessionRows(t).Where(s => s.Date == date)]));
    /// Still wants doing. A class or a birthday happens by itself, so it never does.
    public static bool Open(PlanTask t) => !t.Done && !t.Fixed;
    /// What is left to do, then what is finished, each in its own order.
    public static List<PlanTask> OpenFirst(IReadOnlyList<PlanTask> l) => [.. l.Where(t => !t.Done), .. l.Where(t => t.Done)];
    /// Done every single day: worth doing, but no news on a calendar or a list of what is ahead.
    public static bool Daily(PlanTask t) => t.Repeat?.Every == "day";
    /// The background of a week: daily habits, and classes that come round by themselves.
    public static bool Routine(PlanTask t) => Daily(t) || t is { Fixed: true, Repeat: not null };

    public static Dictionary<string, List<PlanTask>> InRange(IEnumerable<PlanTask> tasks, string from, string to)
    {
        var all = new Dictionary<string, List<PlanTask>>();
        void Put(string d, PlanTask t) { if (!all.TryGetValue(d, out var l)) all[d] = l = []; l.Add(t); }
        foreach (var t in tasks)
        {
            foreach (var s in SessionRows(t)) if (!Days.Before(s.Date, from) && !Days.After(s.Date, to)) Put(s.Date, s);
            if (t.Someday) continue; var days = Shape.DaysOf(t);
            void Spread(string start) { for (var i = 0; i < days; i++) { var d = Days.Add(start, i); if (!Days.Before(d, from) && !Days.After(d, to)) Put(d, OccurrenceOn(t, d)); } }
            if (t.Repeat is not { } r) { Spread(t.Date); continue; }
            var last = r.Until is { } u && Days.Before(u, to) ? u : to; var first = Days.Add(from, 1 - days); var at = Days.After(t.Date, first) ? t.Date : first;
            for (var n = 0; !Days.After(at, last) && n < 400; n++) { if (StartsOn(t, at)) Spread(at); at = Days.Add(at, 1); }
        }
        foreach (var d in all.Keys.ToList()) all[d] = Sorted(all[d]);
        return all;
    }
    public static List<PlanTask> Next(PlanTask t, double after, int limit, int horizon)
    {
        if (t.Someday) return []; if (t.Repeat is null) return !t.Done && Days.At(t.Date, t.Time) > after ? [t] : [];
        var l = new List<PlanTask>(); var start = Days.Iso(Days.When(after)); var at = Days.After(t.Date, start) ? t.Date : start; var last = Days.Add(start, horizon);
        for (var n = 0; !Days.After(at, last) && l.Count < limit && n < 400; n++) { if (StartsOn(t, at) && !t.DoneDates.Contains(at) && Days.At(at, t.Time) > after) l.Add(OccurrenceOn(t, at)); at = Days.Add(at, 1); }
        return l;
    }
    public static List<PlanTask> Upcoming(IEnumerable<PlanTask> tasks, double now, int horizon) => [.. tasks.Where(t => !Routine(t)).SelectMany(t => Next(t, now, 3, horizon)).OrderBy(t => Days.At(t.Date, t.Time))];
    /// Tasks whose day went by without a tick, the latest first. Repeating ones are left out: the next is already coming.
    public static List<PlanTask> Slipped(IEnumerable<PlanTask> tasks, string today, int within = 30)
    {
        var from = Days.Add(today, -within);
        return [.. tasks.Where(t => t.Repeat is null && !t.Someday && Open(t) && Days.Before(LastDay(t), today) && !Days.Before(LastDay(t), from)).OrderByDescending(LastDay, StringComparer.Ordinal).ThenBy(t => t, ByPlace)];
    }
    /// The last day it is listed on.
    public static string LastDay(PlanTask t) => Days.Add(t.Date, Shape.DaysOf(t) - 1);
    /// Kept for some day, the newest thought first.
    public static List<PlanTask> SomeDay(IEnumerable<PlanTask> tasks) => [.. tasks.Where(t => t is { Someday: true, Done: false }).OrderByDescending(t => t.CreatedAt)];
    /// A repeating task's steps start afresh every time; anything else is ticked once.
    public static bool StepDone(PlanTask t, Step s) => t.Repeat is null ? s.DoneOn is not null : s.DoneOn == t.Date;
    /// The first step not ticked yet, for this turn of the task.
    public static Step? NextStep(PlanTask t) => t.Steps.FirstOrDefault(s => !StepDone(t, s));
    /// The task that gives its day a colour: the first that is not done, in the order they were put.
    public static PlanTask? Lead(IEnumerable<PlanTask> l) => Sorted(l).FirstOrDefault(Open);

    // ------------------------------------------------------------ reminders
    static readonly string[] AtOnce = ["it's time. you've got this.", "your gentle nudge. one small step is enough.", "hello from past you. it's time!", "no need to be perfect, just begin.", "right now is the moment. go gently.", "you planned for this. let's do it."];
    static readonly string[] Soon = ["a good moment to wrap up what you're doing.", "grab some water and get ready.", "stretch, breathe, then head over.", "a heads-up so it doesn't sneak up on you.", "finish your thought, then get going."];
    static readonly string[] Hour = ["plenty of time to get ready, no rush.", "a calm heads-up so you can plan around it.", "a nice time to set out what you need.", "still time for a snack first."];
    static readonly string[] DayBefore = ["future you will be glad you know.", "tonight is a good time to get anything you need ready.", "one sleep away. you're on top of this.", "a little heads-up, so tomorrow feels easy."];
    static string Pick(string[] lines, string key) { uint h = 0; foreach (var c in key) h = h * 31 + c; return lines[h % lines.Length]; }
    /// When it is, then something kind. The smallest way in, when there is one, says more than any encouragement.
    public static string Nudge(int lead, string? time, string key, bool isDue = false, string? step = null)
    {
        string Line(string[] lines) => step is null ? Pick(lines, key) : $"first step: {step}"; var due = isDue ? "due " : "";
        if (lead <= 0) return isDue ? $"this is when it is due. {Line(AtOnce)}" : Line(AtOnce);
        if (lead < 60) return $"{due}in {lead} minutes. {Line(Soon)}";
        if (lead < 1440) { var h = (int)Round(lead / 60.0); return $"{due}in {(h == 1 ? "an hour" : $"{h} hours")}. {Line(Hour)}"; }
        return $"{due}tomorrow{(time is null ? "" : $" at {Days.Clock(time)}")}. {Line(DayBefore)}";
    }
    public static List<Reminder> Reminders(IEnumerable<PlanTask> tasks, double now, int horizon)
    {
        var l = new List<Reminder>();
        foreach (var t in tasks.SelectMany(t => (IEnumerable<PlanTask>)[t, .. SessionRows(t)]))
        {
            if (t.Remind is not { } mins) continue; var lead = mins * 60000.0;
            foreach (var o in Next(t.Time is null ? t with { Time = "09:00" } : t, now + lead, 64, horizon)) { var key = t.Repeat is null ? t.Id : $"{t.Id}:{o.Date}"; l.Add(new(key, t.Id, o.Date, t.Title, Nudge(mins, t.Time, key, t.Due, NextStep(o)?.Text), Days.At(o.Date, o.Time) - lead)); }
        }
        return l;
    }

    // ------------------------------------------------------------ goals
    public static GoalStats Stats(Goal g, string today)
    {
        var worked = g.Log.Values.Where(h => h > 0).ToList(); var done = worked.Sum(); var target = Round2(g.PerDay * g.TargetD); var start = g.StartDate == "" ? today : g.StartDate;
        var by = Days.Add(start, g.TargetD - 1); var left = Days.Between(today, by) + 1;       // what is done today is part of today's share, not taken off the days to come
        var elapsed = Math.Min(g.TargetD, Math.Max(0, Days.Between(start, today) + 1));
        return new(worked.Count, Round2(done), target, target > 0 ? (int)Math.Min(100, Round(done / target * 100)) : 0, Round2(g.Log.GetValueOrDefault(today)), by, Round2(g.PerDay * elapsed), target > 0 && done >= target, left > 0 ? Round2(Math.Max(0, target - (done - g.Log.GetValueOrDefault(today))) / left) : null);
    }
    public static string Num(double n) => n.ToString("0.##", CultureInfo.InvariantCulture);
    public static string Hrs(double n) => $"{Num(n)} {(n == 1 ? "hr" : "hrs")}";

    // ------------------------------------------------------------ cycle
    const int LateLimit = 21; public const int LongestPeriod = 14;
    public static CycleInfo Cycle(IEnumerable<Period> periods, int? set, string today)
    {
        var l = periods.OrderBy(p => p.Start, StringComparer.Ordinal).ToList(); var last = l.LastOrDefault();
        var gaps = l.Skip(1).Select((p, i) => Days.Between(l[i].Start, p.Start)).Where(g => g is >= 15 and <= 60).ToList(); int? measured = gaps.Count > 0 ? (int)Round(gaps.Average()) : null; var length = set ?? measured ?? 28;
        var ran = l.Where(p => p.End is not null).Select(p => Days.Between(p.Start, p.End!) + 1).Where(d => d is >= 1 and <= 14).ToList(); var duration = ran.Count > 0 ? (int)Round(ran.Average()) : 5;
        string? next = null;
        if (last is not null)
        {
            next = Days.Add(last.Start, length);        // a few days past is late, and says so; weeks past was probably never logged
            if (Days.Between(next, today) > LateLimit) for (var n = 0; Days.Before(next, today) && n < 200; n++) next = Days.Add(next, length);
        }
        return new(length, duration, last?.Start, last is { End: null } ? last : null, next, last is null ? null : Days.Between(last.Start, today) + 1, next is null ? null : Days.Between(today, next), measured is not null);
    }
    static string ShownEnd(Period p, IReadOnlyList<Period> all, int duration, string today)
    {
        if (p.End is { } e) return e; var usual = Days.Add(p.Start, duration - 1);
        if (all.Select(x => x.Start).Where(s => Days.After(s, p.Start)).Order(StringComparer.Ordinal).FirstOrDefault() is { } next) return Days.Before(usual, next) ? usual : Days.Add(next, -1);
        if (Days.Before(today, p.Start)) return p.Start;
        return Days.Between(p.Start, today) < LongestPeriod ? today : usual;
    }
    public static Period? PeriodOn(IReadOnlyList<Period> all, string date, int duration, string today) => all.FirstOrDefault(p => !Days.Before(date, p.Start) && !Days.After(date, ShownEnd(p, all, duration, today)));
    /// The period "it ended on this day" would close: the latest one that could still be going then.
    public static Period? EndingOn(IReadOnlyList<Period> all, string date) => all.Where(p => !Days.After(p.Start, date)).OrderByDescending(p => p.Start, StringComparer.Ordinal).FirstOrDefault() is { } l && Days.Between(l.Start, date) < LongestPeriod ? l : null;
    /// True for a day that was logged, false for one that is only expected.
    public static Dictionary<string, bool> CycleDays(IReadOnlyList<Period> all, CycleInfo info, string today, string from, string to)
    {
        var days = new Dictionary<string, bool>(); if (all.Count == 0) return days; bool In(string d) => !Days.Before(d, from) && !Days.After(d, to);
        var at = all.Aggregate((a, b) => Days.After(a.Start, b.Start) ? a : b).Start;
        for (var n = 0; !Days.After(at, to) && n < 60; n++) { for (var i = 0; i < info.Duration; i++) { var d = Days.Add(at, i); if (In(d) && Days.After(d, today)) days[d] = false; } at = Days.Add(at, info.Length); }
        foreach (var p in all) { var end = ShownEnd(p, all, info.Duration, today); for (var d = p.Start; !Days.After(d, end); d = Days.Add(d, 1)) if (In(d)) days[d] = true; }
        return days;
    }

    // ------------------------------------------------------------ money
    public static double PerDay(Budget b, string date) => b.Scope == "day" ? b.Amount : b.Scope == "week" ? b.Amount / 7 : b.Amount / Days.InMonth(date);
    public static DayRange Range(string scope, string today, int weekStart)
    {
        if (scope == "day") return new(today, today, 1);
        if (scope == "week") { var f = Days.WeekFrom(today, weekStart); return new(f, Days.Add(f, 6), 7); }
        return new(Days.MonthFrom(today), Days.MonthTo(today), Days.InMonth(today));
    }
    public static double SpentIn(IEnumerable<Spend> l, DayRange r) => l.Where(s => !Days.Before(s.Date, r.From) && !Days.After(s.Date, r.To)).Sum(s => s.Amount);
    public static int Elapsed(DayRange r, string today) => Days.Before(today, r.From) ? 0 : Days.After(today, r.To) ? r.Days : Days.Between(r.From, today) + 1;
    [GeneratedRegex(@"[+-]?[0-9]*\.?[0-9]+")] private static partial Regex Sums();
    /// The keypad only adds up: every number typed, with its sign.
    public static double Total(string typed) => Round2(Sums().Matches(typed).Sum(m => double.Parse(m.Value, CultureInfo.InvariantCulture)));
    public static string Money(double n, string currency) { var v = Round2(n); return currency + v.ToString(v == Math.Floor(v) ? "N0" : "N2", CultureInfo.CurrentCulture); }

    // ------------------------------------------------------------ calendar, streak
    public static List<Cell> Month(int year, int month, int weekStart)
    {
        var first = new DateOnly(year, month, 1); var from = first.AddDays(-(((int)first.DayOfWeek - weekStart + 7) % 7));
        return [.. Enumerable.Range(0, 42).Select(i => from.AddDays(i)).Select(d => new Cell(Days.Iso(d), d.Day, d.Month == month && d.Year == year))];
    }
    /// The run of days somebody showed up. One missed day in any seven is a day off, not a failure, and is not counted: the number is always days that really happened.
    public static StreakInfo Streak(IEnumerable<string> active, string today)
    {
        const int RestEvery = 7; var days = active.Where(d => !Days.After(d, today)).ToHashSet(); var now = days.Contains(today); string yesterday = Days.Add(today, -1); var run = 0; string? rest = null;
        for (var at = now ? today : yesterday; ; at = Days.Add(at, -1))
        {
            if (days.Contains(at)) { run++; continue; }
            if (!days.Contains(Days.Add(at, -1)) || rest is not null && Days.Between(at, rest) < RestEvery) break; rest = at;
        }
        int best = 0, row = 0; string? before = null; rest = null;
        foreach (var d in days.Order(StringComparer.Ordinal))
        {
            var gap = before is null ? 0 : Days.Between(before, d); var off = Days.Add(d, -1);
            if (gap == 2 && (rest is null || Days.Between(rest, off) >= RestEvery)) { row++; rest = off; } else if (gap == 1) row++; else { row = 1; rest = null; }
            best = Math.Max(best, row); before = d;
        }
        return new(run, Math.Max(best, run), now, run > 0 && !days.Contains(yesterday) && days.Contains(Days.Add(today, -2)));
    }
}
