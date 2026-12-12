[CmdletBinding()]
param(
    [string]$RuntimeRoot = (Join-Path $env:LOCALAPPDATA 'OpenCode Pixel Companion'),
    [switch]$RemoveConfig
)

$ErrorActionPreference = 'Stop'
$taskName = 'OpenCode Pixel Companion'
$root = [IO.Path]::GetFullPath($RuntimeRoot)

$existing = Get-ScheduledTask -TaskName $taskName -TaskPath '\' -ErrorAction SilentlyContinue
if ($existing) {
    try { Stop-ScheduledTask -InputObject $existing -ErrorAction SilentlyContinue } catch {}
    Unregister-ScheduledTask -TaskName $taskName -TaskPath '\' -Confirm:$false
}

foreach ($procName in @('FollowOpenCode.exe', 'ComposerBounds.exe', 'electron.exe')) {
    $procs = @(Get-CimInstance Win32_Process -Filter "Name='$procName'" -ErrorAction SilentlyContinue |
        Where-Object { $_.ExecutablePath -and $_.ExecutablePath.StartsWith($root, [StringComparison]::OrdinalIgnoreCase) })
    foreach ($p in $procs) {
        Stop-Process -Id $p.ProcessId -Force -ErrorAction SilentlyContinue
    }
}

Start-Sleep -Milliseconds 300
if (Test-Path -LiteralPath $root) {
    Remove-Item -LiteralPath $root -Recurse -Force -ErrorAction SilentlyContinue
}

if ($RemoveConfig) {
    $cfgDir = Join-Path $env:APPDATA 'OpenCode Pixel Companion'
    if (Test-Path -LiteralPath $cfgDir) {
        Remove-Item -LiteralPath $cfgDir -Recurse -Force -ErrorAction SilentlyContinue
    }
}

Write-Output 'OpenCode Pixel Companion uninstalled.'
