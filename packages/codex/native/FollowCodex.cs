// SPDX-License-Identifier: GPL-3.0-only
using System;
using System.Diagnostics;
using System.IO;
using System.Linq;
using System.Threading;

internal static class FollowCodex
{
    private static bool IsClientWindow(Process process)
    {
        try
        {
            if (process.MainWindowHandle == IntPtr.Zero) return false;
            string image = process.MainModule.FileName;
            string executable = Path.GetFileName(image);
            if (!executable.Equals("ChatGPT.exe", StringComparison.OrdinalIgnoreCase) &&
                !executable.Equals("Codex.exe", StringComparison.OrdinalIgnoreCase)) return false;
            if (image.IndexOf(@"\WindowsApps\OpenAI.Codex_", StringComparison.OrdinalIgnoreCase) >= 0 ||
                image.IndexOf(@"\WindowsApps\OpenAI.ChatGPT_", StringComparison.OrdinalIgnoreCase) >= 0) return true;
            string local = Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData);
            string name = Path.GetFileNameWithoutExtension(image);
            return image.Equals(Path.Combine(local, "Programs", name, executable), StringComparison.OrdinalIgnoreCase);
        }
        catch (InvalidOperationException) { return false; }
        catch (System.ComponentModel.Win32Exception) { return false; }
    }

    private static IntPtr FindClientWindow()
    {
        var clients = Process.GetProcessesByName("ChatGPT").Concat(Process.GetProcessesByName("Codex")).ToArray();
        try {
            var client = clients.FirstOrDefault(IsClientWindow);
            return client == null ? IntPtr.Zero : client.MainWindowHandle;
        }
        finally { foreach (var client in clients) client.Dispose(); }
    }

    private static void Main()
    {
        using (var single = new Mutex(false, @"Local\PrismCodexCompanionWatcher"))
        {
            try { if (!single.WaitOne(TimeSpan.FromSeconds(8))) return; }
            catch (AbandonedMutexException) {}
            var directory = Directory.GetParent(AppDomain.CurrentDomain.BaseDirectory.TrimEnd('\\')).FullName;
            var renderer = Path.Combine(directory, "node_modules", "electron", "dist", "electron.exe");
            var request = new ProcessStartInfo(renderer, "\"" + directory + "\" --managed")
            {
                WorkingDirectory = directory,
                UseShellExecute = false,
                CreateNoWindow = true,
            };
            Process companion = null;
            int emptyChecks = 0;
            try
            {
                while (true)
                {
                    var clientWindow = FindClientWindow();
                    if (clientWindow != IntPtr.Zero)
                    {
                        emptyChecks = 0;
                        if (companion == null || companion.HasExited)
                        {
                            if (companion != null) companion.Dispose();
                            request.Arguments = "\"" + directory + "\" --managed --host-window=" +
                                clientWindow.ToInt64().ToString(System.Globalization.CultureInfo.InvariantCulture);
                            companion = Process.Start(request);
                        }
                    }
                    else if (companion != null && ++emptyChecks >= 2)
                    {
                        if (!companion.HasExited)
                        {
                            try { companion.Kill(); } catch (InvalidOperationException) {}
                        }
                        companion.Dispose();
                        companion = null;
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
