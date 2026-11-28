<#
.SYNOPSIS
    像素伙伴（Pixel Companion）DeepSeek Harness 插件卸载说明与状态检查脚本。

.DESCRIPTION
    报告当前 profile 的安装状态，并打印卸载步骤与清理范围。插件本身由 DeepSeek Harness
    的插件管理器持有，脚本不直接改写 profile，避免与应用状态冲突。

.PARAMETER Profile
    要检查的 profile 名称，默认 desktop。

.PARAMETER Verify
    只报告状态：已卸载返回 0，仍在安装返回 1。

.EXAMPLE
    pwsh -File .\Uninstall.ps1

.EXAMPLE
    pwsh -File .\Uninstall.ps1 -Verify
#>
[CmdletBinding()]
param(
    [string]$Profile = 'desktop',
    [switch]$Verify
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

$root = $PSScriptRoot
if ([string]::IsNullOrEmpty($root)) {
    $root = Split-Path -Parent $MyInvocation.MyCommand.Path
}

Write-Host 'Pixel Companion — DeepSeek Harness 卸载检查' -ForegroundColor White

$name = 'dsh-pixel-companion'
$manifestPath = Join-Path $root 'package.json'
if (Test-Path -LiteralPath $manifestPath) {
    $manifest = Get-Content -LiteralPath $manifestPath -Raw -Encoding UTF8 | ConvertFrom-Json
    if ($manifest.name) { $name = $manifest.name }
}

$dshHome = $env:DSH_HOME
if ([string]::IsNullOrEmpty($dshHome)) {
    $dshHome = Join-Path $HOME '.dsh'
}
$profileDir = Join-Path (Join-Path $dshHome 'profiles') $Profile

$moduleDir = Join-Path $profileDir 'node_modules'
foreach ($segment in $name.Split('/')) {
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
        $dependencyOk = $profileJson.dependencies.PSObject.Properties.Name -contains $name
    }
    if ($profileJson.PSObject.Properties.Name -contains 'dsh' -and $profileJson.dsh) {
        $profileDsh = $profileJson.dsh
        if ($profileDsh.PSObject.Properties.Name -contains 'profile' -and $profileDsh.profile) {
            $bundles = $profileDsh.profile.bundles
            if ($bundles) { $bundleOk = @($bundles) -contains $name }
        }
    }
}

$installed = $linkOk -or $dependencyOk -or $bundleOk

Write-Step '当前状态'
Write-Note ("profile：{0}" -f $profileDir)
if ($linkOk) { Write-Warn ('仍已链接：' + $moduleDir) } else { Write-Ok 'profile 内没有该插件目录' }
if ($dependencyOk) { Write-Warn 'profile 依赖清单仍登记' } else { Write-Ok 'profile 依赖清单未登记' }
if ($bundleOk) { Write-Warn 'profile 仍启用该插件（bundles）' } else { Write-Ok 'profile 未启用该插件（bundles）' }

if ($Verify) {
    Write-Host ''
    if ($installed) {
        Write-Host '结果：仍在安装。' -ForegroundColor Yellow
        exit 1
    }
    Write-Host '结果：已卸载。' -ForegroundColor Green
    exit 0
}

Write-Step '卸载步骤'
Write-Host '  1. 打开 DeepSeek Harness → 设置 → 插件' -ForegroundColor White
Write-Host '  2. 找到「像素伙伴」，先停用，再移除' -ForegroundColor White
Write-Host '  3. 刷新窗口（Ctrl+R）' -ForegroundColor White
Write-Host ''
Write-Note '停用会立刻执行清理：舞台、右键菜单、布局编辑栏、设置面板、注入样式与全部监听器都会移除，'
Write-Note '不会在页面里留下不可见的残留节点或定时器。'
Write-Note '插件目录本身不会被删除：确认不再需要后，可以手动删除本目录。'

Write-Step '个人配置'
Write-Note '设置面板里的改动保存在渲染进程 localStorage 的 pixel-companion:config:v1 这一条记录中。'
Write-Note '重新安装后会沿用这份配置；如需恢复出厂设置，可在应用开发者工具中执行：'
Write-Host "    localStorage.removeItem('pixel-companion:config:v1')" -ForegroundColor White

Write-Host ''
if (-not $installed) {
    Write-Ok '当前 profile 没有该插件的安装痕迹。'
}
exit 0
