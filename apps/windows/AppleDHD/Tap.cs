using Microsoft.UI.Input;
using Microsoft.UI.Xaml;
using Microsoft.UI.Xaml.Automation.Peers;
using Microsoft.UI.Xaml.Automation.Provider;
using Microsoft.UI.Xaml.Automation;
using Microsoft.UI.Xaml.Controls;
using Windows.System;

namespace AppleDHD;

/// Something to press that can also be carried: a real button holds on to the mouse, and then a task in it could never be dragged.
public sealed partial class Tap : ContentControl
{
    readonly Action act;
    public Tap(UIElement? content, string name, Action act, string? key = null, bool stop = true, bool hand = false)
    {
        this.act = act; Content = new Grid { Background = Kit.None, Children = { content ?? new Grid() } }; HorizontalContentAlignment = HorizontalAlignment.Stretch; VerticalContentAlignment = VerticalAlignment.Stretch; HorizontalAlignment = HorizontalAlignment.Stretch; VerticalAlignment = VerticalAlignment.Stretch;
        IsTabStop = stop; UseSystemFocusVisuals = true; FocusVisualPrimaryBrush = Kit.B("#2f6fd0"); FocusVisualPrimaryThickness = new(3); FocusVisualSecondaryThickness = new(0); Tag = key ?? name; AutomationProperties.SetName(this, name);
        if (hand) ProtectedCursor = InputSystemCursor.Create(InputSystemCursorShape.Hand);
        Tapped += (_, e) => { e.Handled = true; this.act(); }; KeyDown += (_, e) => { if (e.Key is VirtualKey.Enter or VirtualKey.Space) { e.Handled = true; this.act(); } };
    }
    protected override AutomationPeer OnCreateAutomationPeer() => new Peer(this);
    sealed partial class Peer(Tap own) : FrameworkElementAutomationPeer(own), IInvokeProvider
    {
        protected override AutomationControlType GetAutomationControlTypeCore() => AutomationControlType.Button;
        protected override object GetPatternCore(PatternInterface p) => p == PatternInterface.Invoke ? this : base.GetPatternCore(p);
        public void Invoke() => own.DispatcherQueue.TryEnqueue(() => own.act());
    }
}
