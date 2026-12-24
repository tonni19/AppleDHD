using System.Text.RegularExpressions;

namespace AppleDHD;

public sealed record Line(int Index, string Raw, bool Item, bool Checked, string Label);

/// A page is plain text; a line that begins with a dash or a star is something to tick. Ticks are kept by line number and move with their line.
public static partial class Lines
{
    [GeneratedRegex(@"^(\s*)([-*])\s+(.*)$")] private static partial Regex ItemShape();
    [GeneratedRegex(@"^\[([ xX]?)\]\s*")] private static partial Regex OldMark();

    public static List<Line> Of(string text, IReadOnlyCollection<int>? ticked = null) => [.. text.Split('\n').Select((raw, i) => ItemShape().Match(raw) is { Success: true } m ? new Line(i, raw, true, ticked?.Contains(i) ?? false, OldMark().Replace(m.Groups[3].Value, "")) : new Line(i, raw, false, false, raw))];
    public static (int Total, int Done) Progress(string text, IReadOnlyCollection<int> ticked) { var l = Of(text, ticked).Where(x => x.Item).ToList(); return (l.Count, l.Count(x => x.Checked)); }
    public static List<int> Toggle(IReadOnlyList<int> ticked, int i) => ticked.Contains(i) ? [.. ticked.Where(x => x != i)] : [.. ticked, i];
    public static string Append(string text, string label) { label = label.Trim(); if (label == "") return text; var body = text.TrimEnd(); return (body == "" ? "" : body + "\n") + "- " + label; }
    public static string Move(string text, int from, int to) { var l = text.Split('\n').ToList(); if (from < 0 || from >= l.Count || to < 0 || to >= l.Count || from == to) return text; var x = l[from]; l.RemoveAt(from); l.Insert(to, x); return string.Join('\n', l); }
    public static List<int> MoveTicks(IReadOnlyList<int> ticked, int from, int to) => [.. ticked.Select(i => i == from ? to : from < to && i > from && i <= to ? i - 1 : from > to && i >= to && i < from ? i + 1 : i)];
    public static string WithoutTicked(string text, IReadOnlyCollection<int> ticked) => string.Join('\n', Of(text, ticked).Where(l => !l.Checked).Select(l => l.Raw));

    /// Keeps ticks on their lines after free typing. What stands before and after the change keeps its ticks; lines inside it lose theirs.
    public static List<int> Realign(string old, string now, IReadOnlyList<int> ticked)
    {
        string[] a = old.Split('\n'), b = now.Split('\n'); if (a.Length == b.Length) return [.. ticked];
        int head = 0, tail = 0; while (head < a.Length && head < b.Length && a[head] == b[head]) head++;
        while (tail < a.Length - head && tail < b.Length - head && a[^(tail + 1)] == b[^(tail + 1)]) tail++;
        return [.. ticked.Where(i => i < head || i >= a.Length - tail).Select(i => i < head ? i : i + b.Length - a.Length)];
    }
    public static (string Text, List<int> Checked) FromOldMarks(string text)
    {
        var ticked = new List<int>(); if (!text.Contains('[')) return (text, ticked);
        return (string.Join('\n', text.Split('\n').Select((raw, i) =>
        {
            if (ItemShape().Match(raw) is not { Success: true } m || OldMark().Match(m.Groups[3].Value) is not { Success: true } k) return raw;
            if (k.Groups[1].Value is "x" or "X") ticked.Add(i); return m.Groups[1].Value + m.Groups[2].Value + " " + m.Groups[3].Value[k.Length..];
        })), ticked);
    }
    public static List<int> FromLabels(string text, IEnumerable<string> labels)
    {
        var left = labels.GroupBy(x => x.Trim()).ToDictionary(g => g.Key, g => g.Count()); var l = new List<int>();
        foreach (var x in Of(text)) if (x.Item && left.GetValueOrDefault(x.Label.Trim()) > 0) { l.Add(x.Index); left[x.Label.Trim()]--; }
        return l;
    }
}
