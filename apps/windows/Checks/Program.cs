using System.Globalization;
using System.Text.Json.Nodes;
using AppleDHD;

// Every rule of the planner, asked the same questions as the web app and held to the same answers.
if (args is ["--sample", var to]) { File.WriteAllText(to, Saved.Write(Sample.Make(new Settings { GuideSeen = true }, Days.Today()))); return 0; }       // a planner to look at while testing
var file = args.Length > 0 ? args[0] : Path.Combine(Up(AppContext.BaseDirectory, "apps"), "spec", "vectors.json");
var root = JsonNode.Parse(File.ReadAllText(file))!; var sets = root["sets"]!.AsArray(); var all = root["cases"]!.AsArray(); int bad = 0;
foreach (var c in all) Fill(c!["a"]!);
foreach (var c in all)
{
    var (f, a, want) = (c!["f"]!.GetValue<string>(), c["a"]!.AsArray(), c["r"]); JsonNode? got;
    try { got = Ask(f, a); } catch (Exception e) { got = $"threw {e.GetType().Name}: {e.Message} {e.StackTrace?.Split('\n').FirstOrDefault()?.Trim()}"; }
    if (JsonNode.DeepEquals(got, want)) continue;
    if (++bad <= 12) Console.WriteLine($"{f} {Cut(a.ToJsonString())}\n{string.Join('\n', Apart(want, got, "").Take(6))}");
}
// And what only this app does: what it writes, it reads back the same.
var sample = Sample.Make(new(), "2026-12-25"); if (Saved.Write(Saved.Read(Saved.Write(sample, true))!) != Saved.Write(sample)) { bad++; Console.WriteLine("a backup does not come back the same"); }
foreach (var not in new[] { "", "{", "[]", "{\"v\":3,\"data\":{}}", "{\"tasks\":1}" }) if (Saved.Read(not) is not null) { bad++; Console.WriteLine($"taken for a planner: {not}"); }
Console.WriteLine(bad == 0 ? $"all {all.Count} cases agree" : $"{bad} of {all.Count} cases differ");
return bad == 0 ? 0 : 1;

