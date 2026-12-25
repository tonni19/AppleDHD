using System.Diagnostics;
using System.IO.Compression;
using System.Net;
using System.Net.Http.Headers;
using System.Net.Sockets;
using System.Runtime.InteropServices;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using System.Text.Json.Nodes;
using Microsoft.UI.Dispatching;

namespace AppleDHD;

/// The same planner on every device a person signs in on. It goes through their own Google Drive, in the folder Drive keeps for this app: each device has one file there with all it knows, and reads the files of the others.
/// Nobody else's computer is in between, and AppleDHD can open nothing else in that Drive.
public static partial class Cloud
{
    const string Scope = "https://www.googleapis.com/auth/drive.appdata";
    /// Tests bring their own Google, from this computer only.
    static readonly string? Given = Store.Test ? Environment.GetEnvironmentVariable("DHD_GOOGLE") : null;
    static string Door => Given is null ? "https://accounts.google.com/o/oauth2/v2/auth" : Given + "/auth"; static string Token => Given is null ? "https://oauth2.googleapis.com/token" : Given + "/token"; static string Revoke => Given is null ? "https://oauth2.googleapis.com/revoke" : Given + "/revoke";
    static string Files => (Given ?? "https://www.googleapis.com") + "/drive/v3/files"; static string Upload => (Given ?? "https://www.googleapis.com") + "/upload/drive/v3/files";
    static readonly (string Id, string Secret) app = Registered();
    /// A copy that was built without a registration at Google has no syncing to offer.
    public static bool Can => app.Id != "";

    public enum At { Out, Asking, Busy, Good, Failed }
    public static At State { get; private set; } = At.Out;
    public static bool In => key != "";
    public static string Email => Text("email");
    /// Why the last round came to nothing, or why it stopped.
    public static string Why { get; private set; } = "";
    public static DateTime? Last { get; private set; }
    public sealed record Device(string Name, DateTime Seen, bool Here);
    public static IReadOnlyList<Device> Devices { get; private set; } = [];
    public static event Action? Changed;

    // ------------------------------------------------------------ what is remembered
    static string Book => Path.Combine(Store.Home, "sync.json"); static string Lock => Path.Combine(Store.Home, "sync.key");
    static JsonObject book = []; static string key = ""; static SyncState? state; static Dictionary<string, JsonNode?> shadow = []; static (string Token, DateTime Until) access;
    static string Text(string k) => book[k] is JsonValue v && v.GetValueKind() == JsonValueKind.String ? v.GetValue<string>() : "";
    static double Number(string k) => book[k] is JsonValue v && v.GetValueKind() == JsonValueKind.Number ? double.Parse(v.ToJsonString(), System.Globalization.CultureInfo.InvariantCulture) : 0;
    static JsonObject Seen { get { if (book["seen"] is not JsonObject o) book["seen"] = o = []; return o; } }
    static void Keep()
    {
        // What is noted down here may never run ahead of the planner on the disk: next time the difference would look like something that was deleted.
        if (state is null || Store.Problem?.Kind == "unsaved") return; book["state"] = Sync.Tree(state); moved = false;
        try { Directory.CreateDirectory(Store.Home); File.WriteAllText(Book + ".new", book.ToJsonString()); File.Move(Book + ".new", Book, true); } catch (Exception e) when (e is IOException or UnauthorizedAccessException) { App.Log("sync: " + e.Message); }
    }
    static (string, string) Registered()
    {
        if (Given is not null) return ("test", "test"); using var s = typeof(Cloud).Assembly.GetManifestResourceStream("google-app.json"); if (s is null) return ("", "");
        try { var o = JsonNode.Parse(s)?["desktop"]; return (o?["id"]?.GetValue<string>() ?? "", o?["secret"]?.GetValue<string>() ?? ""); } catch (Exception e) when (e is JsonException or InvalidOperationException) { return ("", ""); }
    }

