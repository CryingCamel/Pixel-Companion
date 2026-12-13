// SPDX-License-Identifier: GPL-3.0-only
using System;
using System.Diagnostics;
using System.IO;
using System.Linq;
using System.Runtime.InteropServices;
using System.Text;
using System.Threading;

internal static class FollowAlma
{
    private delegate bool EnumWindowsProc(IntPtr hWnd, IntPtr lParam);

    [DllImport("user32.dll")]
    private static extern bool EnumWindows(EnumWindowsProc lpEnumFunc, IntPtr lParam);

    [DllImport("user32.dll")]
    private static extern bool IsWindowVisible(IntPtr hWnd);

    [DllImport("user32.dll")]
    private static extern IntPtr GetWindow(IntPtr hWnd, uint uCmd);

    [DllImport("user32.dll")]
    private static extern uint GetWindowThreadProcessId(IntPtr hWnd, out uint processId);

    [DllImport("user32.dll", CharSet = CharSet.Unicode)]
    private static extern int GetClassNameW(IntPtr hWnd, StringBuilder lpClassName, int nMaxCount);

    private static bool IsAlmaExecutable(Process process)
    {
        try
        {
            string image = process.MainModule.FileName;
            string executable = Path.GetFileName(image);
            return executable.Equals("Alma.exe", StringComparison.OrdinalIgnoreCase);
        }
        catch (InvalidOperationException) { return false; }
        catch (System.ComponentModel.Win32Exception) { return false; }
    }

    private static IntPtr FindVisibleMainWindow(uint pid)
    {
        IntPtr found = IntPtr.Zero;
        var sb = new StringBuilder(64);
        EnumWindows((hWnd, _) =>
        {
            uint winPid;
            GetWindowThreadProcessId(hWnd, out winPid);
            if (winPid != pid) return true;
            if (!IsWindowVisible(hWnd)) return true;
            if (GetWindow(hWnd, 4) != IntPtr.Zero) return true; // GW_OWNER
            sb.Clear();
            int len = GetClassNameW(hWnd, sb, sb.Capacity);
            if (len > 0 && sb.ToString().Equals("MyGoWindow", StringComparison.Ordinal))
            {
                found = hWnd;
                return false;
            }
            return true;
        }, IntPtr.Zero);
        return found;
    }

    private static bool FindAlmaState(out IntPtr clientWindow, out bool processAlive)
    {
        clientWindow = IntPtr.Zero;
        processAlive = false;
        var clients = Process.GetProcessesByName("Alma");
        try
        {
            foreach (var client in clients)
            {
                if (!IsAlmaExecutable(client)) continue;
                processAlive = true;
                IntPtr hwnd = FindVisibleMainWindow((uint)client.Id);
                if (hwnd == IntPtr.Zero && client.MainWindowHandle != IntPtr.Zero && IsWindowVisible(client.MainWindowHandle))
                {
                    hwnd = client.MainWindowHandle;
                }
                if (hwnd != IntPtr.Zero)
                {
                    clientWindow = hwnd;
                    return true;
                }
            }
            return false;
        }
        finally
        {
            foreach (var client in clients) client.Dispose();
        }
    }

    private static void Main()
    {
        using (var single = new Mutex(false, @"Local\AlmaPixelCompanionWatcher"))
        {
            try { if (!single.WaitOne(TimeSpan.FromSeconds(8))) return; }
            catch (AbandonedMutexException) { }

            var directory = Directory.GetParent(AppDomain.CurrentDomain.BaseDirectory.TrimEnd('\\')).FullName;
            var renderer = Path.Combine(directory, "node_modules", "electron", "dist", "electron.exe");
            var request = new ProcessStartInfo(renderer, "\"" + directory + "\" --managed")
            {
                WorkingDirectory = directory,
                UseShellExecute = false,
                CreateNoWindow = true,
            };

            Process companion = null;
            int deadChecks = 0;
            try
            {
                while (true)
                {
                    IntPtr clientWindow;
                    bool processAlive;
                    FindAlmaState(out clientWindow, out processAlive);

                    if (clientWindow != IntPtr.Zero)
                    {
                        deadChecks = 0;
                        if (companion == null || companion.HasExited)
                        {
                            if (companion != null) companion.Dispose();
                            request.Arguments = "\"" + directory + "\" --managed --host-window=" +
                                clientWindow.ToInt64().ToString(System.Globalization.CultureInfo.InvariantCulture);
                            companion = Process.Start(request);
                        }
                    }
                    else if (!processAlive && companion != null && ++deadChecks >= 2)
                    {
                        // Alma.exe 进程真正退出时再关闭伴随浮层；隐藏到托盘期间保留常驻，唤起窗口时零延迟恢复
                        if (!companion.HasExited)
                        {
                            try { companion.Kill(); } catch (InvalidOperationException) { }
                        }
                        companion.Dispose();
                        companion = null;
                    }
                    else if (processAlive)
                    {
                        deadChecks = 0;
                    }
                    Thread.Sleep(1200);
                }
            }
            finally
            {
                if (companion != null) companion.Dispose();
            }
        }
    }
}
