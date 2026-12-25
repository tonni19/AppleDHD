using System.Diagnostics.CodeAnalysis;
using System.Globalization;
using Microsoft.UI;
using Microsoft.UI.Xaml;
using Microsoft.UI.Xaml.Automation;
using Microsoft.UI.Xaml.Controls;
using Microsoft.UI.Xaml.Markup;
using Microsoft.UI.Xaml.Media;
using Microsoft.UI.Xaml.Media.Imaging;
using Microsoft.UI.Xaml.Shapes;
using Windows.Foundation;
using Windows.UI;
using Path = Microsoft.UI.Xaml.Shapes.Path;

namespace AppleDHD;

/// The faces: Fredoka to show, in two weights; Patrick Hand for what is said in passing; Nunito for what is read.
public enum F { Show, Soft, Hand, Bold, Heavy }

/// One place in a row. Star takes the room that is left.
public readonly record struct Spot(UIElement? El, bool Star) { public static implicit operator Spot(UIElement? el) => new(el, false); }

public sealed record Cat(string Color, string Soft, string Ink, string Solid, string OnSolid, string Name);
public sealed record Tone(string Bg, string Ink);
/// The colours of one look. A screen says what a colour is for, never what it is, so the look can change without touching a screen.
public sealed record Look(string Name, string Wall, string Room, string Ground, string Card, string Paper, string Sunk, string Pale, string Hair, string Edge, string Ink, string Word, string Title, string Said, string Faint, string Veil, double Veiled, string Red, string OnRed, string RedSoft, string RedInk, string Lit, string Glow)
{
    public static readonly Look[] All =
    [
        new("peach", "#fae5d8", "#f7c9b0", "#dfa287", "#fffaf6", "#ffffff", "#f8ece3", "#fdeadd", "#f0dccf", "#dcbcab", "#5b3227", "#40241d", "#4e2b22", "#7a5549", "#cfac9b", "#4a261c", 0.26, "#c8432f", "#fffaf6", "#fcdfd6", "#99301f", "#ffefcf", "#ffd978"),
        new("matcha", "#e6ecd9", "#cddab6", "#a9b989", "#fcfdf6", "#ffffff", "#eff3e4", "#eaf1dc", "#dee5cc", "#b9c4a0", "#3e4830", "#2d3323", "#353d29", "#5c6549", "#a9b48f", "#2a3220", 0.28, "#4b7a42", "#fbfff6", "#d9ebcd", "#33582c", "#fff3cf", "#ffdf85"),
        new("blueberry", "#e1e6f4", "#c5cfec", "#9ba8d3", "#fafbff", "#ffffff", "#edf0fa", "#e6eaf9", "#d9dff0", "#b1bbdc", "#3a3f63", "#282b45", "#31355a", "#575d80", "#a3acd0", "#242844", 0.3, "#5360ad", "#fafbff", "#dde2f8", "#3c478d", "#fff1d2", "#ffdc85"),
    ];
    public static Look Of(string name) => All.FirstOrDefault(l => l.Name == name) ?? All[0];
}

/// Paper, ink and stickers: the pieces every screen is put together from.
public static class Kit
{
    // ------------------------------------------------------------ the colours of the look that is on
    public static Look On { get; set; } = Look.All[0];
    /// The drawn outline. Only for what stands on the wall by itself: cards, pages, the main button.
    public static string Ink => On.Ink;
    /// The quieter outline, for everything inside a card. If all of it is outlined in ink, none of it stands out.
    public static string Edge => On.Edge;
    /// The one strong colour. It marks the thing to do next, so a screen has one of it, or two.
    public static string Red => On.Red;
    public static string OnRed => On.OnRed; public static string RedSoft => On.RedSoft; public static string RedInk => On.RedInk;
    /// A day of the calendar, in the colour of the wall behind it, and one with a period on it.
    public static string Slip => Mix(On.Room, 0.3, On.Card); public static string RoseSlip => Mix(Rose.Color, 0.2, On.Card);
    public static string Wall => On.Wall; public static string Card => On.Card; public static string Paper => On.Paper; public static string Sunk => On.Sunk; public static string Pale => On.Pale; public static string Hair => On.Hair;
    public static string Word => On.Word; public static string Title => On.Title; public static string Said => On.Said; public static string Faint => On.Faint; public static string Lit => On.Lit; public static string Glow => On.Glow;
    /// Tonni's line in the café, so the floor is drawn with the same ink.
    public const string Line = "#2b1b16";

