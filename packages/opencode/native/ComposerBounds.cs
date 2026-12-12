// SPDX-License-Identifier: GPL-3.0-only
using System;
using System.Globalization;
using System.Text;
using System.Text.RegularExpressions;
using System.Windows;
using System.Windows.Automation;

internal static class ComposerBounds
{
    private sealed class AnchorCache
    {
        internal AutomationElement Composer;
        internal AutomationElement Prompt;
        internal AutomationElement ModelName;
        internal AutomationElement PresetVariant;
        internal AutomationElement Agent;
        internal AutomationElement Submit;
        internal AutomationElement SessionRoot;
        internal DateTime NextAnchorRefresh;
        internal DateTime NextMetaRefresh;
        internal DateTime NextOverlayScan;
        internal string SessionId;
        internal string ModelText;
        internal string VariantText;
        internal string AgentText;
        internal string SubmitText;
        internal bool YieldMenu;
        internal Rect Blocked;
    }

    private static readonly Condition ByComposerId = new PropertyCondition(AutomationElement.AutomationIdProperty, "composer");
    private static readonly Condition ByPromptId = new PropertyCondition(AutomationElement.AutomationIdProperty, "prompt");
    private static readonly Condition ByModelNameId = new PropertyCondition(AutomationElement.AutomationIdProperty, "model-name");
    private static readonly Condition ByVariantId = new PropertyCondition(AutomationElement.AutomationIdProperty, "preset-variant");
    private static readonly Condition ByAgentId = new PropertyCondition(AutomationElement.AutomationIdProperty, "agent");
    private static readonly Condition BySubmitId = new PropertyCondition(AutomationElement.AutomationIdProperty, "submit");
    private static readonly Condition BySessionId = new PropertyCondition(AutomationElement.AutomationIdProperty, "session");
    private static readonly Condition ByNavTabsId = new PropertyCondition(AutomationElement.AutomationIdProperty, "nav-tabs-ungrouped-list");

    private static readonly Condition OnScreen = new PropertyCondition(AutomationElement.IsOffscreenProperty, false);
    private static readonly Condition PopupControl = new AndCondition(
        OnScreen,
        new OrCondition(
            new PropertyCondition(AutomationElement.ControlTypeProperty, ControlType.Menu),
            new PropertyCondition(AutomationElement.ControlTypeProperty, ControlType.List),
            new PropertyCondition(AutomationElement.ControlTypeProperty, ControlType.Window)));

    private static readonly Regex SessionIdRegex = new Regex(@"(?:session-content-|scroll-|t-)(ses_[A-Za-z0-9_]+)", RegexOptions.CultureInvariant);
    private static readonly Regex MarkdownBlockIdRegex = new Regex(@"^b\d+$", RegexOptions.CultureInvariant);

