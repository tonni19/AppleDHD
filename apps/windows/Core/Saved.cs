using System.Globalization;
using System.Text.Encodings.Web;
using System.Text.Json;
using System.Text.Json.Nodes;
using System.Text.RegularExpressions;

namespace AppleDHD;

/// Reading and writing the planner. Whatever version saved it is understood, and a damaged record is dropped on its own instead of taking the rest with it.
public static partial class Saved
{
    public const int Version = 3;
    static readonly JsonWriterOptions Plain = new() { Encoder = JavaScriptEncoder.UnsafeRelaxedJsonEscaping }, Neat = new() { Encoder = JavaScriptEncoder.UnsafeRelaxedJsonEscaping, Indented = true };

    // ------------------------------------------------------------ reading, forgiving
    static JsonObject Rec(JsonNode? n) => n as JsonObject ?? [];
    static JsonArray Arr(JsonNode? n) => n as JsonArray ?? [];
    static string? Text(JsonNode? n) => n is JsonValue v && v.GetValueKind() == JsonValueKind.String ? v.GetValue<string>() : null;
    static bool IsNum(JsonNode? n) => n is JsonValue v && v.GetValueKind() == JsonValueKind.Number;
    static bool Bool(JsonNode? n, bool or = false) => n is JsonValue v ? v.GetValueKind() switch { JsonValueKind.True => true, JsonValueKind.False => false, _ => or } : or;
    [GeneratedRegex(@"^\s*[+-]?([0-9]+\.?[0-9]*|\.[0-9]+)([eE][+-]?[0-9]+)?")] private static partial Regex Leading();
    static double Num(JsonNode? n, double or = 0) => IsNum(n) ? double.Parse(n!.ToJsonString(), CultureInfo.InvariantCulture) : Text(n) is { } s && Leading().Match(s) is { Success: true } m ? double.Parse(m.Value, CultureInfo.InvariantCulture) : or;
    static string Id(JsonNode? n) => Text(n) is { Length: > 0 } s ? s : IsNum(n) ? n!.ToJsonString() : NewId();
    public static string NewId() => Guid.NewGuid().ToString("n")[..16];
    static string? Day(JsonNode? n) => Text(n) is { } s && Days.Is(s) ? s : null;
    static List<string> DaysIn(JsonNode? n) => [.. Arr(n).Select(Day).OfType<string>()];
    static List<T> All<T>(JsonNode? n, Func<JsonObject, int, T?> make) where T : class => [.. Arr(n).Select((x, i) => make(Rec(x), i)).OfType<T>()];
    static int Whole(double n) => (int)Math.Clamp(Rules.Round(n), int.MinValue, int.MaxValue);