    static readonly Cat mild = new("#7fae6b", "#e7f1dc", "#3c5c2c", "#b3d3a2", "#1f3514", "mild"), important = new("#e6ab38", "#fdefd0", "#73500f", "#f5cd78", "#432c05", "important"), very = new("#dc5f48", "#fce2db", "#93301f", "#f0a493", "#4c130a", "very important");
    public static readonly string[] Cats = ["mild", "important", "vimp"];
    /// The names older versions used are still read.
    public static Cat Of(string cat) => cat switch { "important" or "presentation" => important, "vimp" or "exam" or "deadline" => very, _ => mild };
    /// Deleting, a deadline close by and a budget gone over stay red in every look; the accent does not, since it can be green or blue.
    public static readonly Cat Danger = very;
    public static readonly Cat Green = mild, Gold = important, Rose = new("#ec86a5", "#fde7ee", "#93315a", "#ec86a5", "#4d112c", "cycle"), Plum = new("#a99ade", "#ece8f8", "#4b3b73", "#a99ade", "#2a1f4a", "budget");
    public static readonly Tone Goals = new(mild.Soft, mild.Ink), Cycle = new(Rose.Soft, Rose.Ink), Budget = new(Plum.Soft, Plum.Ink), Notes = new(important.Soft, important.Ink);
    public static Tone Brand => new(Card, Said); public static Tone Plain => new(Sunk, Said);
    public static readonly string[] Pins = [important.Color, Rose.Color, mild.Color, Plum.Color];
    public static readonly string[] Tint = ["#ffe9a8", "#ffc9d6", "#d3e9be", "#dcd4f2", "#ffd9bd", "#c9e6ea"], TintInk = ["#7a5312", "#98305a", "#3a5a29", "#463668", "#8a4032", "#245e66"];

    // ------------------------------------------------------------ colour and letters
    static readonly Dictionary<string, SolidColorBrush> brushes = [];
    public static Color C(string hex, double alpha = 1) { var n = uint.Parse(hex.AsSpan(1), NumberStyles.HexNumber); return Color.FromArgb((byte)Math.Round(alpha * 255), (byte)(n >> 16), (byte)(n >> 8), (byte)n); }
    public static SolidColorBrush B(string hex, double alpha = 1) { var k = alpha == 1 ? hex : $"{hex}/{alpha}"; return brushes.TryGetValue(k, out var b) ? b : brushes[k] = new(C(hex, alpha)); }
    public static readonly SolidColorBrush None = new(Colors.Transparent);
    public static SolidColorBrush Shade => B(On.Ink, 0.16);
    /// A little of one colour in another.
    public static string Mix(string a, double part, string b) { Color x = C(a), y = C(b); byte M(byte p, byte q) => (byte)Math.Round(p * part + q * (1 - part)); return $"#{M(x.R, y.R):x2}{M(x.G, y.G):x2}{M(x.B, y.B):x2}"; }
    static readonly string[] full = [mild.Color, important.Color, Rose.Color, Plum.Color];
    /// The line round something that can be pressed: in ink when it is the strong colour, quiet otherwise.
    public static (double Line, string Ink) Pressed(string bg) => bg == Red ? (2.5, Ink) : (2, full.Contains(bg) ? Mix(bg, 0.72, Ink) : Edge);

