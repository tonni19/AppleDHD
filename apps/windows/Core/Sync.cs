using System.Text.Json;
using System.Text.Json.Nodes;

namespace AppleDHD;

/// Without a value the thing was taken away. Base is only on what is written on a page: the last version of it from another device that this one grew out of.
public sealed record Known(JsonNode? Value, bool Live, double T, string D, double? Base = null);
public sealed record SyncState(string Dev, double Clock, Dictionary<string, Known> All);

/// One planner on several devices, the same rules as src/lib/sync.ts: the planner is looked at as many small things, each remembers when it was last changed and on which device, and of two versions the later one counts.
public static class Sync
{
    sealed record Kind(string? As = null, string[]? Together = null, string? Each = null, string[]? Marks = null, string? Rows = null);
    static readonly (string List, Kind Kind)[] Kinds =
    [
        ("tasks", new("when", ["date", "time", "endDate", "endTime", "due", "someday", "repeat"], "dayOrder", ["doneDates", "skipDates"])),
        ("goals", new(Each: "log")), ("periods", new("span", ["start", "end"])), ("spends", new()), ("budgetNotes", new()), ("lists", new("page", ["text", "checked"], Rows: "stickies")),
    ];
    /// What belongs to the device and not to the person.
    static readonly HashSet<string> Here = ["cardOpacity", "artworkUrl", "artworkEnabled", "collapsed", "haptics", "notifications", "slimSide", "showKeys"];
    static Kind? KindOf(string list) => Kinds.FirstOrDefault(k => k.List == list).Kind;
    static string Esc(string s) => s.Replace("~", "~0").Replace("/", "~1");
    static string Unesc(string s) => s.Replace("~1", "/").Replace("~0", "~");
    static string Parent(string key) => key[..Math.Max(0, key.LastIndexOf('/'))];
    static bool Off(JsonNode? v) => v is null || v.GetValueKind() is JsonValueKind.Null or JsonValueKind.False;
    static JsonNode Yes => JsonValue.Create(true);
    static JsonObject Tree(Planner d) => JsonNode.Parse(Saved.Write(d))!["data"]!.AsObject();

    /// The planner in small things.
    public static Dictionary<string, JsonNode?> Flatten(Planner d) => Flatten(Tree(d));
    static Dictionary<string, JsonNode?> Flatten(JsonObject root)
    {
        var o = new Dictionary<string, JsonNode?>();
        foreach (var (list, kind) in Kinds) foreach (var row in root[list]!.AsArray().Select(r => r!.AsObject()))
        {
            var at = $"{list}/{Esc(row["id"]!.GetValue<string>())}"; o[at] = Yes; var group = new JsonObject();
            foreach (var (k, v) in row)
            {
                // What is not there and what is off are the same thing.
                if (k == "id" || Off(v)) continue;
                if (kind.Together?.Contains(k) == true) group[k] = v!.DeepClone();
                else if (kind.Each == k) foreach (var (x, y) in v!.AsObject()) o[$"{at}/{k}/{Esc(x)}"] = y?.DeepClone();
                else if (kind.Marks?.Contains(k) == true) foreach (var x in v!.AsArray()) o[$"{at}/{k}/{Esc(x!.GetValue<string>())}"] = Yes;
                else if (kind.Rows == k) foreach (var s in v!.AsArray().Select(s => s!.AsObject()))
                {
                    var under = $"{at}/{k}/{Esc(s["id"]!.GetValue<string>())}"; o[under] = Yes;
                    foreach (var (x, y) in s) if (x != "id" && !Off(y)) o[$"{under}/{x}"] = y!.DeepClone();
                }
                else o[$"{at}/{k}"] = v!.DeepClone();
            }
            if (kind.As is { } name) o[$"{at}/{name}"] = group;
        }
        o["budget"] = root["budget"]!.DeepClone(); o["timer"] = root["timer"]?.DeepClone();
        foreach (var x in root["activeDays"]!.AsArray()) o[$"activeDays/{x!.GetValue<string>()}"] = Yes;
        foreach (var (k, v) in root["settings"]!.AsObject())
        {
            if (Here.Contains(k)) continue;
            if (k == "sections") foreach (var (x, y) in v!.AsObject()) o[$"settings/sections/{x}"] = y?.DeepClone(); else o[$"settings/{k}"] = v?.DeepClone();
        }
        return o;
    }

