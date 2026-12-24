namespace AppleDHD;

/// What a task may look like. It can be several things (at a time, over days, due, for whenever), and each mix of fields has one meaning.
/// `Settle` is the only place that decides which, so the dialog, the words, a dragged block and an old backup all end up the same. As src/lib/shape.ts.
public static class Shape
{
    const int Day = 1440;
    public static int ToMin(string t) => int.Parse(t[..2]) * 60 + int.Parse(t[3..5]);
    /// Minutes since midnight as "HH:MM". Midnight at the end of a day is the start of the next.
    public static string ToClock(double min) { var m = (((int)Rules.Round(min) % Day) + Day) % Day; return $"{m / 60:00}:{m % 60:00}"; }

    /// Days after the first one that it still runs.
    public static int Span(PlanTask t) => t.EndDate is { } e ? Math.Max(0, Days.Between(t.Date, e)) : 0;
    /// How long it runs from start to end, when it has both.
    public static int? Length(PlanTask t) => t.Time is { } a && t.EndTime is { } b ? ToMin(b) + Span(t) * Day - ToMin(a) : null;
    /// It ends the next morning, but it belongs to the evening it began.
    public static bool Overnight(PlanTask t) => Span(t) == 1 && Length(t) is < Day;
    /// How many days it takes up in a list or a month.
    public static int DaysOf(PlanTask t) => Overnight(t) ? 1 : Span(t) + 1;
    /// The weekdays a weekly repeat lands on.
    public static IReadOnlyList<int> Weekdays(string date, Repeat? r) => r?.Days is { Count: > 0 } d ? d : [Days.Dow(date)];

    /// Turns whatever was asked for into something that can happen.
    public static PlanTask Settle(PlanTask t)
    {
        t = t with { Note = t.Note is "" ? null : t.Note, Session = null };
        if (t.Someday) t = t with { Time = null, Repeat = null, Due = false, Fixed = false, EndDate = null, EndTime = null, Remind = null };
        t = t.Due ? t with { Repeat = null, Fixed = false, EndDate = null, EndTime = null } : t with { Sessions = [] };

        if (t.Time is null) t = t with { EndTime = null };
        if (t.EndDate is { } last && !Days.After(last, t.Date)) t = t with { EndDate = null };
        // An end that is not after the start can only mean the next morning.
        if (t is { Time: { } from, EndTime: { } to, EndDate: null } && string.CompareOrdinal(to, from) <= 0) t = t with { EndDate = Days.Add(t.Date, 1) };
        // Days with a start but no end time would have no length, so they run through the whole last day.
        if (t is { Time: not null, EndDate: not null, EndTime: null }) t = t with { EndTime = "23:59" };
        // Something with a start and an end already says how long it takes.
        if (t.EndTime is not null) t = t with { Effort = null };

        if (t.Repeat is null) return t;
        var r = Sensible(t); t = t with { Repeat = r };
        if (t.EndDate is not null && !Overnight(t))
        {
            // One turn has to be over before the next begins.
            var most = r.Every == "day" || r.Days is not null ? 0 : r.Every == "week" ? 6 : 27;
            if (Span(t) > most) t = t with { EndDate = most > 0 ? Days.Add(t.Date, most) : null };
            if (t is { EndDate: null, Time: { } a, EndTime: { } b } && string.CompareOrdinal(b, a) <= 0) t = t with { EndTime = null };
        }
        // The first day of "mondays and wednesdays" has to be one of them.
        if (r.Days is { } days)
        {
            var span = Span(t); var first = t.Date; while (!days.Contains(Days.Dow(first))) first = Days.Add(first, 1);
            if (first != t.Date) t = t with { Date = first, EndDate = t.EndDate is null ? null : Days.Add(first, span), Repeat = r.Until is { } u && Days.Before(u, first) ? r with { Until = first } : r };
        }
        return t;
    }
    /// A repeat that stops before it starts would never happen at all, so it runs at least once.
    static Repeat Sensible(PlanTask t)
    {
        var r = t.Repeat!; List<int> days = r.Every == "week" ? [.. (r.Days ?? []).Distinct().Order()] : []; var own = days.Count == 1 && days[0] == Days.Dow(t.Date);
        return new(r.Every, r.Until is { } u && Days.Before(u, t.Date) ? t.Date : r.Until, days.Count > 0 && !own ? days : null);
    }
}
