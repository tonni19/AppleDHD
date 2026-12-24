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
public readonly record struct Slot(UIElement? El, bool Star) { public static implicit operator Slot(UIElement? el) => new(el, false); }

public sealed record Cat(string Color, string Soft, string Ink, string Solid, string OnSolid, string Name);
public sealed record Tone(string Bg, string Ink);

/// Paper, ink and stickers: the pieces every screen is put together from.
public static class Kit
{
    public const string Ink = "#6b3226", Wall = "#f9ab8a", Red = "#c93d2b", Paper = "#fffdfa", Title = "#5a2f28", Word = "#4a251f", Said = "#7d5347", Faint = "#74483d", OnRed = "#fff6f0", DoneBg = "#f1e8df", DoneInk = "#6b4a3f";
    static readonly Cat mild = new("#6ea45f", "#dcecc9", "#3a5a29", "#8bbf7c", "#1f3514", "mild"), important = new("#e8b13a", "#ffe6b3", "#7a5312", "#e8b13a", "#432c05", "important"), very = new("#e0503a", "#ffd2cb", "#8f2c20", "#c93d2b", "#fff6f0", "very important");
    public static readonly string[] Cats = ["mild", "important", "vimp"];
    /// The names older versions used are still read.
    public static Cat Of(string cat) => cat switch { "important" or "presentation" => important, "vimp" or "exam" or "deadline" => very, _ => mild };
    public static readonly Tone Brand = new("#ffe0c2", "#8a3f31"), Goals = new("#dcecc9", "#3a5a29"), Cycle = new("#ffd6e3", "#98305a"), Budget = new("#e2dcf2", "#463668"), Notes = new("#ffe6b3", "#7a5312"), Plain = new("#f1e2d8", "#7d4d41");
    public static readonly string[] Tint = ["#ffe9a8", "#ffc9d6", "#d3e9be", "#dcd4f2", "#ffd9bd", "#c9e6ea"], TintInk = ["#7a5312", "#98305a", "#3a5a29", "#463668", "#8a4032", "#245e66"];

    // ------------------------------------------------------------ colour and letters
    static readonly Dictionary<string, SolidColorBrush> brushes = [];
    public static Color C(string hex, double alpha = 1) { var n = uint.Parse(hex.AsSpan(1), NumberStyles.HexNumber); return Color.FromArgb((byte)Math.Round(alpha * 255), (byte)(n >> 16), (byte)(n >> 8), (byte)n); }
    public static SolidColorBrush B(string hex, double alpha = 1) { var k = alpha == 1 ? hex : $"{hex}/{alpha}"; return brushes.TryGetValue(k, out var b) ? b : brushes[k] = new(C(hex, alpha)); }
    public static readonly SolidColorBrush None = new(Colors.Transparent);
    /// A little of one colour in another.
    public static string Mix(string a, double part, string b) { Color x = C(a), y = C(b); byte M(byte p, byte q) => (byte)Math.Round(p * part + q * (1 - part)); return $"#{M(x.R, y.R):x2}{M(x.G, y.G):x2}{M(x.B, y.B):x2}"; }