    [MTAThread]
    private static void Main(string[] args)
    {
        Console.OutputEncoding = Encoding.UTF8;
        Console.InputEncoding = Encoding.UTF8;
        bool presenceOnly = Array.IndexOf(args, "--presence-only") >= 0;

        IntPtr lastWindow = IntPtr.Zero;
        AutomationElement root = null;
        AnchorCache cache = null;

        string line;
        while ((line = Console.ReadLine()) != null)
        {
            long handle;
            if (!long.TryParse(line.Trim(), NumberStyles.Integer, CultureInfo.InvariantCulture, out handle) || handle == 0)
            {
                Console.WriteLine("null");
                continue;
            }

            var window = new IntPtr(handle);
            var now = DateTime.UtcNow;
            if (window != lastWindow || root == null)
            {
                lastWindow = window;
                cache = new AnchorCache();
                try { root = AutomationElement.FromHandle(window); }
                catch { root = null; }
            }

            if (root == null)
            {
                Console.WriteLine("null");
                continue;
            }

            try
            {
                Rect windowRect = root.Current.BoundingRectangle;
                if (!IsUsableRect(windowRect, 120, 120))
                {
                    Console.WriteLine("null");
                    continue;
                }

                // 1. 定位或刷新 composer 主节点
                Rect composerRect = Rect.Empty;
                bool composerValid = false;
                if (cache.Composer != null && now < cache.NextAnchorRefresh)
                {
                    composerValid = TryReadVisibleRect(cache.Composer, 140, 36, out composerRect);
                }

                if (!composerValid)
                {
                    cache.Composer = FindFirstSafe(root, TreeScope.Descendants, ByComposerId);
                    cache.Prompt = null;
                    cache.ModelName = null;
                    cache.PresetVariant = null;
                    cache.Agent = null;
                    cache.Submit = null;
                    cache.NextAnchorRefresh = now.AddMilliseconds(2200);
                    if (cache.Composer != null)
                    {
                        composerValid = TryReadVisibleRect(cache.Composer, 140, 36, out composerRect);
                    }
                }

                if (!composerValid)
                {
                    // 确认窗口仍存活但当前页面没有 composer（如设置页/自动化页）
                    Console.WriteLine("{\"anchor\":null,\"blocked\":null,\"preview\":false,\"hasComposer\":false}");
                    continue;
                }

                if (presenceOnly)
                {
                    Console.WriteLine("{\"anchor\":null,\"blocked\":null,\"preview\":false,\"hasComposer\":true}");
                    continue;
                }

                // 2. 读取 prompt 草稿（高响应度：只传长度 + 首部40字 + 尾部24字）
                int promptLen = -1;
                string promptHead = null;
                string promptTail = null;
                if (cache.Prompt == null)
                {
                    cache.Prompt = FindFirstSafe(cache.Composer, TreeScope.Descendants, ByPromptId);
                }
                if (cache.Prompt != null)
                {
                    string rawVal;
                    if (TryReadValue(cache.Prompt, out rawVal))
                    {
                        promptLen = rawVal.Length;
                        promptHead = rawVal.Length <= 40 ? rawVal : rawVal.Substring(0, 40);
                        promptTail = rawVal.Length <= 24 ? rawVal : rawVal.Substring(rawVal.Length - 24);
                    }
                    else
                    {
                        cache.Prompt = null;
                    }
                }

                // 3. 读取 submit 按钮状态（极轻，每帧更新以便第一时间感知停止/发送）
                if (cache.Submit == null)
                {
                    cache.Submit = FindFirstSafe(cache.Composer, TreeScope.Descendants, BySubmitId);
                }
                if (cache.Submit != null)
                {
                    string sub;
                    if (TryReadName(cache.Submit, out sub)) cache.SubmitText = sub;
                    else cache.Submit = null;
                }

                // 4. 定期刷新模型、思考档位、智能体与当前活跃 sessionId（每 240ms）
                if (now >= cache.NextMetaRefresh)
                {
                    cache.NextMetaRefresh = now.AddMilliseconds(240);
                    RefreshComposerMeta(root, cache);
                }

                // 5. 定期扫描弹窗/菜单/避让层（每 220ms）
                if (now >= cache.NextOverlayScan)
                {
                    cache.NextOverlayScan = now.AddMilliseconds(220);
                    ScanOverlays(root, windowRect, composerRect, cache);
                }

                // 6. 输出 JSON
                var sb = new StringBuilder(320);
                sb.Append("{\"anchor\":");
                AppendRect(sb, composerRect);
                sb.Append(",\"blocked\":");
                if (!cache.Blocked.IsEmpty) AppendRect(sb, cache.Blocked);
                else sb.Append("null");
                sb.Append(",\"preview\":false,\"hasComposer\":true");
                sb.Append(",\"sessionId\":");
                AppendJsonString(sb, cache.SessionId);
                sb.Append(",\"modelName\":");
                AppendJsonString(sb, cache.ModelText);
                sb.Append(",\"variant\":");
                AppendJsonString(sb, cache.VariantText);
                sb.Append(",\"agent\":");
                AppendJsonString(sb, cache.AgentText);
                sb.Append(",\"submitName\":");
                AppendJsonString(sb, cache.SubmitText);
                sb.Append(",\"promptLen\":");
                sb.Append(promptLen.ToString(CultureInfo.InvariantCulture));
                sb.Append(",\"promptHead\":");
                AppendJsonString(sb, promptHead);
                sb.Append(",\"promptTail\":");
                AppendJsonString(sb, promptTail);
                sb.Append(",\"yieldMenu\":");
                sb.Append(cache.YieldMenu ? "true" : "false");
                sb.Append('}');
                Console.WriteLine(sb.ToString());
            }
            catch (ElementNotAvailableException)
            {
                root = null;
                cache = new AnchorCache();
                Console.WriteLine("null");
            }
            catch
            {
                Console.WriteLine("null");
            }
        }
    }

