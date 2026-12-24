namespace AppleDHD;

// What the planner holds. The names and the shape are the ones the web app saves, so a backup from one opens in the other.
// Everything here is replaced, never changed in place: undo is only a matter of keeping the planner from before.

public sealed record Repeat(string Every, string? Until);

public sealed record PlanTask
{
    public required string Id { get; init; }
    public required string Title { get; init; }
    public string Cat { get; init; } = "mild";
    /// The day it is on; for a repeating task, the day the series starts.
    public required string Date { get; init; }
    /// "HH:MM", or null for the whole day.
    public string? Time { get; init; }
    public bool Done { get; init; }
    public string? Note { get; init; }
    /// Minutes before the task to say so; null for never.
    public int? Remind { get; init; }
    public Repeat? Repeat { get; init; }
    public IReadOnlyList<string> DoneDates { get; init; } = [];
    public IReadOnlyList<string> SkipDates { get; init; } = [];
    /// Its place in the day when somebody arranged it by hand, from 1. Zero: nobody did, so it goes by time.
    public double Order { get; init; }
    public IReadOnlyDictionary<string, double>? DayOrder { get; init; }
    public double CreatedAt { get; init; }
}

public sealed record Goal
{
    public required string Id { get; init; }
    public required string Name { get; init; }
    public double PerDay { get; init; } = 1;
    public int TargetD { get; init; } = 1;
    public string StartDate { get; init; } = "";
    /// Hours worked, by day.
    public IReadOnlyDictionary<string, double> Log { get; init; } = new Dictionary<string, double>();
    public bool Archived { get; init; }
    public double CreatedAt { get; init; }
}

public sealed record Period(string Id, string Start, string? End);
public sealed record Budget(string Scope, double Amount, double Saving);
public sealed record Spend(string Id, string Date, double Amount, string? Label);
public sealed record BudgetNote(string Id, string Date, string Text, bool Done);
public sealed record Sticky(string Id, string Text, int Color, double Order);

public sealed record Note
{
    public required string Id { get; init; }
    public required string Title { get; init; }
    /// "page" to write on, or "board" to stick things to.
    public string Kind { get; init; } = "page";
    public int Color { get; init; }
    public string Text { get; init; } = "";
    /// The lines that are ticked, by number.
    public IReadOnlyList<int> Checked { get; init; } = [];
    public IReadOnlyList<Sticky> Stickies { get; init; } = [];
    public double UpdatedAt { get; init; }
}

public sealed record GoalTimer(string GoalId, double StartedAt);

public sealed record Settings
{
    public static readonly string[] Keys = ["calendar", "today", "upcoming", "goals", "cycle", "budget", "notes"];
    public static string Label(string key) => key switch { "today" => "today's plan", "goals" => "extra goals", "cycle" => "menstrual cycle", "budget" => "budget planner", "notes" => "notepad", _ => key };

    public string Currency { get; init; } = "৳";
    /// 0 for Sunday to 6 for Saturday.
    public int WeekStart { get; init; }
    public int UpcomingDays { get; init; } = 30;
    public double CardOpacity { get; init; } = 0.96;
    public string ArtworkUrl { get; init; } = "/artwork/home_bg.png";
    public bool ArtworkEnabled { get; init; } = true;
    public IReadOnlyDictionary<string, bool> Sections { get; init; } = Keys.ToDictionary(k => k, _ => true);
    public IReadOnlyDictionary<string, bool> Collapsed { get; init; } = Keys.ToDictionary(k => k, k => k is "goals" or "cycle" or "budget" or "notes");
    public bool Haptics { get; init; } = true;
    public bool Notifications { get; init; } = true;
    public int? CycleLength { get; init; }
    public string? PinnedNote { get; init; }
    public bool GuideSeen { get; init; }
    public bool Streak { get; init; } = true;

    public bool Shows(string key) => Sections[key];
}

public sealed record Planner
{
    public IReadOnlyList<PlanTask> Tasks { get; init; } = [];
    public IReadOnlyList<Goal> Goals { get; init; } = [];
    public IReadOnlyList<Period> Periods { get; init; } = [];
    public Budget Budget { get; init; } = new("week", 0, 0);
    public IReadOnlyList<Spend> Spends { get; init; } = [];
    public IReadOnlyList<BudgetNote> BudgetNotes { get; init; } = [];
    public IReadOnlyList<Note> Lists { get; init; } = [];
    public IReadOnlyList<string> ActiveDays { get; init; } = [];
    public Settings Settings { get; init; } = new();
    public GoalTimer? Timer { get; init; }

    public bool Empty => Tasks.Count + Goals.Count + Periods.Count + Spends.Count + BudgetNotes.Count + Lists.Count == 0;
}

/// What the task form holds while it is open.
public sealed record Draft
{
    public string? Id { get; init; }
    public string Title { get; init; } = "";
    public string Cat { get; init; } = "mild";
    public string Date { get; init; } = "";
    public string? Time { get; init; }
    public string Note { get; init; } = "";
    public int? Remind { get; init; }
    public Repeat? Repeat { get; init; }
}