    // ------------------------------------------------------------ the clockwork
    static DispatcherQueueTimer? soon, often; static bool busy, again, awake = true; static int missed; static DateTime looked;
    public static void Start()
    {
        if (!Can) return; var q = DispatcherQueue.GetForCurrentThread(); soon = q.CreateTimer(); soon.IsRepeating = false; soon.Interval = TimeSpan.FromSeconds(3); soon.Tick += (_, _) => _ = Round();
        often = q.CreateTimer(); often.IsRepeating = true; often.Interval = TimeSpan.FromSeconds(Given is null ? 10 : 1); often.Tick += (_, _) => { if (In && DateTime.UtcNow - looked > Wait) _ = Round(); };
        Store.Changed += () => { if (In && !taking) { soon.Stop(); soon.Start(); } }; Store.Written += () => { if (In && !taking) { soon.Stop(); soon.Start(); } };
        try { if (File.Exists(Book) && JsonNode.Parse(File.ReadAllText(Book)) is JsonObject o) { book = o; state = Sync.State(o["state"]); key = Open(File.Exists(Lock) ? File.ReadAllBytes(Lock) : []); } } catch (Exception e) when (e is IOException or JsonException or UnauthorizedAccessException) { App.Log("sync: " + e.Message); }
        if (state is null) { key = ""; return; }
        // A planner that could not be read, or is not there, must not look like one in which everything was deleted.
        if (Store.Problem is not null || !Store.Found) Rejoin(); else shadow = Sync.Flatten(Sync.Build(state.All, Store.Data));
        if (key == "") { Why = "google wants you to sign in again"; State = At.Failed; return; } State = At.Good; often.Start(); _ = Round();
    }
    static TimeSpan Wait => missed > 0 ? TimeSpan.FromSeconds(Math.Min(600, 15 * Math.Pow(2, missed))) : Given is not null ? TimeSpan.FromSeconds(2) : awake ? TimeSpan.FromSeconds(30) : TimeSpan.FromMinutes(3);
    /// The window came to the front, or went behind others.
    public static void Front(bool yes) { awake = yes; if (yes && In && DateTime.UtcNow - looked > TimeSpan.FromSeconds(8)) _ = Round(); }
    static void To(At s, string why = "") { State = s; Why = why; Changed?.Invoke(); }
    static void Rejoin() { state = Sync.Join(state?.Dev ?? Saved.NewId(), Store.Data); shadow = Sync.Flatten(Store.Data); book["seen"] = new JsonObject(); book["sent"] = -1; book["again"] = true; }

    /// Notes down what was changed here since the last time.
    static void Note()
    {
        var now = Sync.Flatten(Store.Data); var next = Sync.Stamp(state!, shadow, now, Days.Now()); shadow = now;
        if (!ReferenceEquals(next, state)) { state = next; book["owed"] = moved = true; }
    }
    static bool Owed => book["owed"] is JsonValue v && v.GetValueKind() == JsonValueKind.True;
    static bool taking, moved;

    /// Once around: what the others wrote comes in, what was changed here goes out.
    public static async Task Round()
    {
        if (!In || state is null) return; if (busy) { again = true; return; } busy = true; soon?.Stop(); looked = DateTime.UtcNow; if (State != At.Good) To(At.Busy);
        try
        {
            do
            {
                again = false; var l = await List(); var mine = Text("file");
                if (mine != "" && l.All(f => f.Id != mine) && await Gone(mine)) { await Stop("the copy in google drive was deleted, so syncing stopped. your planner is still here"); return; }
                var came = new List<(File_ File, Dictionary<string, Known> All)>(); var own = book["again"] is not null;
                foreach (var f in l) if ((f.Id != mine || own) && (Seen[f.Id] as JsonValue)?.GetValue<string>() != f.At && await Get(f.Id) is { } all) came.Add((f, all));
                // Not under somebody's hands: a page being written or a task being carried stays as it is until they pause.
                for (var i = 0; came.Count > 0 && i < 60 && MainWindow.Now.Working; i++) await Task.Delay(1000);
                Note(); foreach (var (f, all) in came) { state = Sync.Merge(state!, all); Seen[f.Id] = f.At; }
                if (came.Count > 0) { moved = true; Take(); } book.Remove("again");
                foreach (var gone in Seen.Select(x => x.Key).Where(id => l.All(f => f.Id != id)).ToList()) Seen.Remove(gone);
                // What came from the others is passed on now and then as well, so nothing hangs on one device's file alone.
                if (Owed || mine == "" || Days.Now() - Number("sent") > 86400000) { book["owed"] = false; moved = true; try { await Put(); } catch { book["owed"] = true; throw; } book["sent"] = Days.Now(); }
                Devices = [.. l.Where(f => f.Id != Text("file")).Select(f => new Device(f.Name, When(f.At), false)).Append(new(Environment.MachineName, DateTime.UtcNow, true)).OrderByDescending(d => d.Here).ThenByDescending(d => d.Seen)]; if (moved) Keep();
            } while (again);
            missed = 0; Last = DateTime.UtcNow; To(At.Good);
        }
        catch (Refused e) { App.Log("sync: " + e.Message); if (e.Ended) { key = ""; Forget(); often?.Stop(); To(At.Failed, "google wants you to sign in again"); } else { missed++; To(At.Failed, e.Message); } Keep(); }
        catch (Exception e) when (e is HttpRequestException or IOException or JsonException or InvalidDataException or InvalidOperationException or OperationCanceledException or FormatException) { App.Log("sync: " + e.Message); missed++; Keep(); To(At.Failed, "google could not be reached. it is tried again by itself"); }
        finally { busy = false; }
    }
    static void Take()
    {
        var p = Sync.Build(state!.All, Store.Data); var now = Sync.Flatten(p); if (now.Count == shadow.Count && now.All(x => shadow.TryGetValue(x.Key, out var v) && JsonNode.DeepEquals(v, x.Value))) return;
        taking = true; try { shadow = now; Store.Take(p); Store.Flush(); Remind.Sync(); } finally { taking = false; }
    }
    /// The window closes: what was changed in the last moments still goes out, for as long as somebody would wait for it unseen.
    public static bool Leaving { get { if (!In || state is null) return false; Note(); return Owed || busy; } }
    public static async Task Leave() { var end = Task.Delay(9000); while (busy && !end.IsCompleted) await Task.WhenAny(end, Task.Delay(100)); if (Owed) await Task.WhenAny(end, Round()); Keep(); }