    static bool Later(Known a, Known b) => a.T > b.T || (a.T == b.T && string.CompareOrdinal(a.D, b.D) > 0);
    static bool Live(Dictionary<string, Known> all, string key) => all.TryGetValue(key, out var e) && e.Live;
    static bool IsPage(string key) => key.StartsWith("lists/", StringComparison.Ordinal) && key.EndsWith("/page", StringComparison.Ordinal) && key.Count(c => c == '/') == 2;

    /// Whatever belonged to something that was taken away goes with it.
    static Dictionary<string, Known> Prune(Dictionary<string, Known> all)
    {
        var o = new Dictionary<string, Known>(all.Count);
        foreach (var (key, e) in all)
        {
            var up = Parent(key); var gone = false;
            while (up != "" && !gone) { gone = all.TryGetValue(up, out var p) && !p.Live; up = Parent(up); }
            if (!gone) o[key] = e;
        }
        return o;
    }

    /// Notes down what changed between two moments on this device. The clock never runs backwards, even when the device's own does.
    public static SyncState Stamp(SyncState s, Dictionary<string, JsonNode?> was, Dictionary<string, JsonNode?> now, double time)
    {
        var changed = now.Where(x => !was.TryGetValue(x.Key, out var v) || !JsonNode.DeepEquals(v, x.Value)).ToList();
        var gone = was.Keys.Where(k => !now.ContainsKey(k) && (!was.ContainsKey(Parent(k)) || now.ContainsKey(Parent(k)))).ToList();
        if (changed.Count == 0 && gone.Count == 0) return s;
        var clock = Math.Max(s.Clock + 1, time); var all = new Dictionary<string, Known>(s.All);
        foreach (var (k, v) in changed)
        {
            var old = s.All.GetValueOrDefault(k);
            all[k] = new(v, true, clock, s.Dev, !IsPage(k) ? null : old is null ? 0 : old.D == s.Dev ? old.Base ?? 0 : old.T);
        }
        foreach (var k in gone) all[k] = new(null, false, clock, s.Dev);
        return new(s.Dev, clock, Prune(all));
    }

    /// The day a planner was last used, as a moment: what two devices that never met are compared by.
    static double Fresh(JsonObject d)
    {
        var l = new List<double> { 2 };
        if (d["activeDays"]!.AsArray().LastOrDefault() is { } day) l.Add((DateTime.ParseExact(day.GetValue<string>(), "yyyy-MM-dd", System.Globalization.CultureInfo.InvariantCulture) - DateTime.UnixEpoch).TotalMilliseconds);
        foreach (var (list, at) in new[] { ("tasks", "createdAt"), ("lists", "updatedAt"), ("goals", "createdAt") }) l.AddRange(d[list]!.AsArray().Select(r => r![at]!.GetValue<double>()));
        return l.Max();
    }

    /// A device joins with the planner it already has. Its rows are added to what the others have. Settings that were never touched count for nothing, so a new device takes on the ones that were chosen elsewhere.
    public static SyncState Join(string dev, Planner d)
    {
        var root = Tree(d); var plain = Flatten(new Planner()); var t = Fresh(root); var all = new Dictionary<string, Known>();
        foreach (var (k, v) in Flatten(root)) all[k] = new(v, true, KindOf(k.Split('/')[0]) is not null ? t : plain.TryGetValue(k, out var p) && JsonNode.DeepEquals(p, v) ? 0 : 1, dev, IsPage(k) ? 0 : null);
        return new(dev, t, all);
    }