    static readonly Dictionary<F, FontFamily> faces = [];
    public static FontFamily Face(F f) => faces.TryGetValue(f, out var v) ? v : faces[f] = (FontFamily)Application.Current.Resources[f.ToString()];
    /// What the app only ever gets from XAML, never makes itself: the compiler would leave these out and the first lookup would fail.
    const DynamicallyAccessedMemberTypes All = DynamicallyAccessedMemberTypes.All;
    [DynamicDependency(All, typeof(Style)), DynamicDependency(All, typeof(FontFamily)), DynamicDependency(All, typeof(Geometry)), DynamicDependency(All, typeof(PathGeometry))]
    [DynamicDependency(All, typeof(Microsoft.UI.Windowing.OverlappedPresenter)), DynamicDependency(All, typeof(TextBox)), DynamicDependency(All, typeof(Button)), DynamicDependency(All, typeof(ScrollViewer)), DynamicDependency(All, typeof(ContentControl)), DynamicDependency(All, typeof(Border)), DynamicDependency(All, typeof(Grid)), DynamicDependency(All, typeof(StackPanel))]
    public static Style Style(string name) => (Style)Application.Current.Resources[name];
    public static TextBlock T(string text, F f, double size, string color = Title, bool wrap = false, int lines = 0, double tall = 1.25) => new TextBlock
    {
        FontFamily = Face(f), FontSize = size, Foreground = B(color), LineHeight = Math.Round(size * tall), LineStackingStrategy = LineStackingStrategy.BlockLineHeight, VerticalAlignment = VerticalAlignment.Center,
        TextWrapping = wrap || lines > 1 ? TextWrapping.Wrap : TextWrapping.NoWrap, TextTrimming = wrap ? TextTrimming.None : TextTrimming.CharacterEllipsis, MaxLines = lines,
    }.Says(text);
    static readonly FontFamily other = new("Nirmala UI");
    /// The app's letters have no taka sign, and the one Windows puts in is thin and far taller than the numbers beside it. This one is set to match.
    public static TextBlock Says(this TextBlock t, string text)
    {
        if (!text.Contains('৳')) { t.Text = text; return t; } t.Inlines.Clear(); var bold = t.FontFamily != Face(F.Hand);
        foreach (var (part, i) in text.Split('৳').Select((x, i) => (x, i))) { if (i > 0) t.Inlines.Add(new Microsoft.UI.Xaml.Documents.Run { Text = "৳", FontFamily = other, FontSize = t.FontSize * 0.82, FontWeight = bold ? Microsoft.UI.Text.FontWeights.Bold : Microsoft.UI.Text.FontWeights.Normal }); if (part != "") t.Inlines.Add(new Microsoft.UI.Xaml.Documents.Run { Text = part }); }
        return t;
    }
    public static TextBlock Mid(this TextBlock t) { t.HorizontalAlignment = HorizontalAlignment.Center; t.TextAlignment = TextAlignment.Center; return t; }
    public static TextBlock Struck(this TextBlock t, bool on = true) { if (on) t.TextDecorations = Windows.UI.Text.TextDecorations.Strikethrough; return t; }
    public static TextBlock Head(this TextBlock t, int level) { AutomationProperties.SetHeadingLevel(t, (Microsoft.UI.Xaml.Automation.Peers.AutomationHeadingLevel)level); return t; }

    // ------------------------------------------------------------ drawings
    static readonly Dictionary<string, BitmapImage> pictures = [];
    public static BitmapImage Picture(string name) => pictures.TryGetValue(name, out var b) ? b : pictures[name] = new(new Uri($"ms-appx:///Assets/{name}.png"));
    /// One of the drawings, with the hard shadow of its own outline.
    public static Grid Art(string slot, double size, double dx = 1, double dy = 2, double deep = 0.3)
    {
        var g = new Grid { Width = size, Height = size, IsHitTestVisible = false, VerticalAlignment = VerticalAlignment.Center };
        if (deep > 0) g.Children.Add(new Image { Source = Picture(slot + "-shadow"), Opacity = deep, Margin = new(dx, dy, -dx, -dy) }); g.Children.Add(new Image { Source = Picture(slot) }); return g;
    }
    public static Grid Icon(string name, double size, string color = Ink, double line = 2.4)
    {
        var sheet = new Canvas { Width = 24, Height = 24, RenderTransform = new ScaleTransform { ScaleX = size / 24, ScaleY = size / 24 } };
        foreach (var p in Icons.Paths[name])
        {
            var fill = p.StartsWith("fill "); var path = new Path { Data = (Geometry)XamlBindingHelper.ConvertValue(typeof(Geometry), fill ? p[5..] : p) };
            if (fill) path.Fill = B(color); else { path.Stroke = B(color); path.StrokeThickness = line; path.StrokeStartLineCap = path.StrokeEndLineCap = PenLineCap.Round; path.StrokeLineJoin = PenLineJoin.Round; }
            sheet.Children.Add(path);
        }
        return new Grid { Width = size, Height = size, IsHitTestVisible = false, VerticalAlignment = VerticalAlignment.Center, HorizontalAlignment = HorizontalAlignment.Center, Children = { new Canvas { Width = 0, Height = 0, HorizontalAlignment = HorizontalAlignment.Left, VerticalAlignment = VerticalAlignment.Top, Children = { sheet } } } };
    }
    public static Ellipse Dot(double size, string color, double line = 0, string ink = Ink) => new() { Width = size, Height = size, Fill = color == "" ? None : B(color), Stroke = line > 0 ? B(ink) : null, StrokeThickness = line, VerticalAlignment = VerticalAlignment.Center };