    static readonly Dictionary<F, FontFamily> faces = [];
    public static FontFamily Face(F f) => faces.TryGetValue(f, out var v) ? v : faces[f] = (FontFamily)Application.Current.Resources[f.ToString()];
    /// What the app only ever gets from XAML, never makes itself: the compiler would leave these out and the first lookup would fail.
    const DynamicallyAccessedMemberTypes All = DynamicallyAccessedMemberTypes.All;
    [DynamicDependency(All, typeof(Style)), DynamicDependency(All, typeof(FontFamily)), DynamicDependency(All, typeof(Geometry)), DynamicDependency(All, typeof(PathGeometry))]
    [DynamicDependency(All, typeof(Microsoft.UI.Windowing.OverlappedPresenter)), DynamicDependency(All, typeof(TextBox)), DynamicDependency(All, typeof(Button)), DynamicDependency(All, typeof(ScrollViewer)), DynamicDependency(All, typeof(ContentControl)), DynamicDependency(All, typeof(Border)), DynamicDependency(All, typeof(Grid)), DynamicDependency(All, typeof(StackPanel))]
    public static Style Style(string name) => (Style)Application.Current.Resources[name];
    public static TextBlock T(string text, F f, double size, string? color = null, bool wrap = false, int lines = 0, double tall = 1.25) => new()
    {
        Text = text, FontFamily = Face(f), FontSize = size, Foreground = B(color ?? Title), LineHeight = Math.Round(size * tall), LineStackingStrategy = LineStackingStrategy.BlockLineHeight, VerticalAlignment = VerticalAlignment.Center,
        TextWrapping = wrap || lines > 1 ? TextWrapping.Wrap : TextWrapping.NoWrap, TextTrimming = wrap ? TextTrimming.None : TextTrimming.CharacterEllipsis, MaxLines = lines,
    };
    /// What is said in passing, in the handwriting.
    public static TextBlock Aside(string text, double size = 15.5, string? color = null, bool wrap = false) => T(text, F.Hand, size, color ?? Said, wrap);
    public static TextBlock Mid(this TextBlock t) { t.HorizontalAlignment = HorizontalAlignment.Center; t.TextAlignment = TextAlignment.Center; return t; }
    public static TextBlock Struck(this TextBlock t, bool on = true) { if (on) t.TextDecorations = Windows.UI.Text.TextDecorations.Strikethrough; return t; }
    public static TextBlock Head(this TextBlock t, int level) { AutomationProperties.SetHeadingLevel(t, (Microsoft.UI.Xaml.Automation.Peers.AutomationHeadingLevel)level); return t; }

    // ------------------------------------------------------------ drawings
    static readonly Dictionary<(string, int), BitmapImage> pictures = [];
    /// Read at the size it is shown at: shrinking the full picture while drawing leaves the line jagged.
    public static BitmapImage Picture(string name, double size)
    {
        var k = (name, (int)Math.Ceiling(size)); if (pictures.TryGetValue(k, out var b)) return b;
        b = new() { DecodePixelType = DecodePixelType.Logical, DecodePixelHeight = k.Item2 }; b.UriSource = new($"ms-appx:///Assets/{name}.png"); return pictures[k] = b;
    }
    static readonly string[] drawn = ["logo", "calendar", "today", "upcoming", "goals", "cycle", "budget", "notes", "settings", "search"];
    /// One of the drawings, with the hard shadow of its own outline.
    public static Grid Art(string slot, double size, double dx = 1, double dy = 2, double deep = 0.16)
    {
        var g = new Grid { Width = size, Height = size, IsHitTestVisible = false, VerticalAlignment = VerticalAlignment.Center };
        if (deep > 0 && drawn.Contains(slot)) g.Children.Add(new Image { Source = Picture(slot + "-shadow", size), Opacity = deep, Margin = new(dx, dy, -dx, -dy) }); g.Children.Add(new Image { Source = Picture(slot, size) }); return g;
    }
    /// A sign in one colour: the brush line, and a wash of the same colour inside the ones that have an inside. Weight is on a 24 grid, and the brush itself is 2.5.
    public static Grid Icon(string name, double size, string? color = null, double weight = 2.5)
    {
        var ink = B(color ?? Ink); var sheet = new Canvas { Width = 240, Height = 240, RenderTransform = new ScaleTransform { ScaleX = size / 240, ScaleY = size / 240 } }; var all = Icons.Paths[name]; static Geometry G(string d) => (Geometry)XamlBindingHelper.ConvertValue(typeof(Geometry), d);
        if (all.Length > 1) sheet.Children.Add(new Path { Data = G(all[1]), Fill = ink, Opacity = 0.16 });
        var line = new Path { Data = G(all[0]), Fill = ink }; if (weight > 2.5) { line.Stroke = ink; line.StrokeThickness = (weight - 2.5) * 10; line.StrokeLineJoin = PenLineJoin.Round; } sheet.Children.Add(line);
        return new Grid { Width = size, Height = size, IsHitTestVisible = false, VerticalAlignment = VerticalAlignment.Center, HorizontalAlignment = HorizontalAlignment.Center, Children = { new Canvas { Width = 0, Height = 0, HorizontalAlignment = HorizontalAlignment.Left, VerticalAlignment = VerticalAlignment.Top, Children = { sheet } } } };
    }
    public static Ellipse Dot(double size, string color, double line = 0, string? ink = null) => new() { Width = size, Height = size, Fill = color == "" ? None : B(color), Stroke = line > 0 ? B(ink ?? Ink) : null, StrokeThickness = line, VerticalAlignment = VerticalAlignment.Center };