    // ------------------------------------------------------------ signing in and out
    static CancellationTokenSource? asking;
    /// Google's own page opens in the browser. It hands the answer to a door on this computer that is open for this one visit only.
    public static async Task SignIn()
    {
        asking?.Cancel(); var stop = asking = new CancellationTokenSource(TimeSpan.FromMinutes(10)); To(At.Asking); var door = new TcpListener(IPAddress.Loopback, 0);
        try
        {
            door.Start(1); var back = $"http://127.0.0.1:{((IPEndPoint)door.LocalEndpoint).Port}"; string Any() => Web64(RandomNumberGenerator.GetBytes(32)); var (check, mark) = (Any(), Any());
            var url = $"{Door}?client_id={Uri.EscapeDataString(app.Id)}&redirect_uri={Uri.EscapeDataString(back)}&response_type=code&scope={Uri.EscapeDataString("openid email " + Scope)}&state={mark}&code_challenge={Web64(SHA256.HashData(Encoding.ASCII.GetBytes(check)))}&code_challenge_method=S256&access_type=offline&prompt=consent";
            if (Given is null) Process.Start(new ProcessStartInfo(url) { UseShellExecute = true }); else _ = new HttpClient().GetAsync(url);
            var q = await Answer(door, mark, stop.Token); door.Stop();
            if (q.GetValueOrDefault("code") is not { Length: > 0 } code) throw new Refused("you were not signed in. nothing was changed");
            var t = await Ask(Token, new() { ["grant_type"] = "authorization_code", ["code"] = code, ["code_verifier"] = check, ["redirect_uri"] = back, ["client_id"] = app.Id, ["client_secret"] = app.Secret });
            string S(string k) => t[k] is JsonValue v && v.GetValueKind() == JsonValueKind.String ? v.GetValue<string>() : "";
            if (!S("scope").Split(' ').Contains(Scope)) throw new Refused("the box for appledhd's own folder in google drive was not ticked, so there is nowhere to keep the planner. try again and tick it"); if (S("refresh_token") == "") throw new Refused("google did not answer as expected. try again");
            var email = Mail(S("id_token")); Store.Flush(); Store.Aside("planner-before-sync"); if (email != Text("email")) { book = []; state = null; }
            key = S("refresh_token"); access = (S("access_token"), DateTime.UtcNow.AddSeconds(t["expires_in"]?.GetValue<double>() ?? 0)); book["email"] = email; File.WriteAllBytes(Lock, Shut(key));
            if (state is null) Rejoin(); Keep(); missed = 0; often?.Start(); MainWindow.Now.Forward(); await Round(); if (State == At.Good) MainWindow.Now.Tell(Devices.Count > 1 ? "signed in. your devices now share one planner" : "signed in. do the same on your other devices");
        }
        catch (OperationCanceledException) { if (asking == stop) To(In ? At.Good : At.Out); }
        catch (Refused e) { To(In ? At.Good : At.Out, e.Message); MainWindow.Now.Tell(e.Message); }
        catch (Exception e) when (e is HttpRequestException or IOException or JsonException or SocketException or InvalidOperationException or System.ComponentModel.Win32Exception or CryptographicException or UnauthorizedAccessException) { App.Log("sync: " + e); To(In ? At.Good : At.Out); MainWindow.Now.Tell("google could not be reached. try again in a moment"); }
        finally { door.Stop(); if (asking == stop) asking = null; }
    }
    public static void Never() => asking?.Cancel();
    /// Waits for the browser to come back. Anything that does not carry the mark of this visit is not listened to.
    static async Task<Dictionary<string, string>> Answer(TcpListener door, string mark, CancellationToken stop)
    {
        while (true)
        {
            using var c = await door.AcceptTcpClientAsync(stop); using var limit = CancellationTokenSource.CreateLinkedTokenSource(stop); limit.CancelAfter(5000);
            try
            {
                var s = c.GetStream(); using var r = new StreamReader(s, Encoding.ASCII, false, 4096, true); var line = (await r.ReadLineAsync(limit.Token) ?? "").Split(' '); while (await r.ReadLineAsync(limit.Token) is { Length: > 0 }) { }
                var q = new Dictionary<string, string>(); if (line.Length > 1 && line[1].IndexOf('?') is >= 0 and var at) foreach (var p in line[1][(at + 1)..].Split('&')) if (p.IndexOf('=') is > 0 and var i) q[p[..i]] = Uri.UnescapeDataString(p[(i + 1)..].Replace('+', ' '));
                var good = q.GetValueOrDefault("state") == mark; var says = !good ? "nothing to see here" : q.ContainsKey("code") ? "you are signed in" : "you were not signed in"; var body = Encoding.UTF8.GetBytes($"<!doctype html><meta charset=utf-8><meta name=viewport content=\"width=device-width\"><title>appledhd</title><body style=\"margin:0;min-height:100vh;display:grid;place-items:center;background:#fce3d6;color:#54302a;font:600 17px/1.5 'Segoe UI',sans-serif;text-align:center\"><main style=\"background:#fffaf5;border:3px solid #54302a;border-radius:28px;padding:30px 42px;box-shadow:4px 5px 0 #54302a26\"><div style=\"font-size:26px;font-weight:800\">{says}</div>{(good ? "close this tab and go back to appledhd" : "")}</main>");
                await s.WriteAsync(Encoding.ASCII.GetBytes($"HTTP/1.1 {(good ? "200 OK" : "404 Not Found")}\r\nContent-Type: text/html; charset=utf-8\r\nContent-Length: {body.Length}\r\nCache-Control: no-store\r\nReferrer-Policy: no-referrer\r\nConnection: close\r\n\r\n"), limit.Token); await s.WriteAsync(body, limit.Token); await s.FlushAsync(limit.Token); if (good) return q;
            }
            catch (Exception e) when (e is IOException or UriFormatException || e is OperationCanceledException && !stop.IsCancellationRequested) { }
        }
    }
    /// The planner stays, here and in Drive; only this device stops following the others. Google is not told: it would take the permission back from all of them.
    public static async Task SignOut() { if (In) Note(); if (Owed) await Round(); if (In) await Stop(""); }
    /// Looks at once, and shows that it does.
    public static void Look() { if (!busy) To(At.Busy); _ = Round(); }
    /// Takes every device's file out of Drive. The planner stays on the devices, which notice and stop syncing.
    public static async Task Delete()
    {
        To(At.Busy); try { for (var i = 0; busy && i < 100; i++) await Task.Delay(100); busy = true; foreach (var f in await List()) (await Call(HttpMethod.Delete, $"{Files}/{f.Id}", null, true)).Dispose(); var was = key; await Stop(""); try { await Ask(Revoke, new() { ["token"] = was }); } catch (Exception e) when (e is HttpRequestException or Refused) { } MainWindow.Now.Tell("the copy in google drive is deleted. your planner is still here"); }
        catch (Exception e) when (e is HttpRequestException or Refused or JsonException or OperationCanceledException) { App.Log("sync: " + e.Message); To(At.Failed, "it could not be deleted now. try again"); } finally { busy = false; }
    }
    static Task Stop(string why) { key = ""; state = null; shadow = []; book = []; access = default; Devices = []; Last = null; often?.Stop(); soon?.Stop(); Forget(); try { File.Delete(Book); } catch (Exception e) when (e is IOException or UnauthorizedAccessException) { App.Log("sync: " + e.Message); } To(At.Out, why); if (why != "") MainWindow.Now.Tell(why); return Task.CompletedTask; }
    static void Forget() { try { File.Delete(Lock); } catch (Exception e) when (e is IOException or UnauthorizedAccessException) { App.Log("sync: " + e.Message); } }

