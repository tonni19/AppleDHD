namespace AppleDHD;

/// An example week to look around in. Only ever loaded when somebody asks for it.
public static class Sample
{
    public static Planner Make(Settings keep, string today)
    {
        var now = Days.Now(); var n = 0; string Id() => $"sample{n++}{Saved.NewId()[..6]}"; string On(int d) => Days.Add(today, d);
        PlanTask Task(string title, int day = 0) => new() { Id = Id(), Title = title, Date = On(day), CreatedAt = now }; Repeat Weekly(params int[] days) => new("week", null, days.Length > 0 ? days : null);
        IReadOnlyList<Step> Steps(params string[] l) => [.. l.Select(x => new Step(Id(), x, null))];
        Goal Work(string name, double perDay, int days, int began, params (int Day, double Hours)[] log) => new() { Id = Id(), Name = name, PerDay = perDay, TargetD = days, StartDate = On(began), CreatedAt = now, Log = log.ToDictionary(x => On(x.Day), x => x.Hours) };
        return new()
        {
            Tasks = [.. ((PlanTask[])[
                Task("statistics lecture", -7) with { Time = "10:00", EndTime = "11:30", Fixed = true, Repeat = Weekly(1, 3, 5) },
                Task("algorithms lecture", -7) with { Time = "13:00", EndTime = "14:30", Fixed = true, Repeat = Weekly(0, 2, 4) },
                Task("gym", -7) with { Time = "18:00", EndTime = "19:00", Repeat = Weekly(), DoneDates = [On(-7)] },
                Task("take a short walk") with { Effort = 15, Repeat = new("day", null) },
                Task("practise dsa") with { Time = "08:30", EndTime = "09:15", Done = true, Worked = 40 },
                Task("revise statistics") with { Cat = "important", Time = "19:30", EndTime = "20:30" },
                Task("email the supervisor") with { Cat = "important", Effort = 10, Steps = Steps("open the last email", "write two lines", "send it") },
                Task("tidy the desk") with { Effort = 15 },
                Task("group project report", 6) with { Cat = "vimp", Time = "23:59", Due = true, Effort = 240, Steps = Steps("make the outline", "write the method part", "add the figures", "read it once aloud"), Sessions = [.. new[] { 1, 2, 3, 4 }.Select(x => new Session(Id(), On(x), "16:00", 60, false))] },
                Task("algorithms exam", 9) with { Cat = "vimp", Time = "09:00", EndTime = "11:00", Remind = 60 },
                Task("trip with the family", 11) with { EndDate = On(13), Fixed = true },
                Task("return the library books", -2) with { Effort = 20 },
                Task("learn to make ramen") with { Someday = true }, Task("sort old photos") with { Someday = true }]).Select(Shape.Settle)],
            Goals = [Work("art commission", 2, 10, -6, (-6, 2), (-5, 2), (-4, 1.5), (-3, 2.5), (-2, 2), (-1, 1)), Work("animation practice", 1.5, 15, -9, (-9, 1.5), (-8, 2), (-7, 1), (-6, 1.5), (-5, 1.5), (-3, 0.5), (-2, 1.5), (-1, 2)), Work("machine learning course", 3, 20, -14, (-14, 3), (-13, 2), (-12, 3), (-11, 4), (-10, 3), (-9, 1), (-7, 3), (-6, 3), (-5, 2), (-4, 3), (-2, 1.5), (-1, 3))],
            Periods = [new(Id(), On(-42), On(-38)), new(Id(), On(-13), On(-9))], Budget = new("week", 3000, 5000),
            Spends = [new(Id(), On(-4), 260, "groceries"), new(Id(), On(-3), 90, "bus fare"), new(Id(), On(-2), 415, null), new(Id(), On(-1), 150, "coffee")],
            BudgetNotes = [new(Id(), On(-1), "bought bazar", true), new(Id(), today, "need a new drawing tablet", false)],
            Lists = [
                new() { Id = Id(), Title = "monthly rent", Color = 0, Text = "- flat 3B rent, 12000\n- water bill, 450\n- gas, 1050", Checked = [0], UpdatedAt = now },
                new() { Id = Id(), Title = "resolutions", Color = 2, Text = "- draw every day\n- sleep before 1am\n- finish the ML course", UpdatedAt = now },
                new() { Id = Id(), Title = "ideas", Kind = "board", Color = 3, UpdatedAt = now, Stickies = [new(Id(), "tomato sticker sheet", 0, 0), new(Id(), "ask about the animation course", 1, 1), new(Id(), "birthday gift: a sketchbook?", 2, 2)] }],
            ActiveDays = [On(-12), On(-11), On(-10), On(-6), On(-5), On(-4), On(-3), On(-2), On(-1)],         // six days running until yesterday, so the streak waits for today
            Settings = keep with { PinnedNote = null, GuideSeen = true },
        };
    }
}