    static string Text(Known e) => e.Value is JsonObject o && o["text"] is { } t ? t.GetValue<string>() : "";
    static string Base36(double n) { var x = (long)n; if (x == 0) return "0"; var s = ""; for (; x > 0; x /= 36) s = "0123456789abcdefghijklmnopqrstuvwxyz"[(int)(x % 36)] + s; return s; }
    static IEnumerable<(string, Known)> CopyOf(string at, Known lost, Known? title)
    {
        var to = $"{at}-{Base36(lost.T)}"; Known E(JsonNode? v, double? b = null) => new(v, true, lost.T, lost.D, b);
        yield return (to, E(Yes)); yield return ($"{to}/title", E(JsonValue.Create($"{(title is { Live: true, Value: { } v } ? v.GetValue<string>() : "note")} (the other copy)"))); yield return ($"{to}/kind", E(JsonValue.Create("page")));
        yield return ($"{to}/color", E(JsonValue.Create(0))); yield return ($"{to}/page", E(lost.Value, 0)); yield return ($"{to}/updatedAt", E(JsonValue.Create(lost.T)));
    }

    /// Puts together what two devices know.
    public static SyncState Merge(SyncState mine, Dictionary<string, Known> theirs)
    {
        var all = new Dictionary<string, Known>(mine.All); var copies = new List<(string Of, List<(string, Known)> Rows)>(); var clock = mine.Clock;
        foreach (var (key, b) in theirs)
        {
            clock = Math.Max(clock, b.T);
            if (!all.TryGetValue(key, out var a)) { all[key] = b; continue; }
            var (won, lost) = Later(b, a) ? (b, a) : (a, b); all[key] = won;
            // Both were written without knowing of the other: the one that lost is kept as a note of its own.
            if (IsPage(key) && won.Live && lost.Live && won.D != lost.D && lost.T > (won.Base ?? 0) && Text(lost).Trim() is { Length: > 0 } text && !Text(won).Contains(text, StringComparison.Ordinal))
                copies.Add((Parent(key), [.. CopyOf(Parent(key), lost, all.GetValueOrDefault($"{Parent(key)}/title"))]));
        }
        // Both devices may do this, each on its own, and come to the same copy. One that was thrown away since stays away.
        foreach (var (of, rows) in copies) if (Live(all, of)) foreach (var (k, e) in rows) if (!all.TryGetValue(k, out var was) || Later(e, was)) all[k] = e;
        return new(mine.Dev, clock, Prune(all));
    }