    // ------------------------------------------------------------ arranging
    public static Spot Fill(UIElement? el) => new(el, true);
    public static Grid Row(double gap, params Spot[] all)
    {
        var g = new Grid { ColumnSpacing = gap }; var n = 0;
        foreach (var s in all) { if (s.El is null) continue; g.ColumnDefinitions.Add(new() { Width = s.Star ? new(1, GridUnitType.Star) : GridLength.Auto }); Grid.SetColumn((FrameworkElement)s.El, n++); g.Children.Add(s.El); }
        return g;
    }
    public static StackPanel Stack(double gap, params UIElement?[] all) { var p = new StackPanel { Spacing = gap }; foreach (var e in all) if (e is not null) p.Children.Add(e); return p; }
    /// Columns that share the width: Cols(16, (1, left), (1.2, right)).
    public static Grid Cols(double gap, params (double Part, UIElement? El)[] all)
    {
        var g = new Grid { ColumnSpacing = gap }; var n = 0;
        foreach (var (part, el) in all) { g.ColumnDefinitions.Add(new() { Width = new(part, GridUnitType.Star) }); if (el is not null) { Grid.SetColumn((FrameworkElement)el, n); g.Children.Add(el); } n++; }
        return g;
    }
    public static Wrap Flow(double gap, params UIElement?[] all) { var p = new Wrap { Gap = gap }; foreach (var e in all) if (e is not null) p.Children.Add(e); return p; }
    public static T At<T>(this T el, double left = 0, double top = 0, double right = 0, double bottom = 0) where T : FrameworkElement { el.Margin = new(left, top, right, bottom); return el; }
    public static T Keyed<T>(this T el, string key) where T : FrameworkElement { el.Tag = key; return el; }
    /// Takes something that is still in the old page out of it, so it can stand in the new one.
    public static T Loose<T>(T el) where T : FrameworkElement
    {
        switch (el.Parent) { case Panel p: p.Children.Remove(el); break; case Border b: b.Child = null; break; case ContentControl c: c.Content = null; break; }
        return el;
    }

    /// A holder for something that outlives the page around it. Windows does not know the parent of what was never shown, so the last holder is remembered here.
    static readonly System.Runtime.CompilerServices.ConditionalWeakTable<FrameworkElement, Border> seats = [];
    public static Border Seat(FrameworkElement el) { if (seats.TryGetValue(el, out var old)) old.Child = null; var b = new Border { Child = el }; seats.AddOrUpdate(el, b); return b; }

    // ------------------------------------------------------------ stickers
    /// How far a hard shadow falls. Only the part that shows is drawn, so a see-through card has none of it behind it.
    public readonly record struct Hard(double X, double Y);
    public static readonly Hard ByCard = new(3, 4), Lift = new(0, 2);
    static Border Shadow(double radius, Hard h) => new() { BorderBrush = Shade, BorderThickness = new(0, 0, h.X, h.Y), CornerRadius = new(radius), Margin = new(h.X, h.Y, -h.X, -h.Y) };
    public static Grid Box(UIElement? child, string bg, double radius, Thickness pad, double line = 2, Hard? hard = null, string? ink = null, double see = 1)
    {
        var g = new Grid(); if (hard is { } h) g.Children.Add(Shadow(radius, h));
        g.Children.Add(new Border { Background = bg == "" ? None : B(bg, see), BorderBrush = line > 0 ? B(ink ?? Edge) : null, BorderThickness = new(line), CornerRadius = new(radius), Padding = pad, Child = child }); return g;
    }
    /// Something to press, with the line that belongs to its colour and a little lift.
    static Grid Pad(UIElement? child, string bg, double radius, Thickness pad = default, bool lift = true) { var (w, ink) = Pressed(bg); return Box(child, bg, radius, pad, w, lift ? Lift : null, ink); }
    public static Grid Dashed(UIElement? child, double radius, Thickness pad, string? color = null, double deep = 0.5, double line = 3, string bg = "")
    {
        if (child is FrameworkElement c) c.Margin = pad;
        return new Grid { Background = bg == "" ? None : B(bg), CornerRadius = new(radius), Children = { new Rectangle { RadiusX = radius - line / 2, RadiusY = radius - line / 2, Stroke = B(color ?? Ink, deep), StrokeThickness = line, StrokeDashArray = [2.4, 1.8] }, child! } };
    }
    /// A dashed rule across whatever holds it.
    public static Microsoft.UI.Xaml.Shapes.Line Dotted(double deep = 0.5, double line = 2) => new() { X2 = 1, Stretch = Stretch.Fill, Stroke = B(Ink, deep), StrokeThickness = line, StrokeDashArray = [2, 1.6], VerticalAlignment = VerticalAlignment.Center, IsHitTestVisible = false };
    /// A plain panel inside a card.
    public static Grid Panel(UIElement? child, string? bg = null, double radius = 22, double pad = 14) => Box(child, bg ?? Paper, radius, new(pad));