    private static void RefreshComposerMeta(AutomationElement root, AnchorCache cache)
    {
        if (cache.Composer == null) return;

        if (cache.ModelName == null)
            cache.ModelName = FindFirstSafe(cache.Composer, TreeScope.Descendants, ByModelNameId);
        if (cache.ModelName != null)
        {
            string m;
            if (TryReadName(cache.ModelName, out m)) cache.ModelText = m;
            else cache.ModelName = null;
        }

        if (cache.PresetVariant == null)
            cache.PresetVariant = FindFirstSafe(cache.Composer, TreeScope.Descendants, ByVariantId);
        if (cache.PresetVariant != null)
        {
            string v;
            if (TryReadName(cache.PresetVariant, out v)) cache.VariantText = v;
            else cache.PresetVariant = null;
        }
        else
        {
            cache.VariantText = null;
        }

        if (cache.Agent == null)
            cache.Agent = FindFirstSafe(cache.Composer, TreeScope.Descendants, ByAgentId);
        if (cache.Agent != null)
        {
            string a = ReadElementTextOrFirstChildText(cache.Agent);
            if (a != null) cache.AgentText = a;
            else cache.Agent = null;
        }

        // 解析当前会话 ID：优先查 session 子树下的 session-content-ses_*（不受侧边栏折叠影响）
        string foundSession = null;
        if (cache.SessionRoot == null)
            cache.SessionRoot = FindFirstSafe(root, TreeScope.Descendants, BySessionId);
        if (cache.SessionRoot != null)
        {
            try
            {
                var children = cache.SessionRoot.FindAll(TreeScope.Children, Condition.TrueCondition);
                if (children != null)
                {
                    for (int i = 0; i < children.Count; i++)
                    {
                        string aid = children[i].Current.AutomationId;
                        if (string.IsNullOrEmpty(aid)) continue;
                        var m = SessionIdRegex.Match(aid);
                        if (m.Success)
                        {
                            foundSession = m.Groups[1].Value;
                            break;
                        }
                    }
                }
            }
            catch
            {
                cache.SessionRoot = null;
            }
        }

        // 回退：查侧边栏选中标签页
        if (foundSession == null)
        {
            var nav = FindFirstSafe(root, TreeScope.Descendants, ByNavTabsId);
            if (nav != null)
            {
                try
                {
                    var items = nav.FindAll(TreeScope.Children, new PropertyCondition(AutomationElement.ControlTypeProperty, ControlType.TabItem));
                    for (int i = 0; i < items.Count; i++)
                    {
                        object patObj;
                        if (items[i].TryGetCurrentPattern(SelectionItemPattern.Pattern, out patObj))
                        {
                            var sel = (SelectionItemPattern)patObj;
                            if (sel.Current.IsSelected)
                            {
                                string aid = items[i].Current.AutomationId;
                                var m = SessionIdRegex.Match(aid ?? "");
                                if (m.Success) { foundSession = m.Groups[1].Value; break; }
                            }
                        }
                    }
                }
                catch { }
            }
        }

        cache.SessionId = foundSession;
    }

    private static void ScanOverlays(AutomationElement root, Rect windowRect, Rect composerRect, AnchorCache cache)
    {
        bool yieldMenu = false;
        Rect blocked = Rect.Empty;
        double stageTop = Math.Max(windowRect.Top, composerRect.Top - 270);
        double stageLeft = composerRect.Left;
        double stageRight = composerRect.Right;

        try
        {
            var popups = root.FindAll(TreeScope.Descendants, PopupControl);
            if (popups != null)
            {
                for (int i = 0; i < popups.Count; i++)
                {
                    var el = popups[i];
                    try
                    {
                        string aid = el.Current.AutomationId ?? "";
                        var ct = el.Current.ControlType;
                        // 排除根窗口自身、侧边栏常驻列表，以及聊天正文中的 Markdown 列表块（id="b0"/"b1"...）
                        if (aid == "window" || aid.StartsWith("nav-tabs", StringComparison.OrdinalIgnoreCase) || aid.StartsWith("sidebar", StringComparison.OrdinalIgnoreCase))
                            continue;
                        if (ct == ControlType.List && (MarkdownBlockIdRegex.IsMatch(aid) || IsInsideNonPopupContainer(el)))
                            continue;
                        Rect r = el.Current.BoundingRectangle;
                        if (!IsUsableRect(r, 40, 24)) continue;
                        // 忽略覆盖整窗的内部容器
                        if (ct == ControlType.Window && r.Width >= windowRect.Width - 20 && r.Height >= windowRect.Height - 20)
                            continue;
                        // 判定是否落入输入框上方舞台区（包含斜杠命令菜单、@补全、模型选择面板、审批对话框）
                        bool overlapsStageX = r.Right > stageLeft + 8 && r.Left < stageRight - 8;
                        bool overlapsStageY = r.Bottom > stageTop && r.Top < composerRect.Top + 40;
                        if (overlapsStageX && overlapsStageY)
                        {
                            yieldMenu = true;
                            break;
                        }
                    }
                    catch { }
                }
            }
        }
        catch { }

        cache.YieldMenu = yieldMenu;
        cache.Blocked = blocked;
    }

