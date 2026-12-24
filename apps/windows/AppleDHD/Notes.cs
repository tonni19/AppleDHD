using Microsoft.UI.Xaml;
using Microsoft.UI.Xaml.Automation;
using Microsoft.UI.Xaml.Controls;
using Microsoft.UI.Xaml.Input;
using Microsoft.UI.Xaml.Media;
using Windows.ApplicationModel.DataTransfer;
using Windows.System;
using static AppleDHD.Kit;

namespace AppleDHD;

/// The notepad: a list of notes, a page to write on or tick through, and a board to stick things to. In a wide window it lies open like a notebook.
public sealed partial class MainWindow
{
    string? writing; bool stale; (string Id, bool On) ticking = ("", false);
    static string Lf(string s) => s.Replace("\r\n", "\n").Replace('\r', '\n');
    static string NotePaper(Note? n) => n is null ? Wash(Kit.Notes) : Mix(Tint[n.Color % 6], 0.38, "#fffdf7");

    FrameworkElement Notebook(string? id)
    {
        const string sub = "lists, boards and quick notes"; var n = D.Lists.FirstOrDefault(l => l.Id == id);
        if (!NoteBeside) return Here.Name == "note" ? Screen("note", NotePaper(n), NoteHead(n, Pop), NoteBody(n)) : Screen("notes", Wash(Kit.Notes), Header("notepad", sub, Kit.Notes, BackIf, HeadArt("notes")), NoteList(null));
        n ??= id is null ? D.Lists.MaxBy(l => l.UpdatedAt) : null; var head = Header("notepad", sub, Kit.Notes, null, HeadArt("notes")); if (n is null && id is null) return Screen("notes", Wash(Kit.Notes), head, NoteList(null));
        return Screen("note", Wash(Kit.Notes), head, NoteBody(n), split: (340, NoteList(n?.Id), NoteHead(n, null), NotePaper(n)));
    }
    void OpenNote(string id) { if (NoteBeside && Here.Name == "note") Swap("note", id); else Go("note", id); }
    void DropNote(Note n) { Store.Do(d => d.DeleteList(n.Id), "note deleted", draw: false); if (Here.Name == "note" && Here.Param == n.Id) Pop(); else Draw(); }

    UIElement NoteList(string? current)
    {
        var l = D.Lists.OrderByDescending(n => n.UpdatedAt).ToList(); var tiles = new Tiles { Least = 290, Gap = 11 };
        foreach (var n in l)
        {
            var lines = n.Text.Split('\n').Where(x => x.Trim() != "").ToList(); var (total, done) = Lines.Progress(n.Text, n.Checked); var says = n.Kind == "board" ? n.Stickies.Count > 0 ? Many(n.Stickies.Count, "sticky", "stickies") : "empty board" : total > 0 ? $"{done} of {total} ticked" : lines.Count > 0 ? $"{Many(lines.Count, "line")} · {lines[0]}" : "empty page"; var on = n.Id == current;
            var name = Row(6, Fill(T(n.Title, F.Show, 16)), S.PinnedNote == n.Id ? Hinted(Icon("pin", 13, Faint, 2.8), "pinned to home") : null);
            var row = Row(11, Dot(20, Tint[n.Color % 6], 2.5), Fill(new Tap(Stack(0, name, T($"{says} · {Days.Relative(Days.Iso(Days.When(n.UpdatedAt)), today)}", F.Hand, 15, Said)), $"open {n.Title}", () => OpenNote(n.Id), "note " + n.Id, hand: true) { MinHeight = 42 }), n.Kind == "board" ? Chip("board", "#e2dcf2", "#463668", 11) : null, Bin($"delete {n.Title}", () => DropNote(n))); row.MinHeight = 46;
            tiles.Children.Add(Box(row, on ? "#ffe6b3" : "#fffdf7", 20, new(13, 6, 11, 7), 3, new(3, on ? 5 : 4, on ? 0.45 : 0.28)));
        }
        return Stack(14, l.Count == 0 ? Empty("no notes yet", "lists, rent, resolutions, anything you want to keep in one place.", Art("notes", 44)) : tiles, Footer("new note", "plus", "#7a5312", () => NameNote(null)));
    }

