#Requires -Version 5.1
<#
.SYNOPSIS
    一键安装或更新 Antigravity Pixel Companion 插件（独立衍生自 Obsidian Prism）。
.DESCRIPTION
    将插件部署到 %USERPROFILE%\.gemini\config\plugins\pixel-companion，
    校验 Node.js 环境与 Antigravity CDP 端口，保留接收方已有个人配置。
#>
param(
    [switch]$ResetConfig
)

$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8

$SourceDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$PluginRoot = Join-Path $env:USERPROFILE '.gemini\config\plugins\pixel-companion'
$UserConfigFile = Join-Path $env:USERPROFILE '.gemini\config\pixel-companion.json'
$PrismConfigFile = Join-Path $env:USERPROFILE '.gemini\config\plugins\obsidian-prism\config.json'
$PortFile = Join-Path $env:APPDATA 'Antigravity\DevToolsActivePort'

Write-Host '=== Antigravity Pixel Companion 安装程序 ===' -ForegroundColor Cyan

# 1. 检查 Node.js >= 22
$nodeCmd = Get-Command node -ErrorAction SilentlyContinue
if (-not $nodeCmd) {
    Write-Error '未检测到 Node.js。请先安装 Node.js 22.12 或更新版本后重新运行本脚本。'
    exit 1
}
$nodeVerRaw = (& node -v).Trim()
if ($nodeVerRaw -match '^v(\d+)\.') {
    $major = [int]$Matches[1]
    if ($major -lt 22) {
        Write-Error "当前 Node.js 版本为 $nodeVerRaw，需要 Node.js 22 或更新版本（用于内置 WebSocket / fetch）。"
        exit 1
    }
}
Write-Host "[✓] Node.js 版本检查通过: $nodeVerRaw" -ForegroundColor Green

# 2. 若旧守护进程在运行，先平滑停止以便更新文件
$oldPidFile = Join-Path $PluginRoot '.daemon.pid'
if (Test-Path $oldPidFile) {
    try {
        $rawPid = Get-Content $oldPidFile -Raw | ConvertFrom-Json
        if ($rawPid.pid -and (Get-Process -Id $rawPid.pid -ErrorAction SilentlyContinue)) {
            Stop-Process -Id $rawPid.pid -Force -ErrorAction SilentlyContinue
            Start-Sleep -Milliseconds 350
        }
    } catch {}
}

# 3. 部署插件文件（同时兼容独立压缩包与 monorepo shared/ 共享核心）
$SharedDir = Resolve-Path -LiteralPath (Join-Path $SourceDir '..\..\shared') -ErrorAction SilentlyContinue
$CopyList = @(
    'plugin.json',
    'config.default.json',
    'README.md',
    'LICENSE',
    'NOTICE',
    'THIRD_PARTY_NOTICES.md',
    'assets',
    'runtime',
    'vendor',
    'sidecars'
)

New-Item -ItemType Directory -Force -Path $PluginRoot | Out-Null
foreach ($item in $CopyList) {
    $srcPath = Join-Path $SourceDir $item
    if (-not (Test-Path $srcPath)) { continue }
    $dstPath = Join-Path $PluginRoot $item
    if (Test-Path $srcPath -PathType Container) {
        if (Test-Path $dstPath) { Remove-Item $dstPath -Recurse -Force }
        Copy-Item -Path $srcPath -Destination $dstPath -Recurse -Force
    } else {
        Copy-Item -Path $srcPath -Destination $dstPath -Force
    }
}
if ($SharedDir) {
    $sharedPairs = @(
        @('dual-mascot-rig.js', 'vendor\dual-mascot-rig.js'),
        @('companion-ui.js', 'runtime\companion-ui.js'),
        @('companion.css', 'runtime\companion.css'),
        @('config.default.json', 'config.default.json')
    )
    foreach ($pair in $sharedPairs) {
        $dstPath = Join-Path $PluginRoot $pair[1]
        if (-not (Test-Path $dstPath)) {
            $srcPath = Join-Path $SharedDir.Path $pair[0]
            if (Test-Path $srcPath) {
                New-Item -ItemType Directory -Force -Path (Split-Path -Parent $dstPath) | Out-Null
                Copy-Item -Path $srcPath -Destination $dstPath -Force
            }
        }
    }
}
Write-Host "[✓] 插件已部署到: $PluginRoot" -ForegroundColor Green

# 4. 处理配置文件
$defaultCfg = Join-Path $PluginRoot 'config.default.json'
if ($ResetConfig -or -not (Test-Path $UserConfigFile)) {
    if (Test-Path $defaultCfg) {
        New-Item -ItemType Directory -Force -Path (Split-Path -Parent $UserConfigFile) | Out-Null
        Copy-Item -Path $defaultCfg -Destination $UserConfigFile -Force
        Write-Host "[✓] 已初始化默认宠物布局与设置: $UserConfigFile" -ForegroundColor Green
    }
} else {
    Write-Host "[i] 已保留你现有的个人宠物配置: $UserConfigFile" -ForegroundColor Yellow
}

# 5. 检查 Obsidian Prism 宠物冲突提示
if (Test-Path $PrismConfigFile) {
    try {
        $prismCfg = Get-Content $PrismConfigFile -Raw | ConvertFrom-Json
        if ($prismCfg.mascot -and $prismCfg.mascot -ne 'off') {
            Write-Host ''
            Write-Host '[!] 提示：检测到你的 Obsidian Prism 已开启内置宠物，建议在 Obsidian Prism 设置中将内置宠物关闭，避免两套宠物重叠。' -ForegroundColor Yellow
        }
    } catch {}
}

# 6. 检查 Antigravity CDP 端口状态
Write-Host ''
if (Test-Path $PortFile) {
    Write-Host '[✓] 检测到 Antigravity 调试端口已启用！' -ForegroundColor Green
    Write-Host '    如果 Antigravity 正在运行，等待几秒（或在「自定义 / 插件」中确认启用 Pixel Companion）即可看到像素伙伴。'
} else {
    Write-Host '[!] 未检测到 Antigravity 调试端口文件 (DevToolsActivePort)。' -ForegroundColor Yellow
    Write-Host '    本插件与 Obsidian Prism 一样通过 CDP 零侵入方式注入页面：'
    Write-Host '    - 若你已安装 Obsidian Prism，请重启一次 Antigravity 让其启用调试端口；'
    Write-Host '    - 若未安装 Obsidian Prism，请右键 Antigravity 快捷方式 -> 属性 -> 目标，在末尾追加：'
    Write-Host '      --remote-debugging-port=0' -ForegroundColor Cyan
    Write-Host '      保存后完全退出并重新打开 Antigravity 即可生效。'
}

Write-Host ''
Write-Host '安装完成！右键点击输入框上沿的任意伙伴或摆件即可打开设置菜单。' -ForegroundColor Cyan