    [GeneratedRegex(@"^([01][0-9]|2[0-3]):[0-5][0-9]")] private static partial Regex Time();
    static string? Clock(JsonNode? n) => Text(n) is { } s && Time().IsMatch(s) ? s[..5] : null;
    static List<int> Weekdays(JsonNode? n) => [.. Arr(n).Where(IsNum).Select(x => Num(x)).Where(x => x is >= 0 and <= 6 && x == Math.Floor(x)).Select(x => (int)x).Distinct().Order()];
    /// Minutes that make sense, or nothing.
    static int? Minutes(JsonNode? n, int most) => Whole(Num(n)) is > 0 and var m ? Math.Min(most, m) : null;
    static Step? ToStep(JsonObject o, int _) => (Text(o["text"]) ?? "").Trim() is { Length: > 0 } t ? new(Id(o["id"]), t, Day(o["doneOn"])) : null;
    static Session? ToSession(JsonObject o, int _) => Day(o["date"]) is { } d && Clock(o["time"]) is { } t && Minutes(o["minutes"], 1440) is { } m ? new(Id(o["id"]), d, t, m, Bool(o["done"])) : null;
    static PlanTask? ToTask(JsonObject o, int _)
    {
        if (Day(o["date"]) is not { } date || (Text(o["title"]) ?? "").Trim() is not { Length: > 0 } title) return null;
        var order = Rec(o["dayOrder"]).Where(x => Days.Is(x.Key) && IsNum(x.Value)).ToDictionary(x => x.Key, x => Num(x.Value)); var r = Rec(o["repeat"]);
        return Shape.Settle(new()
        {
            Id = Id(o["id"]), Title = title, Cat = Text(o["cat"]) ?? "mild", Date = date, Time = Clock(o["time"]), EndDate = Day(o["endDate"]), EndTime = Clock(o["endTime"]), Done = Bool(o["done"]), Note = Text(o["note"]) is { Length: > 0 } n ? n : null,
            Remind = o["remind"] is null ? null : Whole(Num(o["remind"])), Repeat = Text(r["every"]) is "day" or "week" or "month" ? new(Text(r["every"])!, Day(r["until"]), Weekdays(r["days"])) : null,
            Due = Bool(o["due"]), Effort = Minutes(o["effort"], 60000), Worked = Minutes(o["worked"], 60000), Fixed = Bool(o["fixed"]), Someday = Bool(o["someday"]), Steps = All(o["steps"], ToStep), Sessions = All(o["sessions"], ToSession),
            DoneDates = DaysIn(o["doneDates"]), SkipDates = DaysIn(o["skipDates"]), Order = Num(o["order"]), DayOrder = order.Count > 0 ? order : null, CreatedAt = Num(o["createdAt"], Days.Now()),
        });
    }
    /// Before version 3 every new task was numbered as it was added, so a day never went by time. A day arranged by hand was numbered from 0; those keep their order.
    static List<PlanTask> Settle(List<PlanTask> l)
    {
        var many = l.GroupBy(t => t.Date).Where(g => g.Count() > 1 && g.Any(t => t.Order == 0) && g.Any(t => t.Order > 0)).Select(g => g.Key).ToHashSet();
        return [.. l.Select(t => !many.Contains(t.Date) ? t with { Order = 0 } : t.Repeat is null ? t with { Order = t.Order + 1 } : t with { Order = 0, DayOrder = new Dictionary<string, double> { [t.Date] = t.Order + 1 } })];
    }
    static Goal? ToGoal(JsonObject o, int _)
    {
        if ((Text(o["name"]) ?? "").Trim() is not { Length: > 0 } name) return null; var perDay = Math.Max(0.25, Num(o["perDay"], 1)); var log = new Dictionary<string, double>();
        foreach (var d in DaysIn(o["ticks"])) log[d] = perDay; foreach (var (d, h) in Rec(o["log"])) if (Days.Is(d)) log[d] = Math.Max(0, Num(h));
        return new() { Id = Id(o["id"]), Name = name, PerDay = perDay, TargetD = Math.Max(1, Whole(Num(o["targetD"], 1))), StartDate = Day(o["startDate"]) ?? log.Keys.Order(StringComparer.Ordinal).FirstOrDefault() ?? "", Log = log, Archived = Bool(o["archived"]), CreatedAt = Num(o["createdAt"], Days.Now()) };
    }
    static Period? ToPeriod(JsonObject o, int _) => Day(o["start"]) is { } s ? new(Id(o["id"]), s, Day(o["end"])) : null;
    static Spend? ToSpend(JsonObject o, int _) => Day(o["date"]) is { } d && Num(o["amount"]) is var a && a != 0 ? new(Id(o["id"]), d, a, Text(o["label"]) is { Length: > 0 } l ? l : null) : null;
    static BudgetNote? ToBudgetNote(JsonObject o, int _) => (Text(o["text"]) ?? "").Trim() is { Length: > 0 } t ? new(Id(o["id"]), Day(o["date"]) ?? "", t, Bool(o["done"])) : null;
    static Note? ToNote(JsonObject o, int _)
    {
        string title = (Text(o["title"]) ?? "").Trim(), text = Text(o["text"]) ?? ""; var stickies = All(o["stickies"], (s, i) => new Sticky(Id(s["id"]), Text(s["text"]) ?? "", Math.Max(0, Whole(Num(s["color"], i))), Num(s["order"], i)));
        if (title == "" && text == "" && stickies.Count == 0) return null;
        var (clean, marked) = Lines.FromOldMarks(text); var numbers = Arr(o["checked"]).Where(IsNum).Select(x => Whole(Num(x))).ToList(); var labels = Arr(o["checked"]).Select(Text).OfType<string>().ToList();
        return new() { Id = Id(o["id"]), Title = title == "" ? "untitled note" : title, Kind = Text(o["kind"]) == "board" ? "board" : "page", Color = Math.Max(0, Whole(Num(o["color"]))), Text = clean, Checked = numbers.Count > 0 ? numbers : labels.Count > 0 ? Lines.FromLabels(clean, labels) : marked, Stickies = [.. stickies.OrderBy(s => s.Order)], UpdatedAt = Num(o["updatedAt"], Days.Now()) };
    }
    static Settings ToSettings(JsonObject o, int? oldCycle)
    {
        var d = new Settings(); Dictionary<string, bool> Flags(string name, Func<string, bool> or) => Settings.Keys.ToDictionary(k => k, k => Bool(Rec(o[name])[k], or(k)));
        // The planned part of the day has to be at least three hours long, and end after it starts.
        string from = Clock(o["dayStart"]) ?? d.DayStart, to = Clock(o["dayEnd"]) ?? d.DayEnd; var whole = int.Parse(to[..2]) - int.Parse(from[..2]) >= 3;
        return new()
        {
            Currency = Text(o["currency"]) is { Length: > 0 } c ? c : d.Currency, WeekStart = IsNum(o["weekStart"]) && Num(o["weekStart"]) is var w and >= 0 and <= 6 && w == Math.Floor(w) ? (int)w : 0,
            UpcomingDays = Math.Clamp(Whole(Num(o["upcomingDays"], d.UpcomingDays)), 7, 60), CardOpacity = Math.Clamp(Num(o["cardOpacity"], d.CardOpacity), 0.4, 1), ArtworkEnabled = Bool(o["artworkEnabled"], true),
            Sections = Flags("sections", _ => true), Collapsed = Flags("collapsed", k => d.Collapsed[k]), Haptics = Bool(o["haptics"], true), Notifications = Bool(o["notifications"], true),
            CycleLength = o["cycleLength"] is null ? oldCycle : Math.Clamp(Whole(Num(o["cycleLength"], 28)), 15, 60), PinnedNote = Text(o["pinnedNote"]), GuideSeen = Bool(o["guideSeen"]), Streak = Bool(o["streak"], true),
            Look = Text(o["look"]) is "matcha" or "blueberry" ? Text(o["look"])! : "peach", DayStart = whole ? from : d.DayStart, DayEnd = whole ? to : d.DayEnd, DailyLimit = Math.Clamp(Whole(Num(o["dailyLimit"], d.DailyLimit)), 30, 720),
            RestDays = [.. Weekdays(o["restDays"]).Take(6)],                // a week of nothing but rest days would leave nowhere to plan anything
            BestTime = Text(o["bestTime"]) is "morning" or "afternoon" or "evening" ? Text(o["bestTime"]) : null, RemindBy = !o.ContainsKey("remindBy") ? d.RemindBy : o["remindBy"] is null ? null : Math.Max(0, Whole(Num(o["remindBy"], 10))),
            Tabs = [.. Arr(o["tabs"]).Select(Text).OfType<string>().Where(Settings.Pickable.Contains).Concat(d.Tabs).Distinct().Take(2)], Wrapped = Day(o["wrapped"]), SlimSide = Bool(o["slimSide"]), ShowKeys = Bool(o["showKeys"]),
        };
    }
    static List<string> Seasoned(IEnumerable<string> days) => [.. days.Distinct().Order(StringComparer.Ordinal).TakeLast(800)];
    /// The streak of a planner from before streaks: only days its own records can vouch for.
    static List<string> Worked(JsonObject body)
    {
        var today = Days.Today(); var l = new List<string>(); void Made(JsonNode? ms) { if (IsNum(ms) && Num(ms) > 0) l.Add(Days.Iso(Days.When(Num(ms)))); }
        foreach (var g in Arr(body["goals"])) foreach (var (d, h) in Rec(Rec(g)["log"])) if (Days.Is(d) && Num(h) > 0) l.Add(d);
        foreach (var s in Arr(body["spends"])) if (Day(Rec(s)["date"]) is { } d) l.Add(d);
        foreach (var t in Arr(body["tasks"])) { l.AddRange(DaysIn(Rec(t)["doneDates"])); Made(Rec(t)["createdAt"]); }
        foreach (var n in Arr(body["lists"])) Made(Rec(n)["updatedAt"]);
        return Seasoned(l.Where(d => !Days.After(d, today)));
    }

