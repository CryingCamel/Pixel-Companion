<#
.SYNOPSIS
    像素伙伴（Pixel Companion）DeepSeek Harness 插件安装自检脚本。

.DESCRIPTION
    校验插件清单与必需文件，按需重建并语法检查 client.js，然后报告当前 profile 的安装状态。
    桌面端 profile 由 DeepSeek Harness 应用独占管理，最后的安装 / 启用动作需要在应用内完成，
    脚本会打印精确到按钮的操作步骤。

.PARAMETER Profile
    要检查的 profile 名称，默认 desktop。

.PARAMETER SkipBuild
    跳过 client.js 重建，只做文件与安装状态检查。

.PARAMETER Verify
    只报告安装状态：已安装返回 0，未安装返回 1。

.PARAMETER OpenFolder
    结束后打开插件目录，便于在应用里选择该目录。

.EXAMPLE
    pwsh -File .\Install.ps1

.EXAMPLE
    pwsh -File .\Install.ps1 -Verify
#>
[CmdletBinding()]
param(
    [string]$Profile = 'desktop',
    [switch]$SkipBuild,
    [switch]$Verify,
    [switch]$OpenFolder
)

Set-StrictMode -Version 2
$ErrorActionPreference = 'Stop'

try {
    $utf8 = New-Object System.Text.UTF8Encoding($false)
    [Console]::OutputEncoding = $utf8
} catch {
    # 旧版控制台可能不允许改写编码，忽略即可
}

function Write-Step {
    param([string]$Text)
    Write-Host ''
    Write-Host "== $Text" -ForegroundColor Cyan
}

function Write-Ok {
    param([string]$Text)
    Write-Host "  [OK] $Text" -ForegroundColor Green
}

function Write-Note {
    param([string]$Text)
    Write-Host "  [--] $Text" -ForegroundColor DarkGray
}

function Write-Warn {
    param([string]$Text)
    Write-Host "  [!!] $Text" -ForegroundColor Yellow
}

function Fail {
    param([string]$Text)
    Write-Host ''
    Write-Host "  [XX] $Text" -ForegroundColor Red
    exit 1
}

$root = $PSScriptRoot
if ([string]::IsNullOrEmpty($root)) {
    $root = Split-Path -Parent $MyInvocation.MyCommand.Path
}
if ([string]::IsNullOrEmpty($root) -or -not (Test-Path -LiteralPath $root)) {
    Fail '无法定位插件目录，请在插件目录内运行本脚本。'
}

Write-Host 'Pixel Companion — DeepSeek Harness 安装自检' -ForegroundColor White
Write-Note "插件目录：$root"

# ── 1. 必需文件 ───────────────────────────────────────────────────────────
Write-Step '检查插件文件'

$required = @(
    'package.json',
    'index.js',
    'cordis.patch.yml',
    'icon.svg',
    'LICENSE',
    'NOTICE',
    'THIRD_PARTY_NOTICES.md',
    'locale\zh.json',
    'locale\en.json',
    'docs\DETAIL.md',
    'runtime\host-dsh.js'
)

$missing = @()
foreach ($rel in $required) {
    $full = Join-Path $root $rel
    if (-not (Test-Path -LiteralPath $full)) { $missing += $rel }
}
if ($missing.Count -gt 0) {
    Write-Warn ('缺少文件：' + ($missing -join '、'))
    Fail '插件目录不完整，请重新解压或完整复制插件目录。'
}
Write-Ok ("必需文件齐全（{0} 项）" -f $required.Count)

$manifest = Get-Content -LiteralPath (Join-Path $root 'package.json') -Raw -Encoding UTF8 | ConvertFrom-Json
if (-not $manifest.name) { Fail 'package.json 缺少 name 字段。' }
if (-not $manifest.dsh -or -not $manifest.dsh.client) { Fail 'package.json 缺少 dsh.client 声明，这不是客户端插件。' }
Write-Ok ("清单：{0}@{1}" -f $manifest.name, $manifest.version)

# ── 2. 重建产物 ───────────────────────────────────────────────────────────
Write-Step '检查构建产物'

$clientPath = Join-Path $root 'client.js'
if (Test-Path -LiteralPath $clientPath) {
    $clientSize = (Get-Item -LiteralPath $clientPath).Length
    Write-Ok ("client.js 已就绪（{0:N0} 字节）" -f $clientSize)
} else {
    Write-Note '尚未生成 client.js，将在下方自动构建。'
}