    FrameworkElement NoteHead(Note? n, Action? back)
    {
        if (n is null) return Header("note", null, Kit.Notes, back); var pinned = S.PinnedNote == n.Id;
        return Header(n.Title, "saves as you type", Kit.Notes, back, null, IconBtn(pinned ? "pinOff" : "pin", pinned ? "unpin from home" : "pin to home", () => Store.Do(d => d.TogglePinnedNote(n.Id)), bg: pinned ? Kit.Notes.Bg : Paper, ink: Kit.Notes.Ink, key: "pin"), IconBtn("pencil", $"rename {n.Title}", () => NameNote(n), ink: Kit.Notes.Ink), n.Kind == "page" ? IconBtn("download", "save as an image", () => SaveNote(n), bg: Kit.Goals.Bg, ink: Kit.Goals.Ink) : null, IconBtn("trash", $"delete {n.Title}", () => DropNote(n), bg: "#ffd2cb", ink: "#8f2c20"));
    }
    UIElement NoteBody(Note? n) => n is null ? Empty("this note is gone", "it may have been deleted", act: ChipBtn("back to the notepad", Kit.Notes.Bg, Kit.Notes.Ink, () => Select("notes"))) : n.Kind == "board" ? Stickies(n) : PageOf(n);

    // ------------------------------------------------------------ a page
    static Note? Now2(string id) => Store.Data.Lists.FirstOrDefault(l => l.Id == id);
    UIElement PageOf(Note n)
    {
        if (ticking.Id != n.Id) ticking = (n.Id, Lines.Of(n.Text).Any(l => l.Item)); var on = ticking.On; var (total, done) = Lines.Progress(n.Text, n.Checked);
        Button Way(string text, string icon, bool tick) { var me = on == tick; var ink = me ? "#7a5312" : Said; var b = Btn(Box(Mid(Row(6, Icon(icon, 15, ink, 2.7), T(text, F.Show, 14, ink))), me ? "#ffe6b3" : Paper, 14, new(13, 0, 13, 0), 3, me ? new(2, 3, 0.35) : null), text, () => { ticking = (n.Id, tick); Draw(); }, radius: 14).Chosen(me); b.Height = 42; return b; }
        var colours = Row(10, [.. Tint.Select((c, i) => { var me = i == n.Color % 6; var b = Btn(new Border { Width = 30, Height = 30, CornerRadius = new(15), Background = B(c), BorderBrush = me ? B(Ink) : B(Ink, 0.3), BorderThickness = new(3) }, $"colour {i + 1}", () => Store.Do(d => d.SetListColor(n.Id, i)), radius: 18).Sized(36, 36).Chosen(me); b.Padding = new(3); return new Slot(b, false); })]);
        var head = Row(8, Way("write", "pencil", false), Way("check", "checklist", true), Fill(new Grid()), total > 0 ? Chip($"{done}/{total}", done == total ? "#dcecc9" : "#f1e2d8", done == total ? "#3a5a29" : "#7d4d41", 12.5) : null); return Stack(13, head, colours, on ? Ticks(n) : Writing(n));
    }
    FrameworkElement Writing(Note n)
    {
        var box = Kept("write " + n.Id, () =>
        {
            var t = Field(n.Text, "write anything here…\n\nstart a line with - to make it tickable", $"contents of {n.Title}", null, 420, face: F.Bold, size: 16); t.AcceptsReturn = true; t.TextWrapping = TextWrapping.Wrap; t.VerticalContentAlignment = VerticalAlignment.Top; t.Height = double.NaN; t.MinHeight = 420; t.Padding = new(16, 13, 16, 16); t.CornerRadius = new(22); t.IsSpellCheckEnabled = true;
            t.TextChanged += (_, _) => { var now = Lf(t.Text); if (Now2(n.Id) is not { } was || was.Text == now) return; stale = true; Store.Do(d => d.SetListContent(n.Id, now, Lines.Realign(was.Text, now, was.Checked)), draw: false); };
            t.LostFocus += (_, _) => { if (stale) { stale = false; Draw(); } }; return t;
        });
        if (Lf(box.Text) != n.Text) box.Text = n.Text; return Seat(box);
    }
    void Order(Note n, int from, int to) { if (from != to && Now2(n.Id) is { } x) Store.Do(d => d.SetListContent(n.Id, Lines.Move(x.Text, from, to), Lines.MoveTicks(x.Checked, from, to))); }
    /// The dots that move a row: carried by the mouse, or with the arrow keys.
    static Tap Handle(string what, string key, string kind, string value, string ink, Action<int> nudge)
    {
        var h = new Tap(Icon("drag", 16, ink, 3.2), $"move {what}, arrow keys work too", () => { }, key) { Width = 34, Height = 40, CanDrag = true }; ToolTipService.SetToolTip(h, "drag to move, or use the arrow keys"); h.DragStarting += (_, e) => { e.Data.SetData(kind, value); e.Data.RequestedOperation = DataPackageOperation.Move; };
        h.KeyDown += (_, e) => { var by = e.Key is VirtualKey.Up or VirtualKey.Left ? -1 : e.Key is VirtualKey.Down or VirtualKey.Right ? 1 : 0; if (by == 0) return; e.Handled = true; nudge(by); }; return h;
    }
    static void DropOn(Grid el, string kind, Action<string> got)
    {
        el.AllowDrop = true; el.DragOver += (_, e) => { if (!e.DataView.Contains(kind)) return; e.AcceptedOperation = DataPackageOperation.Move; e.DragUIOverride.Caption = "put it here"; e.DragUIOverride.IsGlyphVisible = false; el.Opacity = 0.7; e.Handled = true; }; el.DragLeave += (_, _) => el.Opacity = 1;
        el.Drop += async (_, e) => { el.Opacity = 1; if (!e.DataView.Contains(kind)) return; e.Handled = true; var wait = e.GetDeferral(); try { if (await e.DataView.GetDataAsync(kind) is string s) got(s); } catch (Exception x) { App.Log(x.Message); } finally { wait.Complete(); } };
    }
    FrameworkElement Ticks(Note n)
    {
        var lines = Lines.Of(n.Text, n.Checked); var items = lines.Where(l => l.Item).ToList(); var kind = "appledhd/line-" + n.Id; var done = items.Count(l => l.Checked); void Flip(Line l) => Store.Do(d => d.SetListContent(n.Id, n.Text, Lines.Toggle(n.Checked, l.Index)));
        UIElement? One(Line l)
        {
            if (!l.Item) return l.Raw.Trim() == "" ? null : T(l.Raw, F.Hand, 17.5, Faint, true, tall: 1.35).At(4, 2, 4, 2); var name = l.Label == "" ? "item" : l.Label;
            void Nudge(int by) { var at = items.FindIndex(x => x.Index == l.Index) + by; if (at < 0 || at >= items.Count) return; Order(n, l.Index, items[at].Index); Find(frame, $"move {items[at].Index}")?.Focus(FocusState.Keyboard); }
            var row = Box(Row(10, Tick(l.Checked, $"{name}, {(l.Checked ? "ticked" : "not ticked")}", $"line {l.Index}", () => Flip(l), "#7fa062", 28, 9), Fill(new Tap(T(l.Label == "" ? "—" : l.Label, F.Bold, 15.5, l.Checked ? DoneInk : "#4a3a26", true, tall: 1.35).Struck(l.Checked), name, () => Flip(l), stop: false)), Handle(name, $"move {l.Index}", kind, $"{l.Index}", Said, Nudge)), l.Checked ? "#f4ece4" : Paper, 18, new(12, 5, 8, 6), 3, ByPanel); row.MinHeight = 52;
            DropOn(row, kind, s => { if (int.TryParse(s, out var from)) Order(n, from, l.Index); }); return row;
        }
        var add = Kept("item " + n.Id, () => { TextBox box = null!; void Add() { if (box.Text.Trim() == "" || Now2(n.Id) is not { } x) return; var t = box.Text; box.Text = ""; Store.Do(d => d.SetListContent(n.Id, Lines.Append(x.Text, t), x.Checked)); } box = Field("", "add an item", "add a checklist item", null, 50, Add, F.Bold, 15); return Row(8, Fill(box), IconBtn("plus", "add item", Add, 50, 20, "#e8b13a", Title_, 18)); });
        return Stack(9, [items.Count == 0 ? T("nothing to tick yet. add one below, or start a line with a dash in write mode.", F.Hand, 16.5, Said, true, tall: 1.4) : null, .. lines.Select(One), Seat(add).At(0, 6), done == 0 ? null : ChipBtn(done == 1 ? "clear the ticked one" : $"clear the {done} ticked", "#f1e2d8", "#7d4d41", () => { var left = Lines.WithoutTicked(n.Text, n.Checked); Store.Do(d => d.SetListContent(n.Id, left, []), "ticked items cleared"); }, icon: "trash", key: "clear ticked")]);
    }

