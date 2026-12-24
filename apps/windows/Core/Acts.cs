namespace AppleDHD;

/// Everything that changes the planner. Each takes one and gives back another; the same rules as src/lib/actions.ts.
public static class Acts
{
    static List<T> Map<T>(IEnumerable<T> l, Func<T, bool> which, Func<T, T> how) => [.. l.Select(x => which(x) ? how(x) : x)];
    static string? Tidy(string s) => s.Trim() is { Length: > 0 } t ? t : null;

    // ------------------------------------------------------------ tasks
    static Repeat? Sensible(Repeat? r, string start) => r?.Until is { } u && Days.Before(u, start) ? r with { Until = start } : r;

    public static Planner AddTask(this Planner d, string id, Draft t, string otherwise)
    {
        if (Tidy(t.Title) is not { } title) return d; var date = t.Date == "" ? otherwise : t.Date;
        return d with { Tasks = [.. d.Tasks, new PlanTask { Id = id, Title = title, Cat = t.Cat, Date = date, Time = t.Time, Note = Tidy(t.Note), Remind = t.Remind, Repeat = Sensible(t.Repeat, date), CreatedAt = Days.Now() }] };
    }
    public static Planner MoveTask(this Planner d, string id, int dir, string date)
    {
        var day = Rules.OpenFirst(Rules.On(d.Tasks, date)); var from = day.FindIndex(t => t.Id == id); var to = from + dir;
        if (from < 0 || to < 0 || to >= day.Count || day[to].Done != day[from].Done) return d;
        (day[from], day[to]) = (day[to], day[from]); var place = day.Select((t, i) => (t.Id, i + 1.0)).ToDictionary(x => x.Id, x => x.Item2);
        return d with { Tasks = Map(d.Tasks, t => place.ContainsKey(t.Id), t => t.Repeat is null ? t with { Order = place[t.Id] } : t with { DayOrder = new Dictionary<string, double>(t.DayOrder ?? new Dictionary<string, double>()) { [date] = place[t.Id] } }) };
    }
    public static Planner UpdateTask(this Planner d, string id, Draft n)
    {
        if (Tidy(n.Title) is not { } title) return d;
        return d with { Tasks = Map(d.Tasks, t => t.Id == id, t =>
        {
            var date = n.Date == "" ? t.Date : n.Date;          // an emptied date means "leave it where it was", never "nowhere"
            return t with
            {
                Title = title, Cat = n.Cat, Date = date, Time = n.Time, Note = Tidy(n.Note), Remind = n.Remind, Repeat = Sensible(n.Repeat, date), Order = date == t.Date ? t.Order : 0,
                Done = n.Repeat is null && (t.Repeat is null ? t.Done : t.DoneDates.Contains(date)), DoneDates = n.Repeat is null ? [] : t.Repeat is null && t.Done ? [date] : t.DoneDates, SkipDates = n.Repeat is null ? [] : t.SkipDates,
            };
        }) };
    }
    /// One day of a repeating task moves alone: it leaves the series and becomes a task of its own.
    public static Planner MoveTaskToDay(this Planner d, string id, string from, string to, string newId)
    {
        if (d.Tasks.FirstOrDefault(t => t.Id == id) is not { } task || from == to) return d;
        if (task.Repeat is null) return d with { Tasks = Map(d.Tasks, t => t.Id == id, t => t with { Date = to, Order = 0 }) };
        var skipped = d.SkipOccurrence(id, from); if (Rules.OccursOn(task, to)) return skipped;
        return skipped with { Tasks = [.. skipped.Tasks, task with { Id = newId, Date = to, Repeat = null, Done = task.DoneDates.Contains(from), DoneDates = [], SkipDates = [], Order = 0, DayOrder = null }] };
    }
    public static Planner BringTasksTo(this Planner d, IReadOnlyCollection<string> ids, string date) => d with { Tasks = Map(d.Tasks, t => t.Repeat is null && ids.Contains(t.Id), t => t with { Date = date, Order = 0 }) };
    public static Planner DeleteTask(this Planner d, string id) => d with { Tasks = [.. d.Tasks.Where(t => t.Id != id)] };
    public static Planner ToggleTask(this Planner d, string id, string date) => d with { Tasks = Map(d.Tasks, t => t.Id == id, t => t.Repeat is null ? t with { Done = !t.Done } : t with { DoneDates = t.DoneDates.Contains(date) ? [.. t.DoneDates.Where(x => x != date)] : [.. t.DoneDates, date] }) };
    public static Planner SkipOccurrence(this Planner d, string id, string date) => d with { Tasks = Map(d.Tasks, t => t.Id == id && t.Repeat is not null && !t.SkipDates.Contains(date), t => t with { SkipDates = [.. t.SkipDates, date], DoneDates = [.. t.DoneDates.Where(x => x != date)] }) };

