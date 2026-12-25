using System.Diagnostics;
using System.Security.Cryptography;
using System.Text.Json;
using System.Text.RegularExpressions;
using Microsoft.UI.Dispatching;

namespace AppleDHD;

/// New versions arrive by themselves, from the project's public releases on GitHub: fetched quietly, checked, and put in place when the window closes or when you say so.
/// A download is only used when its size and its SHA-256 are the ones GitHub states for that file, and it is checked once more right before it starts. Nothing about you or your planner is sent.
public static partial class Updates
{
    const string Repo = "tonni19/AppleDHD";
    /// Tests bring their own list of releases, from this computer only.
    static readonly string? Given = Store.Test ? Environment.GetEnvironmentVariable("DHD_FEED") : null;
    static readonly TimeSpan Every = TimeSpan.FromHours(4);
    public enum At { Idle, Looking, None, Found, Coming, Ready, Failed }
    public static At State { get; private set; } = At.Idle;
    public static Version? Next { get; private set; }
    public static string Notes { get; private set; } = "";
    public static double Part { get; private set; }
    /// Why the last look came to nothing.
    public static string Why { get; private set; } = "";
    /// The installer ran for this version before and the app is still the old one: it is offered with its own window, which says what stands in the way.
    public static bool Stuck => Next is not null && Keep("tried") == Next.ToString();
    public static event Action? Changed;

    public static Version Here { get; } = typeof(Updates).Assembly.GetName().Version is { } v ? new(v.Major, v.Minor, v.Build) : new(0, 0, 0);
    /// Only a copy that was put here by the installer can be replaced by it.
    public static bool Can => Given is not null || !Store.Test && File.Exists(Path.Combine(AppContext.BaseDirectory, "Uninstall.exe"));
    public static bool Auto { get => Keep("auto") != "no"; set { Keep("auto", value ? "yes" : "no"); if (value) _ = Look(true); } }

    // ------------------------------------------------------------ what is remembered
    static string Dir => Path.Combine(Store.Home, "update"); static string Book => Path.Combine(Dir, "state.txt"); static Dictionary<string, string>? book;
    static Dictionary<string, string> Read()
    {
        if (book is not null) return book; book = []; try { if (File.Exists(Book)) foreach (var l in File.ReadAllLines(Book)) if (l.IndexOf('=') is > 0 and var i) book[l[..i]] = l[(i + 1)..]; } catch (Exception e) when (e is IOException or UnauthorizedAccessException) { } return book;
    }
    static string Keep(string key) => Read().GetValueOrDefault(key, "");
    static void Keep(string key, string? value) { var b = Read(); if (value is null) b.Remove(key); else b[key] = value; try { Directory.CreateDirectory(Dir); File.WriteAllLines(Book, b.Select(x => $"{x.Key}={x.Value}")); } catch (Exception e) when (e is IOException or UnauthorizedAccessException) { App.Log("update: " + e.Message); } }

    // ------------------------------------------------------------ looking
    static DispatcherQueueTimer? clock; static int missed; static bool busy; static string told = "";
    public static void Start()
    {
        if (!Can) return; var seen = Version.TryParse(Keep("seen"), out var s) ? s : null; if (seen != Here) Keep("seen", Here.ToString());
        if (seen is not null && seen < Here) MainWindow.Now.Tell($"AppleDHD is now version {Here}", "what is new", () => MainWindow.Now.News(null), 20000);
        clock = DispatcherQueue.GetForCurrentThread().CreateTimer(); clock.IsRepeating = false; clock.Interval = TimeSpan.FromSeconds(Given is null ? 15 : 1);
        clock.Tick += async (_, _) => { if (Auto) await Look(true); missed = State == At.Failed ? missed + 1 : 0; clock.Interval = missed switch { 0 => Every, 1 => TimeSpan.FromMinutes(2), 2 => TimeSpan.FromMinutes(10), 3 => TimeSpan.FromMinutes(30), _ => TimeSpan.FromHours(2) }; clock.Start(); }; clock.Start();
    }
    static void To(At s) { State = s; Changed?.Invoke(); }

