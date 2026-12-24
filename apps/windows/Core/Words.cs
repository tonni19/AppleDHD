using System.Text.RegularExpressions;

namespace AppleDHD;

public sealed record Heard(string Title, string? Date, string? Time, string? Cat, Repeat? Repeat, bool Found);

/// Reads a task the way you would say it: "dsa exam friday 9am !!", "gym every monday 6:30pm". Only plain, unmistakable phrases count; anything else stays in the title.
public static class Words
{
    const string Month = "jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?";
    const string Day = "sun(?:day)?|mon(?:day)?|tue(?:s(?:day)?)?|wed(?:nesday)?|thu(?:rs(?:day)?)?|fri(?:day)?|sat(?:urday)?";
    static int MonthOf(string s) => Array.FindIndex(Days.Months, m => m.StartsWith(s[..3], StringComparison.OrdinalIgnoreCase)) + 1;
    static int DowOf(string s) => Array.FindIndex(Days.Long, d => d.StartsWith(s[..3], StringComparison.OrdinalIgnoreCase));
    static string NextDow(string from, int dow) => Days.Add(from, (dow - (int)Days.Of(from).DayOfWeek + 7) % 7);
    static string? Coming(int day, int month, string today)
    {
        var y = Days.Of(today).Year;
        foreach (var year in (int[])[y, y + 1]) { if (day < 1 || day > DateTime.DaysInMonth(year, month)) continue; var d = Days.Iso(new DateOnly(year, month, day)); if (!Days.Before(d, today)) return d; }
        return null;
    }
    static string? Clock(string h, string m, string half)
    {
        int hour = int.Parse(h), min = m == "" ? 0 : int.Parse(m); if (min > 59) return null;
        if (half != "") { if (hour is < 1 or > 12) return null; hour = hour % 12 + (char.ToLowerInvariant(half[0]) == 'p' ? 12 : 0); } else if (hour > 23) return null;
        return $"{hour:00}:{min:00}";
    }

    public static Heard Read(string input, string today)
    {
        var rest = $" {Regex.Replace(input.Trim(), @"\s+", " ")} "; string? date = null, time = null, cat = null; Repeat? repeat = null; var found = false;
        bool Take(string source, Func<Match, bool> accept)
        {
            var m = Regex.Match(rest, $@"(?<=\s){source}(?=\s)", RegexOptions.IgnoreCase | RegexOptions.CultureInvariant);
            if (!m.Success || !accept(m)) return false; rest = Regex.Replace(rest.Remove(m.Index, m.Length), @"\s+", " "); return found = true;
        }
        bool Every(string e, string? d) { repeat = new(e, null); if (d is not null) date = d; return true; }
        bool On(string? d) { if (d is null) return false; date = d; return true; }
        bool At(string? t) { if (t is null) return false; time = t; return true; }
        string G(Match m, int i) => m.Groups[i].Value;

        if (!Take("!{2,}", _ => { cat = "vimp"; return true; })) Take("!", _ => { cat = "important"; return true; });
        _ = Take($"every ({Day})", m => Every("week", NextDow(today, DowOf(G(m, 1))))) || Take("(?:every ?day|daily)", _ => Every("day", null)) || Take("(?:every week|weekly)", _ => Every("week", null)) || Take("(?:every month|monthly)", _ => Every("month", null));
        var tomorrow = Days.Add(today, 1);
        if (date is null)
            _ = Take("(?:day after tomorrow)", _ => On(Days.Add(today, 2))) || Take("(?:tomorrow|tmrw|tmr)", _ => On(tomorrow)) || Take("(?:today)", _ => On(today)) || Take("(?:tonight)", _ => { time = "20:00"; return On(today); })
                || Take("in ([0-9]{1,3}) days?", m => On(Days.Add(today, int.Parse(G(m, 1))))) || Take("(?:on )?([0-9]{4}-[0-9]{2}-[0-9]{2})", m => On(Days.Is(G(m, 1)) ? G(m, 1) : null))
                || Take($"(?:on (?:the )?|by )?([0-9]{{1,2}})(?:st|nd|rd|th)?(?: of)? ({Month})", m => On(Coming(int.Parse(G(m, 1)), MonthOf(G(m, 2)), today))) || Take($"(?:on |by )?({Month}) ([0-9]{{1,2}})(?:st|nd|rd|th)?", m => On(Coming(int.Parse(G(m, 2)), MonthOf(G(m, 1)), today)))
                || Take($"next ({Day})", m => On(Days.Add(NextDow(tomorrow, DowOf(G(m, 1))), 7))) || Take("next week", _ => On(Days.Add(today, 7)))
                || Take($"(?:on|by|this|coming) ({Day})", m => On(NextDow(tomorrow, DowOf(G(m, 1))))) || Take($"({string.Join('|', Days.Long)})", m => On(NextDow(tomorrow, DowOf(G(m, 1)))));
        _ = Take(@"(?:at |by |@ ?)?([0-9]{1,2})(?:[:.]([0-9]{2}))? ?(am|pm|a\.m\.|p\.m\.)", m => At(Clock(G(m, 1), G(m, 2), G(m, 3)))) || Take("(?:at |by |@ ?)?([0-9]{1,2}):([0-9]{2})", m => At(Clock(G(m, 1), G(m, 2), ""))) || Take("(?:at |by )?(?:noon|midday)", _ => At("12:00")) || Take("(?:at |by )?midnight", _ => At("23:59"));

        var title = Regex.Replace(Regex.Replace(rest.Trim(), @"^[\s,·-]+|[\s,·-]+$", ""), " (?:on|at|by|for)$", "", RegexOptions.IgnoreCase | RegexOptions.CultureInvariant).Trim();
        return title == "" ? new(input.Trim(), null, null, null, null, false) : new(title, date, time, cat, repeat, found);
    }
}