    static JsonObject Body(JsonNode? raw) { var root = Rec(raw); return IsNum(root["v"]) ? Rec(root["data"]) : root; }
    static WorkTimer? ToTimer(JsonObject o, List<Goal> goals, List<PlanTask> tasks)
    {
        if (Num(o["startedAt"]) is not (> 0 and var at)) return null; var planned = Minutes(o["minutes"], 480);
        if (Text(o["goalId"]) is { } g && goals.Any(x => x.Id == g)) return new(g, null, null, planned, at);
        return Day(o["date"]) is { } d && Text(o["taskId"]) is { } t && tasks.Any(x => x.Id == t.Split('#')[0]) ? new(null, t, d, planned, at) : null;
    }
    public static Planner Migrate(JsonNode? raw)
    {
        var root = Rec(raw); var body = Body(raw); var old = Rec(body["period"]); int? cycle = old.ContainsKey("cycle") ? Math.Clamp(Whole(Num(old["cycle"], 28)), 15, 60) : null;
        var periods = All(body["periods"], ToPeriod); if (periods.Count == 0 && ToPeriod(old, 0) is { } p) periods.Add(p);
        var tasks = All(body["tasks"], ToTask); var goals = All(body["goals"], ToGoal); var b = Rec(body["budget"]);
        return new()
        {
            Tasks = Num(root["v"], 1) < 3 ? Settle(tasks) : tasks, Goals = goals, Periods = [.. periods.OrderBy(x => x.Start, StringComparer.Ordinal)],
            Budget = new(Text(b["scope"]) is "day" or "month" ? Text(b["scope"])! : "week", Math.Max(0, Num(b["amount"])), Math.Max(0, Num(b["saving"]))), Spends = All(body["spends"], ToSpend),
            BudgetNotes = All(body["budgetNotes"] ?? body["notes"], ToBudgetNote), Lists = All(body["lists"], ToNote), ActiveDays = body["activeDays"] is JsonArray ? Seasoned(DaysIn(body["activeDays"])) : Worked(body),
            Settings = ToSettings(Rec(body["settings"]), cycle), Timer = ToTimer(Rec(body["timer"]), goals, tasks),
        };
    }
    /// Migrate forgives anything, which is wrong for a file picked by mistake: it would "restore" as an empty planner over the real one.
    static bool IsPlanner(JsonNode? raw) { var b = Body(raw); return b["tasks"] is JsonArray && new[] { "goals", "budget", "lists", "settings", "spends" }.Any(b.ContainsKey); }
    /// The planner in a text, or null when it is not one.
    public static Planner? Read(string text) { try { var n = JsonNode.Parse(text); return IsPlanner(n) ? Migrate(n) : null; } catch (JsonException) { return null; } }