    private static bool IsInsideNonPopupContainer(AutomationElement el)
    {
        try
        {
            var walker = TreeWalker.ControlViewWalker;
            var cur = el;
            for (int depth = 0; depth < 14 && cur != null; depth++)
            {
                cur = walker.GetParent(cur);
                if (cur == null) break;
                string pid = cur.Current.AutomationId ?? "";
                if (pid == "timeline" || pid == "timeline-area" || pid == "timeline-stack"
                    || pid.StartsWith("scroll-", StringComparison.OrdinalIgnoreCase)
                    || pid.StartsWith("sidebar", StringComparison.OrdinalIgnoreCase)
                    || pid.StartsWith("nav-tabs", StringComparison.OrdinalIgnoreCase))
                    return true;
                if (pid == "window" || pid == "window-body" || pid == "rune-frame")
                    return false;
            }
        }
        catch { }
        return false;
    }

    private static AutomationElement FindFirstSafe(AutomationElement parent, TreeScope scope, Condition cond)
    {
        try { return parent.FindFirst(scope, cond); }
        catch { return null; }
    }

    private static bool TryReadVisibleRect(AutomationElement el, double minW, double minH, out Rect rect)
    {
        rect = Rect.Empty;
        try
        {
            if (el.Current.IsOffscreen) return false;
            Rect r = el.Current.BoundingRectangle;
            if (!IsUsableRect(r, minW, minH)) return false;
            rect = r;
            return true;
        }
        catch { return false; }
    }

    private static bool IsUsableRect(Rect r, double minW, double minH)
    {
        return !r.IsEmpty
            && !double.IsInfinity(r.X) && !double.IsInfinity(r.Y)
            && !double.IsInfinity(r.Width) && !double.IsInfinity(r.Height)
            && !double.IsNaN(r.X) && !double.IsNaN(r.Y)
            && !double.IsNaN(r.Width) && !double.IsNaN(r.Height)
            && r.Width >= minW && r.Height >= minH;
    }

    private static bool TryReadName(AutomationElement el, out string value)
    {
        value = null;
        try
        {
            value = el.Current.Name ?? "";
            return true;
        }
        catch { return false; }
    }

    private static bool TryReadValue(AutomationElement el, out string value)
    {
        value = null;
        try
        {
            object patObj;
            if (el.TryGetCurrentPattern(ValuePattern.Pattern, out patObj))
            {
                value = ((ValuePattern)patObj).Current.Value ?? "";
                return true;
            }
            return false;
        }
        catch { return false; }
    }

    private static string ReadElementTextOrFirstChildText(AutomationElement el)
    {
        try
        {
            var textChild = el.FindFirst(TreeScope.Descendants, new PropertyCondition(AutomationElement.ControlTypeProperty, ControlType.Text));
            if (textChild != null)
            {
                string childName = textChild.Current.Name;
                if (!string.IsNullOrEmpty(childName)) return childName;
            }
            return el.Current.Name ?? "";
        }
        catch { return null; }
    }

    private static void AppendRect(StringBuilder sb, Rect r)
    {
        sb.Append('[');
        sb.Append(Math.Round(r.X).ToString(CultureInfo.InvariantCulture));
        sb.Append(',');
        sb.Append(Math.Round(r.Y).ToString(CultureInfo.InvariantCulture));
        sb.Append(',');
        sb.Append(Math.Round(r.Width).ToString(CultureInfo.InvariantCulture));
        sb.Append(',');
        sb.Append(Math.Round(r.Height).ToString(CultureInfo.InvariantCulture));
        sb.Append(']');
    }

    private static void AppendJsonString(StringBuilder sb, string s)
    {
        if (s == null) { sb.Append("null"); return; }
        sb.Append('"');
        for (int i = 0; i < s.Length; i++)
        {
            char c = s[i];
            switch (c)
            {
                case '"': sb.Append("\\\""); break;
                case '\\': sb.Append("\\\\"); break;
                case '\b': sb.Append("\\b"); break;
                case '\f': sb.Append("\\f"); break;
                case '\n': sb.Append("\\n"); break;
                case '\r': sb.Append("\\r"); break;
                case '\t': sb.Append("\\t"); break;
                default:
                    if (c < 0x20) sb.AppendFormat(CultureInfo.InvariantCulture, "\\u{0:x4}", (int)c);
                    else sb.Append(c);
                    break;
            }
        }
        sb.Append('"');
    }
}