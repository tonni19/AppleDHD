using System.Numerics;
using Microsoft.UI.Composition;
using Microsoft.UI.Xaml;
using Microsoft.UI.Xaml.Hosting;

namespace AppleDHD;

/// How things move: a dialog that settles, a message that rises, a flame that swells. Played by Windows' own compositor, and not at all when animations are off in Windows.
public static class Motion
{
    static readonly bool on = !Store.Test && new Windows.UI.ViewManagement.UISettings().AnimationsEnabled;
    public static void Enter(UIElement el, float y = 18, int ms = 260)
    {
        if (!on) return; ElementCompositionPreview.SetIsTranslationEnabled(el, true); var v = ElementCompositionPreview.GetElementVisual(el); var c = v.Compositor; var ease = c.CreateCubicBezierEasingFunction(new(0.22f, 1), new(0.36f, 1));
        var m = c.CreateVector3KeyFrameAnimation(); m.InsertKeyFrame(0, new(0, y, 0)); m.InsertKeyFrame(1, Vector3.Zero, ease); m.Duration = TimeSpan.FromMilliseconds(ms); v.StartAnimation("Translation", m); Fade(el, (int)(ms * 0.6));
    }
    public static void Fade(UIElement el, int ms = 180)
    {
        if (!on) return; var v = ElementCompositionPreview.GetElementVisual(el); var o = v.Compositor.CreateScalarKeyFrameAnimation(); o.InsertKeyFrame(0, 0); o.InsertKeyFrame(1, 1); o.Duration = TimeSpan.FromMilliseconds(ms); v.StartAnimation("Opacity", o);
    }
    /// Swells once and settles.
    public static void Swell(FrameworkElement el)
    {
        if (!on) return; var v = ElementCompositionPreview.GetElementVisual(el); v.CenterPoint = new((float)el.Width / 2, (float)el.Height, 0); v.Scale = new(0.7f, 0.7f, 1);
        var a = v.Compositor.CreateSpringVector3Animation(); a.FinalValue = Vector3.One; a.DampingRatio = 0.4f; a.Period = TimeSpan.FromMilliseconds(70); v.StartAnimation("Scale", a);
    }
}