    // ------------------------------------------------------------ writing
    public static string Write(Planner d, bool backup = false)
    {
        using var m = new MemoryStream(); using (var w = new Utf8JsonWriter(m, backup ? Neat : Plain))
        {
            w.WriteStartObject(); w.WriteNumber("v", Version); if (backup) { w.WriteString("app", "appledhd"); w.WriteString("exportedAt", DateTime.UtcNow.ToString("yyyy-MM-dd'T'HH:mm:ss.fff'Z'", CultureInfo.InvariantCulture)); }
            w.WritePropertyName("data"); Put(w, d); w.WriteEndObject();
        }
        return System.Text.Encoding.UTF8.GetString(m.ToArray());
    }
    static void Put(Utf8JsonWriter w, Planner d)
    {
        void S(string k, string? v) { if (v is null) w.WriteNull(k); else w.WriteString(k, v); } void Maybe(string k, string? v) { if (v is not null) w.WriteString(k, v); }
        void Yes(string k, bool v) { if (v) w.WriteBoolean(k, true); } void Some(string k, int? v) { if (v is { } n) w.WriteNumber(k, n); } void N(string k, int? v) { if (v is { } n) w.WriteNumber(k, n); else w.WriteNull(k); }
        void L<T>(string k, IEnumerable<T> l, Action<T> one) { w.WriteStartArray(k); foreach (var x in l) one(x); w.WriteEndArray(); } void O<T>(string k, IEnumerable<T> l, Action<T> one) => L(k, l, x => { w.WriteStartObject(); one(x); w.WriteEndObject(); });
        void Flags(string k, IReadOnlyDictionary<string, bool> m) { w.WriteStartObject(k); foreach (var x in Settings.Keys) w.WriteBoolean(x, m[x]); w.WriteEndObject(); } void Hours(string k, IReadOnlyDictionary<string, double> m) { w.WriteStartObject(k); foreach (var (a, b) in m) w.WriteNumber(a, b); w.WriteEndObject(); }
        w.WriteStartObject();
        O("tasks", d.Tasks, t =>
        {
            S("id", t.Id); S("title", t.Title); S("cat", t.Cat); S("date", t.Date); S("time", t.Time); Maybe("endDate", t.EndDate); Maybe("endTime", t.EndTime); Yes("due", t.Due); Some("effort", t.Effort); Some("worked", t.Worked); Yes("fixed", t.Fixed); Yes("someday", t.Someday);
            if (t.Steps.Count > 0) O("steps", t.Steps, s => { S("id", s.Id); S("text", s.Text); S("doneOn", s.DoneOn); }); if (t.Sessions.Count > 0) O("sessions", t.Sessions, s => { S("id", s.Id); S("date", s.Date); S("time", s.Time); w.WriteNumber("minutes", s.Minutes); w.WriteBoolean("done", s.Done); });
            w.WriteBoolean("done", t.Done); Maybe("note", t.Note); if (t.Remind is { } r) w.WriteNumber("remind", r); else w.WriteNull("remind");
            if (t.Repeat is { } e) { w.WriteStartObject("repeat"); S("every", e.Every); S("until", e.Until); if (e.Days is { } days) L("days", days, w.WriteNumberValue); w.WriteEndObject(); } else w.WriteNull("repeat");
            L("doneDates", t.DoneDates, w.WriteStringValue); L("skipDates", t.SkipDates, w.WriteStringValue); w.WriteNumber("order", t.Order); if (t.DayOrder is { } o) Hours("dayOrder", o); w.WriteNumber("createdAt", t.CreatedAt);
        });
        O("goals", d.Goals, g => { S("id", g.Id); S("name", g.Name); w.WriteNumber("perDay", g.PerDay); w.WriteNumber("targetD", g.TargetD); S("startDate", g.StartDate); Hours("log", g.Log); if (g.Archived) w.WriteBoolean("archived", true); w.WriteNumber("createdAt", g.CreatedAt); });
        O("periods", d.Periods, p => { S("id", p.Id); S("start", p.Start); S("end", p.End); });
        w.WriteStartObject("budget"); S("scope", d.Budget.Scope); w.WriteNumber("amount", d.Budget.Amount); w.WriteNumber("saving", d.Budget.Saving); w.WriteEndObject();
        O("spends", d.Spends, s => { S("id", s.Id); S("date", s.Date); w.WriteNumber("amount", s.Amount); Maybe("label", s.Label); });
        O("budgetNotes", d.BudgetNotes, n => { S("id", n.Id); S("date", n.Date); S("text", n.Text); w.WriteBoolean("done", n.Done); });
        O("lists", d.Lists, n => { S("id", n.Id); S("title", n.Title); S("kind", n.Kind); w.WriteNumber("color", n.Color); S("text", n.Text); L("checked", n.Checked, w.WriteNumberValue); O("stickies", n.Stickies, s => { S("id", s.Id); S("text", s.Text); w.WriteNumber("color", s.Color); w.WriteNumber("order", s.Order); }); w.WriteNumber("updatedAt", n.UpdatedAt); });
        L("activeDays", d.ActiveDays, w.WriteStringValue); var c = d.Settings;
        w.WriteStartObject("settings"); S("look", c.Look); S("currency", c.Currency); w.WriteNumber("weekStart", c.WeekStart); w.WriteNumber("upcomingDays", c.UpcomingDays); w.WriteNumber("cardOpacity", c.CardOpacity); S("artworkUrl", c.ArtworkUrl); w.WriteBoolean("artworkEnabled", c.ArtworkEnabled); Flags("sections", c.Sections); Flags("collapsed", c.Collapsed);
        w.WriteBoolean("haptics", c.Haptics); w.WriteBoolean("notifications", c.Notifications); if (c.CycleLength is { } len) w.WriteNumber("cycleLength", len); else w.WriteNull("cycleLength"); S("pinnedNote", c.PinnedNote); w.WriteBoolean("guideSeen", c.GuideSeen); w.WriteBoolean("streak", c.Streak);
        S("dayStart", c.DayStart); S("dayEnd", c.DayEnd); w.WriteNumber("dailyLimit", c.DailyLimit); L("restDays", c.RestDays, w.WriteNumberValue); S("bestTime", c.BestTime); N("remindBy", c.RemindBy); L("tabs", c.Tabs, w.WriteStringValue); S("wrapped", c.Wrapped); w.WriteBoolean("slimSide", c.SlimSide); w.WriteBoolean("showKeys", c.ShowKeys); w.WriteEndObject();
        if (d.Timer is { } q) { w.WriteStartObject("timer"); S("goalId", q.GoalId); S("taskId", q.TaskId); S("date", q.Date); N("minutes", q.Minutes); w.WriteNumber("startedAt", q.StartedAt); w.WriteEndObject(); } else w.WriteNull("timer");
        w.WriteEndObject();
    }
}
