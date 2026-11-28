// SPDX-License-Identifier: GPL-3.0-only
using System;
using System.Globalization;
using System.Runtime.InteropServices;
using System.Text.RegularExpressions;
using System.Windows;
using System.Windows.Automation;

internal static class ComposerBounds
{
    private sealed class Anchor
    {
        internal AutomationElement Edit, Composer, Footer, Transcript, ChangeButton;
        internal DateTime NextSearch;
    }

    private static readonly Regex ChangedFiles = new Regex(
        @"\b\d+\s+files?\s+(?:changed|modified)\b|[0-9０-９]+\s*(?:个|個)?\s*(?:文件|檔案)\s*(?:已)?(?:更改|変更|变更|變更|修改)",
        RegexOptions.IgnoreCase | RegexOptions.CultureInvariant);
    private static readonly string[] ChangeLabels = {
        "View changed files", "View changes", "查看已更改的文件", "查看已更改文件",
        "查看变更的文件", "查看更改", "查看变更", "查看變更", "檢視變更"
    };
    private static readonly Condition IsButton = new PropertyCondition(
        AutomationElement.ControlTypeProperty, ControlType.Button);
    private static readonly Condition NamedChangeButton = new AndCondition(IsButton, Named(ChangeLabels));
    private static readonly Condition OnScreen = new PropertyCondition(AutomationElement.IsOffscreenProperty, false);
    private static readonly Condition VisibleEdit = new AndCondition(OnScreen,
        new PropertyCondition(AutomationElement.ControlTypeProperty, ControlType.Edit));
    private static readonly Condition VisibleMenu = new AndCondition(OnScreen,
        new PropertyCondition(AutomationElement.ControlTypeProperty, ControlType.Menu));
    private static readonly Condition VisibleImage = new AndCondition(OnScreen,
        new PropertyCondition(AutomationElement.ControlTypeProperty, ControlType.Image));
    private static readonly Condition VisibleImagePreview = new AndCondition(
        OnScreen,
        new OrCondition(
            new AndCondition(
                Named("Image preview", "图片预览", "图像预览", "圖片預覽", "圖像預覽", "影像預覽"),
                new OrCondition(
                    new PropertyCondition(AutomationElement.ControlTypeProperty, ControlType.Pane),
                    new PropertyCondition(AutomationElement.ControlTypeProperty, ControlType.Group),
                    new PropertyCondition(AutomationElement.ControlTypeProperty, ControlType.Window))),
            new AndCondition(IsButton, Named("Close image preview", "关闭图片预览", "关闭图像预览", "關閉圖片預覽", "關閉圖像預覽", "關閉影像預覽"))));

    // Keep accessibility calls off the overlay's UI thread.
    [MTAThread]
    private static void Main(string[] args)
    {
        bool presenceOnly = Array.IndexOf(args, "--presence-only") >= 0;
        IntPtr lastWindow = IntPtr.Zero;
        Anchor anchor = null;
        bool? imagePreview = null;
        bool composerWasVisible = false;
        Rect previewImage = Rect.Empty;
        DateTime nextPreviewProbe = DateTime.MinValue;
        DateTime nextComposerProbe = DateTime.MinValue;
        string line;
        while ((line = Console.ReadLine()) != null)
        {
            long handle;
            if (!long.TryParse(line, NumberStyles.Integer, CultureInfo.InvariantCulture, out handle))
            {
                Console.WriteLine("null");
                continue;
            }

            var window = new IntPtr(handle);
            if (window != lastWindow)
            {
                lastWindow = window;
                anchor = null;
                composerWasVisible = false;
                nextPreviewProbe = DateTime.MinValue;
                nextComposerProbe = DateTime.MinValue;
            }

            var now = DateTime.UtcNow;
            if (imagePreview == true || now >= nextPreviewProbe)
            {
                imagePreview = ReadImagePreview(window, !presenceOnly, out previewImage);
                nextPreviewProbe = now.AddMilliseconds(80);
            }
            if (imagePreview == true)
            {
                WritePreview(previewImage);
                continue;
            }

            var rect = ReadComposerBounds(anchor);
            bool? hasComposer = !rect.IsEmpty ? (bool?)true : null;
            AutomationElement root = null;
            // Verify cached elements still belong to the active page after navigation.
            if (rect.IsEmpty || now >= nextComposerProbe)
            {
                rect = Rect.Empty;
                hasComposer = null;
                nextComposerProbe = now.AddMilliseconds(220);
                try
                {
                    root = AutomationElement.FromHandle(window);
                    anchor = FindComposer(root);
                    rect = ReadComposerBounds(anchor);
                    if (anchor == null) hasComposer = false;
                    else if (!rect.IsEmpty) hasComposer = true;
                }
                catch (ElementNotAvailableException) { anchor = null; }
                catch (COMException) { anchor = null; }
                catch (ArgumentException) { anchor = null; }
            }

            // Inspect the preview after the disappearing composer refreshes the accessibility tree.
            if (hasComposer == false && composerWasVisible)
            {
                imagePreview = ReadImagePreview(window, !presenceOnly, out previewImage);
                nextPreviewProbe = now.AddMilliseconds(80);
                if (imagePreview == true)
                {
                    WritePreview(previewImage);
                    continue;
                }
                // Context menus can hide their document siblings from UI Automation while still painting them.
                if (HasVisibleMenu(root)) hasComposer = null;
            }
            if (hasComposer.HasValue) composerWasVisible = hasComposer.Value;

            var blocked = presenceOnly || rect.IsEmpty ? Rect.Empty : ReadChangeButton(anchor, rect);
            var preview = imagePreview.HasValue ? "false" : "null";
            var visible = hasComposer.HasValue ? (hasComposer.Value ? "true" : "false") : "null";
            Console.WriteLine("[" + Serialize(rect) + "," + Serialize(blocked) + "," + preview + "," + visible + "]");
        }
    }

