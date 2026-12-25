namespace AppleDHD;

public static class Undo
{
    /// Takes back one change and leaves alone whatever was done since: ticking three things off while "task deleted" is still up must survive the undo.
    public static Planner Revert(Planner now, Planner before, Planner after)
    {
        T Was<T>(Func<Settings, T> of) => Equals(of(before.Settings), of(after.Settings)) ? of(now.Settings) : of(before.Settings);
        return now with
        {
            Tasks = Rows(now.Tasks, before.Tasks, after.Tasks, x => x.Id), Goals = Rows(now.Goals, before.Goals, after.Goals, x => x.Id), Periods = Rows(now.Periods, before.Periods, after.Periods, x => x.Id),
            Spends = Rows(now.Spends, before.Spends, after.Spends, x => x.Id), BudgetNotes = Rows(now.BudgetNotes, before.BudgetNotes, after.BudgetNotes, x => x.Id), Lists = Rows(now.Lists, before.Lists, after.Lists, x => x.Id),
            Budget = before.Budget != after.Budget ? before.Budget : now.Budget, Timer = before.Timer != after.Timer ? before.Timer : now.Timer,
            // Only erasing or replacing everything takes days away, and those come back. A day earned since stays.
            ActiveDays = before.ActiveDays.Except(after.ActiveDays).Any() ? [.. before.ActiveDays.Union(now.ActiveDays).Order(StringComparer.Ordinal)] : now.ActiveDays,
            Settings = new()
            {
                Look = Was(s => s.Look), Currency = Was(s => s.Currency), WeekStart = Was(s => s.WeekStart), UpcomingDays = Was(s => s.UpcomingDays), CardOpacity = Was(s => s.CardOpacity), ArtworkUrl = Was(s => s.ArtworkUrl), ArtworkEnabled = Was(s => s.ArtworkEnabled),
                Sections = Was(s => s.Sections), Collapsed = Was(s => s.Collapsed), Haptics = Was(s => s.Haptics), Notifications = Was(s => s.Notifications), CycleLength = Was(s => s.CycleLength), PinnedNote = Was(s => s.PinnedNote), GuideSeen = Was(s => s.GuideSeen), Streak = Was(s => s.Streak),
                DayStart = Was(s => s.DayStart), DayEnd = Was(s => s.DayEnd), DailyLimit = Was(s => s.DailyLimit), RestDays = Was(s => s.RestDays), BestTime = Was(s => s.BestTime), RemindBy = Was(s => s.RemindBy), Tabs = Was(s => s.Tabs), Wrapped = Was(s => s.Wrapped), SlimSide = Was(s => s.SlimSide), ShowKeys = Was(s => s.ShowKeys),
            },
        };
    }
    static IReadOnlyList<T> Rows<T>(IReadOnlyList<T> now, IReadOnlyList<T> before, IReadOnlyList<T> after, Func<T, string> id) where T : class
    {
        if (ReferenceEquals(before, after)) return now;
        Dictionary<string, T> Index(IReadOnlyList<T> l) { var d = new Dictionary<string, T>(); foreach (var x in l) d[id(x)] = x; return d; }
        var was = Index(before); var became = Index(after);
        List<T> rows = [.. now.Where(r => was.ContainsKey(id(r)) || !became.ContainsKey(id(r))).Select(r => was.TryGetValue(id(r), out var old) && became.TryGetValue(id(r), out var changed) && !ReferenceEquals(old, changed) ? old : r)];
        for (var i = 0; i < before.Count; i++) if (!became.ContainsKey(id(before[i])) && rows.All(x => id(x) != id(before[i]))) rows.Insert(Math.Min(i, rows.Count), before[i]);
        return rows;
    }
}