    /// The planner that comes out of it. What is on this device keeps its place in the lists, and the device keeps the settings that are only its own.
    public static Planner Build(Dictionary<string, Known> all, Planner here)
    {
        var mine = Tree(here); var settings = mine["settings"]!.DeepClone().AsObject(); var days = new JsonArray();
        var root = new JsonObject { ["activeDays"] = days, ["budget"] = mine["budget"]!.DeepClone(), ["timer"] = null };
        var rows = new Dictionary<string, Dictionary<string, JsonObject>>(); var born = new Dictionary<string, double>();
        foreach (var key in all.Where(x => x.Value.Live).Select(x => x.Key).Order(StringComparer.Ordinal))
        {
            var p = key.Split('/'); var list = p[0]; JsonNode? V() => all[key].Value?.DeepClone();
            if (list is "budget" or "timer") { root[list] = V(); continue; }
            if (list == "activeDays") { if (p.Length > 1) days.Add(JsonValue.Create(p[1])); continue; }
            if (list == "settings") { if (p.Length > 2 && p[1] == "sections") settings["sections"]![p[2]] = V(); else if (p.Length > 1) settings[p[1]] = V(); continue; }
            if (KindOf(list) is not { } kind || p.Length < 2) continue;
            var id = Unesc(p[1]); if (!rows.TryGetValue(list, out var of)) rows[list] = of = [];
            if (p.Length == 2) { of[id] = new() { ["id"] = id }; born[key] = all[key].T; continue; }
            if (!of.TryGetValue(id, out var row)) continue;
            var field = p[2];
            if (p.Length == 3) { if (kind.As == field) { foreach (var (k, v) in V() as JsonObject ?? []) row[k] = v?.DeepClone(); } else row[field] = V(); }
            else if (kind.Each == field) { if (row[field] is not JsonObject m) row[field] = m = []; m[Unesc(p[3])] = V(); }
            else if (kind.Marks?.Contains(field) == true) { if (row[field] is not JsonArray m) row[field] = m = []; m.Add(JsonValue.Create(Unesc(p[3]))); }
            else if (kind.Rows == field)
            {
                if (row[field] is not JsonArray m) row[field] = m = [];
                if (p.Length == 4) m.Add(new JsonObject { ["id"] = Unesc(p[3]) }); else if (m.FirstOrDefault(s => s!["id"]!.GetValue<string>() == Unesc(p[3])) is { } s) s[p[4]] = V();
            }
        }
        foreach (var (list, _) in Kinds)
        {
            var place = mine[list]!.AsArray().Select((r, i) => (Id: r!["id"]!.GetValue<string>(), i)).GroupBy(x => x.Id).ToDictionary(g => g.Key, g => g.Last().i);
            var sorted = (rows.GetValueOrDefault(list) ?? []).OrderBy(x => place.GetValueOrDefault(x.Key, int.MaxValue)).ThenBy(x => born[$"{list}/{Esc(x.Key)}"]).ThenBy(x => x.Key, StringComparer.Ordinal).Select(x => x.Value);
            if (list == "periods") sorted = Once(sorted);
            root[list] = new JsonArray([.. sorted]);
        }
        root["settings"] = settings;
        return Saved.Migrate(new JsonObject { ["v"] = Saved.Version, ["data"] = root });
    }
    /// The same period, put down on two devices.
    static IEnumerable<JsonObject> Once(IEnumerable<JsonObject> periods)
    {
        var l = new List<JsonObject>();
        foreach (var p in periods) if (l.Find(x => JsonNode.DeepEquals(x["start"], p["start"])) is not { } was) l.Add(p); else if (Off(was["end"]) && !Off(p["end"])) was["end"] = p["end"]!.DeepClone();
        return l;
    }

    // ------------------------------------------------------------ as a text
    public static JsonObject Tree(Dictionary<string, Known> all)
    {
        var o = new JsonObject();
        foreach (var (k, e) in all) { var x = new JsonObject(); if (e.Live) x["v"] = e.Value?.DeepClone(); x["t"] = e.T; x["d"] = e.D; if (e.Base is { } b) x["b"] = b; o[k] = x; }
        return o;
    }
    /// What another device wrote. Anything that is not an entry is passed over.
    public static Dictionary<string, Known> Entries(JsonNode? n)
    {
        var o = new Dictionary<string, Known>();
        foreach (var (k, x) in n as JsonObject ?? []) if (x is JsonObject e && e["t"] is JsonValue t && t.GetValueKind() == JsonValueKind.Number && e["d"] is JsonValue d && d.GetValueKind() == JsonValueKind.String)
            o[k] = new(e["v"]?.DeepClone(), e.ContainsKey("v"), Number(t), d.GetValue<string>(), e["b"] is JsonValue b && b.GetValueKind() == JsonValueKind.Number ? Number(b) : null);
        return o;
    }
    static double Number(JsonNode n) => double.Parse(n.ToJsonString(), System.Globalization.CultureInfo.InvariantCulture);
    public static JsonObject Tree(SyncState s) => new() { ["dev"] = s.Dev, ["clock"] = s.Clock, ["all"] = Tree(s.All) };
    public static SyncState? State(JsonNode? n) => n is JsonObject o && o["dev"] is JsonValue d && d.GetValueKind() == JsonValueKind.String && o["clock"] is JsonValue c && c.GetValueKind() == JsonValueKind.Number ? new(d.GetValue<string>(), Number(c), Entries(o["all"])) : null;
}
