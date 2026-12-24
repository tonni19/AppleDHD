namespace AppleDHD;

/// Everything that changes the planner. Each takes one and gives back another; the same rules as src/lib/actions.ts.
public static class Acts
{
    static List<T> Map<T>(IEnumerable<T> l, Func<T, bool> which, Func<T, T> how) => [.. l.Select(x => which(x) ? how(x) : x)];
    static string? Tidy(string s) => s.Trim() is { Length: > 0 } t ? t : null;

    // ------------------------------------------------------------ tasks
    static Planner Change(Planner d, string id, Func<PlanTask, PlanTask> how) => d with { Tasks = Map(d.Tasks, t => t.Id == id, how) };
    static IReadOnlyList<Session> On(IReadOnlyList<Session> l, string id, Func<Session, Session> how) => Map(l, s => s.Id == id, how);
    static IReadOnlyList<Session> InOrder(IEnumerable<Session> l) => [.. l.OrderBy(s => s.Date, StringComparer.Ordinal).ThenBy(s => s.Time, StringComparer.Ordinal)];
    /// What the dialog said, over the fields a task keeps.
    static PlanTask Fill(PlanTask t, Draft n, string date) => t with
    {
        Title = n.Title.Trim(), Cat = n.Cat, Date = date, Time = n.Time, Note = Tidy(n.Note), Remind = n.Remind, Repeat = n.Only is null ? n.Repeat : null, EndDate = n.EndDate, EndTime = n.EndTime,
        Due = n.Due, Effort = n.Effort, Fixed = n.Fixed, Someday = n.Someday, Steps = [.. n.Steps.Where(s => s.Text.Trim() != "").Select(s => s with { Text = s.Text.Trim() })],
    };