    // ------------------------------------------------------------ goals
    public static Planner AddGoal(this Planner d, string id, string name, double perDay, double days, string today) => Tidy(name) is not { } n ? d : d with { Goals = [.. d.Goals, new Goal { Id = id, Name = n, PerDay = Math.Max(0.25, perDay), TargetD = (int)Math.Max(1, Rules.Round(days)), StartDate = today, CreatedAt = Days.Now() }] };
    public static Planner UpdateGoal(this Planner d, string id, string? name, double? perDay, double? days) => d with { Goals = Map(d.Goals, g => g.Id == id, g => g with { Name = name is null ? g.Name : Tidy(name) ?? g.Name, PerDay = perDay is { } h ? Math.Max(0.25, h) : g.PerDay, TargetD = days is { } n ? (int)Math.Max(1, Rules.Round(n)) : g.TargetD }) };
    public static Planner DeleteGoal(this Planner d, string id) => d with { Goals = [.. d.Goals.Where(g => g.Id != id)], Timer = d.Timer?.GoalId == id ? null : d.Timer };
    public static Planner ArchiveGoal(this Planner d, string id, bool on) => d with { Goals = Map(d.Goals, g => g.Id == id, g => g with { Archived = on }) };
    public static Planner SetGoalHours(this Planner d, string id, string date, double hours) => d with { Goals = Map(d.Goals, g => g.Id == id, g =>
    {
        var log = new Dictionary<string, double>(g.Log); var v = Rules.Round2(Math.Clamp(hours, 0, 24)); if (v <= 0) log.Remove(date); else log[date] = v; return g with { Log = log };
    }) };
    public static Planner AddGoalHours(this Planner d, string id, string date, double by) => d.Goals.FirstOrDefault(g => g.Id == id) is { } g ? d.SetGoalHours(id, date, g.Log.GetValueOrDefault(date) + by) : d;
    public static Planner StartTimer(this Planner d, string goal, double now) => d.StopTimer(now) with { Timer = new(goal, now) };
    public static Planner CancelTimer(this Planner d) => d with { Timer = null };
    /// Writes down the time worked, each side of midnight on its own day. A timer left running counts for eight hours at most, and under a minute is a slip of the finger.
    public static Planner StopTimer(this Planner d, double now)
    {
        if (d.Timer is not { } t) return d; var o = d with { Timer = null }; var end = Math.Min(now, t.StartedAt + 8 * 3600000.0); if (end - t.StartedAt < 60000) return o;
        for (var from = t.StartedAt; from < end;) { var day = Days.Iso(Days.When(from)); var to = Math.Min(end, Days.At(Days.Add(day, 1), null)); o = o.AddGoalHours(t.GoalId, day, (to - from) / 3600000); from = to; }
        return o;
    }

    // ------------------------------------------------------------ cycle
    /// Only the newest period can still be going. An older one left open gets an end: the usual length, and never into the one after it.
    public static Planner LogPeriod(this Planner d, string id, string start, string? end, string today)
    {
        var usual = Rules.Cycle(d.Periods, null, today).Duration; List<Period> l = [.. d.Periods.Where(p => p.Start != start && p.Id != id).Append(new(id, start, end is not null && !Days.Before(end, start) ? end : null)).OrderBy(p => p.Start, StringComparer.Ordinal)];
        for (var i = 0; i < l.Count - 1; i++) { var last = l[i].End ?? Days.Add(l[i].Start, usual - 1); l[i] = l[i] with { End = Days.Before(last, l[i + 1].Start) ? last : Days.Add(l[i + 1].Start, -1) }; }
        return d with { Periods = l };
    }
    public static Planner StartPeriod(this Planner d, string id, string date, string today)
    {
        if (d.Periods.Any(p => p.Start == date)) return d; var usual = Rules.Cycle(d.Periods, null, today).Duration;
        var target = Rules.PeriodOn(d.Periods, date, usual, today) ?? d.Periods.FirstOrDefault(p => Days.After(p.Start, date) && Days.Between(date, p.Start) <= 10);
        return target is null ? d.LogPeriod(id, date, null, today) : d.LogPeriod(target.Id, date, target.End, today);
    }
    public static Planner EndPeriod(this Planner d, string date) => Rules.EndingOn(d.Periods, date) is not { } t ? d : d with { Periods = Map(d.Periods, p => p.Id == t.Id, p => p with { End = date }) };
    public static Planner ReopenPeriod(this Planner d, string id) => d with { Periods = Map(d.Periods, p => p.Id == id, p => p with { End = null }) };
    public static Planner DeletePeriod(this Planner d, string id) => d with { Periods = [.. d.Periods.Where(p => p.Id != id)] };