    // ------------------------------------------------------------ buttons
    /// Every button carries a name for those who cannot see it, and a key, so the keyboard stays where it was when the page is drawn again.
    public static Button Btn(UIElement content, string name, Action act, string style = "Press", string? key = null, string? tip = null, double radius = 16)
    {
        var b = new Button { Style = Style(style), Content = content, Tag = key ?? name, CornerRadius = new(radius), HorizontalAlignment = HorizontalAlignment.Stretch, Foreground = B(Ink), FocusVisualPrimaryBrush = B(Red) };
        AutomationProperties.SetName(b, name); if (tip is not null) ToolTipService.SetToolTip(b, tip); b.Click += (_, _) => act(); return b;
    }
    public static Button Chosen(this Button b, bool on) { AutomationProperties.SetItemStatus(b, on ? "selected" : ""); return b; }
    public static Button Off(this Button b, bool off) { b.IsEnabled = !off; return b; }
    public static Button Sized(this Button b, double w, double h) { b.Width = w; b.Height = h; b.HorizontalAlignment = HorizontalAlignment.Center; b.VerticalAlignment = VerticalAlignment.Center; return b; }
    public static Button IconBtn(string icon, string name, Action act, double size = 42, double drawn = 17, string? bg = null, string? ink = null, double radius = 0, string? key = null)
    {
        radius = radius == 0 ? size / 2.6 : radius; return Btn(Pad(Icon(icon, drawn, ink ?? Said, 2.6), bg ?? Paper, radius), name, act, key: key, tip: name, radius: radius).Sized(size, size);
    }
    /// A button that is just a drawing, with no box behind it.
    public static Button ArtBtn(string slot, string name, Action act, double size = 42, string? key = null) => Btn(Art(slot, size, 0, 2), name, act, key: key, tip: name, radius: 14).Sized(size + 6, size + 6);
    /// Only the drawing, no box: as a red button on every row it would be the loudest thing on the page.
    public static Button Bin(string name, Action act) => Quiet("trash", name, act).At(0, 0, -6);
    public static Button Quiet(string icon, string name, Action act, double drawn = 18, string? key = null, double size = 42) => Btn(Icon(icon, drawn, Said), name, act, "Quiet", key, name, 14).Sized(size, size);
    public static Button Link(string text, string? icon, Action act, string? ink = null, string bg = "", string? key = null, bool after = false)
    {
        var sign = icon is null ? null : Icon(icon, 15, ink ?? Said, 2.8); var words = T(text, F.Soft, 14.5, ink ?? Said);
        var b = Btn(after ? Row(7, words, sign) : Row(7, sign, words), text, act, "Quiet", key); b.Height = 42; b.Padding = new(10, 0, 10, 0); b.HorizontalAlignment = HorizontalAlignment.Left; if (bg != "") b.Background = B(bg); return b;
    }
    public static Border Chip(string text, string bg, string ink, double size = 11.5, string? icon = null) => new() { Background = B(bg), BorderBrush = B(Edge), BorderThickness = new(2), CornerRadius = new(14), Padding = new(9, 3, 9, 3.5), VerticalAlignment = VerticalAlignment.Center, HorizontalAlignment = HorizontalAlignment.Left, Child = Row(5, icon is null ? null : Icon(icon, 12, ink, 3), Whole(T(text, F.Heavy, size, ink))) };
    /// A label that is as wide as its words. A hair of rounding must not turn "1 jan" into "1 j…".
    static TextBlock Whole(TextBlock t) { t.TextTrimming = TextTrimming.None; return t; }
    public static Button ChipBtn(string text, string bg, string ink, Action act, double tall = 42, double size = 13.5, string? icon = null, string? key = null, string? name = null, F face = F.Heavy, bool lift = false, bool wide = false)
    {
        var b = Btn(Pad(Mid(Row(6, icon is null ? null : Icon(icon, size, ink, 2.8), wide ? T(text, face, size, ink) : Whole(T(text, face, size, ink)))), bg, 15, new(wide ? 6 : 13, 0, wide ? 6 : 13, 0), lift), name ?? text, act, key: key, radius: 15); b.Height = tall; b.HorizontalAlignment = wide ? HorizontalAlignment.Stretch : HorizontalAlignment.Left; b.VerticalAlignment = VerticalAlignment.Center; return b;
    }
    /// One of a few to choose from: in the strong colour's own tint when it is the one.
    public static Button Pill(string text, bool on, Action act, double tall = 42, double size = 13.5, string? name = null, string? key = null, bool wide = false, string? bg = null, string? ink = null) => ChipBtn(text, on ? bg ?? RedSoft : Paper, on ? ink ?? RedInk : Said, act, tall, size, key: key, name: name, wide: wide).Chosen(on);
    public static Grid Mid(Grid g) { g.HorizontalAlignment = HorizontalAlignment.Center; g.VerticalAlignment = VerticalAlignment.Center; return g; }
    /// The large ones at the foot of a form, and any other button with words on it. In the strong colour it is the thing to do next, and only then has the drawn outline.
    public static Button Big(string text, string bg, string ink, Action act, double tall = 56, double size = 17, string? icon = null, double radius = 18, string? key = null, string? name = null)
    {
        var b = Btn(Pad(Mid(Row(8, icon is null ? null : Icon(icon, size, ink, 2.8), T(text, F.Show, size, ink))), bg, radius), name ?? text, act, key: key, radius: radius); b.Height = tall; return b;
    }
    public static Button First(string text, Action act, double tall = 56, double size = 17, string? icon = null, string? key = null) => Big(text, Red, OnRed, act, tall, size, icon, key: key);
    public static Button Cancel(string text, Action act, double wide = 112) => Big(text, Sunk, Said, act, 56, 16).Wide(wide);
    public static Button Footer(string text, string icon, string? ink, Action act, double top = 0) { var b = Btn(Dashed(Mid(Row(8, Icon(icon, 17, ink ?? Said, 3), T(text, F.Show, 15, ink ?? Said))), 18, new(0)), text, act, radius: 18); b.Height = 52; return b.At(0, top); }
    /// A ring in the colour of what it ticks off, filled with it when that is done.
    public static Button Tick(bool on, string name, string key, Action act, Cat c, double size = 34, double radius = 0, double line = 3)
    {
        radius = radius == 0 ? size / 2 : radius; var b = Btn(new Border { Width = size, Height = size, CornerRadius = new(radius), BorderBrush = B(c.Color), BorderThickness = new(line), Background = B(on ? c.Color : c.Soft), Child = on ? Icon("check", size * 0.45, c.OnSolid, 3.4) : null }, name, act, key: key, radius: radius + 4);
        b.Padding = new(4); b.Margin = new(-4); b.HorizontalAlignment = HorizontalAlignment.Center; b.VerticalAlignment = VerticalAlignment.Center; return b;
    }
    public static Button Switch(bool on, string name, Action<bool> to)
    {
        var knob = new Border { Width = 24, Height = 24, CornerRadius = new(12), Background = B(Paper), BorderBrush = B(Edge), BorderThickness = new(2), Margin = new(2), HorizontalAlignment = on ? HorizontalAlignment.Right : HorizontalAlignment.Left, VerticalAlignment = VerticalAlignment.Center, Child = on ? Icon("check", 12, Green.Ink, 3.4) : null };
        var b = Btn(Box(knob, on ? Green.Color : Sunk, 17, new(0), 2, Lift), name, () => to(!on), radius: 17).Sized(58, 34); AutomationProperties.SetItemStatus(b, on ? "on" : "off"); return b;
    }
    /// Two or three ways to look at the same thing.
    public static Border Segments<K>(K value, (K Key, string Word, string Name)[] all, Action<K> to) where K : notnull
    {
        var row = Row(0, [.. all.Select(o =>
        {
            var on = o.Key.Equals(value); var b = Btn(new Border { Background = on ? B(RedSoft) : None, Padding = new(13, 0, 13, 0), Child = T(o.Word, F.Soft, 14, on ? RedInk : Said) }, o.Name, () => to(o.Key), "Still").Chosen(on); b.Height = 42; return new Spot(b, false);
        })]);
        return new Border { CornerRadius = new(15), BorderBrush = B(Edge), BorderThickness = new(2), Background = B(Paper), VerticalAlignment = VerticalAlignment.Center, HorizontalAlignment = HorizontalAlignment.Left, Child = row };
    }
    /// A day's number, the same in every calendar: the chosen day is filled, today is ringed, and today when it is the chosen one is filled with the strong colour.
    public static Border DayMark(int day, bool chosen, bool isToday, double size = 28, double letters = 14.5, F face = F.Heavy, string? ink = null) => new()
    {
        MinWidth = size, Height = size, CornerRadius = new(size / 2), Background = chosen ? B(isToday ? Red : Ink) : None, BorderBrush = isToday && !chosen ? B(Red) : None, BorderThickness = new(2.5), HorizontalAlignment = HorizontalAlignment.Center, VerticalAlignment = VerticalAlignment.Center,
        Child = T($"{day}", face, letters, chosen ? OnRed : isToday ? RedInk : ink ?? Title, tall: 1.15).Mid(),
    };