    // ------------------------------------------------------------ arranging
    public static Slot Fill(UIElement? el) => new(el, true);
    public static Grid Row(double gap, params Slot[] all)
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
    public readonly record struct Hard(double X, double Y, double Deep);
    public static readonly Hard ByCard = new(5, 6, 0.45), ByRow = new(3, 3, 0.3), ByPanel = new(2, 3, 0.25), ByButton = new(3, 4, 0.45);
    public static Grid Box(UIElement? child, string bg, double radius, Thickness pad, double line = 3, Hard? hard = null, string ink = Ink, double inkDeep = 1)
    {
        var g = new Grid(); if (hard is { } h) g.Children.Add(new Border { Background = B("#501a12", h.Deep), CornerRadius = new(radius), Margin = new(h.X, h.Y, -h.X, -h.Y) });
        g.Children.Add(new Border { Background = bg == "" ? None : B(bg), BorderBrush = line > 0 ? B(ink, inkDeep) : null, BorderThickness = new(line), CornerRadius = new(radius), Padding = pad, Child = child }); return g;
    }
    public static Grid Dashed(UIElement? child, double radius, Thickness pad, string color = Ink, double deep = 0.5, double line = 3, string bg = "")
    {
        if (child is FrameworkElement c) c.Margin = pad;
        return new Grid { Background = bg == "" ? None : B(bg), CornerRadius = new(radius), Children = { new Rectangle { RadiusX = radius - line / 2, RadiusY = radius - line / 2, Stroke = B(color, deep), StrokeThickness = line, StrokeDashArray = [2.4, 1.8] }, child! } };
    }