    private static void WritePreview(Rect image)
    {
        Console.WriteLine("[null,null," + (image.IsEmpty ? "[]" : Serialize(image)) + ",null]");
    }

    private static Condition Named(params string[] labels)
    {
        return new OrCondition(Array.ConvertAll(labels, label => (Condition)new PropertyCondition(
            AutomationElement.NameProperty, label, PropertyConditionFlags.IgnoreCase)));
    }

    private static bool HasVisibleMenu(AutomationElement root)
    {
        if (root == null) return false;
        try { return !ReadBounds(root.FindFirst(TreeScope.Descendants, VisibleMenu)).IsEmpty; }
        catch (ElementNotAvailableException) { return false; }
        catch (COMException) { return false; }
    }

    private static bool? ReadImagePreview(IntPtr window, bool measure, out Rect image)
    {
        image = Rect.Empty;
        try
        {
            var root = AutomationElement.FromHandle(window);
            var marker = root.FindFirst(TreeScope.Descendants, VisibleImagePreview);
            if (marker == null) return false;
            if (!measure) return true;
            if (marker.Current.ControlType != ControlType.Button)
            {
                image = LargestImage(marker);
                return true;
            }

            // Some previews expose a custom dialog title, but keep a named close button.
            for (var scope = TreeWalker.ControlViewWalker.GetParent(marker); scope != null;
                scope = TreeWalker.ControlViewWalker.GetParent(scope))
            {
                var kind = scope.Current.ControlType;
                if (scope.Equals(root) || kind == ControlType.Document) break;
                var candidate = LargestImage(scope);
                if (Area(candidate) > Area(image)) image = candidate;
                if (kind == ControlType.Window) break;
            }
            return true;
        }
        catch (ElementNotAvailableException) { return null; }
        catch (COMException) { return null; }
        catch (ArgumentException) { return null; }
    }

    private static Rect LargestImage(AutomationElement scope)
    {
        var viewport = ReadBounds(scope);
        var largest = Rect.Empty;
        var cache = new CacheRequest();
        cache.Add(AutomationElement.BoundingRectangleProperty);
        using (cache.Activate())
        {
            foreach (AutomationElement element in scope.FindAll(TreeScope.Descendants, VisibleImage))
            {
                var rect = Rect.Intersect(element.Cached.BoundingRectangle, viewport);
                if (Area(rect) > Area(largest)) largest = rect;
            }
        }
        return largest;
    }

    private static double Area(Rect rect)
    {
        return rect.IsEmpty ? 0 : rect.Width * rect.Height;
    }

    private static string Serialize(Rect rect)
    {
        return rect.IsEmpty ? "null" : string.Format(CultureInfo.InvariantCulture,
            "[{0},{1},{2},{3}]", rect.X, rect.Y, rect.Width, rect.Height);
    }