    public static Planner AddTask(this Planner d, string id, Draft n, string otherwise)
    {
        if (Tidy(n.Title) is null) return d; var date = n.Date == "" ? otherwise : n.Date;
        return d with { Tasks = [.. d.Tasks, Shape.Settle(Fill(new() { Id = id, Title = "", Date = date, CreatedAt = Days.Now() }, n, date))] };
    }
    /// Up or down within one day. Things at a time are listed by the clock and things without one apart from them, so a move skips over the other kind.
    public static Planner MoveTask(this Planner d, string id, int dir, string date)
    {
        static bool Loose(PlanTask t) => t.Time is null || t.Due;
        var day = Rules.OpenFirst(Rules.On(d.Tasks, date)); var from = day.FindIndex(t => t.Id == id); if (from < 0) return d;
        var to = from + dir; while (to >= 0 && to < day.Count && Loose(day[to]) != Loose(day[from])) to += dir;
        if (to < 0 || to >= day.Count || day[to].Done != day[from].Done) return d;
        var it = day[from]; day.RemoveAt(from); day.Insert(to, it); var place = new Dictionary<string, double>(); for (var i = 0; i < day.Count; i++) place[day[i].Id] = i + 1;
        return d with { Tasks = Map(d.Tasks, t => place.ContainsKey(t.Id), t => t.Repeat is null ? t with { Order = place[t.Id] } : t with { DayOrder = new Dictionary<string, double>(t.DayOrder ?? new Dictionary<string, double>()) { [date] = place[t.Id] } }) };
    }
    /// Saves the dialog. With `Only` set, that turn of a repeating task leaves the series and becomes a task of its own, under `newId`.
    public static Planner UpdateTask(this Planner d, string id, Draft n, string? newId = null)
    {
        if (Tidy(n.Title) is null || d.Tasks.FirstOrDefault(t => t.Id == id) is not { } task) return d;
        if (n.Only is { } only && task.Repeat is not null && newId is not null) return TakeOut(d, task, only, newId, single => Shape.Settle(Fill(single, n, n.Date == "" ? only : n.Date)));
        return Change(d, id, t =>
        {
            var date = n.Date == "" ? t.Date : n.Date;          // an emptied date means "leave it where it was", never "nowhere"
            var next = Shape.Settle(Fill(t, n, date) with
            {
                Order = date == t.Date ? t.Order : 0, Done = n.Repeat is null && (t.Repeat is null ? t.Done : t.DoneDates.Contains(date)),
                DoneDates = n.Repeat is null ? [] : t.Repeat is null && t.Done ? [date] : t.DoneDates, SkipDates = n.Repeat is null ? [] : t.SkipDates,
            });
            // Time planned after a deadline that has moved closer is no help any more.
            return next with { Sessions = [.. next.Sessions.Where(s => s.Done || !Days.After(s.Date, next.Date))] };
        });
    }
    /// Takes one turn out of a repeating task and keeps it as a task of its own.
    static Planner TakeOut(Planner d, PlanTask task, string start, string newId, Func<PlanTask, PlanTask> shape)
    {
        var span = Shape.Span(task); var single = task with
        {
            Id = newId, Date = start, Repeat = null, Done = task.DoneDates.Contains(start), DoneDates = [], SkipDates = [], Order = 0, DayOrder = null,
            EndDate = span > 0 ? Days.Add(start, span) : task.EndDate, Steps = [.. task.Steps.Select(s => s with { DoneOn = s.DoneOn == start ? start : null })],
        };
        var skipped = d.SkipOccurrence(task.Id, start); return skipped with { Tasks = [.. skipped.Tasks, shape(single)] };
    }
    /// Stands for "at the time it already has", because no time at all is a time too.
    public const string SameTime = "same";
    /// The same task beginning on another day, and at another time when one is given. It stays exactly as long as it was.
    static PlanTask Shifted(PlanTask t, string date, string? time = SameTime)
    {
        var span = Shape.Span(t); var next = t with { Date = date, Order = date == t.Date ? t.Order : 0, EndDate = span > 0 ? Days.Add(date, span) : t.EndDate };
        if (time != SameTime && time != t.Time)
        {
            next = next with { Time = time }; var length = Shape.Length(t);
            if (time is null) next = next with { EndTime = null };
            // Giving a time to something that takes an hour sets that hour aside.
            else if ((length ?? (t.Due ? null : t.Effort)) is { } takes) next = Until(next, takes);
        }
        return Shape.Settle(next);
    }
    static PlanTask Until(PlanTask t, int minutes) { var end = Shape.ToMin(t.Time!) + minutes; return t with { EndTime = Shape.ToClock(end), EndDate = end >= 1440 ? Days.Add(t.Date, end / 1440) : null }; }
    /// Puts a task on another day, at another time, or both. `from` is the day this turn of it began.
    public static Planner MoveTaskToDay(this Planner d, string id, string from, string to, string newId, string? time = SameTime)
    {
        var row = Rules.RowId(id); if (d.Tasks.FirstOrDefault(t => t.Id == row.Task) is not { } task) return d;
        if (row.Session is { } one) return Change(d, task.Id, t => t with { Sessions = On(t.Sessions, one, s => s with { Date = to, Time = time is null or SameTime ? s.Time : time }) });
        if (from == to && (time == SameTime || time == task.Time)) return d;
        if (task.Repeat is null) return Change(d, id, t => Shifted(t with { Someday = false }, to, time));
        return time == SameTime && Rules.OccursOn(task, to) ? d.SkipOccurrence(id, from) : TakeOut(d, task, from, newId, single => Shifted(single, to, time));
    }
    /// Changes when something ends, by how many minutes it lasts.
    public static Planner SetTaskLength(this Planner d, string id, string start, int minutes, string newId)
    {
        var row = Rules.RowId(id); if (d.Tasks.FirstOrDefault(t => t.Id == row.Task) is not { } task) return d;
        if (row.Session is { } one) return Change(d, task.Id, t => t with { Sessions = On(t.Sessions, one, s => s with { Minutes = minutes }) });
        PlanTask Stretch(PlanTask t) => t.Time is null ? t : Shape.Settle(Until(t, minutes));
        return task.Repeat is null ? Change(d, id, Stretch) : TakeOut(d, task, start, newId, Stretch);
    }
    public static Planner BringTasksTo(this Planner d, IReadOnlyCollection<string> ids, string date) => d with { Tasks = Map(d.Tasks, t => t.Repeat is null && ids.Contains(t.Id), t => Shifted(t with { Someday = false }, date)) };
    /// Lets a task wait for some day. One turn of a repeating task is simply left out.
    public static Planner KeepForSomeday(this Planner d, string id, string date) => d.Tasks.FirstOrDefault(t => t.Id == id) is not { } task ? d : task.Repeat is not null ? d.SkipOccurrence(id, date) : Change(d, id, t => Shape.Settle(t with { Someday = true, Order = 0 }));
    /// Deletes a task, or takes one planned session off it.
    public static Planner DeleteTask(this Planner d, string id)
    {
        var row = Rules.RowId(id); var o = row.Session is { } one ? Change(d, row.Task, t => Shape.Settle(t with { Sessions = [.. t.Sessions.Where(s => s.Id != one)] })) : d with { Tasks = [.. d.Tasks.Where(t => t.Id != id)] };
        return d.Timer?.TaskId is { } timed && (timed == id || row.Session is null && Rules.RowId(timed).Task == id) ? o with { Timer = null } : o;
    }
    /// `date` is the day this turn of the task began.
    public static Planner ToggleTask(this Planner d, string id, string date)
    {
        var row = Rules.RowId(id);
        return Change(d, row.Task, t => row.Session is { } one ? t with { Sessions = On(t.Sessions, one, s => s with { Done = !s.Done }) } : t.Repeat is null ? t with { Done = !t.Done }
            : t with { DoneDates = t.DoneDates.Contains(date) ? [.. t.DoneDates.Where(x => x != date)] : [.. t.DoneDates, date] });
    }
    public static Planner ToggleStep(this Planner d, string id, string step, string date) => Change(d, Rules.RowId(id).Task, t => t with { Steps = Map(t.Steps, s => s.Id == step, s => s with { DoneOn = Rules.StepDone(t with { Date = date }, s) ? null : date }) });
    public static Planner AddStep(this Planner d, string id, Step step) => step.Text.Trim() == "" ? d : Change(d, Rules.RowId(id).Task, t => t with { Steps = [.. t.Steps, step] });
    /// Sets the time planned for something due, keeping whatever was already worked.
    public static Planner PlanTask(this Planner d, string id, IEnumerable<Session> sessions) => Change(d, id, t => Shape.Settle(t with { Sessions = InOrder([.. t.Sessions.Where(s => s.Done), .. sessions]) }));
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
    public static Planner StartTimer(this Planner d, string goal, double now) => d.StopTimer(now) with { Timer = new(goal, null, null, null, now) };
    /// Starts working on a task for so many minutes, or for as long as it takes. Whatever was already being timed is written down first.
    public static Planner StartWork(this Planner d, string id, string date, int? minutes, double now) => d.StopTimer(now) with { Timer = new(null, id, date, minutes, now) };
    /// A little longer, counted from now when the time was already up.
    public static Planner ExtendTimer(this Planner d, int minutes, double now) => d.Timer is not { } t ? d : d with { Timer = t with { Minutes = Math.Max(t.Minutes ?? 0, (int)Math.Ceiling((now - t.StartedAt) / 60000)) + minutes } };
    public static Planner CancelTimer(this Planner d) => d with { Timer = null };
    /// Writes down the time worked, each side of midnight on its own day. A timer left running counts for eight hours at most, and under a minute is a slip of the finger.
    public static Planner StopTimer(this Planner d, double now)
    {
        if (d.Timer is not { } t) return d; var o = d with { Timer = null }; var end = Math.Min(now, t.StartedAt + 8 * 3600000.0);
        if (t.GoalId is not { } goal) { var worked = (int)Rules.Round((end - t.StartedAt) / 60000); return t.TaskId is { } task && worked > 0 ? Change(o, Rules.RowId(task).Task, x => x with { Worked = (x.Worked ?? 0) + worked }) : o; }
        if (end - t.StartedAt < 60000) return o;
        for (var from = t.StartedAt; from < end;) { var day = Days.Iso(Days.When(from)); var to = Math.Min(end, Days.At(Days.Add(day, 1), null)); o = o.AddGoalHours(goal, day, (to - from) / 3600000); from = to; }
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