    /// Looks for a newer version and, if wanted, brings it here.
    public static async Task Look(bool get)
    {
        if (busy || !Can) return; busy = true; To(At.Looking);
        try
        {
            using var web = new HttpClient(new HttpClientHandler { AllowAutoRedirect = false }) { Timeout = Timeout.InfiniteTimeSpan }; web.DefaultRequestHeaders.UserAgent.ParseAdd("AppleDHD");
            if (Newest(await List(web)) is not { } found) { Next = null; Notes = ""; Sweep(); To(At.None); return; }
            (Next, Notes) = (found.Version, found.Notes); var file = Path.Combine(Dir, found.Name);
            if (Keep("ready") == found.Name && Keep("sum") == found.Sum && File.Exists(file)) { Ready(); return; }
            if (!get) { To(At.Found); return; }
            await Fetch(web, found, file); Ready();
        }
        catch (Exception e) when (e is HttpRequestException or IOException or JsonException or InvalidOperationException or KeyNotFoundException or UnauthorizedAccessException or OperationCanceledException or FormatException) { App.Log("update: " + e.Message); Why = e is InvalidOperationException ? e.Message : e is IOException or UnauthorizedAccessException && e is not HttpRequestException && e.HResult == unchecked((int)0x80070070) ? "there is not enough room on the disk" : "github could not be reached"; To(At.Failed); }
        finally { busy = false; }
    }
    static void Ready()
    {
        Part = 1; To(At.Ready); if (told == Next!.ToString()) return; told = Next.ToString();
        if (Stuck) MainWindow.Now.Tell($"version {Next} did not go in last time", "install it", ByHand, 30000); else MainWindow.Now.Tell($"version {Next} is ready. it goes in when you close AppleDHD", "restart now", Restart, 30000);
    }
    static async Task<string> List(HttpClient web)
    {
        using var end = new CancellationTokenSource(TimeSpan.FromSeconds(30)); using var ask = new HttpRequestMessage(HttpMethod.Get, Given ?? $"https://api.github.com/repos/{Repo}/releases?per_page=20"); ask.Headers.Accept.ParseAdd("application/vnd.github+json");
        using var r = await web.SendAsync(ask, end.Token); if ((int)r.StatusCode == 404) return "[]"; r.EnsureSuccessStatusCode(); return await r.Content.ReadAsStringAsync(end.Token);
    }

    sealed record Release(Version Version, string Notes, string Name, string Url, long Size, string Sum);
    [GeneratedRegex(@"^AppleDHD-Setup-(\d{1,4}\.\d{1,4}\.\d{1,4})\.exe$")] private static partial Regex Named();
    [GeneratedRegex("^sha256:([0-9a-f]{64})$")] private static partial Regex Summed();
    /// The newest finished version for Windows that is newer than this one. What counts is the version in the name of the file: a release may be for the phones alone.
    static Release? Newest(string json)
    {
        Release? best = null; using var all = JsonDocument.Parse(json); string Text(JsonElement e, string key) => e.TryGetProperty(key, out var x) && x.ValueKind == JsonValueKind.String ? x.GetString()! : ""; bool Yes(JsonElement e, string key) => e.TryGetProperty(key, out var x) && x.ValueKind == JsonValueKind.True;
        foreach (var r in all.RootElement.EnumerateArray())
        {
            if (Yes(r, "draft") || Yes(r, "prerelease") || !r.TryGetProperty("assets", out var files)) continue;
            foreach (var f in files.EnumerateArray())
                if (Named().Match(Text(f, "name")) is { Success: true } n && Summed().Match(Text(f, "digest")) is { Success: true } sum && Version.Parse(n.Groups[1].Value) is var v && v > Here && (best is null || v > best.Version)) best = new(v, Text(r, "body"), n.Value, Text(f, "browser_download_url"), f.GetProperty("size").GetInt64(), sum.Groups[1].Value);
        }
        return best;
    }