    // ------------------------------------------------------------ writing
    public static TextBox Field(string text, string hint, string name, Action<string>? typed = null, double tall = 54, Action? enter = null, F face = F.Heavy, double size = 16, double radius = 18)
    {
        var t = new TextBox { Style = Style("Field"), Text = text, PlaceholderText = hint, Height = tall, FontFamily = Face(face), FontSize = size, CornerRadius = new(radius), Tag = name, Background = B(Paper), BorderBrush = B(Edge), Foreground = B(Word), PlaceholderForeground = B(Said), FocusVisualPrimaryBrush = B(Red, 0.45), SelectionHighlightColor = B(Red) }; AutomationProperties.SetName(t, name);
        if (typed is not null) t.TextChanged += (_, _) => typed(t.Text);
        if (enter is not null) t.KeyDown += (_, e) => { if (e.Key == Windows.System.VirtualKey.Enter) { e.Handled = true; enter(); } };
        return t;
    }
    public static TextBlock Label(string text) => T(text, F.Hand, 18, Said).At(0, 0, 0, 5);
    public static TextBlock Section(string text, string? color = null, int level = 2) => T(text, F.Show, 17, color ?? Title).Head(level).At(0, 2, 0, 9);
    public static Grid Empty(string title, string? hint = null, UIElement? art = null, UIElement? act = null)
    {
        var p = Stack(6, art, T(title, F.Hand, 22, Said, true, tall: 1.15).Mid(), hint is null ? null : T(hint, F.Hand, 16, Said, true).Mid(), act); foreach (var e in p.Children) if (e is FrameworkElement f) f.HorizontalAlignment = HorizontalAlignment.Center; if (hint is not null) ((TextBlock)p.Children[art is null ? 1 : 2]).MaxWidth = 270; if (act is FrameworkElement a) a.Margin = new(0, 6, 0, 0);
        return Dashed(p, 22, new(16, 22, 16, 22), deep: 0.4);
    }
    /// A bar that fills up.
    public static Grid Bar(int pct, string color, double tall, string? bg = null)
    {
        var fill = new Grid(); fill.ColumnDefinitions.Add(new() { Width = new(pct, GridUnitType.Star) }); fill.ColumnDefinitions.Add(new() { Width = new(100 - pct, GridUnitType.Star) }); fill.Children.Add(new Border { Background = B(color), CornerRadius = new(tall / 2) });
        var g = new Grid { Height = tall, CornerRadius = new(tall / 2), Background = B(bg ?? Sunk), Children = { fill, new Border { BorderBrush = B(Edge), BorderThickness = new(2), CornerRadius = new(tall / 2) } } }; AutomationProperties.SetName(g, $"{pct} percent"); return g;
    }
    public static string Many(int n, string one, string? more = null) => $"{n} {(n == 1 ? one : more ?? one + "s")}";
}