    private static Anchor FindComposer(AutomationElement root)
    {
        var edits = root.FindAll(TreeScope.Descendants, VisibleEdit);
        foreach (AutomationElement edit in edits)
        {
            if (ReadBounds(edit).IsEmpty) continue;
            var info = edit.Current;
            var className = info.ClassName ?? string.Empty;
            if (className.IndexOf("ProseMirror", StringComparison.OrdinalIgnoreCase) < 0
                && info.AutomationId != "prompt-textarea") continue;

            var found = new Anchor { Edit = edit };
            var parent = edit;
            for (int i = 0; i < 10; i++)
            {
                parent = TreeWalker.RawViewWalker.GetParent(parent);
                if (parent == null) break;
                var parentClass = parent.Current.ClassName ?? string.Empty;
                if (found.Composer == null && parentClass.StartsWith("ComposerLayoutBody", StringComparison.Ordinal)
                    && !ReadBounds(parent).IsEmpty) found.Composer = parent;
                if (parentClass.StartsWith("footer-", StringComparison.Ordinal)) found.Footer = parent;
                if (parentClass.Contains("thread-scroll-container"))
                {
                    found.Transcript = parent;
                    break;
                }
            }
            if (found.Composer == null && (info.AutomationId == "prompt-textarea" || IsChatLabel(info.Name)))
                found.Composer = edit;
            if (found.Composer != null) return found;
        }
        return null;
    }

    private static Rect ReadComposerBounds(Anchor anchor)
    {
        if (anchor == null) return Rect.Empty;
        try { return anchor.Edit.Current.IsOffscreen ? Rect.Empty : ReadBounds(anchor.Composer); }
        catch (ElementNotAvailableException) { return Rect.Empty; }
        catch (COMException) { return Rect.Empty; }
    }

    private static Rect ReadChangeButton(Anchor anchor, Rect composer)
    {
        var previous = ReadBounds(anchor.ChangeButton);
        if (NearComposer(previous, composer)) return previous;
        if (DateTime.UtcNow < anchor.NextSearch) return Rect.Empty;
        anchor.NextSearch = DateTime.UtcNow.AddMilliseconds(300);
        anchor.ChangeButton = null;

        var cache = new CacheRequest();
        cache.Add(AutomationElement.BoundingRectangleProperty);
        cache.Add(AutomationElement.NameProperty);
        cache.Add(AutomationElement.ClassNameProperty);
        using (cache.Activate())
        {
            var rect = FindChangeButton(anchor.Footer, IsButton, composer, anchor);
            if (!rect.IsEmpty) return rect;
            return FindChangeButton(anchor.Transcript, NamedChangeButton, composer, anchor);
        }
    }

    private static Rect FindChangeButton(AutomationElement scope, Condition condition, Rect composer, Anchor anchor)
    {
        if (scope == null) return Rect.Empty;
        try
        {
            foreach (AutomationElement button in scope.FindAll(TreeScope.Descendants, condition))
            {
                var info = button.Cached;
                var rect = info.BoundingRectangle;
                if (!NearComposer(rect, composer)) continue;
                var name = info.Name ?? string.Empty;
                var style = info.ClassName ?? string.Empty;
                if (!ChangedFiles.IsMatch(name) && Array.IndexOf(ChangeLabels, name) < 0
                    && !style.Contains("turn-diff-header")) continue;
                anchor.ChangeButton = button;
                return rect;
            }
        }
        catch (ElementNotAvailableException) {}
        catch (COMException) {}
        return Rect.Empty;
    }

    private static bool NearComposer(Rect rect, Rect composer)
    {
        return !rect.IsEmpty && rect.Width > 0 && rect.Height > 0 && rect.Bottom > composer.Top - 144
            && rect.Top < composer.Top + 4 && rect.Right > composer.Left && rect.Left < composer.Right;
    }

    private static bool IsChatLabel(string name)
    {
        return name == "Ask anything" || name == "Message ChatGPT" ||
            name == "询问任何问题" || name == "问点什么" || name == "给 ChatGPT 发消息" ||
            name == "和 Codex 一起工作" || name == "Work with Codex";
    }

    private static Rect ReadBounds(AutomationElement element)
    {
        if (element == null) return Rect.Empty;
        try
        {
            var rect = element.Current.BoundingRectangle;
            return rect.Width > 0 && rect.Height > 0 ? rect : Rect.Empty;
        }
        catch (ElementNotAvailableException) { return Rect.Empty; }
        catch (COMException) { return Rect.Empty; }
    }
}