    // ------------------------------------------------------------ talking to Google
    /// Google said no. Ended: the permission is gone, and only signing in again helps.
    sealed class Refused(string why, bool ended = false) : Exception(why) { public bool Ended => ended; }
    static readonly HttpClient web = new(new HttpClientHandler { AllowAutoRedirect = false }) { Timeout = TimeSpan.FromSeconds(60) };       // the permission is never carried on to another address
    static async Task<JsonObject> Ask(string url, Dictionary<string, string> form)
    {
        using var r = await web.PostAsync(url, new FormUrlEncodedContent(form)); var s = await r.Content.ReadAsStringAsync();
        if (r.IsSuccessStatusCode) return s.Trim() == "" ? [] : JsonNode.Parse(s) as JsonObject ?? []; if ((int)r.StatusCode >= 500) throw new HttpRequestException($"google answered {(int)r.StatusCode}");
        var what = ""; try { what = JsonNode.Parse(s)?["error"]?.ToString() ?? ""; } catch (JsonException) { } throw new Refused($"google said no ({(what == "" ? (int)r.StatusCode : what)})", what == "invalid_grant");
    }
    static async Task<string> Pass(bool fresh)
    {
        if (!fresh && access.Token != "" && access.Token is not null && access.Until > DateTime.UtcNow.AddMinutes(1)) return access.Token;
        var t = await Ask(Token, new() { ["grant_type"] = "refresh_token", ["refresh_token"] = key, ["client_id"] = app.Id, ["client_secret"] = app.Secret }); access = (t["access_token"]!.GetValue<string>(), DateTime.UtcNow.AddSeconds(t["expires_in"]?.GetValue<double>() ?? 3000)); return access.Token;
    }
    static async Task<HttpResponseMessage> Call(HttpMethod how, string url, Func<HttpContent>? body = null, bool mayMiss = false)
    {
        for (var i = 0; ; i++)
        {
            using var ask = new HttpRequestMessage(how, url) { Content = body?.Invoke() }; ask.Headers.Authorization = new("Bearer", await Pass(i > 0)); var r = await web.SendAsync(ask);
            if (r.IsSuccessStatusCode || mayMiss && r.StatusCode == HttpStatusCode.NotFound) return r; if (r.StatusCode == HttpStatusCode.Unauthorized && i == 0) { r.Dispose(); continue; }
            var s = await r.Content.ReadAsStringAsync(); r.Dispose(); if (s.Contains("storageQuotaExceeded")) throw new Refused("your google drive is full, so changes wait here until there is room"); throw new HttpRequestException($"drive answered {(int)r.StatusCode} to {how}");
        }
    }
    sealed record File_(string Id, string Name, string At);
    static async Task<List<File_>> List()
    {
        var l = new List<File_>(); var page = "";
        do
        {
            using var r = await Call(HttpMethod.Get, $"{Files}?spaces=appDataFolder&pageSize=100&q={Uri.EscapeDataString("name contains 'appledhd-' and trashed = false")}&fields={Uri.EscapeDataString("nextPageToken,files(id,name,description,modifiedTime)")}{(page == "" ? "" : "&pageToken=" + Uri.EscapeDataString(page))}");
            var o = JsonNode.Parse(await r.Content.ReadAsStringAsync()); foreach (var f in o?["files"] as JsonArray ?? []) if (f?["id"]?.GetValue<string>() is { } id) l.Add(new(id, f["description"]?.GetValue<string>() ?? "another device", f["modifiedTime"]?.GetValue<string>() ?? "")); page = o?["nextPageToken"]?.GetValue<string>() ?? "";
        } while (page != ""); return l;
    }
    static async Task<bool> Gone(string id) { using var r = await Call(HttpMethod.Get, $"{Files}/{id}?fields=id,trashed", null, true); return r.StatusCode == HttpStatusCode.NotFound || JsonNode.Parse(await r.Content.ReadAsStringAsync())?["trashed"]?.GetValue<bool>() == true; }
    /// What a device knows, or null when its file is not one of ours or went away in between.
    static async Task<Dictionary<string, Known>?> Get(string id)
    {
        using var r = await Call(HttpMethod.Get, $"{Files}/{id}?alt=media", null, true); if (r.StatusCode == HttpStatusCode.NotFound) return null;
        try { using var z = new DeflateStream(await r.Content.ReadAsStreamAsync(), CompressionMode.Decompress); return (await JsonNode.ParseAsync(z))?["all"] is JsonObject o ? Sync.Entries(o) : null; } catch (Exception e) when (e is InvalidDataException or JsonException) { App.Log("sync: a file could not be read. " + e.Message); return null; }
    }
    static async Task Put()
    {
        var o = Sync.Tree(state!); o["v"] = 1; o["app"] = "appledhd"; using var m = new MemoryStream(); using (var z = new DeflateStream(m, CompressionLevel.Optimal, true)) z.Write(Encoding.UTF8.GetBytes(o.ToJsonString())); var bytes = m.ToArray(); var mine = Text("file");
        HttpContent Raw() { var c = new ByteArrayContent(bytes); c.Headers.ContentType = new("application/octet-stream"); return c; }
        if (mine != "") { using var r = await Call(HttpMethod.Patch, $"{Upload}/{mine}?uploadType=media&fields=id,modifiedTime", Raw); return; }
        var about = new JsonObject { ["name"] = "appledhd-" + state!.Dev, ["description"] = Environment.MachineName, ["parents"] = new JsonArray("appDataFolder") }.ToJsonString();
        using var made = await Call(HttpMethod.Post, $"{Upload}?uploadType=multipart&fields=id", () => new MultipartContent("related") { new StringContent(about, Encoding.UTF8, "application/json"), Raw() }); book["file"] = JsonNode.Parse(await made.Content.ReadAsStringAsync())!["id"]!.GetValue<string>();
    }
    static DateTime When(string at) => DateTime.TryParse(at, System.Globalization.CultureInfo.InvariantCulture, System.Globalization.DateTimeStyles.AdjustToUniversal | System.Globalization.DateTimeStyles.AssumeUniversal, out var t) ? t : DateTime.UtcNow;
    static string Web64(byte[] b) => Convert.ToBase64String(b).TrimEnd('=').Replace('+', '-').Replace('/', '_');
    static string Mail(string id) { try { var p = id.Split('.')[1].Replace('-', '+').Replace('_', '/'); return JsonNode.Parse(Convert.FromBase64String(p.PadRight((p.Length + 3) / 4 * 4, '=')))?["email"]?.GetValue<string>() ?? "your google account"; } catch (Exception e) when (e is IndexOutOfRangeException or FormatException or JsonException) { return "your google account"; } }

