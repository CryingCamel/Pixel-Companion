[CmdletBinding()]
param(
    [string]$RuntimeRoot = (Join-Path $env:LOCALAPPDATA 'Alma Pixel Companion'),
    [switch]$PrepareOnly
)

$ErrorActionPreference = 'Stop'
$taskName = 'Alma Pixel Companion'
$description = 'Show Alma Pixel Companion while Alma desktop client is open.'
$source = $PSScriptRoot
$node = (Get-Command node.exe -ErrorAction Stop).Source
$npm = (Get-Command npm.cmd -ErrorAction Stop).Source
$nodeVersion = [version]((& $node --version).TrimStart('v'))
if ($nodeVersion -lt [version]'22.12.0') { throw 'Node.js 22.12 or newer is required.' }
if (![Environment]::Is64BitOperatingSystem) { throw '64-bit Windows is required.' }

$root = [IO.Path]::GetFullPath($RuntimeRoot)
$manifest = Get-Content -Raw -LiteralPath (Join-Path $source 'package.json') | ConvertFrom-Json
$files = @(
    'main.cjs', 'layout.cjs', 'composer.cjs', 'windows.cjs', 'alma-bridge.cjs',
    'preload.cjs', 'behavior.cjs', 'config.default.json',
    'package.json', 'package-lock.json', 'LICENSE', 'NOTICE', 'THIRD_PARTY_NOTICES.md',
    'renderer/overlay.html', 'renderer/overlay.js', 'renderer/stage.css', 'renderer/stage.js',
    'renderer/settings.html', 'renderer/settings.css', 'renderer/settings.js', 'renderer/theme.css', 'renderer/theme.js',
    'vendor/dual-mascot-rig.js', 'native/build.cjs', 'native/ComposerBounds.cs', 'native/FollowAlma.cs'
)

$sharedDir = Join-Path (Split-Path -Parent (Split-Path -Parent $source)) 'shared'
function Resolve-SourceFile([string]$rel) {
    $local = Join-Path $source $rel
    if (Test-Path -LiteralPath $local) { return $local }
    if ($rel -eq 'vendor/dual-mascot-rig.js') {
        $sharedRig = Join-Path $sharedDir 'dual-mascot-rig.js'
        if (Test-Path -LiteralPath $sharedRig) { return $sharedRig }
    }
    if ($rel -eq 'config.default.json') {
        $sharedCfg = Join-Path $sharedDir 'config.default.json'
        if (Test-Path -LiteralPath $sharedCfg) { return $sharedCfg }
    }
    throw "Missing required source file: $rel"
}

$contents = foreach ($file in $files) {
    (Get-FileHash -LiteralPath (Resolve-SourceFile $file) -Algorithm SHA256).Hash
}
$sha256 = [Security.Cryptography.SHA256]::Create()
try {
    $hashBytes = $sha256.ComputeHash([Text.Encoding]::UTF8.GetBytes(($contents -join ':')))
} finally {
    $sha256.Dispose()
}
$fingerprint = ([BitConverter]::ToString($hashBytes) -replace '-', '').Substring(0, 12).ToLowerInvariant()
$runtime = Join-Path $root ("runtime-{0}-{1}" -f $manifest.version, $fingerprint)
$ready = Join-Path $runtime '.ready'
$watcher = Join-Path $runtime 'native/FollowAlma.exe'
$probe = Join-Path $runtime 'native/ComposerBounds.exe'
$electron = Join-Path $runtime 'node_modules/electron/dist/electron.exe'

if (!(Test-Path -LiteralPath $ready) -or !(Test-Path -LiteralPath $watcher) -or !(Test-Path -LiteralPath $probe) -or !(Test-Path -LiteralPath $electron)) {
    foreach ($file in $files) {
        $targetFile = Join-Path $runtime $file
        New-Item -ItemType Directory -Path (Split-Path -Parent $targetFile) -Force | Out-Null
        Copy-Item -LiteralPath (Resolve-SourceFile $file) -Destination $targetFile -Force
    }
    Push-Location -LiteralPath $runtime
    try {
        & $npm ci --no-audit --no-fund
        if ($LASTEXITCODE -ne 0) { throw 'npm dependencies did not install.' }
        & $node 'node_modules/electron/install.js'
        if ($LASTEXITCODE -ne 0 -or !(Test-Path -LiteralPath $electron)) { throw 'Electron did not install.' }
        & $node 'native/build.cjs'
        if ($LASTEXITCODE -ne 0 -or !(Test-Path -LiteralPath $watcher) -or !(Test-Path -LiteralPath $probe)) { throw 'Windows helpers did not compile.' }
        Set-Content -LiteralPath $ready -Value $fingerprint -Encoding utf8
    } finally {
        Pop-Location
    }
}