    // ------------------------------------------------------------ buttons
    /// Every button carries a name for those who cannot see it, and a key, so the keyboard stays where it was when the page is drawn again.
    public static Button Btn(UIElement content, string name, Action act, string style = "Press", string? key = null, string? tip = null, double radius = 16)
    {
        var b = new Button { Style = Style(style), Content = content, Tag = key ?? name, CornerRadius = new(radius), HorizontalAlignment = HorizontalAlignment.Stretch };
        AutomationProperties.SetName(b, name); if (tip is not null) ToolTipService.SetToolTip(b, tip); b.Click += (_, _) => act(); return b;
    }
    public static Button Chosen(this Button b, bool on) { AutomationProperties.SetItemStatus(b, on ? "selected" : ""); return b; }
    public static Button Off(this Button b, bool off) { b.IsEnabled = !off; return b; }
    public static Button Sized(this Button b, double w, double h) { b.Width = w; b.Height = h; b.HorizontalAlignment = HorizontalAlignment.Center; b.VerticalAlignment = VerticalAlignment.Center; return b; }
    public static Button IconBtn(string icon, string name, Action act, double size = 42, double drawn = 17, string bg = Paper, string ink = "#8a3f31", double radius = 0, string? key = null)
    {
        radius = radius == 0 ? size / 2.6 : radius; return Btn(Box(Icon(icon, drawn, ink, 2.7), bg, radius, new(0), 3, new(3, 4, 0.35)), name, act, key: key, tip: name, radius: radius).Sized(size, size);
    }
    /// Only the drawing, no box: as a red button on every row it would be the loudest thing on the page.
    public static Button Bin(string name, Action act) => Btn(Icon("trash", 18, "#7a3a2e"), name, act, "Quiet", tip: name, radius: 14).Sized(42, 42).At(0, 0, -6);
    public static Button Link(string text, string? icon, Action act, string ink = "#6b4a3f", string bg = "", string? key = null)
    {
        var b = Btn(Row(7, icon is null ? null : Icon(icon, 15, ink, 2.8), T(text, F.Soft, 14.5, ink)), text, act, "Quiet", key); b.Height = 42; b.Padding = new(10, 0, 10, 0); b.HorizontalAlignment = HorizontalAlignment.Left; if (bg != "") b.Background = B(bg); return b;
    }
    public static Border Chip(string text, string bg, string ink, double size = 12, string? icon = null) => new() { Background = B(bg), BorderBrush = B(Ink), BorderThickness = new(2.5), CornerRadius = new(14), Padding = new(9, 2.5, 9, 3), VerticalAlignment = VerticalAlignment.Center, HorizontalAlignment = HorizontalAlignment.Left, Child = Row(5, icon is null ? null : Icon(icon, 12, ink, 3), T(text, F.Heavy, size, ink)) };
    public static Button ChipBtn(string text, string bg, string ink, Action act, double tall = 42, double size = 13.5, string? icon = null, string? key = null, string? name = null)
    {
        var b = Btn(new Border { Background = B(bg), BorderBrush = B(Ink), BorderThickness = new(2.5), CornerRadius = new(15), Padding = new(13, 0, 13, 1), Child = Mid(Row(6, icon is null ? null : Icon(icon, size, ink, 2.8), T(text, F.Heavy, size, ink))) }, name ?? text, act, key: key, radius: 15); b.Height = tall; b.HorizontalAlignment = HorizontalAlignment.Left; b.VerticalAlignment = VerticalAlignment.Center; return b;
    }
    public static Grid Mid(Grid g) { g.HorizontalAlignment = HorizontalAlignment.Center; g.VerticalAlignment = VerticalAlignment.Center; return g; }
    /// The large ones at the foot of a form, and any other button with words on it.
    public static Button Big(string text, string bg, string ink, Action act, double tall = 54, double size = 16.5, string? icon = null, double radius = 18, double deep = 0.45, string? key = null)
    {
        var b = Btn(Box(Mid(Row(8, icon is null ? null : Icon(icon, size, ink, 2.8), T(text, F.Show, size, ink))), bg, radius, new(0), 3, new(3, 4, deep)), text, act, key: key, radius: radius); b.Height = tall; return b;
    }
    public static Button Footer(string text, string icon, string ink, Action act, double top = 0) { var b = Btn(Dashed(Mid(Row(8, Icon(icon, 17, ink, 3), T(text, F.Show, 15, ink))), 18, new(0)), text, act, radius: 18); b.Height = 52; return b.At(0, top); }
    public static Button Tick(bool on, string name, string key, Action act, string color, double size = 34, double radius = 0, double line = 3)
    {
        var b = Btn(new Border { Width = size, Height = size, CornerRadius = new(radius == 0 ? size / 2 : radius), BorderBrush = B(Ink), BorderThickness = new(line), Background = B(on ? color : Paper), Child = on ? Icon("check", size * 0.45, "#fffaf5", 3.4) : null }, name, act, key: key, radius: (radius == 0 ? size / 2 : radius) + 4);
        b.Padding = new(4); b.Margin = new(-4); b.HorizontalAlignment = HorizontalAlignment.Center; b.VerticalAlignment = VerticalAlignment.Center; return b;
    }
    public static Button Switch(bool on, string name, Action<bool> to)
    {
        var knob = new Border { Width = 22, Height = 22, CornerRadius = new(11), Background = B(Paper), BorderBrush = B(Ink), BorderThickness = new(2.5), Margin = new(2), HorizontalAlignment = on ? HorizontalAlignment.Right : HorizontalAlignment.Left, Child = on ? Icon("check", 11, "#3a5a29", 3.4) : null };
        var b = Btn(Box(knob, on ? "#8fae74" : "#f1e2d8", 17, new(0), 3, new(3, 4, 0.3)), name, () => to(!on), tip: null, radius: 17).Sized(58, 34); AutomationProperties.SetItemStatus(b, on ? "on" : "off"); return b;
    }