    // ------------------------------------------------------------ the permission is kept so that only this person on this computer can read it
    [StructLayout(LayoutKind.Sequential)] struct Blob { public int Size; public nint Data; }
    [LibraryImport("crypt32.dll", SetLastError = true)][return: MarshalAs(UnmanagedType.Bool)] private static partial bool CryptProtectData(in Blob from, nint name, nint more, nint none, nint ask, int how, out Blob to);
    [LibraryImport("crypt32.dll", SetLastError = true)][return: MarshalAs(UnmanagedType.Bool)] private static partial bool CryptUnprotectData(in Blob from, nint name, nint more, nint none, nint ask, int how, out Blob to);
    static byte[] Turn(byte[] b, bool shut)
    {
        var at = Marshal.AllocHGlobal(Math.Max(1, b.Length));
        try { Marshal.Copy(b, 0, at, b.Length); var from = new Blob { Size = b.Length, Data = at }; Blob to; if (!(shut ? CryptProtectData(from, 0, 0, 0, 0, 1, out to) : CryptUnprotectData(from, 0, 0, 0, 0, 1, out to))) return []; var o = new byte[to.Size]; Marshal.Copy(to.Data, o, 0, to.Size); Marshal.FreeHGlobal(to.Data); return o; } finally { Marshal.FreeHGlobal(at); }
    }
    static byte[] Shut(string s) => Turn(Encoding.UTF8.GetBytes(s), true) is { Length: > 0 } b ? b : throw new CryptographicException("windows could not protect the sign-in");
    static string Open(byte[] b) => b.Length == 0 ? "" : Encoding.UTF8.GetString(Turn(b, false));
}