if ($PrepareOnly) {
    Write-Output "Alma Pixel Companion $($manifest.version) prepared: $runtime"
    return
}

$existing = Get-ScheduledTask -TaskName $taskName -TaskPath '\' -ErrorAction SilentlyContinue
if ($existing -and ($existing.Description -ne $description -or @($existing.Actions).Count -ne 1 -or [IO.Path]::GetFileName($existing.Actions.Execute) -ne 'FollowAlma.exe')) {
    throw 'The scheduled-task name is already used by another app.'
}

$user = [Security.Principal.WindowsIdentity]::GetCurrent().Name
$action = New-ScheduledTaskAction -Execute $watcher -WorkingDirectory $runtime
$trigger = New-ScheduledTaskTrigger -AtLogOn -User $user
$principal = New-ScheduledTaskPrincipal -UserId $user -LogonType Interactive -RunLevel Limited
$settings = New-ScheduledTaskSettingsSet -Hidden -MultipleInstances IgnoreNew -ExecutionTimeLimit ([TimeSpan]::Zero) -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -RestartCount 3 -RestartInterval (New-TimeSpan -Minutes 1)

$wasDisabled = $existing -and $existing.State -eq 'Disabled'
if ($wasDisabled) { $settings.Enabled = $false }
try {
    if ($existing -and !$wasDisabled) {
        Stop-ScheduledTask -InputObject $existing
        $previousWatchers = Get-CimInstance Win32_Process -Filter "Name='FollowAlma.exe'" |
            Where-Object ExecutablePath -eq $existing.Actions.Execute
        foreach ($process in $previousWatchers) {
            Wait-Process -Id $process.ProcessId -Timeout 4 -ErrorAction SilentlyContinue
        }
        $oldRuntime = Split-Path -Parent (Split-Path -Parent $existing.Actions.Execute)
        $oldElectron = Join-Path $oldRuntime 'node_modules/electron/dist/electron.exe'
        if ((Test-Path -LiteralPath $oldElectron) -and (Test-Path -LiteralPath (Join-Path $oldRuntime 'main.cjs'))) {
            $oldRenderers = Get-CimInstance Win32_Process -Filter "Name='electron.exe'" |
                Where-Object { $_.ExecutablePath -eq $oldElectron -and $_.CommandLine -match '(?:^|\s)--managed(?:\s|$)' }
            Start-Process -FilePath $oldElectron -ArgumentList ('"' + $oldRuntime + '" --stop') -WorkingDirectory $oldRuntime -WindowStyle Hidden -Wait
            foreach ($process in $oldRenderers) {
                Wait-Process -Id $process.ProcessId -Timeout 3 -ErrorAction SilentlyContinue
                $stillRunning = Get-CimInstance Win32_Process -Filter "ProcessId=$($process.ProcessId)"
                if ($stillRunning -and $stillRunning.ExecutablePath -eq $oldElectron -and $stillRunning.CommandLine -eq $process.CommandLine) {
                    Stop-Process -Id $process.ProcessId -ErrorAction SilentlyContinue
                }
            }
        }
    }
    Register-ScheduledTask -TaskName $taskName -TaskPath '\' -Description $description -Action $action -Trigger $trigger -Principal $principal -Settings $settings -Force | Out-Null
    if ($wasDisabled) {
        if ((Get-ScheduledTask -TaskName $taskName -TaskPath '\').State -ne 'Disabled') { throw 'Task disabled state was not preserved.' }
        Write-Output "Alma Pixel Companion $($manifest.version) updated, task disabled: $runtime"
        return
    }
    Start-ScheduledTask -TaskName $taskName -TaskPath '\'
    $deadline = [DateTime]::UtcNow.AddSeconds(10)
    do {
        Start-Sleep -Milliseconds 200
        $state = (Get-ScheduledTask -TaskName $taskName -TaskPath '\').State
    } until ($state -eq 'Running' -or [DateTime]::UtcNow -gt $deadline)
    if ($state -ne 'Running') { throw 'The companion background task did not stay running.' }
} catch {
    if ($existing) {
        Register-ScheduledTask -TaskName $taskName -TaskPath '\' -InputObject $existing -Force | Out-Null
        if ($existing.State -eq 'Running') { Start-ScheduledTask -TaskName $taskName -TaskPath '\' }
    }
    throw
}

# 新版确认就绪后清理旧的 runtime-* 目录，避免每次更新在 LOCALAPPDATA 堆积数百 MB
Get-ChildItem -LiteralPath $root -Directory -Filter 'runtime-*' -ErrorAction SilentlyContinue |
    Where-Object { $_.FullName -ne $runtime } |
    ForEach-Object { Remove-Item -LiteralPath $_.FullName -Recurse -Force -ErrorAction SilentlyContinue }

Write-Output "Alma Pixel Companion $($manifest.version) installed: $runtime"