    // ------------------------------------------------------------ fetching
    static bool Trusted(Uri u) => Given is not null ? u.IsLoopback : u.Scheme == "https" && (u.Host == "github.com" || u.Host.EndsWith(".github.com", StringComparison.Ordinal) || u.Host.EndsWith(".githubusercontent.com", StringComparison.Ordinal));
    /// GitHub hands downloads over to its own file servers. Anywhere else is refused.
    static async Task<HttpResponseMessage> Follow(HttpClient web, Uri at)
    {
        for (var i = 0; i < 6; i++)
        {
            if (!Trusted(at)) throw new InvalidOperationException("the download is not on GitHub"); var r = await web.GetAsync(at, HttpCompletionOption.ResponseHeadersRead).WaitAsync(TimeSpan.FromSeconds(60));
            if ((int)r.StatusCode is < 300 or > 399 || r.Headers.Location is not { } next) { r.EnsureSuccessStatusCode(); return r; } r.Dispose(); at = new Uri(at, next);
        }
        throw new InvalidOperationException("the download was sent round in circles");
    }
    static async Task Fetch(HttpClient web, Release what, string to)
    {
        Directory.CreateDirectory(Dir); Drop(); Part = 0; To(At.Coming); var half = to + ".part"; var shown = 0.0;
        using (var r = await Follow(web, new Uri(what.Url))) using (var from = await r.Content.ReadAsStreamAsync()) using (var sum = IncrementalHash.CreateHash(HashAlgorithmName.SHA256))
        {
            long got = 0; var b = new byte[1 << 17]; using (var f = File.Create(half))
                while (true)
                {
                    using var end = new CancellationTokenSource(TimeSpan.FromSeconds(60)); var n = await from.ReadAsync(b, end.Token); if (n == 0) break; got += n; if (got > what.Size) break;
                    sum.AppendData(b, 0, n); await f.WriteAsync(b.AsMemory(0, n)); Part = (double)got / what.Size; if (Part - shown >= 0.02) { shown = Part; Changed?.Invoke(); }
                }
            if (got != what.Size || Convert.ToHexStringLower(sum.GetHashAndReset()) != what.Sum) { File.Delete(half); throw new InvalidOperationException("the download did not arrive whole, so it was thrown away"); }
        }
        File.Move(half, to, true); Keep("ready", what.Name); Keep("sum", what.Sum);
    }
    /// Only ever our own earlier downloads.
    static void Drop() { if (Directory.Exists(Dir)) foreach (var f in Directory.EnumerateFiles(Dir, "AppleDHD-Setup-*")) try { File.Delete(f); } catch (Exception e) when (e is IOException or UnauthorizedAccessException) { } Keep("ready", null); Keep("sum", null); Keep("tried", null); }
    /// The installer of the version that is running now has done its work.
    static void Sweep() { if (Keep("ready") != "") Drop(); }

    // ------------------------------------------------------------ putting it in place
    static bool started;
    /// The checked installer closes nothing by itself here: the window saves and goes, and the new version opens again.
    public static void Restart() { if (Run("/S", "/open")) MainWindow.Now.Close(); }
    public static void ByHand() { if (Run()) MainWindow.Now.Close(); }
    /// The window is going: a waiting update is put in place without a word, and nothing opens again.
    public static void Leaving() { if (!started && Can && Auto && !Stuck && State == At.Ready) Run("/S", "/stay"); }
    static bool Run(params string[] with)
    {
        if (Store.Test && string.IsNullOrEmpty(Environment.GetEnvironmentVariable("DHD_SETUP_ROOT"))) { App.Log("update: a test copy installs nothing on this computer"); return false; }
        if (started || Keep("ready") is not { Length: > 0 } name) return false; var file = Path.Combine(Dir, name);
        try
        {
            using (var f = File.OpenRead(file)) if (Convert.ToHexStringLower(SHA256.HashData(f)) != Keep("sum")) throw new IOException("the download is no longer what it was");
            Keep("tried", Next?.ToString()); var s = new ProcessStartInfo(file) { UseShellExecute = false, WorkingDirectory = Path.GetTempPath() }; foreach (var w in with) s.ArgumentList.Add(w); using var p = Process.Start(s); started = p is not null; return started;
        }
        catch (Exception e) when (e is IOException or UnauthorizedAccessException or System.ComponentModel.Win32Exception) { App.Log("update: " + e.Message); Drop(); To(At.Idle); if (with is not ["/S", "/stay"]) MainWindow.Now.Tell("the update could not be started. it will be fetched again."); return false; }
    }

    /// What changed, line by line: in the version that is waiting, or in this one from the list that comes with it.
    public static List<string> Lines(bool waiting)
    {
        var text = Notes; if (!waiting) { var f = Path.Combine(AppContext.BaseDirectory, "Assets", "changelog.md"); text = File.Exists(f) && Regex.Match(File.ReadAllText(f), $@"^## {Regex.Escape(Here.ToString())}\b[^\n]*\n(.*?)(?=^## |\z)", RegexOptions.Singleline | RegexOptions.Multiline) is { Success: true } m ? m.Groups[1].Value : ""; }
        return [.. text.Split('\n').Select(l => l.Trim()).Where(l => l.StartsWith("- ")).Select(l => Regex.Replace(l[2..], @"\*\*|`|\[([^\]]+)\]\([^)]+\)", x => x.Groups[1].Value).Trim()).Take(24)];
    }
}