    // ------------------------------------------------------------ a board
    void Stick(Note n) { var id = Saved.NewId(); writing = id; Store.Do(d => d.AddSticky(n.Id, id, "", n.Stickies.Count % 6)); (kept.GetValueOrDefault("sticky " + id) as TextBox)?.Focus(FocusState.Programmatic); }
    UIElement Stickies(Note n)
    {
        var l = n.Stickies.OrderBy(s => s.Order).ToList(); if (l.Count == 0) return Empty("an empty board", "stick anything here: ideas, reminders, things to look up.", Icon("board", 42, "#a37b67", 2.2), ChipBtn("add a sticky", "#e8b13a", Title_, () => Stick(n), 44, 15, "plus"));
        var tiles = new Tiles { Least = Side ? 190 : 150, Gap = 11 }; var kind = "appledhd/sticky-" + n.Id;
        for (var i = 0; i < l.Count; i++)
        {
            var (s, at) = (l[i], i); var ink = TintInk[s.Color % 6]; var name = s.Text.Trim() is { Length: > 0 } t ? t.Split('\n')[0] : "this sticky"; var open = writing == s.Id;
            void Nudge(int by) { var to = at + by; if (to < 0 || to >= l.Count) return; Store.Do(d => d.MoveSticky(n.Id, s.Id, to)); Find(frame, "move " + s.Id)?.Focus(FocusState.Keyboard); }
            var bin = Btn(Icon("trash", 17, ink), $"delete {name}", () => { if (writing == s.Id) writing = null; Store.Do(d => d.DeleteSticky(n.Id, s.Id), "sticky deleted"); }, "Quiet", tip: "delete", radius: 12).Sized(40, 40);
            FrameworkElement words = open ? Seat(Kept("sticky " + s.Id, () => StickyBox(n, s, ink))) : new Tap(T(s.Text == "" ? "write something…" : s.Text, F.Bold, 14.5, ink, true, tall: 1.35).Highest(), $"write on {name}", () => { writing = s.Id; Draw(); (kept.GetValueOrDefault("sticky " + s.Id) as TextBox)?.Focus(FocusState.Programmatic); }, "write " + s.Id) { MinHeight = 62 };
            var dots = !open ? null : Cols(0, [.. Tint.Select((c, k) => { var b = Btn(new Border { Width = 22, Height = 22, CornerRadius = new(11), Background = B(c), BorderBrush = k == s.Color % 6 ? B(Ink) : B(Ink, 0.35), BorderThickness = new(2.5) }, $"colour {k + 1}", () => Store.Do(d => d.UpdateSticky(n.Id, s.Id, null, k)), "Quiet", radius: 13); b.Height = 32; b.AllowFocusOnInteraction = false; return (1.0, (UIElement?)b); })]);
            var card = Box(Stack(5, Row(0, Handle(name, "move " + s.Id, kind, s.Id, ink, Nudge), Fill(new Grid()), bin).At(-5, 0, -4, 0), words, dots), Tint[s.Color % 6], 16, new(11, 5, 11, 12), 3, new(3, 4, 0.3)); DropOn(card, kind, id => { if (id != s.Id) Store.Do(d => d.MoveSticky(n.Id, id, at)); }); tiles.Children.Add(card);
        }
        return Stack(13, T("press a sticky to write on it · drag the dots to move it", F.Hand, 15.5, Said, true), tiles, Footer("add a sticky", "plus", "#7a5312", () => Stick(n)));
    }
    TextBox StickyBox(Note n, Sticky s, string ink)
    {
        var t = Field(s.Text, "write something…", "sticky text", x => { if (Now2(n.Id)?.Stickies.FirstOrDefault(y => y.Id == s.Id) is { } was && was.Text != Lf(x)) Store.Do(d => d.UpdateSticky(n.Id, s.Id, Lf(x), null), draw: false); }, face: F.Bold, size: 14.5); t.AcceptsReturn = true; t.TextWrapping = TextWrapping.Wrap; t.Height = double.NaN; t.MinHeight = 84; t.VerticalContentAlignment = VerticalAlignment.Top; t.Background = B("#ffffff", 0.45); t.BorderThickness = new(0); t.Foreground = B(ink); t.Padding = new(7, 5, 7, 7); t.CornerRadius = new(10);
        // One left blank was never really made; it goes off the board without a word.
        t.LostFocus += (_, _) => { if (ReferenceEquals(FocusManager.GetFocusedElement(root.XamlRoot), t)) return; if (writing == s.Id) writing = null; if (Now2(n.Id)?.Stickies.FirstOrDefault(y => y.Id == s.Id) is { } x && x.Text.Trim() == "") Store.Quiet(d => d.DeleteSticky(n.Id, s.Id)); else Draw(); }; return t;
    }
}
