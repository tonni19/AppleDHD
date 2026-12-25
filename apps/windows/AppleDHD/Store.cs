using Microsoft.UI.Dispatching;

namespace AppleDHD;

/// The planner on this computer: one file, written a moment after every change, with yesterday's kept beside it.
public static class Store
{
    static readonly string? given = Environment.GetEnvironmentVariable("DHD_HOME");
    public static bool Test => given is not null;
    public static readonly string Home = given ?? Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ApplicationData), "AppleDHD");
    static string At(string name) => Path.Combine(Home, name);
    static string Main => At("planner.json"); static string Spare => At("planner.spare.json");

    public static Planner Data { get; private set; } = new();
    /// Something on screen has to be drawn again.
    public static event Action? Changed;
    public sealed record Step(string Label, Planner Before, Planner After, bool Whole = false);
    public static Step? Last { get; private set; }
    /// What went wrong with the file, and where the old copy is when it could not be read.
    public static (string Kind, string? File)? Problem { get; private set; }

    /// The planner is on the disk as it is now.
    public static event Action? Written;
    /// There was a planner here when the app started.
    public static bool Found { get; private set; }

    static DispatcherQueueTimer? soon, forget; static bool dirty;

    public static void Open()
    {
        var q = DispatcherQueue.GetForCurrentThread(); soon = q.CreateTimer(); soon.Interval = TimeSpan.FromMilliseconds(400); soon.IsRepeating = false; soon.Tick += (_, _) => Flush();
        forget = q.CreateTimer(); forget.Interval = TimeSpan.FromSeconds(7); forget.IsRepeating = false; forget.Tick += (_, _) => { Last = null; Changed?.Invoke(); };
        if (!File.Exists(Main) && !File.Exists(Spare)) return; Found = true;
        if (Try(Main) is { } p) { Data = p; return; }
        string? old = null; try { if (File.Exists(Main)) { old = At($"planner-unreadable-{DateTime.Now:yyyyMMdd-HHmmss}.json"); File.Copy(Main, old, true); } } catch (Exception e) { App.Log(e.Message); }
        if (Try(Spare) is { } s) { Data = s; Problem = ("spare", old); } else Problem = ("broken", old);
    }
    static Planner? Try(string file) { try { return File.Exists(file) ? Saved.Read(File.ReadAllText(file)) : null; } catch (Exception e) when (e is IOException or UnauthorizedAccessException) { App.Log(e.Message); return null; } }

    /// Changes the planner. With a label it can be taken back for a few seconds. Anything done here counts for today's streak.
    public static void Do(Func<Planner, Planner> f, string? label = null, bool draw = true) => Put(d => { var n = f(d); return ReferenceEquals(n, d) ? d : n.MarkActive(Days.Today()); }, label, draw);
    /// Settings change how the app looks, not what was done, so they leave the streak alone.
    public static void Quiet(Func<Planner, Planner> f, bool draw = true) => Put(f, null, draw);
    public static void Set(Func<Settings, Settings> f, bool draw = true) => Put(d => d with { Settings = f(d.Settings) }, null, draw);
    static void Put(Func<Planner, Planner> f, string? label, bool draw, bool whole = false)
    {
        var was = Data; Data = f(was); if (ReferenceEquals(was, Data)) return;
        if (label is not null) { Last = new(label, was, Data, whole); forget?.Stop(); forget?.Start(); }
        dirty = true; soon?.Stop(); soon?.Start(); if (draw) Changed?.Invoke();
    }
    public static void TakeBack() { if (Last is not { } l) return; Last = null; forget?.Stop(); Put(d => l.Whole ? l.Before : Undo.Revert(d, l.Before, l.After), null, true); }
    public static void Settled() { Last = null; Changed?.Invoke(); }
    public static void Known() { Problem = null; Changed?.Invoke(); }
    /// Puts another planner in the place of this one, whole.
    public static void Replace(Planner p, string label) => Put(_ => p, label, true, true);
    /// What came from another device. It is nobody's last step here, so it cannot be taken back here either.
    public static void Take(Planner p) => Put(_ => p, null, true);
    /// A copy of the planner as it is, under a name of its own.
    public static void Aside(string name) { try { if (File.Exists(Main)) { Directory.CreateDirectory(Copies); File.Copy(Main, Path.Combine(Copies, $"{name}-{DateTime.Now:yyyyMMdd-HHmmss}.json"), true); } } catch (Exception e) when (e is IOException or UnauthorizedAccessException) { App.Log(e.Message); } }

    public static void Flush()
    {
        soon?.Stop(); if (!dirty) return;
        try
        {
            Directory.CreateDirectory(Home); var next = Main + ".new"; File.WriteAllText(next, Saved.Write(Data));
            if (File.Exists(Main) && (!File.Exists(Spare) || File.GetLastWriteTime(Spare).Date < DateTime.Today) && Problem?.Kind != "broken") { File.Copy(Main, Spare, true); File.SetLastWriteTime(Spare, DateTime.Now); }
            Daily(); File.Move(next, Main, true); dirty = false; if (Problem?.Kind == "unsaved") Known(); Written?.Invoke();
        }
        catch (Exception e) when (e is IOException or UnauthorizedAccessException) { App.Log(e.Message); if (Problem?.Kind != "unsaved") { Problem = ("unsaved", null); Changed?.Invoke(); } }
    }

    // ------------------------------------------------------------ the last ten days
    static string Copies => At("copies");
    /// The planner as it was at the end of each day it was used, for ten of them: a mistake found out later can still be taken back.
    static void Daily()
    {
        if (Problem?.Kind == "broken" || !File.Exists(Main) || File.GetLastWriteTime(Main) is var on && on.Date >= DateTime.Today) return; Directory.CreateDirectory(Copies); File.Copy(Main, Path.Combine(Copies, $"planner-{on:yyyy-MM-dd}.json"), true);
        foreach (var f in Directory.GetFiles(Copies, "planner-????-??-??.json").OrderDescending().Skip(10)) File.Delete(f);
    }
    public static List<(string Date, Planner Was)> Earlier()
    {
        if (!Directory.Exists(Copies)) return []; return [.. Directory.GetFiles(Copies, "planner-????-??-??.json").OrderDescending().Select(f => (Path.GetFileNameWithoutExtension(f)["planner-".Length..], Try(f))).Where(x => x.Item2 is not null && Days.Is(x.Item1)).Select(x => (x.Item1, x.Item2!))];
    }

    // ------------------------------------------------------------ where the window was
    public static int[]? Place() { try { return File.Exists(At("window.txt")) && File.ReadAllText(At("window.txt")).Split(' ').Select(int.Parse).ToArray() is { Length: 5 } a ? a : null; } catch (Exception e) when (e is IOException or FormatException or OverflowException) { return null; } }
    public static void Place(params int[] a) { try { Directory.CreateDirectory(Home); File.WriteAllText(At("window.txt"), string.Join(' ', a)); } catch (IOException) { } }
}