/// Words and chips after each other, on to the next line when there is no more room.
public sealed partial class Wrap : Panel
{
    public double Gap { get; set; } public bool Centred { get; set; }
    /// Whole points, and one to spare: a hair less than the words need and they end in dots.
    static Size Need(UIElement c) => new(Math.Ceiling(c.DesiredSize.Width) + 1, c.DesiredSize.Height);
    List<(List<UIElement> All, double W, double H)> Lines(double room)
    {
        var l = new List<(List<UIElement>, double, double)>(); var row = new List<UIElement>(); double w = 0, h = 0;
        foreach (var c in Children) { var s = Need(c); if (row.Count > 0 && w + Gap + s.Width > room + 0.5) { l.Add((row, w, h)); row = []; w = h = 0; } w += (row.Count > 0 ? Gap : 0) + s.Width; h = Math.Max(h, s.Height); row.Add(c); }
        if (row.Count > 0) l.Add((row, w, h)); return l;
    }
    protected override Size MeasureOverride(Size room) { foreach (var c in Children) c.Measure(new(room.Width, double.PositiveInfinity)); var l = Lines(room.Width); return new(l.Count == 0 ? 0 : l.Max(x => x.W), l.Sum(x => x.H) + Gap * Math.Max(0, l.Count - 1)); }
    protected override Size ArrangeOverride(Size size)
    {
        double y = 0; foreach (var (row, w, h) in Lines(size.Width)) { var x = Centred ? Math.Max(0, (size.Width - w) / 2) : 0; foreach (var c in row) { c.Arrange(new(x, y + (h - c.DesiredSize.Height) / 2, Math.Min(Need(c).Width, size.Width), c.DesiredSize.Height)); x += Need(c).Width + Gap; } y += h + Gap; }
        return size;
    }
}

