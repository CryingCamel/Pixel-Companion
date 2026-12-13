// SPDX-License-Identifier: GPL-3.0-only
using System;
using System.Collections.Generic;
using System.Globalization;
using System.Runtime.InteropServices;
using System.Text;
using System.Text.RegularExpressions;
using System.Windows;
using System.Windows.Automation;

internal static class ComposerBounds
{
    private delegate bool EnumWindowsProc(IntPtr hWnd, IntPtr lParam);

    [StructLayout(LayoutKind.Sequential)]
    private struct RECT
    {
        public int Left, Top, Right, Bottom;
    }

    [DllImport("user32.dll")]
    private static extern bool SetProcessDpiAwarenessContext(IntPtr dpiContext);

    [DllImport("user32.dll")]
    private static extern bool SetProcessDPIAware();

    [DllImport("user32.dll")]
    private static extern uint GetDpiForWindow(IntPtr hWnd);

    [DllImport("user32.dll")]
    private static extern uint GetWindowThreadProcessId(IntPtr hWnd, out uint processId);

    [DllImport("user32.dll")]
    private static extern bool EnumWindows(EnumWindowsProc lpEnumFunc, IntPtr lParam);

    [DllImport("user32.dll")]
    private static extern bool IsWindowVisible(IntPtr hWnd);

    [DllImport("user32.dll")]
    private static extern bool GetWindowRect(IntPtr hWnd, out RECT lpRect);

    [DllImport("user32.dll", CharSet = CharSet.Unicode)]
    private static extern int GetClassNameW(IntPtr hWnd, StringBuilder lpClassName, int nMaxCount);

    private sealed class AnchorCache
    {
        internal AutomationElement Surface;
        internal AutomationElement Edit;
        internal AutomationElement SubmitButton;
        internal DateTime NextAnchorRefresh;
        internal DateTime NextMetaRefresh;
        internal DateTime NextOverlayScan;
        internal string ThreadTitle;
        internal string ModelText;
        internal string VariantText;
        internal string SubmitText;
        internal double ToolbarBottom;
        internal double ToolbarLeft;
        internal double ToolbarRight;
        internal double TopExtraOffset;
        internal double MainListBottom;
        internal double SidebarRight;
        internal double LastEditTop;
        internal double LastEditHeight;
        internal bool YieldMenu;
        internal Rect Blocked;
    }

    private static readonly Condition OnScreen = new PropertyCondition(AutomationElement.IsOffscreenProperty, false);
    private static readonly Condition ByEdit = new AndCondition(
        OnScreen,
        new PropertyCondition(AutomationElement.ControlTypeProperty, ControlType.Edit));

    private static readonly Regex PromptNameRe = new Regex(
        @"输入消息|发送消息|发消息|询问|问点什么|说点什么|聊点什么|随便说|有什么想法|type a message|send a message|ask anything|say something|message\b|ask\b|prompt",
        RegexOptions.IgnoreCase | RegexOptions.CultureInvariant);
    private static readonly Regex SearchNameRe = new Regex(
        @"搜索|查找|筛选|search|filter|find\b",
        RegexOptions.IgnoreCase | RegexOptions.CultureInvariant);
    private static readonly Regex ModelBtnRe = new Regex(
        @"^(?:model|模型)\s*[:：]|claude|gemini|gpt|deepseek|qwen|kimi|grok|sonnet|opus|haiku|minimax|glm|llama|mistral|doubao|hunyuan|codex|\bo[134](?:-mini)?\b",
        RegexOptions.IgnoreCase | RegexOptions.CultureInvariant);
    private static readonly Regex VariantBtnRe = new Regex(
        @"推理|思考|深度|reasoning|thinking|effort|xhigh|high|medium|low|minimal|max",
        RegexOptions.IgnoreCase | RegexOptions.CultureInvariant);
    private static readonly Regex StopBtnRe = new Regex(
        @"^(?:停止生成|停止|中断|取消生成|stop(?:\s+generating)?|cancel|abort)$",
        RegexOptions.IgnoreCase | RegexOptions.CultureInvariant);
    private static readonly Regex SubmitBtnRe = new Regex(
        @"^(?:停止生成|停止|中断|取消生成|发送消息|发送|插话|提交|stop(?:\s+generating)?|cancel|abort|send(?:\s+message)?|steer|submit)$",
        RegexOptions.IgnoreCase | RegexOptions.CultureInvariant);
    private static readonly Regex ApprovalBtnRe = new Regex(
        @"^(?:允许|批准|同意|始终允许|总是允许|仅此一次|本次允许|拒绝|拒绝本次|approve|allow(?:\s+once|\s+always)?|deny|reject)$",
        RegexOptions.IgnoreCase | RegexOptions.CultureInvariant);
    private static readonly Regex TitlePrefixRe = new Regex(
        @"^(?:进行中|工作中|生成中|思考中|working|running|generating)\s*[·•\-:]\s*",
        RegexOptions.IgnoreCase | RegexOptions.CultureInvariant);
    private static readonly Regex TitleSuffixRe = new Regex(
        @"\s*[—–\-]\s*Alma\s*$",
        RegexOptions.IgnoreCase | RegexOptions.CultureInvariant);