    // ------------------------------------------------------------ budget
    public static Planner SetBudget(this Planner d, string scope, double amount, double saving) => d with { Budget = new(scope, Math.Max(0, amount), Math.Max(0, saving)) };
    public static Planner LogSpend(this Planner d, string id, string date, double amount, string? label) => amount == 0 ? d : d with { Spends = [.. d.Spends, new(id, date, amount, Tidy(label ?? ""))] };
    public static Planner DeleteSpend(this Planner d, string id) => d with { Spends = [.. d.Spends.Where(s => s.Id != id)] };
    public static Planner ClearSpends(this Planner d, string from, string to) => d with { Spends = [.. d.Spends.Where(s => Days.Before(s.Date, from) || Days.After(s.Date, to))] };
    public static Planner AddBudgetNote(this Planner d, string id, string text, string date) => Tidy(text) is { } t ? d with { BudgetNotes = [.. d.BudgetNotes, new(id, date, t, false)] } : d;
    public static Planner ToggleBudgetNote(this Planner d, string id) => d with { BudgetNotes = Map(d.BudgetNotes, n => n.Id == id, n => n with { Done = !n.Done }) };
    public static Planner DeleteBudgetNote(this Planner d, string id) => d with { BudgetNotes = [.. d.BudgetNotes.Where(n => n.Id != id)] };
    public static Planner ClearDoneBudgetNotes(this Planner d) => d with { BudgetNotes = [.. d.BudgetNotes.Where(n => !n.Done)] };

    // ------------------------------------------------------------ notepad
    static Planner OnNote(Planner d, string id, Func<Note, Note> how) => d with { Lists = Map(d.Lists, l => l.Id == id, l => how(l) with { UpdatedAt = Days.Now() }) };
    public static Planner AddList(this Planner d, string id, string title, string kind, int color) => d with { Lists = [.. d.Lists, new Note { Id = id, Title = Tidy(title) ?? "untitled note", Kind = kind, Color = color, UpdatedAt = Days.Now() }] };
    public static Planner SetListContent(this Planner d, string id, string text, IReadOnlyList<int> ticked) => OnNote(d, id, l => l with { Text = text, Checked = ticked });
    public static Planner RenameList(this Planner d, string id, string title) => Tidy(title) is { } t ? OnNote(d, id, l => l with { Title = t }) : d;
    public static Planner SetListColor(this Planner d, string id, int color) => OnNote(d, id, l => l with { Color = color });
    public static Planner DeleteList(this Planner d, string id) => d with { Lists = [.. d.Lists.Where(l => l.Id != id)], Settings = d.Settings.PinnedNote == id ? d.Settings with { PinnedNote = null } : d.Settings };
    public static Planner TogglePinnedNote(this Planner d, string id) => d with { Settings = d.Settings with { PinnedNote = d.Settings.PinnedNote == id ? null : id } };
    public static Planner AddSticky(this Planner d, string note, string id, string text, int color) => OnNote(d, note, l => l with { Stickies = [.. l.Stickies, new(id, text.Trim(), color, l.Stickies.Select(s => s.Order).DefaultIfEmpty(-1).Max() + 1)] });
    public static Planner UpdateSticky(this Planner d, string note, string id, string? text, int? color) => OnNote(d, note, l => l with { Stickies = Map(l.Stickies, s => s.Id == id, s => s with { Text = text ?? s.Text, Color = color ?? s.Color }) });
    public static Planner DeleteSticky(this Planner d, string note, string id) => OnNote(d, note, l => l with { Stickies = [.. l.Stickies.Where(s => s.Id != id)] });
    public static Planner MoveSticky(this Planner d, string note, string id, int to) => OnNote(d, note, l =>
    {
        var s = l.Stickies.OrderBy(x => x.Order).ToList(); var from = s.FindIndex(x => x.Id == id); if (from < 0) return l; to = Math.Clamp(to, 0, s.Count - 1); if (to == from) return l;
        var it = s[from]; s.RemoveAt(from); s.Insert(to, it); return l with { Stickies = [.. s.Select((x, i) => x with { Order = i })] };
    });

    // ------------------------------------------------------------ streak and settings
    public static Planner MarkActive(this Planner d, string today) => d.ActiveDays.Contains(today) ? d : d with { ActiveDays = [.. d.ActiveDays.Append(today).Order(StringComparer.Ordinal).TakeLast(800)] };
    static Dictionary<string, bool> Flip(IReadOnlyDictionary<string, bool> m, string k) => new(m) { [k] = !m[k] };
    public static Planner ToggleCollapsed(this Planner d, string key) => d with { Settings = d.Settings with { Collapsed = Flip(d.Settings.Collapsed, key) } };
    public static Planner ToggleSection(this Planner d, string key) => d with { Settings = d.Settings with { Sections = Flip(d.Settings.Sections, key) } };
}
