<div align="center">

<img src="assets/logo.svg" width="88" height="88" alt="Pixel Companion Logo" />

# Pixel Companion

**Pixel companions living along the top edge of your AI client composer (Codex / Antigravity / DeepSeek Harness / OpenCode Rune / Alma)**

[**简体中文**](./README.md) · [**English**](./README.en.md) · [**日本語**](./README.ja.md) · [**Français**](./README.fr.md)

<p>
  <a href="./LICENSE"><img src="https://img.shields.io/badge/License-GPL--3.0--only-2563eb?style=flat-square" alt="License: GPL-3.0-only" /></a>
  <img src="https://img.shields.io/badge/Clients-Codex%20%7C%20Antigravity%20%7C%20DSH%20%7C%20OpenCode%20%7C%20Alma-0f172a?style=flat-square" alt="Supported Clients" />
  <img src="https://img.shields.io/badge/Platform-Windows%2010%2F11%20x64-1e293b?style=flat-square" alt="Platform: Windows" />
  <a href="./NOTICE"><img src="https://img.shields.io/badge/Attribution-NOTICE-7c3aed?style=flat-square" alt="Attribution Notice" /></a>
</p>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="assets/screenshots/hero-dark.png" />
  <source media="(prefers-color-scheme: light)" srcset="assets/screenshots/hero-light.png" />
  <img src="assets/screenshots/hero-dark.png" width="100%" alt="Pixel Companion Preview" />
</picture>

<sub>Rendered directly from this repository's front-end stage in an offline demo page; no real chat history is included.</sub>

</div>

> **Disclaimer**: Pixel Companion is an independent open-source derivative licensed under `GPL-3.0-only`. It is not affiliated with or endorsed by Google LLC, OpenAI, DeepSeek, Anomaly / OpenCode, Alma, or the original author of Obsidian Prism. Client names are referenced solely to describe compatibility.

---

## Overview

Pixel Companion brings seven interactive pixel characters and a draggable habitat prop to the top edge of your chat composer. This monorepo packages five tailored client integrations in one place:

- **Codex / ChatGPT Desktop** ([`packages/codex`](./packages/codex))
- **Google Antigravity** ([`packages/antigravity`](./packages/antigravity))
- **DeepSeek Harness (DSH)** ([`packages/dsh`](./packages/dsh))
- **OpenCode (Rune) Desktop (early preview)** ([`packages/opencode`](./packages/opencode)) — Windows native Rust/GPU OpenCode (Rune) only; not for the Electron desktop app or terminal TUI
- **Alma Desktop** ([`packages/alma`](./packages/alma)) — Windows native Alma desktop client (`Alma.exe` / `MyGoWindow`)