// {"set":2} in a question stands for the third of the bigger sets of tasks.
void Fill(JsonNode n)
{
    bool Is(JsonNode? x, out JsonNode set) { set = x is JsonObject { Count: 1 } o && o["set"] is { } i ? sets[(int)i.GetValue<double>()]!.DeepClone() : null!; return set is not null; }
    if (n is JsonArray l) for (var i = 0; i < l.Count; i++) { if (Is(l[i], out var s)) l[i] = s; else if (l[i] is { } x) Fill(x); }
    if (n is JsonObject m) foreach (var k in m.Select(p => p.Key).ToList()) { if (Is(m[k], out var s)) m[k] = s; else if (m[k] is { } x) Fill(x); }
}
static string Up(string from, string to) { for (var d = new DirectoryInfo(from); d is not null; d = d.Parent) if (d.Name == to) return d.FullName; return from; }
/// Where two answers part, by path, so a long planner does not have to be read to find one wrong field.
static IEnumerable<string> Apart(JsonNode? a, JsonNode? b, string at)
{
    if (JsonNode.DeepEquals(a, b)) yield break;
    if (a is JsonObject x && b is JsonObject y) { foreach (var k in x.Select(p => p.Key).Union(y.Select(p => p.Key))) foreach (var s in x.ContainsKey(k) != y.ContainsKey(k) ? [$"  {at}.{k}: only in the {(x.ContainsKey(k) ? "answer" : "result")}"] : Apart(x[k], y[k], $"{at}.{k}")) yield return s; }
    else if (a is JsonArray l && b is JsonArray m && l.Count == m.Count) { for (var i = 0; i < l.Count; i++) foreach (var s in Apart(l[i], m[i], $"{at}[{i}]")) yield return s; }
    else yield return $"  {at}: want {Cut(a?.ToJsonString() ?? "null")}, got {Cut(b?.ToJsonString() ?? "null")}";
}
static string Cut(string s) => s.Length > 420 ? s[..420] + "…" : s;
static string T(JsonNode? n) => n!.GetValue<string>();
static string? Q(JsonNode? n) => n?.GetValue<string>();
static int I(JsonNode? n) => (int)N(n);
static double N(JsonNode? n) => double.Parse(n!.ToJsonString(), CultureInfo.InvariantCulture);
static double Ms(JsonNode? n) => Days.At(T(n)[..10], T(n)[11..]);
static Planner With(string key, JsonNode? n) => Saved.Migrate(new JsonObject { ["v"] = 3, ["data"] = new JsonObject { [key] = n!.DeepClone(), ["activeDays"] = new JsonArray() } });
static JsonNode Brief(IEnumerable<PlanTask> l) => new JsonArray([.. l.Select(t => (JsonNode)new JsonArray(t.Id, t.Date, t.Done))]);
static JsonNode Of(params JsonNode?[] l) => new JsonArray(l);
static JsonNode Ints(IEnumerable<int> l) => new JsonArray([.. l.Select(i => (JsonNode)i)]);
static int[] Nums(JsonNode? n) => [.. n!.AsArray().Select(I)];
static JsonNode? Plain(Planner d, bool local = false)
{
    var n = JsonNode.Parse(Saved.Write(d))!["data"]!; foreach (var t in n["tasks"]!.AsArray()) t!["createdAt"] = 0; foreach (var t in n["goals"]!.AsArray()) t!["createdAt"] = 0; foreach (var t in n["lists"]!.AsArray()) t!["updatedAt"] = 0; if (local && n["timer"] is JsonObject q) q["startedAt"] = Local(N(q["startedAt"])); return n;
}
static Planner Whole(JsonNode? n) => Saved.Migrate(new JsonObject { ["v"] = 3, ["data"] = n!.DeepClone() });
static JsonNode Flat(Planner d) { var o = new JsonObject(); foreach (var (k, v) in Sync.Flatten(d)) o[k] = v?.DeepClone(); return o; }
static Draft ToDraft(JsonNode? n) => new() { Title = T(n!["title"]), Cat = T(n["cat"]), Date = T(n["date"]), Time = Q(n["time"]), Note = T(n["note"]), Remind = NI(n["remind"]), Repeat = n["repeat"] is { } r ? ToRepeat(r) : null,
    EndDate = Q(n["endDate"]), EndTime = Q(n["endTime"]), Due = B(n["due"]), Effort = NI(n["effort"]), Fixed = B(n["fixed"]), Someday = B(n["someday"]), Steps = [.. n["steps"]!.AsArray().Select(ToStep)], Only = Q(n["only"]) };
static string Local(double ms) => Days.When(ms).ToString("yyyy-MM-dd'T'HH:mm", CultureInfo.InvariantCulture);
static bool B(JsonNode? n) => n?.GetValue<bool>() ?? false;
static int? NI(JsonNode? n) => n is null ? null : I(n);
static JsonNode RepeatNode(Repeat r) { var o = new JsonObject { ["every"] = r.Every, ["until"] = r.Until }; if (r.Days is { } d) o["days"] = Ints(d); return o; }
static Repeat ToRepeat(JsonNode r) => new(T(r["every"]), Q(r["until"]), r["days"] is { } d ? Nums(d) : null);
static Step ToStep(JsonNode? s) => new(T(s!["id"]), T(s["text"]), Q(s["doneOn"]));
static Session ToSession(JsonNode? s) => new(T(s!["id"]), T(s["date"]), T(s["time"]), I(s["minutes"]), B(s["done"]));
static IReadOnlyList<PlanTask> Tasks(JsonNode? n) => With("tasks", n).Tasks;
static Settings Way(JsonNode? n) => new() { DayStart = T(n!["dayStart"]), DayEnd = T(n["dayEnd"]), DailyLimit = I(n["dailyLimit"]), RestDays = Nums(n["restDays"]), BestTime = Q(n["bestTime"]) };

