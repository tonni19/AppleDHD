namespace AppleDHD;

/// Tasks in words, the same ones everywhere. As src/lib/say.ts.
public static class Say
{
    /// When a task is, in one short line. `on` is the day it is being shown under, which matters once it lasts longer than one.
    public static string When(PlanTask t, string? on = null)
    {
        on ??= t.Date; if (t.Someday) return "some day"; var days = Shape.DaysOf(t);
        if (days > 1)
        {
            var nth = $"day {Days.Between(t.Date, on) + 1} of {days}";
            if (t.Time is { } a && on == t.Date) return $"from {Days.Clock(a)} · {nth}";
            return t.EndTime is { } b && on == Days.Add(t.Date, Shape.Span(t)) && b != "23:59" ? $"until {Days.Clock(b)} · {nth}" : nth;
        }
        if (t.Due) return t.Time is null ? "due this day" : $"due {Days.Clock(t.Time)}";
        if (t is { Time: { } from, EndTime: { } to }) return Days.TimeRange(from, to) + (Shape.Overnight(t) ? " the next day" : "");
        if (t.Time is { } at) return Days.Clock(at);
        if (t.Fixed) return "all day";
        return t.Effort is { } e ? $"any time · about {Days.HowLong(e)}" : "any time";
    }
    /// The days it covers: "26 dec", or "26 dec to 28 dec".
    public static string Dates(PlanTask t, string today) => Shape.DaysOf(t) > 1 ? $"{Days.Pretty(t.Date)} to {Days.Pretty(Days.Add(t.Date, Shape.Span(t)))}" : Days.Relative(t.Date, today);
    /// "every day", "every monday", "mon, wed and fri", "every weekday".
    public static string Repeats(Repeat r, string date)
    {
        if (r.Every == "day") return "every day"; if (r.Every == "month") return "every month";
        if (r.Days is not { } d) return $"every {Days.Long[Days.Dow(date)]}";
        if (d is [1, 2, 3, 4, 5]) return "every weekday"; if (d.Count == 7) return "every day"; if (d.Count == 1) return $"every {Days.Long[d[0]]}";
        return $"{string.Join(", ", d.Take(d.Count - 1).Select(x => Days.Short[x]))} and {Days.Short[d[^1]]}";
    }
    /// "today", "tomorrow", or the weekday with its date.
    public static string Day(string date, string today) => Days.Between(today, date) is >= -1 and <= 1 ? Days.Relative(date, today) : $"{Days.Short[Days.Dow(date)]} {Days.Pretty(date)}";
}