/// Cards of one width in as many columns as fit. Each keeps its own height.
public sealed partial class Tiles : Panel
{
    public double Least { get; set; } = 300; public double Gap { get; set; } = 14;
    int Count(double w) => Math.Max(1, (int)((w + Gap) / (Least + Gap)));
    IEnumerable<UIElement[]> Rows(double w) => Children.Chunk(Count(w));
    protected override Size MeasureOverride(Size room) { double n = Count(room.Width), w = Math.Max(0, (room.Width - Gap * (n - 1)) / n), h = 0; foreach (var c in Children) c.Measure(new(w, double.PositiveInfinity)); var rows = 0; foreach (var r in Rows(room.Width)) { h += r.Max(c => c.DesiredSize.Height); rows++; } return new(room.Width, h + Gap * Math.Max(0, rows - 1)); }
    protected override Size ArrangeOverride(Size size) { double n = Count(size.Width), w = Math.Max(0, (size.Width - Gap * (n - 1)) / n), y = 0; foreach (var r in Rows(size.Width)) { double x = 0, h = r.Max(c => c.DesiredSize.Height); foreach (var c in r) { c.Arrange(new(x, y, w, c.DesiredSize.Height)); x += w + Gap; } y += h + Gap; } return size; }
}

/// Two columns of cards. Each card goes under the shorter one, so hiding a section never leaves a hole beside the others, and a last card that would stand alone on its line takes both.
/// Where they went is kept in [Put] until home is opened again or a card comes or goes: a card that jumps across because another one grew is hard to follow.
public sealed partial class Heap : Panel
{
    const int Both = 2;
    public double Gap { get; set; } = 14; public double Between { get; set; } = 16; public double Part { get; set; } = 1; public required Dictionary<string, int[]> Put { get; init; } public required string Key { get; init; }
    /// Goes down the columns with every card: where it stands, given its height at the width it has there.
    double Walk(double room, Action<UIElement, Rect>? place)
    {
        var old = Put.TryGetValue(Key, out var was) && was.Length == Children.Count ? was : null; var to = new int[Children.Count]; var ends = new double[2]; double w = Math.Max(0, room - Between), first = w * Part / (Part + 1);
        for (var i = 0; i < to.Length; i++)
        {
            var n = to[i] = old?[i] ?? (i == to.Length - 1 && Math.Abs(ends[0] - ends[1]) <= 24 ? Both : ends[1] < ends[0] ? 1 : 0); var wide = n == Both ? room : n == 0 ? first : w - first; var c = Children[i]; if (place is null) c.Measure(new(wide, double.PositiveInfinity));
            var h = c.DesiredSize.Height; var y = n == Both ? ends.Max() : ends[n]; place?.Invoke(c, new(n == 1 ? first + Between : 0, y, wide, h)); if (n == Both) ends[0] = ends[1] = y + h + Gap; else ends[n] += h + Gap;
        }
        Put[Key] = to; return Math.Max(0, ends.Max() - Gap);
    }
    protected override Size MeasureOverride(Size room) => new(room.Width, Walk(room.Width, null));
    protected override Size ArrangeOverride(Size size) { Walk(size.Width, (c, r) => c.Arrange(r)); return size; }
}

public static class More
{
    public static T Tall<T>(this T el, double least) where T : FrameworkElement { el.MinHeight = least; return el; }
    public static T Wide<T>(this T el, double w) where T : FrameworkElement { el.Width = w; return el; }
    public static T Middle<T>(this T el) where T : FrameworkElement { el.VerticalAlignment = VerticalAlignment.Center; return el; }
    public static T Highest<T>(this T el) where T : FrameworkElement { el.VerticalAlignment = VerticalAlignment.Top; return el; }
    /// A large button as wide as its words, with room beside them.
    public static Button Pad(this Button b, double by) { ((Border)((Grid)b.Content).Children[^1]).Padding = new(by, 0, by, 0); b.HorizontalAlignment = HorizontalAlignment.Left; return b; }
}