    private static void EnablePerMonitorDpi()
    {
        try
        {
            // DPI_AWARENESS_CONTEXT_PER_MONITOR_AWARE_V2 = -4
            if (SetProcessDpiAwarenessContext(new IntPtr(-4))) return;
        }
        catch { }
        try { SetProcessDPIAware(); } catch { }
    }

    private static double GetWindowScale(IntPtr hwnd)
    {
        try
        {
            uint dpi = GetDpiForWindow(hwnd);
            if (dpi >= 72 && dpi <= 480) return dpi / 96.0;
        }
        catch { }
        return 1.0;
    }

    [MTAThread]
    private static void Main(string[] args)
    {
        EnablePerMonitorDpi();
        Console.OutputEncoding = Encoding.UTF8;
        Console.InputEncoding = Encoding.UTF8;
        bool presenceOnly = Array.IndexOf(args, "--presence-only") >= 0;

        IntPtr lastWindow = IntPtr.Zero;
        uint lastPid = 0;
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
                GetWindowThreadProcessId(window, out lastPid);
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
                if (!IsUsableRect(windowRect, 180, 160))
                {
                    Console.WriteLine("null");
                    continue;
                }

                double scale = GetWindowScale(window);

                // 1. 定位或验证主聊天输入框 Edit（不再周期性强行丢弃仍然有效的锚点）
                Rect editRect = Rect.Empty;
                bool editValid = false;
                if (cache.Edit != null)
                {
                    editValid = TryReadVisibleRect(cache.Edit, 130 * scale, 26 * scale, out editRect);
                    if (editValid && !IsRectInsideWindow(editRect, windowRect))
                    {
                        editValid = false;
                    }
                }

                if (!editValid)
                {
                    cache.Surface = ResolveSurface(root, lastPid);
                    cache.Edit = FindPrimaryComposerEdit(root, cache.Surface, windowRect, scale, out editRect);
                    cache.SubmitButton = null;
                    cache.NextAnchorRefresh = now.AddMilliseconds(4000);
                    cache.NextMetaRefresh = DateTime.MinValue;
                    editValid = cache.Edit != null && !editRect.IsEmpty;
                }
                else if (now >= cache.NextAnchorRefresh)
                {
                    cache.NextAnchorRefresh = now.AddMilliseconds(4000);
                    var refreshedSurface = ResolveSurface(root, lastPid);
                    if (refreshedSurface != null) cache.Surface = refreshedSurface;
                    Rect nextEditRect;
                    var nextEdit = FindPrimaryComposerEdit(root, cache.Surface, windowRect, scale, out nextEditRect);
                    if (nextEdit != null && !nextEditRect.IsEmpty)
                    {
                        cache.Edit = nextEdit;
                        editRect = nextEditRect;
                    }
                }

                if (!editValid)
                {
                    Console.WriteLine("{\"anchor\":null,\"blocked\":null,\"preview\":false,\"hasComposer\":false}");
                    continue;
                }

                if (presenceOnly)
                {
                    Console.WriteLine("{\"anchor\":null,\"blocked\":null,\"preview\":false,\"hasComposer\":true}");
                    continue;
                }

                // 2. 读取 prompt 草稿（低开销，每帧更新）
                int promptLen = -1;
                string promptHead = null;
                string promptTail = null;
                string rawVal;
                if (TryReadValue(cache.Edit, out rawVal))
                {
                    // 防止 placeholder 误算为草稿
                    string editName;
                    if (TryReadName(cache.Edit, out editName) && rawVal == editName && PromptNameRe.IsMatch(editName))
                    {
                        rawVal = "";
                    }
                    promptLen = rawVal.Length;
                    promptHead = rawVal.Length <= 40 ? rawVal : rawVal.Substring(0, 40);
                    promptTail = rawVal.Length <= 24 ? rawVal : rawVal.Substring(rawVal.Length - 24);
                }

                // 3. 轻量刷新缓存的发送/停止按钮（每帧）
                if (cache.SubmitButton != null)
                {
                    string sub;
                    if (TryReadName(cache.SubmitButton, out sub) && SubmitBtnRe.IsMatch(sub.Trim()))
                    {
                        cache.SubmitText = sub.Trim();
                    }
                    else
                    {
                        cache.SubmitButton = null;
                    }
                }

                // 4. 高频单趟扫描工具栏元数据、卡片顶部附件条、会话标题与 MyGoSurface 内弹层（每 60ms 或 Edit 变化时立即刷新）
                bool editGeometryChanged = Math.Abs(editRect.Top - cache.LastEditTop) > 2.0
                    || Math.Abs(editRect.Height - cache.LastEditHeight) > 2.0;
                bool surfaceYield = false;
                bool refreshedSurfaceMeta = false;
                if (editGeometryChanged || now >= cache.NextMetaRefresh)
                {
                    cache.LastEditTop = editRect.Top;
                    cache.LastEditHeight = editRect.Height;
                    cache.NextMetaRefresh = now.AddMilliseconds(60);
                    surfaceYield = RefreshSurfaceMetaAndOverlays(root, cache, windowRect, editRect, scale);
                    refreshedSurfaceMeta = true;
                }

                // 5. 计算输入框卡片真实矩形（含顶部附件/引用条、左右外扩 10 DIP 卡片边框，并避让左侧边栏与主消息列表）
                double topPadding = cache.TopExtraOffset > 0.5
                    ? Math.Round(10.0 * scale) + cache.TopExtraOffset
                    : Math.Round(8.0 * scale);
                double sidePadding = Math.Round(10.0 * scale);
                double minLeftBound = cache.SidebarRight > 0
                    ? Math.Max(windowRect.Left, cache.SidebarRight + Math.Round(4.0 * scale))
                    : windowRect.Left;
                double rawLeft = cache.ToolbarLeft > 0 ? Math.Min(editRect.Left, cache.ToolbarLeft) : editRect.Left;
                double rawRight = cache.ToolbarRight > 0 ? Math.Max(editRect.Right, cache.ToolbarRight) : editRect.Right;
                double cardLeft = Math.Max(minLeftBound, rawLeft - sidePadding);
                double cardRight = Math.Min(windowRect.Right, rawRight + sidePadding);
                double cardTop = Math.Max(windowRect.Top, editRect.Top - topPadding);
                if (cache.MainListBottom > 0 && cache.MainListBottom < editRect.Top)
                {
                    // 仅在卡片内容上方存在主消息列表时，不向上越过消息区底边
                    double listFloor = cache.MainListBottom + Math.Round(2.0 * scale);
                    if (cardTop < listFloor && listFloor < editRect.Top - cache.TopExtraOffset)
                    {
                        cardTop = listFloor;
                    }
                }
                double cardBottom = Math.Max(editRect.Bottom, cache.ToolbarBottom);
                Rect composerRect = new Rect(
                    cardLeft,
                    cardTop,
                    Math.Max(editRect.Width, cardRight - cardLeft),
                    Math.Max(editRect.Height + topPadding, cardBottom - cardTop));

                // 6. 定期扫描同进程弹出顶层窗口避让（每 160ms）
                if (now >= cache.NextOverlayScan)
                {
                    cache.NextOverlayScan = now.AddMilliseconds(160);
                    bool topWindowYield = ScanFlyoutWindows(window, lastPid, windowRect, composerRect, scale);
                    cache.YieldMenu = topWindowYield || (refreshedSurfaceMeta ? surfaceYield : cache.YieldMenu);
                    cache.Blocked = Rect.Empty;
                }
                else if (refreshedSurfaceMeta && surfaceYield)
                {
                    cache.YieldMenu = true;
                }

                // 7. 输出 JSON
                var sb = new StringBuilder(340);
                sb.Append("{\"anchor\":");
                AppendRect(sb, composerRect);
                sb.Append(",\"blocked\":");
                if (!cache.Blocked.IsEmpty) AppendRect(sb, cache.Blocked);
                else sb.Append("null");
                sb.Append(",\"preview\":false,\"hasComposer\":true");
                sb.Append(",\"threadTitle\":");
                AppendJsonString(sb, cache.ThreadTitle);
                sb.Append(",\"modelName\":");
                AppendJsonString(sb, cache.ModelText);
                sb.Append(",\"variant\":");
                AppendJsonString(sb, cache.VariantText);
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

    private static AutomationElement ResolveSurface(AutomationElement root, uint mainPid)
    {
        AutomationElement fallbackPane = null;
        try
        {
            var child = TreeWalker.RawViewWalker.GetFirstChild(root);
            int guard = 0;
            while (child != null && guard++ < 24)
            {
                try
                {
                    string cls = child.Current.ClassName ?? "";
                    int childPid = child.Current.ProcessId;
                    // 严格跳过浮窗自身（Chrome_WidgetWin_1）及其他进程的 Owned Window
                    if (cls == "MyGoSurface")
                    {
                        return child;
                    }
                    if (fallbackPane == null
                        && (mainPid == 0 || childPid == (int)mainPid)
                        && !cls.StartsWith("Chrome_WidgetWin", StringComparison.Ordinal)
                        && child.Current.ControlType == ControlType.Pane)
                    {
                        fallbackPane = child;
                    }
                }
                catch { }
                child = TreeWalker.RawViewWalker.GetNextSibling(child);
            }
        }
        catch { }
        return fallbackPane ?? root;
    }

    private static AutomationElement FindPrimaryComposerEdit(
        AutomationElement root,
        AutomationElement surface,
        Rect windowRect,
        double scale,
        out Rect bestRect)
    {
        bestRect = Rect.Empty;
        var candidates = new List<AutomationElement>();
        var directButtons = new List<Rect>();

        // 优先只扫描 MyGoSurface 的直接子节点，避开聊天消息列表深层遍历
        if (surface != null)
        {
            try
            {
                var child = TreeWalker.RawViewWalker.GetFirstChild(surface);
                int guard = 0;
                while (child != null && guard++ < 400)
                {
                    try
                    {
                        var ct = child.Current.ControlType;
                        if (ct == ControlType.Edit && !child.Current.IsOffscreen)
                        {
                            candidates.Add(child);
                        }
                        else if (ct == ControlType.Button && !child.Current.IsOffscreen)
                        {
                            Rect br = child.Current.BoundingRectangle;
                            if (IsUsableRect(br, 14 * scale, 14 * scale)) directButtons.Add(br);
                        }
                    }
                    catch { }
                    child = TreeWalker.RawViewWalker.GetNextSibling(child);
                }
            }
            catch { }
        }

        // 若直接子层未找到，兜底用 Descendants 搜 Edit
        if (candidates.Count == 0)
        {
            try
            {
                var all = root.FindAll(TreeScope.Descendants, ByEdit);
                if (all != null)
                {
                    for (int i = 0; i < all.Count; i++) candidates.Add(all[i]);
                }
            }
            catch { }
        }

        AutomationElement best = null;
        double bestScore = double.NegativeInfinity;
        double minW = 140 * scale;
        double minH = 26 * scale;
        double maxH = 560 * scale;

        foreach (var el in candidates)
        {
            Rect r;
            if (!TryReadVisibleRect(el, minW, minH, out r)) continue;
            if (r.Height > maxH) continue;
            if (!IsRectInsideWindow(r, windowRect)) continue;

            string name = "";
            TryReadName(el, out name);
            if (SearchNameRe.IsMatch(name)) continue;

            // 统计紧贴 Edit 下方的聊天工具栏按钮数量（结构强特征）
            int toolbarButtons = 0;
            double bandTop = r.Bottom - 8 * scale;
            double bandBottom = r.Bottom + 80 * scale;
            double bandLeft = r.Left - 24 * scale;
            double bandRight = r.Right + 24 * scale;
            foreach (var br in directButtons)
            {
                if (br.Top >= bandTop && br.Bottom <= bandBottom && br.Left >= bandLeft && br.Right <= bandRight)
                {
                    toolbarButtons++;
                }
            }

            bool nameLooksPrompt = PromptNameRe.IsMatch(name);
            // 既没有下方工具栏按钮也不像消息框的（例如设置页文本框），直接排除
            if (toolbarButtons < 2 && !nameLooksPrompt) continue;

            double score = 0;
            if (nameLooksPrompt) score += 200;
            score += Math.Min(toolbarButtons, 8) * 35;
            score += r.Width / scale * 0.25;
            score += (r.Top - windowRect.Top) / Math.Max(1.0, windowRect.Height) * 60;

            if (score > bestScore)
            {
                bestScore = score;
                best = el;
                bestRect = r;
            }
        }

        return best;
    }

    private static bool RefreshSurfaceMetaAndOverlays(
        AutomationElement root,
        AnchorCache cache,
        Rect windowRect,
        Rect editRect,
        double scale)
    {
        string foundModel = null;
        string foundVariant = null;
        string foundSubmit = null;
        AutomationElement foundSubmitEl = null;
        string foundStop = null;
        AutomationElement foundStopEl = null;
        double submitRight = double.NegativeInfinity;
        double toolbarBottom = editRect.Bottom;
        double toolbarLeft = editRect.Left;
        double toolbarRight = editRect.Right;
        double mainListBottom = 0;
        double sidebarRight = 0;
        string breadcrumbTitle = null;
        double slashRight = double.NaN;
        double slashMidY = double.NaN;
        var topTexts = new List<Tuple<Rect, string>>();
        var directLists = new List<Rect>();
        var aboveCandidates = new List<Rect>();
        var approvalButtons = new List<Rect>();
        bool yieldMenu = false;

        double tbTop = editRect.Bottom - 8 * scale;
        double tbBottom = editRect.Bottom + 84 * scale;
        double tbLeft = editRect.Left - 24 * scale;
        double tbRight = editRect.Right + 24 * scale;
        double headerLimitY = windowRect.Top + 76 * scale;
        double aboveMinY = Math.Max(headerLimitY, editRect.Top - 260 * scale);
        double aboveMaxY = editRect.Top + 8 * scale;
        double stageTop = Math.Max(windowRect.Top, editRect.Top - 276 * scale);
        double stageLeft = editRect.Left;
        double stageRight = editRect.Right;
        double stageBottom = editRect.Top + 34 * scale;

        if (cache.Surface != null)
        {
            try
            {
                var child = TreeWalker.RawViewWalker.GetFirstChild(cache.Surface);
                int guard = 0;
                while (child != null && guard++ < 400)
                {
                    try
                    {
                        if (child.Current.IsOffscreen) { child = TreeWalker.RawViewWalker.GetNextSibling(child); continue; }
                        var ct = child.Current.ControlType;
                        Rect r = child.Current.BoundingRectangle;

                        // 记录位于 Edit 上方、输入框卡片内部的候选元素（附件图片/文件芯片/引用条等）
                        // 严格排除 ControlType.Pane（框外快捷追问胶囊栏等独立面板）与 List/Edit
                        if (ct != ControlType.List && ct != ControlType.Edit && ct != ControlType.Pane
                            && IsUsableRect(r, 16 * scale, 14 * scale))
                        {
                            if (r.Top >= aboveMinY && r.Bottom <= aboveMaxY
                                && r.Left >= editRect.Left - 8 * scale && r.Right <= editRect.Right + 8 * scale
                                && r.Height <= 180 * scale)
                            {
                                aboveCandidates.Add(r);
                            }
                        }

                        if (ct == ControlType.Button && IsUsableRect(r, 14 * scale, 14 * scale))
                        {
                            string name = (child.Current.Name ?? "").Trim();
                            if (r.Top >= tbTop && r.Bottom <= tbBottom && r.Left >= tbLeft && r.Right <= tbRight)
                            {
                                if (r.Bottom > toolbarBottom) toolbarBottom = r.Bottom;
                                if (r.Left < toolbarLeft) toolbarLeft = r.Left;
                                if (r.Right > toolbarRight) toolbarRight = r.Right;
                                if (!string.IsNullOrEmpty(name))
                                {
                                    if (foundModel == null && ModelBtnRe.IsMatch(name))
                                    {
                                        foundModel = StripModelPrefix(name);
                                    }
                                    else if (foundVariant == null && VariantBtnRe.IsMatch(name) && !SubmitBtnRe.IsMatch(name))
                                    {
                                        foundVariant = name;
                                    }
                                    // 停止生成按钮优先级绝对高于右侧的插话/发送按钮
                                    if (StopBtnRe.IsMatch(name))
                                    {
                                        foundStop = name;
                                        foundStopEl = child;
                                    }
                                    else if (SubmitBtnRe.IsMatch(name) && r.Right >= submitRight)
                                    {
                                        submitRight = r.Right;
                                        foundSubmit = name;
                                        foundSubmitEl = child;
                                    }
                                }
                            }
                            else if (!string.IsNullOrEmpty(name) && ApprovalBtnRe.IsMatch(name))
                            {
                                approvalButtons.Add(r);
                            }
                        }
                        else if (ct == ControlType.Text && IsUsableRect(r, 2, 10 * scale) && r.Bottom <= headerLimitY)
                        {
                            string txt = (child.Current.Name ?? "").Trim();
                            if (txt == "/")
                            {
                                slashRight = r.Right;
                                slashMidY = r.Top + r.Height * 0.5;
                            }
                            else if (!string.IsNullOrEmpty(txt) && txt != "·")
                            {
                                topTexts.Add(Tuple.Create(r, txt));
                            }
                        }
                        else if (!yieldMenu && (ct == ControlType.Menu || ct == ControlType.Window) && IsUsableRect(r, 40 * scale, 24 * scale))
                        {
                            if (r.Width < windowRect.Width - 20 || r.Height < windowRect.Height - 20)
                            {
                                bool overlapsX = r.Right > stageLeft + 8 && r.Left < stageRight - 8;
                                bool overlapsY = r.Bottom > stageTop && r.Top < stageBottom;
                                if (overlapsX && overlapsY) yieldMenu = true;
                            }
                        }
                        else if (ct == ControlType.List && IsUsableRect(r, 40 * scale, 24 * scale))
                        {
                            directLists.Add(r);
                            // 识别左侧边栏列表右边界，防止输入框外扩越界
                            if (r.Left < windowRect.Left + 120 * scale && r.Width < 520 * scale && r.Height > windowRect.Height * 0.45)
                            {
                                if (r.Right <= editRect.Left + 8 * scale && r.Right > sidebarRight) sidebarRight = r.Right;
                            }
                            // 识别主聊天消息列表底边（位于 Edit 上方且水平覆盖输入框）
                            bool coversComposerX = r.Left <= editRect.Left + 24 * scale && r.Right >= editRect.Right - 24 * scale;
                            if (coversComposerX && r.Height > windowRect.Height * 0.28 && r.Bottom <= editRect.Top + 12 * scale)
                            {
                                if (r.Bottom > mainListBottom) mainListBottom = r.Bottom;
                            }
                        }
                    }
                    catch { }
                    child = TreeWalker.RawViewWalker.GetNextSibling(child);
                }
            }
            catch { }
        }

        // 从 Edit.Top 逐层向上聚合输入框卡片内部的附件条/图片缩略图/引用条：
        // 首行紧贴 Edit.Top（实测约 8px，阈值 <= 11 DIP），且当存在主消息列表时必须在其下方留出边框余量（>= 6 DIP），
        // 避免误吃框外快捷追问胶囊条（Pane，距 Edit.Top 21px 且紧贴 MainListBottom）或新对话欢迎语
        double cardContentTop = editRect.Top;
        double topFloor = mainListBottom > 0 ? mainListBottom + 6 * scale : aboveMinY;
        double firstRowMaxGap = 11 * scale;
        double stackedRowMaxGap = 13 * scale;
        if (aboveCandidates.Count > 0)
        {
            bool grew = true;
            int passes = 0;
            while (grew && passes++ < 6)
            {
                grew = false;
                double gapLimit = passes == 1 ? firstRowMaxGap : stackedRowMaxGap;
                foreach (var r in aboveCandidates)
                {
                    if (r.Top < topFloor) continue;
                    if (r.Top < cardContentTop && r.Bottom >= cardContentTop - gapLimit)
                    {
                        cardContentTop = r.Top;
                        grew = true;
                    }
                }
            }
        }
        double topExtraOffset = Math.Max(0, editRect.Top - cardContentTop);
        double effectiveCardTop = cardContentTop - (topExtraOffset > 0.5 ? 10 * scale : 8 * scale);
        double effectiveStageTop = Math.Max(windowRect.Top, effectiveCardTop - 270 * scale);
        double effectiveStageBottom = effectiveCardTop + 34 * scale;

        // 检查悬浮小列表（兼容新对话 1 个常驻列表与历史对话 2 个常驻列表）
        if (!yieldMenu && directLists.Count > 0)
        {
            foreach (var r in directLists)
            {
                if (r.Height > windowRect.Height * 0.55) continue;
                if (r.Left < windowRect.Left + 440 * scale && r.Width < 460 * scale && r.Height > windowRect.Height * 0.4) continue;
                bool overlapsX = r.Right > stageLeft + 8 && r.Left < stageRight - 8;
                bool overlapsY = r.Bottom > effectiveStageTop && r.Top < effectiveStageBottom;
                if (overlapsX && overlapsY)
                {
                    yieldMenu = true;
                    break;
                }
            }
        }

        // 若输入框上方舞台区出现审批/权限按钮（允许/拒绝/Approve/Deny），主动半透明并穿透让位
        if (!yieldMenu && approvalButtons.Count > 0)
        {
            foreach (var r in approvalButtons)
            {
                bool overlapsX = r.Right > stageLeft + 8 && r.Left < stageRight - 8;
                bool overlapsY = r.Bottom > effectiveStageTop && r.Top < effectiveStageBottom;
                if (overlapsX && overlapsY)
                {
                    yieldMenu = true;
                    break;
                }
            }
        }

        if (!double.IsNaN(slashRight))
        {
            double bestDist = double.PositiveInfinity;
            foreach (var item in topTexts)
            {
                var r = item.Item1;
                if (r.Left >= slashRight - 4 && r.Left <= slashRight + 40 * scale && Math.Abs((r.Top + r.Height * 0.5) - slashMidY) <= 18 * scale)
                {
                    double d = r.Left - slashRight;
                    if (d < bestDist)
                    {
                        bestDist = d;
                        breadcrumbTitle = item.Item2;
                    }
                }
            }
        }

        if (string.IsNullOrEmpty(breadcrumbTitle))
        {
            string winTitle;
            if (TryReadName(root, out winTitle) && !string.IsNullOrEmpty(winTitle))
            {
                breadcrumbTitle = CleanWindowTitle(winTitle);
            }
        }

        cache.ModelText = foundModel;
        cache.VariantText = foundVariant;
        cache.SubmitText = foundStop ?? foundSubmit;
        cache.SubmitButton = foundStopEl ?? foundSubmitEl;
        cache.ToolbarBottom = toolbarBottom;
        cache.ToolbarLeft = toolbarLeft;
        cache.ToolbarRight = toolbarRight;
        cache.MainListBottom = mainListBottom;
        cache.SidebarRight = sidebarRight;
        cache.ThreadTitle = string.IsNullOrEmpty(breadcrumbTitle) ? null : breadcrumbTitle;
        cache.TopExtraOffset = topExtraOffset;
        return yieldMenu;
    }

    private static bool ScanFlyoutWindows(
        IntPtr mainHwnd,
        uint mainPid,
        Rect windowRect,
        Rect composerRect,
        double scale)
    {
        if (mainPid == 0) return false;
        bool yieldMenu = false;
        double stageTop = Math.Max(windowRect.Top, composerRect.Top - 270 * scale);
        double stageLeft = composerRect.Left;
        double stageRight = composerRect.Right;

        // 扫描同进程下其他可见的弹出顶层窗口（如 MyGoFlyoutShadow 下拉菜单/模型选择/斜杠面板）
        var clsBuf = new StringBuilder(64);
        EnumWindows((hWnd, _) =>
        {
            if (hWnd == mainHwnd) return true;
            uint pid;
            GetWindowThreadProcessId(hWnd, out pid);
            if (pid != mainPid || !IsWindowVisible(hWnd)) return true;
            RECT wr;
            if (!GetWindowRect(hWnd, out wr)) return true;
            double w = wr.Right - wr.Left;
            double h = wr.Bottom - wr.Top;
            if (w < 36 * scale || h < 24 * scale) return true;
            // 忽略全屏或与主窗口同尺寸的附属窗口
            if (w >= windowRect.Width - 20 && h >= windowRect.Height - 20) return true;
            clsBuf.Clear();
            GetClassNameW(hWnd, clsBuf, clsBuf.Capacity);
            string cls = clsBuf.ToString();
            if (cls == "MyGoFlyoutShadow" || cls == "MyGoWindow" || cls.StartsWith("MyGo", StringComparison.Ordinal))
            {
                bool overlapsX = wr.Right > stageLeft + 8 && wr.Left < stageRight - 8;
                bool overlapsY = wr.Bottom > stageTop && wr.Top < composerRect.Top + 40 * scale;
                if (overlapsX && overlapsY)
                {
                    yieldMenu = true;
                    return false;
                }
            }
            return true;
        }, IntPtr.Zero);

        return yieldMenu;
    }

    private static string StripModelPrefix(string name)
    {
        if (string.IsNullOrEmpty(name)) return name;
        int colon = name.IndexOf(':');
        if (colon < 0) colon = name.IndexOf('：');
        if (colon >= 0 && colon < 10)
        {
            string prefix = name.Substring(0, colon).Trim();
            if (prefix.Equals("model", StringComparison.OrdinalIgnoreCase) || prefix == "模型")
            {
                return name.Substring(colon + 1).Trim();
            }
        }
        return name;
    }

    private static string CleanWindowTitle(string title)
    {
        string s = TitleSuffixRe.Replace(title.Trim(), "");
        s = TitlePrefixRe.Replace(s.Trim(), "");
        s = s.Trim();
        if (s.Equals("Alma", StringComparison.OrdinalIgnoreCase)) return null;
        return s;
    }

    private static bool IsRectInsideWindow(Rect r, Rect win)
    {
        return r.Left >= win.Left - 8 && r.Right <= win.Right + 8
            && r.Top >= win.Top - 8 && r.Bottom <= win.Bottom + 8;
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