$node = Get-Command node -ErrorAction SilentlyContinue
$hasBuildSources = (Test-Path -LiteralPath (Join-Path $root 'vendor\dual-mascot-rig.js')) -or (Test-Path -LiteralPath (Join-Path $root '..\..\shared\dual-mascot-rig.js'))
if ($Verify) {
    Write-Note 'Verify 模式，跳过重建。'
} elseif ($SkipBuild) {
    Write-Note '已指定 -SkipBuild，跳过重建。'
} elseif (-not $node) {
    Write-Warn '未找到 node，跳过重建；现有 client.js 保持不变。'
} elseif (-not $hasBuildSources) {
    Write-Note '独立发布包模式，跳过源码重建，仅做语法检查。'
    Push-Location -LiteralPath $root
    try {
        & node --check 'client.js'
        if ($LASTEXITCODE -ne 0) { throw '语法检查失败' }
    } catch {
        Pop-Location
        Fail 'client.js 语法检查失败。'
    }
    Pop-Location
} else {
    Write-Note ('使用 node ' + (& node --version))
    Push-Location -LiteralPath $root
    try {
        & node 'tools\build-client.mjs'
        if ($LASTEXITCODE -ne 0) { throw '构建失败' }
        & node --check 'client.js'
        if ($LASTEXITCODE -ne 0) { throw '语法检查失败' }
    } catch {
        Pop-Location
        Fail '重建 client.js 失败，请查看上面的输出。'
    }
    Pop-Location
    $clientSize = (Get-Item -LiteralPath $clientPath).Length
    Write-Ok ("已重建并通过语法检查（{0:N0} 字节）" -f $clientSize)
}

# ── 3. 安装状态 ───────────────────────────────────────────────────────────
Write-Step '检查安装状态'

$dshHome = $env:DSH_HOME
if ([string]::IsNullOrEmpty($dshHome)) {
    $dshHome = Join-Path $HOME '.dsh'
}
$profileDir = Join-Path (Join-Path $dshHome 'profiles') $Profile

$moduleDir = Join-Path $profileDir 'node_modules'
foreach ($segment in $manifest.name.Split('/')) {
    if (-not [string]::IsNullOrEmpty($segment)) {
        $moduleDir = Join-Path $moduleDir $segment
    }
}
$linkOk = Test-Path -LiteralPath $moduleDir

$dependencyOk = $false
$bundleOk = $false
$profileManifest = Join-Path $profileDir 'package.json'
if (Test-Path -LiteralPath $profileManifest) {
    $profileJson = Get-Content -LiteralPath $profileManifest -Raw -Encoding UTF8 | ConvertFrom-Json
    if ($profileJson.PSObject.Properties.Name -contains 'dependencies' -and $profileJson.dependencies) {
        $dependencyOk = $profileJson.dependencies.PSObject.Properties.Name -contains $manifest.name
    }
    if ($profileJson.PSObject.Properties.Name -contains 'dsh' -and $profileJson.dsh) {
        $profileDsh = $profileJson.dsh
        if ($profileDsh.PSObject.Properties.Name -contains 'profile' -and $profileDsh.profile) {
            $bundles = $profileDsh.profile.bundles
            if ($bundles) { $bundleOk = @($bundles) -contains $manifest.name }
        }
    }
}

if ($linkOk) { Write-Ok ('profile 内已链接：' + $moduleDir) } else { Write-Warn ('profile 内没有该插件：' + $moduleDir) }
if ($dependencyOk) { Write-Ok 'profile 依赖清单已登记' } else { Write-Warn 'profile 依赖清单未登记' }
if ($bundleOk) { Write-Ok 'profile 已启用该插件（bundles）' } else { Write-Warn 'profile 尚未启用该插件（bundles）' }

$installed = $linkOk -and $dependencyOk -and $bundleOk

if ($Verify) {
    Write-Host ''
    if ($installed) {
        Write-Host '结果：已安装并启用。' -ForegroundColor Green
        exit 0
    }
    Write-Host '结果：未安装或未启用。' -ForegroundColor Yellow
    exit 1
}

# ── 4. 后续步骤 ───────────────────────────────────────────────────────────
Write-Step '在 DeepSeek Harness 中安装或启用'

if ($installed) {
    Write-Ok '当前 profile 已安装并启用。'
    Write-Note '修改过 runtime/ 或 vendor/ 之后，刷新窗口（Ctrl+R）即可载入新产物。'
} else {
    Write-Host '  桌面端推荐安装方式：' -ForegroundColor Gray
    Write-Host '    - 方式 A（插件市场）：打开 DeepSeek Harness → 设置 → 插件 / 插件市场，搜索 dsh-pixel-companion 一键安装' -ForegroundColor White
    Write-Host '    - 方式 B（本地目录）：打开 DeepSeek Harness → 设置 → 插件 → 「从本地目录安装」，指向：' -ForegroundColor White
    Write-Host ("      {0}" -f $root) -ForegroundColor White
    Write-Host '    - Web 版命令行：dsh plugin --profile web add dsh-pixel-companion' -ForegroundColor White
    Write-Host '    - 启用后刷新窗口（Ctrl+R）即可看到像素伙伴' -ForegroundColor White
    Write-Host ''
    Write-Note '之后可随时用本脚本 -Verify 复核安装状态。'
}

if ($OpenFolder) {
    Start-Process -FilePath 'explorer.exe' -ArgumentList ('"' + $root + '"') | Out-Null
    Write-Note '已打开插件目录。'
}

Write-Host ''
exit 0
