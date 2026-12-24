using System.Text.RegularExpressions;

namespace AppleDHD;

/// `Due`: it said "due", "by" or "before", so the time is when it has to be finished. `Effort`: minutes it said it would take, when that is not already its start and end.
public sealed record Heard(string Title, string? Date = null, string? Time = null, string? Cat = null, Repeat? Repeat = null, string? EndDate = null, string? EndTime = null, bool Due = false, int? Effort = null, bool Someday = false, bool Found = false);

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

    const RegexOptions Loose = RegexOptions.IgnoreCase | RegexOptions.CultureInvariant;
    const string To = " ?(?:-|–|to|until|till) ?", Half = @"(am|pm|a\.m\.|p\.m\.)", Num = "([0-9]{1,2})", Th = "(?:st|nd|rd|th)?";

    public static Heard Read(string input, string today)
    {
        var rest = $" {Regex.Replace(input.Trim(), @"\s+", " ")} "; string? date = null, time = null, cat = null, endDate = null, endTime = null; Repeat? repeat = null; int? length = null, effort = null; bool found = false, due = false, someday = false;
        bool Take(string source, Func<Match, bool> accept)
        {
            var m = Regex.Match(rest, $@"(?<=\s){source}(?=[\s,;])", Loose); if (!m.Success || !accept(m)) return false;
            rest = Regex.Replace(Regex.Replace(rest.Remove(m.Index, m.Length), @"\s+", " "), " ([,;])", "$1"); return found = true;
        }
        bool Every(string e, string? d) { repeat = new(e, null); if (d is not null) date = d; return true; }
        bool On(string? d) { if (d is null) return false; date = d; return true; }
        bool At(string? t) { if (t is null) return false; time = t; return true; }
        string G(Match m, int i) => m.Groups[i].Value; int N(Match m, int i) => int.Parse(G(m, i));

        if (!Take("!{2,}", _ => { cat = "vimp"; return true; })) Take("!", _ => { cat = "important"; return true; });

        // How long. Before the clock, so "for 2 hours" is never read as two o'clock.
        Take(@"(?:(?:it )?takes?(?: me)?(?: about)?|about|for(?: about)?) (?:([0-9]{1,3}(?:\.[0-9]{1,2})?)|an?) ?(hours?|hrs?|h|minutes?|mins?|m)(?: (?:and )?([0-9]{1,2}|a half)(?: ?(?:minutes?|mins?|m))?)?", m =>
        {
            var n = G(m, 1) == "" ? 1 : double.Parse(G(m, 1), System.Globalization.CultureInfo.InvariantCulture); var hours = G(m, 2)[0] is 'h' or 'H'; var more = G(m, 3);
            var minutes = (int)Rules.Round(hours ? n * 60 : n) + (more == "" ? 0 : more == "a half" ? 30 : hours && int.TryParse(more, out var x) ? x : 0); if (minutes is <= 0 or > 6000) return false; length = minutes; return true;
        });

        // Repeats.
        bool Several(string names)
        {
            List<int> days = [.. Regex.Matches(names, Day, Loose).Select(m => DowOf(m.Value)).Distinct().Order()]; repeat = new("week", null, days);
            var first = today; while (!days.Contains(Days.Dow(first))) first = Days.Add(first, 1); date = first; return true;
        }
        _ = Take($"every ((?:{Day})(?:(?:, ?and |, ?| and | ?& ?| )(?:{Day}))+)", m => Several(G(m, 1))) || Take("every (?:weekday|working day)", _ => Several("mon tue wed thu fri")) || Take("every weekend", _ => Several("sat sun"))
            || Take($"every ({Day})", m => Every("week", NextDow(today, DowOf(G(m, 1))))) || Take("(?:every ?day|daily)", _ => Every("day", null)) || Take("(?:every week|weekly)", _ => Every("week", null)) || Take("(?:every month|monthly)", _ => Every("month", null));

        // Several days.
        bool Over(string? from, string? to) { if (from is null || to is null || !Days.After(to, from)) return false; date = from; endDate = to; return true; }
        string Next(string from, int dow) => NextDow(Days.Add(from, 1), dow); var tomorrow = Days.Add(today, 1);
        if (repeat is null)
            _ = Take($"(?:from )?{Num}{Th}{To}{Num}{Th} ({Month})", m => { var to = Coming(N(m, 2), MonthOf(G(m, 3)), today); return Over(to is not null && N(m, 1) < N(m, 2) ? Days.Add(to, N(m, 1) - N(m, 2)) : null, to); })
                || Take($"(?:from )?{Num}{Th} ({Month}){To}{Num}{Th} ({Month})", m => { var from = Coming(N(m, 1), MonthOf(G(m, 2)), today); return Over(from, from is null ? null : Coming(N(m, 3), MonthOf(G(m, 4)), from)); })
                || Take($"(?:from )?({Month}) {Num}{Th}{To}{Num}{Th}", m => { var from = Coming(N(m, 2), MonthOf(G(m, 1)), today); return Over(from, from is null ? null : Coming(N(m, 3), MonthOf(G(m, 1)), from)); })
                || Take($"(?:from )?({Day}){To}({Day})", m => { var from = NextDow(today, DowOf(G(m, 1))); return Over(from, Next(from, DowOf(G(m, 2)))); })
                || Take($"(?:from )?(today|tomorrow){To}({Day})", m => { var from = G(m, 1).Equals("today", StringComparison.OrdinalIgnoreCase) ? today : tomorrow; return Over(from, Next(from, DowOf(G(m, 2)))); });

        // The day. "due", "by" and "before" say that it is a deadline, whatever kind of day follows.
        if (date is null && repeat is null) Take("some ?day", _ => someday = true);
        string? kept = null;
        if (repeat is null && endDate is null && Regex.Match(rest, $@"(?<=\s)(?:due(?: (?:on|by|at))?|by|before) (?=today|tonight|tomorrow|tmrw|next|noon|midnight|[0-9]|{Month}|(?:{Day})(?![\p{{L}}0-9]))", Loose) is { Success: true } dl) { kept = rest; rest = rest.Remove(dl.Index, dl.Length); }
        if (date is null && !someday)
            _ = Take("(?:day after tomorrow)", _ => On(Days.Add(today, 2))) || Take("(?:tomorrow|tmrw|tmr)", _ => On(tomorrow)) || Take("(?:today)", _ => On(today)) || Take("(?:tonight)", _ => { time = "20:00"; return On(today); })
                || Take("in ([0-9]{1,3}) days?", m => On(Days.Add(today, N(m, 1)))) || Take("(?:on )?([0-9]{4}-[0-9]{2}-[0-9]{2})", m => On(Days.Is(G(m, 1)) ? G(m, 1) : null))
                || Take($"(?:on (?:the )?|by )?{Num}{Th}(?: of)? ({Month})", m => On(Coming(N(m, 1), MonthOf(G(m, 2)), today))) || Take($"(?:on |by )?({Month}) {Num}{Th}", m => On(Coming(N(m, 2), MonthOf(G(m, 1)), today)))
                || Take($"next ({Day})", m => On(Days.Add(NextDow(tomorrow, DowOf(G(m, 1))), 7))) || Take("next week", _ => On(Days.Add(today, 7)))
                || Take($"(?:on|by|this|coming) ({Day})", m => On(NextDow(tomorrow, DowOf(G(m, 1))))) || Take($"({string.Join('|', Days.Long)})", m => On(NextDow(tomorrow, DowOf(G(m, 1)))));

        // The time.
        bool Times(string? from, string? to) { if (from is null || to is null || from == to) return false; time = from; endTime = to; return true; }
        if (!someday)
            _ = Take($@"(?:from |at )?{Num}(?:[:.]([0-9]{{2}}))? ?{Half}?{To}{Num}(?:[:.]([0-9]{{2}}))? ?{Half}", m =>
                {
                    var to = Clock(G(m, 4), G(m, 5), G(m, 6)); if (G(m, 3) != "") return Times(Clock(G(m, 1), G(m, 2), G(m, 3)), to);
                    // "3-5pm" is both in the afternoon, "11-1pm" is not: the half that makes it the shorter one.
                    var same = Clock(G(m, 1), G(m, 2), G(m, 6)); return Times(same is not null && to is not null && Shape.ToMin(same) < Shape.ToMin(to) ? same : Clock(G(m, 1), G(m, 2), G(m, 6)[0] is 'p' or 'P' ? "am" : "pm"), to);
                })
                || Take($"(?:from |at )?{Num}:([0-9]{{2}}){To}{Num}:([0-9]{{2}})", m => Times(Clock(G(m, 1), G(m, 2), ""), Clock(G(m, 3), G(m, 4), "")))
                || Take($@"(?:at |by |@ ?)?{Num}(?:[:.]([0-9]{{2}}))? ?{Half}", m => At(Clock(G(m, 1), G(m, 2), G(m, 3)))) || Take($"(?:at |by |@ ?)?{Num}:([0-9]{{2}})", m => At(Clock(G(m, 1), G(m, 2), "")))
                || Take("(?:at |by )?(?:noon|midday)", _ => At("12:00")) || Take("(?:at |by )?midnight", _ => At("23:59"));
        if (kept is not null) { if (date is not null || time is not null) due = true; else rest = kept; }

        if (due) { endTime = null; effort = length; }
        else if (length is { } l) { if (time is not null && endTime is null) endTime = Shape.ToClock(Shape.ToMin(time) + l); else if (endTime is null) effort = l; }

        // A dangling "on" or "at" left by the phrase that followed it.
        var title = Regex.Replace(Regex.Replace(Regex.Replace(rest.Trim(), @"^[\s,·-]+|[\s,·-]+$", ""), " (?:on|at|by|for|from|due)$", "", Loose), @"[\s,·-]+$", "").Trim();
        return title == "" ? new(input.Trim()) : new(title, date, time, cat, repeat, endDate, endTime, due, effort, someday, found);
    }
}