static JsonNode? Ask(string f, JsonArray a)
{
    switch (f)
    {
        case "addDays": return Days.Add(T(a[0]), I(a[1]));
        case "daysBetween": return Days.Between(T(a[0]), T(a[1]));
        case "isISO": return Days.Is(T(a[0]));
        case "pretty": return Days.Pretty(T(a[0]));
        case "prettyFull": return Days.PrettyFull(T(a[0]));
        case "hhmm": return Days.Clock(T(a[0]));
        case "relativeDay": return Days.Relative(T(a[0]), T(a[1]));
        case "startOfWeek": return Days.WeekFrom(T(a[0]), I(a[1]));
        case "dueIn": return Days.DueIn(T(a[0]), Q(a[1]), Ms(a[2]), T(a[3]));
        case "tasksForDate": return Brief(Rules.On(With("tasks", a[0]).Tasks, T(a[1])));
        case "openFirst": return Brief(Rules.OpenFirst(Rules.On(With("tasks", a[0]).Tasks, T(a[1]))));
        case "occurrencesInRange": { var o = new JsonObject(); foreach (var (d, l) in Rules.InRange(With("tasks", a[0]).Tasks, T(a[1]), T(a[2])).OrderBy(x => x.Key, StringComparer.Ordinal)) o[d] = Brief(l); return o; }
        case "upcomingTasks": return Brief(Rules.Upcoming(With("tasks", a[0]).Tasks, Ms(a[1]), I(a[2])));
        case "slippedTasks": return Brief(Rules.Slipped(With("tasks", a[0]).Tasks, T(a[1])));
        case "leadTask": return Rules.Lead(Rules.On(With("tasks", a[0]).Tasks, T(a[1])))?.Id;
        case "upcomingReminders": return new JsonArray([.. Rules.Reminders(With("tasks", a[0]).Tasks, Ms(a[1]), I(a[2])).Select(r => Of(r.Key, r.TaskId, r.Date, r.Title, r.Body, Local(r.At)))]);
        case "goalStats": { var s = Rules.Stats(With("goals", Of(a[0]!.DeepClone())).Goals[0] with { StartDate = T(a[0]!["startDate"]) }, T(a[1])); return new JsonObject { ["daysDone"] = s.DaysDone, ["hoursDone"] = s.HoursDone, ["targetHours"] = s.TargetHours, ["pct"] = s.Pct, ["todayHours"] = s.TodayHours, ["finishBy"] = s.FinishBy, ["expectedByNow"] = s.ExpectedByNow, ["complete"] = s.Complete, ["paceFromHere"] = s.PaceFromHere }; }
        case "cycleInfo": { var i = Rules.Cycle(With("periods", a[0]).Periods, a[1] is null ? null : I(a[1]), T(a[2])); return new JsonObject { ["length"] = i.Length, ["duration"] = i.Duration, ["lastStart"] = i.LastStart, ["ongoing"] = i.Ongoing?.Id, ["nextStart"] = i.NextStart, ["dayOfCycle"] = i.DayOfCycle, ["daysUntilNext"] = i.DaysUntilNext, ["estimated"] = i.Estimated }; }
        case "cycleDayMap": { var p = With("periods", a[0]).Periods; var o = new JsonObject(); foreach (var (d, on) in Rules.CycleDays(p, Rules.Cycle(p, a[1] is null ? null : I(a[1]), T(a[2])), T(a[2]), T(a[3]), T(a[4]))) o[d] = on ? "logged" : "predicted"; return o; }
        case "periodEndingOn": return Rules.EndingOn(With("periods", a[0]).Periods, T(a[1]))?.Id;
        case "perDayBudget": return Rules.PerDay(With("budget", a[0]).Budget, T(a[1]));
        case "scopeRange": { var r = Rules.Range(T(a[0]), T(a[1]), I(a[2])); return Of(r.From, r.To, r.Days, Rules.Elapsed(r, T(a[1]))); }
        case "calcTotal": return Rules.Total(T(a[0]));
        case "monthGrid": return new JsonArray([.. Rules.Month(I(a[0]), I(a[1]) + 1, I(a[2])).Select(c => Of(c.Key, c.InMonth))]);
        case "streakInfo": { var s = Rules.Streak(a[0]!.AsArray().Select(T), T(a[1])); return Of(s.Current, s.Best, s.ActiveToday, s.Rested); }
        case "parseLines": return new JsonArray([.. Lines.Of(T(a[0]), Nums(a[1])).Select(l => Of(l.Item, l.Checked, l.Label))]);
        case "removeChecked": return new JsonObject { ["text"] = Lines.WithoutTicked(T(a[0]), Nums(a[1])), ["checked"] = new JsonArray() };
        case "appendItem": return Lines.Append(T(a[0]), T(a[1]));
        case "moveLine": return Lines.Move(T(a[0]), I(a[1]), I(a[2]));
        case "moveChecked": return Ints(Lines.MoveTicks(Nums(a[0]), I(a[1]), I(a[2])));
        case "realign": return Ints(Lines.Realign(T(a[0]), T(a[1]), Nums(a[2])));
        case "stripLegacyMarkup": { var (t, k) = Lines.FromOldMarks(T(a[0])); return new JsonObject { ["text"] = t, ["checked"] = Ints(k) }; }
        case "checkedFromLabels": return Ints(Lines.FromLabels(T(a[0]), a[1]!.AsArray().Select(T)));
        case "readQuickAdd": { var h = Words.Read(T(a[0]), T(a[1])); return new JsonObject { ["title"] = h.Title, ["date"] = h.Date, ["time"] = h.Time, ["cat"] = h.Cat, ["repeat"] = h.Repeat is { } r ? RepeatNode(r) : null, ["endDate"] = h.EndDate, ["endTime"] = h.EndTime, ["due"] = h.Due, ["effort"] = h.Effort, ["someday"] = h.Someday, ["found"] = h.Found }; }
        case "syncFlat": return Flat(Whole(a[0]));
        case "syncJoin": return Sync.Tree(Sync.Join(T(a[0]), Whole(a[1])));
        case "syncStamp": return Sync.Tree(Sync.Stamp(Sync.State(a[0])!, Sync.Flatten(Whole(a[1])), Sync.Flatten(Whole(a[2])), N(a[3])));
        case "syncMerge": return Sync.Tree(Sync.Merge(Sync.State(a[0])!, Sync.Entries(a[1])));
        case "syncBuild": return Plain(Sync.Build(Sync.Entries(a[0]), Whole(a[1])));
        case "migrate": return Plain(Saved.Migrate(a[0]));
        case "run": { var d = Saved.Migrate(new JsonObject { ["v"] = 3, ["data"] = a[0]!.DeepClone() }); foreach (var op in a[1]!.AsArray()) d = Do(d, op!.AsArray()); return Plain(d, true); }
        case "undo":
        {
            Planner Go(Planner d, JsonNode? ops) { foreach (var op in ops!.AsArray()) d = Do(d, op!.AsArray()); return d; }
            var before = Saved.Migrate(new JsonObject { ["v"] = 3, ["data"] = a[0]!.DeepClone() }); var after = Go(before, a[1]); return Plain(Undo.Revert(Go(after, a[2]), before, after));
        }
        case "howLong": return Days.HowLong(N(a[0]));
        case "timeRange": return Days.TimeRange(T(a[0]), T(a[1]));
        case "toClock": return Shape.ToClock(N(a[0]));
        case "settle": return Plain(With("tasks", Of(a[0]!.DeepClone())))!["tasks"]![0]!.DeepClone();
        case "somedayTasks": return Brief(Rules.SomeDay(Tasks(a[0])));
        case "blocksOn": return new JsonArray([.. Plan.Blocks(Tasks(a[0]), T(a[1])).Select(b => Of(b.Key, b.Start, b.End, b.Tail, b.Guessed, b.Lane, b.Lanes))]);
        case "loose": return Brief(Plan.Loose(Tasks(a[0]), T(a[1])));
        case "whenOf": return new JsonArray([.. Rules.On(Tasks(a[0]), T(a[1])).Select(t => Of(t.Id, Say.When(t, T(a[1])), Say.Dates(t, "2026-12-25"), Rules.NextStep(t)?.Id, Rules.Open(t), Rules.Routine(t), Rules.LastDay(t), Plan.TimerLength(t), Plan.GoneBy(t, T(a[1]), "2026-12-25", 700)))]);
        case "freeOn": return new JsonArray([.. Plan.Free(Tasks(a[0]), T(a[1]), Way(a[2]), I(a[3]), I(a[4])).Select(g => Of(g.Start, g.End))]);
        case "agendaOn": return new JsonArray([.. Plan.Agenda(Tasks(a[0]), T(a[1]), Way(a[2]), I(a[3])).Select(e => Of(e.Kind, e.Key, e.At))]);
        case "plannedOn": return Plan.PlannedOn(Tasks(a[0]), T(a[1]));
        case "nowState":
        {
            var timer = a[3] is { } q ? new WorkTimer(null, T(q["taskId"]), T(q["date"]), I(q["minutes"]), 1) : null; var s = Plan.Now(Tasks(a[0]), T(a[1]), Ms(a[2]), timer, a[4]!.AsArray().Select(T).ToHashSet());
            return Of(s.Kind, s.Task?.Id, s.Task?.Date, s.Until, s.Next?.Key, s.Others);
        }
        case "missedWork": return new JsonArray([.. Plan.Missed(Tasks(a[0]), T(a[1]), I(a[2])).Select(t => (JsonNode)t.Id)]);
        case "nextFree": return Plan.NextFree(Tasks(a[0]), I(a[1]), Way(a[2]), Ms(a[3])) is { } free ? new JsonObject { ["date"] = free.Date, ["time"] = free.Time } : null;
        case "planWork": { var l = Tasks(a[0]); var p = Plan.Work(l, l.First(t => t.Id == T(a[1])), Way(a[2]), Ms(a[3])); return new JsonObject { ["slots"] = new JsonArray([.. p.Slots.Select(s => (JsonNode)new JsonObject { ["date"] = s.Date, ["time"] = s.Time, ["minutes"] = s.Minutes })]), ["short"] = p.Short }; }
        case "overlapping": { var l = Tasks(a[0]); return new JsonArray([.. Plan.Overlapping(l, l.First(t => t.Id == T(a[1]))).Select(t => (JsonNode)t.Id)]); }
        case "guessFactor": return Plan.GuessFactor(Tasks(a[0]));
        case "repeatWords": return Say.Repeats(ToRepeat(a[0]!), T(a[1]));
        case "dayWord": return Say.Day(T(a[0]), T(a[1]));
        default: throw new NotSupportedException(f);
    }
}