    // ------------------------------------------------------------ writing
    public static TextBox Field(string text, string hint, string name, Action<string>? typed = null, double tall = 52, Action? enter = null, F face = F.Heavy, double size = 16, double radius = 18)
    {
        var t = new TextBox { Style = Style("Field"), Text = text, PlaceholderText = hint, Height = tall, FontFamily = Face(face), FontSize = size, CornerRadius = new(radius), Tag = name }; AutomationProperties.SetName(t, name);
        if (typed is not null) t.TextChanged += (_, _) => typed(t.Text);
        if (enter is not null) t.KeyDown += (_, e) => { if (e.Key == Windows.System.VirtualKey.Enter) { e.Handled = true; enter(); } };
        return t;
    }
    public static TextBlock Label(string text) => T(text, F.Hand, 18, "#7d4a41").At(0, 0, 0, 5);
    public static TextBlock Section(string text, string color = Title, int level = 2) => T(text, F.Show, 17, color).Head(level).At(0, 2, 0, 9);
    public static Grid Empty(string title, string? hint = null, UIElement? art = null, UIElement? act = null)
    {
        var p = Stack(6, art, T(title, F.Hand, 22, "#8a5148", true).Mid(), hint is null ? null : T(hint, F.Hand, 16, Said, true).Mid(), act); foreach (var e in p.Children) if (e is FrameworkElement f) f.HorizontalAlignment = HorizontalAlignment.Center; if (hint is not null) ((TextBlock)p.Children[art is null ? 1 : 2]).MaxWidth = 270; if (act is FrameworkElement a) a.Margin = new(0, 6, 0, 0);
        return Dashed(p, 22, new(16, 22, 16, 22), deep: 0.4);
    }
    /// A bar that fills up, with an ink edge where it ends.
    public static Grid Bar(int pct, string color, double tall, double line = 3, string bg = "#fff6f0")
    {
        var fill = new Grid(); fill.ColumnDefinitions.Add(new() { Width = new(pct, GridUnitType.Star) }); fill.ColumnDefinitions.Add(new() { Width = new(100 - pct, GridUnitType.Star) }); fill.Children.Add(new Border { Background = B(color), BorderBrush = B(Ink), BorderThickness = new(0, 0, pct is > 0 and < 100 && line > 2 ? line : 0, 0) });
        var g = new Grid { Height = tall, CornerRadius = new(tall / 2), Background = B(bg), Children = { fill, new Border { BorderBrush = B(Ink), BorderThickness = new(line), CornerRadius = new(tall / 2) } } }; AutomationProperties.SetName(g, $"{pct} percent"); return g;
    }
    public static string Many(int n, string one, string? more = null) => $"{n} {(n == 1 ? one : more ?? one + "s")}";
}

/// Words and chips after each other, on to the next line when there is no more room.
public sealed partial class Wrap : Panel
{
    public double Gap { get; set; } public bool Centred { get; set; }
    List<(List<UIElement> All, double W, double H)> Lines(double room)
    {
        var l = new List<(List<UIElement>, double, double)>(); var row = new List<UIElement>(); double w = 0, h = 0;
        foreach (var c in Children) { var s = c.DesiredSize; if (row.Count > 0 && w + Gap + s.Width > room + 0.5) { l.Add((row, w, h)); row = []; w = h = 0; } w += (row.Count > 0 ? Gap : 0) + s.Width; h = Math.Max(h, s.Height); row.Add(c); }
        if (row.Count > 0) l.Add((row, w, h)); return l;
    }
    protected override Size MeasureOverride(Size room) { foreach (var c in Children) c.Measure(new(room.Width, double.PositiveInfinity)); var l = Lines(room.Width); return new(l.Count == 0 ? 0 : l.Max(x => x.W), l.Sum(x => x.H) + Gap * Math.Max(0, l.Count - 1)); }
    protected override Size ArrangeOverride(Size size)
    {
        double y = 0; foreach (var (row, w, h) in Lines(size.Width)) { var x = Centred ? Math.Max(0, (size.Width - w) / 2) : 0; foreach (var c in row) { c.Arrange(new(x, y + (h - c.DesiredSize.Height) / 2, Math.Min(c.DesiredSize.Width, size.Width), c.DesiredSize.Height)); x += c.DesiredSize.Width + Gap; } y += h + Gap; }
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

public static class More
{
    public static T Tall<T>(this T el, double least) where T : FrameworkElement { el.MinHeight = least; return el; }
    public static T Wide<T>(this T el, double w) where T : FrameworkElement { el.Width = w; return el; }
    public static T Middle<T>(this T el) where T : FrameworkElement { el.VerticalAlignment = VerticalAlignment.Center; return el; }
    public static T Highest<T>(this T el) where T : FrameworkElement { el.VerticalAlignment = VerticalAlignment.Top; return el; }
    /// A large button as wide as its words, with room beside them.
    public static Button Pad(this Button b, double by) { ((Border)((Grid)b.Content).Children[^1]).Padding = new(by, 0, by, 0); b.HorizontalAlignment = HorizontalAlignment.Left; return b; }
}
