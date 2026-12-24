using System.Globalization;
using System.Text.RegularExpressions;

namespace AppleDHD;

/// Days are kept as "2026-12-25": they sort as words, and no time zone can move them.
public static partial class Days
{
    public static readonly string[] Months = ["january", "february", "march", "april", "may", "june", "july", "august", "september", "october", "november", "december"];
    public static readonly string[] Short = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"];
    public static readonly string[] Long = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];

    [GeneratedRegex(@"^\d{4}-\d{2}-\d{2}$")] private static partial Regex Shape();

    public static string Iso(DateOnly d) => d.ToString("yyyy-MM-dd", CultureInfo.InvariantCulture);
    public static string Iso(DateTime d) => Iso(DateOnly.FromDateTime(d));
    public static string Today() => Iso(DateTime.Now);
    public static DateOnly Of(string s) => DateOnly.ParseExact(s, "yyyy-MM-dd", CultureInfo.InvariantCulture);
    public static bool Is(string? s) => s is not null && Shape().IsMatch(s) && DateOnly.TryParseExact(s, "yyyy-MM-dd", CultureInfo.InvariantCulture, DateTimeStyles.None, out _);
    public static bool Before(string a, string b) => string.CompareOrdinal(a, b) < 0;
    public static bool After(string a, string b) => string.CompareOrdinal(a, b) > 0;

    public static string Add(string s, int n) => Iso(Of(s).AddDays(n));
    /// Whole days from a to b; less than zero when b is earlier.
    public static int Between(string a, string b) => Of(b).DayNumber - Of(a).DayNumber;
    public static string Pretty(string s) { var d = Of(s); return $"{d.Day} {Months[d.Month - 1][..3]}"; }
    public static string PrettyFull(string s) => $"{Pretty(s)} {Of(s).Year}";
    public static string Clock(string t) { var h = int.Parse(t[..2]); return $"{(h % 12 == 0 ? 12 : h % 12)}:{t[3..5]} {(h < 12 ? "AM" : "PM")}"; }

    /// "45 min", "1 hr", "2 hr 30".
    public static string HowLong(double minutes) { var m = (int)Math.Max(0, Rules.Round(minutes)); return m < 60 ? $"{m} min" : m % 60 == 0 ? $"{m / 60} hr" : $"{m / 60} hr {m % 60}"; }
    /// "3:00 – 4:30 PM", saying AM or PM twice only when they differ.
    public static string TimeRange(string from, string to) { string a = Clock(from), b = Clock(to); return $"{(a[^2..] == b[^2..] ? a[..^3] : a)} – {b}"; }
    public static int Dow(string s) => (int)Of(s).DayOfWeek;
    /// The minute of the day a moment falls in, on this PC.
    public static int MinuteOf(double ms) { var d = When(ms); return d.Hour * 60 + d.Minute; }

    public static string Relative(string s, string today) => Between(today, s) switch { 0 => "today", 1 => "tomorrow", -1 => "yesterday", _ => Pretty(s) };
    /// "today", or the name of the weekday: a day by the word people use for it.
    public static string Word(string s, string today) => Between(today, s) is >= -1 and <= 1 ? Relative(s, today) : Long[(int)Of(s).DayOfWeek];

    public static string[] WeekNames(int weekStart) => [.. Short[weekStart..], .. Short[..weekStart]];
    public static string WeekFrom(string s, int weekStart) => Add(s, -(((int)Of(s).DayOfWeek - weekStart + 7) % 7));
    public static string MonthFrom(string s) { var d = Of(s); return Iso(new DateOnly(d.Year, d.Month, 1)); }
    public static string MonthTo(string s) { var d = Of(s); return Iso(new DateOnly(d.Year, d.Month, DateTime.DaysInMonth(d.Year, d.Month))); }
    public static int InMonth(string s) { var d = Of(s); return DateTime.DaysInMonth(d.Year, d.Month); }

    /// The moment a day and a time stand for on this PC, as the milliseconds the web app counts in. A whole day begins at midnight.
    public static double At(string date, string? time)
    {
        var at = Of(date).ToDateTime(time is null ? TimeOnly.MinValue : new TimeOnly(int.Parse(time[..2]), int.Parse(time[3..5])), DateTimeKind.Unspecified);
        if (TimeZoneInfo.Local.IsInvalidTime(at)) at = at.AddHours(1);                  // the hour the clocks skip in spring
        return Ms(DateTime.SpecifyKind(at, DateTimeKind.Local));
    }
    public static double Ms(DateTime local) => (local.ToUniversalTime() - DateTime.UnixEpoch).TotalMilliseconds;
    public static DateTime When(double ms) => DateTime.UnixEpoch.AddMilliseconds(ms).ToLocalTime();
    public static double Now() => Math.Floor(Ms(DateTime.Now));

    public static string DueIn(string date, string? time, double now, string today)
    {
        if (time is not null) return Countdown(At(date, time), now);
        var days = Between(today, date); return days <= 0 ? "today" : days == 1 ? "1 day left" : $"{days} days left";
    }
    public static string Countdown(double at, double now)
    {
        var mins = (int)Rules.Round((at - now) / 60000); if (mins <= 0) return "now"; if (mins < 60) return mins == 1 ? "1 min left" : $"{mins} mins left";
        var hours = mins / 60; if (hours < 24) return hours == 1 ? "1 hr left" : $"{hours} hrs left";
        var days = hours / 24; return days == 1 ? "1 day left" : $"{days} days left";
    }
}