static Planner Do(Planner d, JsonArray o) => T(o[0]) switch
{
    "addTask" => d.AddTask(T(o[1]), ToDraft(o[2]), T(o[3])),
    "moveTask" => d.MoveTask(T(o[1]), I(o[2]), T(o[3])),
    "updateTask" => d.UpdateTask(T(o[1]), ToDraft(o[2]), o.Count > 3 ? Q(o[3]) : null),
    "moveTaskToDay" => d.MoveTaskToDay(T(o[1]), T(o[2]), T(o[3]), T(o[4]), o.Count > 5 ? Q(o[5]) : Acts.SameTime),
    "setTaskLength" => d.SetTaskLength(T(o[1]), T(o[2]), I(o[3]), T(o[4])),
    "keepForSomeday" => d.KeepForSomeday(T(o[1]), T(o[2])),
    "toggleStep" => d.ToggleStep(T(o[1]), T(o[2]), T(o[3])),
    "addStep" => d.AddStep(T(o[1]), ToStep(o[2])),
    "planTask" => d.PlanTask(T(o[1]), o[2]!.AsArray().Select(ToSession)),
    "startWork" => d.StartWork(T(o[1]), T(o[2]), NI(o[3]), Ms(o[4])),
    "extendTimer" => d.ExtendTimer(I(o[1]), Ms(o[2])),
    "cancelTimer" => d.CancelTimer(),
    "bringTasksTo" => d.BringTasksTo([.. o[1]!.AsArray().Select(T)], T(o[2])),
    "deleteTask" => d.DeleteTask(T(o[1])),
    "toggleTask" => d.ToggleTask(T(o[1]), T(o[2])),
    "skipOccurrence" => d.SkipOccurrence(T(o[1]), T(o[2])),
    "addGoal" => d.AddGoal(T(o[1]), T(o[2]), N(o[3]), N(o[4]), T(o[5])),
    "updateGoal" => d.UpdateGoal(T(o[1]), Q(o[2]!["name"]), o[2]!["perDay"] is { } p ? N(p) : null, o[2]!["targetD"] is { } t ? N(t) : null),
    "setGoalHours" => d.SetGoalHours(T(o[1]), T(o[2]), N(o[3])),
    "addGoalHours" => d.AddGoalHours(T(o[1]), T(o[2]), N(o[3])),
    "archiveGoal" => d.ArchiveGoal(T(o[1]), o[2]!.GetValue<bool>()),
    "deleteGoal" => d.DeleteGoal(T(o[1])),
    "startTimer" => d.StartTimer(T(o[1]), Ms(o[2])),
    "stopTimer" => d.StopTimer(Ms(o[1])),
    "logPeriod" => d.LogPeriod(T(o[1]), T(o[2]), Q(o[3]), T(o[4])),
    "startPeriod" => d.StartPeriod(T(o[1]), T(o[2]), T(o[3])),
    "endPeriod" => d.EndPeriod(T(o[1])),
    "deletePeriod" => d.DeletePeriod(T(o[1])),
    "setBudget" => d.SetBudget(T(o[1]), N(o[2]), N(o[3])),
    "logSpend" => d.LogSpend(T(o[1]), T(o[2]), N(o[3]), o.Count > 4 ? Q(o[4]) : null),
    "clearSpends" => d.ClearSpends(T(o[1]), T(o[2])),
    "addBudgetNote" => d.AddBudgetNote(T(o[1]), T(o[2]), T(o[3])),
    "toggleBudgetNote" => d.ToggleBudgetNote(T(o[1])),
    "clearDoneBudgetNotes" => d.ClearDoneBudgetNotes(),
    "addList" => d.AddList(T(o[1]), T(o[2]), T(o[3]), I(o[4])),
    "setListContent" => d.SetListContent(T(o[1]), T(o[2]), Nums(o[3])),
    "renameList" => d.RenameList(T(o[1]), T(o[2])),
    "setListColor" => d.SetListColor(T(o[1]), I(o[2])),
    "togglePinnedNote" => d.TogglePinnedNote(T(o[1])),
    "deleteList" => d.DeleteList(T(o[1])),
    "addSticky" => d.AddSticky(T(o[1]), T(o[2]), T(o[3]), I(o[4])),
    "moveSticky" => d.MoveSticky(T(o[1]), T(o[2]), I(o[3])),
    "updateSticky" => d.UpdateSticky(T(o[1]), T(o[2]), Q(o[3]!["text"]), o[3]!["color"] is { } c ? I(c) : null),
    "deleteSticky" => d.DeleteSticky(T(o[1]), T(o[2])),
    "markActive" => d.MarkActive(T(o[1])),
    "toggleCollapsed" => d.ToggleCollapsed(T(o[1])),
    "toggleSection" => d.ToggleSection(T(o[1])),
    "setSettings" => d with { Settings = d.Settings with { Currency = Q(o[1]!["currency"]) ?? d.Settings.Currency, WeekStart = o[1]!["weekStart"] is { } w ? I(w) : d.Settings.WeekStart } },
    var x => throw new NotSupportedException(x),
};