Originating from the mascot engine in [RMvdesi/obsidian-prism](https://github.com/RMvdesi/obsidian-prism), this derivative separates the companion experience into standalone client plugins and expands it with per-character customization, free-roam ecology, multi-batch cross-tower jumps, an interactive default layout editor, a live timing & probability settings modal, hybrid 60fps smooth motion + 100ms pixel sprite cadence, zero-lag dragging, and automatic light/dark client theme adaptation.

---

## Client Comparison

| Feature | Codex Desktop (`packages/codex`) | Antigravity (`packages/antigravity`) | DeepSeek Harness (`packages/dsh`) | OpenCode (Rune) (`packages/opencode`) | Alma Desktop (`packages/alma`) |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Integration** | Transparent frameless Electron overlay + Windows UI Automation composer tracking | Native Sidecar daemon + zero-ASAR CDP hot injection | Native web client plugin (`client.js` bundle) | Transparent Electron overlay + AccessKit UIA tracking + local `/api/event` SSE bridge | Transparent Electron overlay + Per-Monitor V2 DPI UIA tracking + local REST/WS bridge (zero binary modification) |
| **Default Leader** | GPT Dragon (switchable) | Auto-switches by active model (Claude / Gemini / GPT / DeepSeek) | DeepSeek Whale (auto-switches with model selector) | Auto-switches by active session model & reasoning tier (Claude / Gemini / GPT / DeepSeek) | Auto-switches by active session model & reasoning tier (Claude / Gemini / GPT / DeepSeek) |
| **Composer Hooks** | Composer & sidebar tracking, drop-bounce on collapse, horizontal clearance around "Files changed" bar | Typing, submit, slash-command theaters, streaming/done/error, copy code, changed files, model switch, popup `peek` yield | Typing, submit, slash commands, streaming/long-task/error, copy code, changed files, model switch, menu & approval `peek` yield | Typing, submit, compaction/slash theaters, streaming/long-task/error, changed files, model & effort tier switch, popup & approval `peek` yield (falls back to UIA if local service is unavailable) | Typing, submit, GPU spring lift/drop with elastic rebound on attachment/multiline changes, narrow-composer adaptive zoom, compaction/plan/goal/swarm theaters, streaming/long-task/error, file changes, popup & approval `peek` yield (UIA fallback) |
| **Config Storage** | `%APPDATA%\Codex Pixel Companion\config.json` | `~/.gemini/config/pixel-companion.json` (multi-window sync) | Renderer `localStorage` (`pixel-companion:config:v1`, cross-window sync) | `%APPDATA%\OpenCode Pixel Companion\config.json` | `%APPDATA%\Alma Pixel Companion\config.json` |
| **Requirements** | Windows 10/11 x64, Node.js 22.12+, PowerShell 7 | Windows (macOS/Linux compatible), Node.js 22.12+ (zero external npm deps) | DeepSeek Harness Windows Desktop (Node.js 22+ only needed to rebuild) | Windows 10/11 x64, OpenCode (Rune) native desktop, Node.js 22.12+, PowerShell 7 / 5.1 | Windows 10/11 x64, Alma native desktop, Node.js 22.12+, PowerShell 7 / 5.1 |

---

## Features

### 1. Seven Pixel Companions & Three Habitat Props

- **Four Main Actors**: Claude Clawd Crab, Gemini Purple Cat, GPT White Dragon, DeepSeek Blue Whale.
- **Three Mini Crabs**: Cowboy, Shades, Wizard.
- **Three Draggable Props**: Cactus, Desk Lamp, Hourglass (or `Auto` by time/state).
- **Default Formation**: All seven active (`quad-minis`), Hourglass on the left, Rainbow Cat enabled, with three preset stacks (`cowboy → whale`, `shades → cat`, `wizard → clawd`).

### 2. Per-Character Controls & Theme-Adaptive Context Menu

Right-click any character or prop to customize it. The context menu, layout editor bar, and settings modal automatically follow the host client's light or dark theme without reloading.

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="assets/screenshots/menu-dark.png" />
    <source media="(prefers-color-scheme: light)" srcset="assets/screenshots/menu-light.png" />
    <img src="assets/screenshots/menu-dark.png" width="100%" alt="Theme-adaptive context menu" />
  </picture>
</p>

- **Appearance & Pose**: Switch each character between `Original Pixel` and `Soft Glow` (pale blue rim glow), and choose idle poses (`Auto`, `Idle`, `Sleep`, `Peek`, `Happy`, `Wow`, `Flat`; `Idle`, `Walk`, `Wave` for mini crabs).
- **Actions & Idle Motion**: Feed a donut, serve coffee, toss into the air, or pin a specific idle animation—including signature moves (Clawd carry/balance, Cat groom/chase-dot/stretch, Dragon flame, Whale water spout) and four grouped libraries (Walk & Expressions, Props & Daily, Shows & Easter Eggs, Slash Command Theaters).
- **Effects & Rainbow Mode**: Toggle per-character effects, pick symbol styles (`Original`, `Random`, `Heart`, `Spark`, `Note`) with instant preview, and configure the Purple Cat's Rainbow Coat (`Random`, `Always On`, `Off`).
- **Team Interactions**: Random interaction, Stack Tower, Unstack, Partner Theater, Rainbow Burst, Switch Leader, Group Doze, Wake Up, and Return Home.

### 3. Visual Custom Settings Panel

Click **Custom Settings… (自定义设置…)** at the bottom of the right-click menu to tune behavior live:

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="assets/screenshots/settings-dark.png" />
    <source media="(prefers-color-scheme: light)" srcset="assets/screenshots/settings-light.png" />
    <img src="assets/screenshots/settings-dark.png" width="100%" alt="Custom Settings Panel" />
  </picture>
</p>

- **Cycle & Rhythm**: Roam duration (`0.5–30 min`), Rest duration (`0.5–20 min`), Action/effect interval (`0.5–10 s`), Walk interval (`1–20 s`).
- **Seven Weighted Interaction Buckets (`0–100`)**: Gestures & signature moves, Overhead effect previews, Jumps & cross-tower transfers, Partner theaters, Donut/coffee snacks, Random rainbow moments, Self-tosses. Live normalized percentages are shown on the right; setting `0` disables that bucket.
- **Four Random Effect Symbol Weights (`0–100`)**: Original, Heart, Spark, and Note weights when a character's symbol style is set to `Random`.
- **Presets & Phase Control**: Four quick presets (`Balanced`, `Lively`, `Calm`, `FX Show`), live phase countdown in the footer, `Switch Phase Now`, and `Reset Defaults`.

### 4. Editable Default Layout & Hybrid 60fps Engine

- **Default Layout Editor**: Drag companions and the prop along the composer edge, lift characters onto others to build persistent stacks, and save. Normal dragging outside edit mode stays temporary.
- **Hybrid 60fps Motion + 100ms Pixel Cadence**: Walking, jumps, cross-tower transfers, and returning home run on demand at 60fps via `requestAnimationFrame` with real-time parabolic interpolation (automatically pausing when idle, dozing, or hidden), while pixel sprite frames keep their crisp `100ms` retro cadence.
- **Zero-Lag Dragging**: Light start thresholds (`3px` for main actors, `2px` for mini crabs and props), synchronous pointer tracking with damped tilt, preserved drop-shadow/soft-glow filters during drag, and pixel rainbow spark trails when dragging Rainbow Cat.

---

## Installation & Removal

All five clients live in this single repository. You can download just the archive for your client from [GitHub Releases](https://github.com/CryingCamel/Pixel-Companion/releases) (extract the full archive before running the installer), or clone the repository and enter the corresponding folder under `packages/`. **DeepSeek Harness** users can also install directly from npm / the built-in plugin marketplace.

### Google Antigravity (`packages/antigravity`)

```powershell
cd packages\antigravity
pwsh -File .\Install.ps1
```

- Deploys to `%USERPROFILE%\.gemini\config\plugins\pixel-companion` and initializes `%USERPROFILE%\.gemini\config\pixel-companion.json` (existing configs are preserved on upgrade; pass `-ResetConfig` to restore defaults).
- If you also use **Obsidian Prism**, turn off its built-in mascot in Prism settings to avoid overlap.
- If Antigravity was launched without CDP enabled, append `--remote-debugging-port=0` to your Antigravity shortcut target and restart once.
- **Uninstall**: Remove via Antigravity Customizations, or run `pwsh -File .\Uninstall.ps1` (add `-RemoveConfig` to delete config).

### Codex / ChatGPT Desktop (`packages/codex`)

```powershell
cd packages\codex
pwsh -File .\Install.ps1
```

- Installs locked dependencies, compiles Windows native helpers, deploys runtime files to `%LOCALAPPDATA%\Codex Pixel Companion`, and registers the per-user scheduled task `Codex Pixel Companion`.
- Preferences are stored in `%APPDATA%\Codex Pixel Companion\config.json` (automatically migrated from legacy `%APPDATA%\Prism Companion\config.json` on upgrade). Disable or stop the scheduled task in Windows Task Scheduler to turn it off.

### DeepSeek Harness (`packages/dsh` / npm `dsh-pixel-companion`)

- **Desktop (recommended)**: Open **Settings → Plugins / Plugin Marketplace**, search **`dsh-pixel-companion`**, install & enable it, then reload the window (`Ctrl+R`).
- **Web**: Install in one command:
  ```bash
  dsh plugin --profile web add dsh-pixel-companion
  ```
- **Local directory install (offline / development fallback)**:
  1. Keep `packages\dsh` in a permanent directory (DSH loads local plugins by path reference).
  2. Run `pwsh -File .\Install.ps1` inside `packages\dsh` to verify and build `client.js`.
  3. Open **Settings → Plugins → Install from local directory**, select `packages\dsh`, enable it, and reload the window.
- **Uninstall**: Disable or remove the plugin inside DeepSeek Harness settings (or run `pwsh -File .\Uninstall.ps1` to verify cleanup).

### OpenCode (Rune) Desktop (`packages/opencode`, v0.1.0 Early Preview)

```powershell
cd packages\opencode
pwsh -File .\Install.ps1
```

> Without PowerShell 7, use Windows PowerShell 5.1: `powershell -ExecutionPolicy Bypass -File .\Install.ps1`.

- **Scope & status**: Targets Windows **OpenCode (Rune)** native Rust/GPU desktop (`opencode-desktop.exe`) only — **not compatible with the Electron desktop app or terminal TUI**. Currently an early `v0.1.0` port tested on single-monitor Windows 10/11 x64; if you encounter multi-DPI offset or a popup/approval card that does not trigger `peek`, please open an Issue.
- **Deployment & hooks**: Leaves the OpenCode binary untouched, deploys runtime files to `%LOCALAPPDATA%\OpenCode Pixel Companion`, compiles `ComposerBounds.exe` & `FollowOpenCode.exe`, and registers the per-user scheduled task `OpenCode Pixel Companion`. Tracks AccessKit semantic nodes and connects to the local `/api/event` SSE stream via `%USERPROFILE%\.config\opencode\service.json` (automatically falling back to UIA tracking if the local service is unreachable).
- Preferences and home layout are saved in `%APPDATA%\OpenCode Pixel Companion\config.json` (preserved across upgrades).
- **Uninstall**: Run `pwsh -File .\Uninstall.ps1` (or `powershell -ExecutionPolicy Bypass -File .\Uninstall.ps1`; pass `-RemoveConfig` to also delete preferences).

### Alma Desktop (`packages/alma`, v0.1.0)

```powershell
cd packages\alma
pwsh -File .\Install.ps1
```

> Without PowerShell 7, use Windows PowerShell 5.1: `powershell -ExecutionPolicy Bypass -File .\Install.ps1`.

- **Scope & deployment**: Targets Windows 10/11 x64 native **Alma** desktop (`Alma.exe` / `MyGoWindow`) without modifying Alma itself. Deploys runtime files to `%LOCALAPPDATA%\Alma Pixel Companion` (automatically pruning superseded `runtime-*` folders after upgrade), compiles `ComposerBounds.exe` & `FollowAlma.exe`, and registers the per-user scheduled task `Alma Pixel Companion`.
- **Tracking & hooks**: Per-Monitor V2 DPI UIA composer tracking clears in-card attachment chips while excluding out-of-card suggestion panes, paired with zero-`setBounds` GPU native-refresh spring lift/drop rebound, narrow-composer adaptive zoom, and a local REST + WebSocket bridge (`http://127.0.0.1:23001`, overridable via `ALMA_SERVER_URL`) for live theme, model, streaming, approval-card yield, and compaction/plan/goal/swarm events.
- Preferences and home layout are saved in `%APPDATA%\Alma Pixel Companion\config.json` (preserved across upgrades).
- **Uninstall**: Run `pwsh -File .\Uninstall.ps1` (or `powershell -ExecutionPolicy Bypass -File .\Uninstall.ps1`; pass `-RemoveConfig` to also delete preferences).

---

## Let Your AI Install It for You

If you prefer not to run scripts manually, let your AI assistant (Codex, Antigravity, DeepSeek Harness, OpenCode, or Alma) handle the setup and checks for you:

- Send the repository URL `https://github.com/CryingCamel/Pixel-Companion` (or simply `dsh-pixel-companion` for DeepSeek Harness), **or** download the matching client archive from [Releases](https://github.com/CryingCamel/Pixel-Companion/releases) and share the file/folder with your AI.
- Paste the prompt below:

```text
Please help me install Pixel Companion (repo: https://github.com/CryingCamel/Pixel-Companion ; if I attached a zip archive or local folder, use that directly).

Pick the matching package for the client you are running in:
1. Google Antigravity: use packages/antigravity, run Install.ps1, verify Node.js >= 22 and DevToolsActivePort, and remind me to disable Obsidian Prism's built-in mascot if installed.
2. Codex / ChatGPT Desktop: use packages/codex, check Node.js >= 22.12 and PowerShell 7, and run Install.ps1 to install dependencies, build Windows helpers, and register the scheduled task.
3. DeepSeek Harness: for Desktop, guide me to search and install `dsh-pixel-companion` in Settings -> Plugins (or verify packages/dsh via Install.ps1 for local directory install); for Web, run `dsh plugin --profile web add dsh-pixel-companion`.
4. OpenCode: first verify I am running Windows OpenCode (Rune) native desktop (`opencode-desktop.exe`, not the Electron desktop app or terminal TUI); if so, use packages/opencode, check Node.js >= 22.12 and PowerShell 7/5.1, run Install.ps1 to install dependencies, compile native helpers, and register the scheduled task, then confirm the companions appear above the composer.
5. Alma: use packages/alma, check Node.js >= 22.12 and PowerShell 7/5.1, run Install.ps1 to install dependencies, compile ComposerBounds.exe & FollowAlma.exe, and register the scheduled task, then confirm the companions sit cleanly above the Alma composer without flickering.

Verify the result when done and list any remaining manual clicks or restarts I need to perform.
```

---

## License, Upstream & Credits

Licensed under **GNU General Public License v3.0 (`GPL-3.0-only`)**. Copyright © 2026 [CryingCamel](https://github.com/CryingCamel). Full legal notices and upstream license texts are preserved in [`LICENSE`](./LICENSE), [`NOTICE`](./NOTICE), and [`THIRD_PARTY_NOTICES.md`](./THIRD_PARTY_NOTICES.md).

- **Core Upstream**: [RMvdesi/obsidian-prism](https://github.com/RMvdesi/obsidian-prism) (`GPL-3.0-only`, baseline `b41db8ab`) for the `dual-mascot-rig.js` pixel art, poses, physics, and Antigravity event model.
- **Upstream MIT Components & Inspirations (via Obsidian Prism)**: [0DNANCY/agy-claude-style](https://github.com/0DNANCY/agy-claude-style) (MIT), [wp3171216237/dsh-TUI](https://github.com/wp3171216237/dsh-TUI) (MIT, Deepy whale concept), and [claudenoshujin/claude-web](https://github.com/claudenoshujin/claude-web) (mascot pile ecology concept).
- **60fps Motion & Zero-Lag Dragging**: Special thanks to **[NandaNg314](https://github.com/NandaNg314)** for the on-demand 60fps smooth motion, low-threshold zero-lag dragging, damped tilt, and rainbow cat drag trail improvements, integrated while keeping the original `100ms` pixel sprite clock and drag glow/shadow.

---

## Contributing & Community

Feedback and contributions are always welcome:

- **Open an [Issue](https://github.com/CryingCamel/Pixel-Companion/issues)** to report bugs, layout/theme glitches, client compatibility issues, or suggest new animations, features, or additional AI clients.
- **Submit a [Pull Request](https://github.com/CryingCamel/Pixel-Companion/pulls)** for fixes, polish, translations, or new client adapters — just include a brief note on what changed and which client version you tested.
