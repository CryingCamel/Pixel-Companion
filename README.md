<div align="center">

<img src="assets/logo.svg" width="88" height="88" alt="Pixel Companion Logo" />

# Pixel Companion

**住在 AI 客户端输入框上沿的像素伙伴（支持 Codex / Antigravity / DeepSeek Harness / OpenCode Rune / Alma）**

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
  <img src="assets/screenshots/hero-dark.png" width="100%" alt="Pixel Companion 界面预览" />
</picture>

<sub>预览图由本仓库前端源码在离线舞台直接渲染，不含真实会话内容。</sub>

</div>

> **免责声明**：Pixel Companion 是基于 GPL-3.0-only 开源的独立社区衍生项目，与 Google LLC、OpenAI、DeepSeek、Anomaly / OpenCode、Alma 及上游 Obsidian Prism 原作者无官方隶属或背书关系。文中提及的客户端名称仅作兼容性说明。

---

## 这是什么

Pixel Companion 是一套贴在聊天输入框上沿活动的像素小宠物，目前整理在同一仓库里，提供五个客户端的适配版本：

- **Codex / ChatGPT 桌面端**（[`packages/codex`](./packages/codex)）
- **Google Antigravity**（[`packages/antigravity`](./packages/antigravity)）
- **DeepSeek Harness (DSH)**（[`packages/dsh`](./packages/dsh)）
- **OpenCode (Rune) 桌面端（早期适配）**（[`packages/opencode`](./packages/opencode)）——仅适用于 Windows 下的 Rust/GPU 原生桌面端 OpenCode (Rune)，不适用于传统 Electron 桌面版或纯终端 TUI
- **Alma 桌面端**（[`packages/alma`](./packages/alma)）——适用于 Windows 原生桌面端 Alma（`Alma.exe` / `MyGoWindow`）

它最初源于 [RMvdesi/obsidian-prism](https://github.com/RMvdesi/obsidian-prism) 里的像素伙伴模块。原版偏向随主题附带的小彩蛋，选项较少；这个项目把宠物部分独立出来，补齐了逐只配置、自由漫游、跨塔跳跃、默认布局编辑、周期与概率可视化调节、60fps 丝滑位移与零滞后拖拽，以及五端各自的客户端适配和亮暗主题跟随。

---

## 五端适配一览

| 维度 | Codex Desktop (`packages/codex`) | Antigravity (`packages/antigravity`) | DeepSeek Harness (`packages/dsh`) | OpenCode (Rune) (`packages/opencode`) | Alma Desktop (`packages/alma`) |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **接入形态** | 独立无边框透明 Electron 浮窗 + Windows UI Automation 贴合输入框 | 原生 Sidecar 守护进程 + CDP 热注入（零 ASAR 修改） | 原生客户端插件（构建为单文件 `client.js`） | 独立透明 Electron 浮窗 + AccessKit UIA 追踪 + 本地服务 `/api/event` SSE 联动 | 独立透明 Electron 浮窗 + Per-Monitor V2 DPI UIA 追踪 + 本地服务 REST/WS 联动（零修改本体） |
| **默认领队** | GPT 白龙（支持切换） | 随所选模型自动切换（Claude / Gemini / GPT / DeepSeek） | DeepSeek 蓝鲸（随模型按钮动态切换） | 随当前会话模型与思考档位自动切换（Claude / Gemini / GPT / DeepSeek） | 随当前会话模型与思考档位自动切换（Claude / Gemini / GPT / DeepSeek） |
| **聊天框联动** | 跟随输入框与侧栏变化、收回短落回弹、「文件已更改」条水平避让 | 打字、发送、斜杠命令小剧场、流式/完成/报错、复制代码、文件变更、模型切换、弹窗 `peek` 避让 | 打字、发送、斜杠命令、流式/长任务/报错、复制代码、文件变更、模型切换、菜单与审批卡 `peek` 避让 | 打字、发送、压缩/斜杠小剧场、流式/长任务/报错、文件变更、模型与思考档位切换、菜单与审批卡 `peek` 避让（无本地服务时自动回退 UIA） | 打字、发送、附件增删 GPU 弹簧升降回弹、窄输入栏自适应缩放、压缩/计划/目标/Swarm 小剧场、流式/长任务/报错、文件变更、菜单与审批卡 `peek` 避让（无本地服务时自动回退 UIA） |
| **配置保存位置** | `%APPDATA%\Codex Pixel Companion\config.json` | `~/.gemini/config/pixel-companion.json`（多窗口同步） | 渲染进程 `localStorage`（`pixel-companion:config:v1`，跨窗口同步） | `%APPDATA%\OpenCode Pixel Companion\config.json` | `%APPDATA%\Alma Pixel Companion\config.json` |
| **系统与依赖** | Windows 10/11 x64、Node.js 22.12+、PowerShell 7（首次安装需联网装依赖） | Windows（兼容 macOS/Linux）、Node.js 22.12+（零外部 npm 依赖） | DeepSeek Harness Windows 桌面端（内置产物直接安装，重构建需 Node.js 22+） | Windows 10/11 x64、OpenCode (Rune) 原生桌面端、Node.js 22.12+、PowerShell 7 / 5.1（首次安装需联网装依赖） | Windows 10/11 x64、Alma 原生桌面端、Node.js 22.12+、PowerShell 7 / 5.1（首次安装需联网装依赖） |

---

## 功能详情

### 1. 七只像素伙伴与三种摆件

默认全员登场，也可以在「登场伙伴」中按单只开关：

- **四只主宠**：Clawd 螃蟹、小紫猫、GPT 白龙、DeepSeek 蓝鲸
- **三只迷你蟹**：牛仔迷你蟹、墨镜迷你蟹、巫师迷你蟹
- **三种可拖拽摆件**：仙人掌、小台灯、沙漏（也可设为「自动」按昼夜与状态切换）

默认出厂布局把沙漏放在左侧，四只主宠分列左右并带着三组叠放（牛仔→蓝鲸、墨镜→小紫猫、巫师→Clawd），小紫猫彩虹形态默认开启。

### 2. 逐只精细定制与亮/暗自适应右键菜单

右键点击任意角色或摆件即可展开设置菜单；菜单、布局编辑栏和设置弹窗都会跟随客户端的浅色/深色主题自动切换，不需要刷新页面。

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="assets/screenshots/menu-dark.png" />
    <source media="(prefers-color-scheme: light)" srcset="assets/screenshots/menu-light.png" />
    <img src="assets/screenshots/menu-dark.png" width="100%" alt="像素伙伴右键菜单与亮暗主题自适应" />
  </picture>
</p>

- **外观与造型**：逐只切换「原版像素」或「柔光」（淡蓝色边缘光），以及待机造型（站立 / 睡脸 / 探头 / 笑脸 / 惊讶 / 趴平；迷你蟹为站立 / 迈步 / 招手）。
- **动作与待机动作**：可随时喂甜甜圈、喝咖啡或把角色抛起来；也可为每只角色指定待机动作——包含各角色专属动作（Clawd 张钳托举/保持平衡、小紫猫理毛/追光点/伸展、白龙喷火、蓝鲸喷水）以及散步与表情、道具与日常、演出与彩蛋、主题小剧场四大分组。
- **角色特效与彩虹形态**：逐只开关头顶特效，指定特效样式（角色原有 / 随机 / 爱心 / 星芒 / 音符）并即时预览；小紫猫单独提供「彩虹形态」（随机 / 始终开启 / 关闭）。
- **伙伴互动**：支持一键「随机互动」、全员「叠叠乐」、「落地集合」、「伙伴小剧场」、「彩虹彩蛋」、「换位领队」、「一起打盹」、「醒醒啦」与「回到默认布局」。

### 3. 可视化「自定义设置…」面板

右键点击菜单底部的 **「自定义设置…」** 打开独立设置面板，所有调节实时生效并自动持久化：

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="assets/screenshots/settings-dark.png" />
    <source media="(prefers-color-scheme: light)" srcset="assets/screenshots/settings-light.png" />
    <img src="assets/screenshots/settings-dark.png" width="100%" alt="像素伙伴自定义设置面板" />
  </picture>
</p>

- **切换周期与节奏**：自由活动时长（`0.5–30` 分钟）、默认布局休息时长（`0.5–20` 分钟）、动作/特效切换间隔（`0.5–10` 秒）、散步换位间隔（`1–20` 秒），运行时带小幅自然随机浮动。
- **七类自动互动权重（`0–100`）**：日常表情与专属动作、角色头顶特效展示、跳跃与跨塔叠叠乐、伙伴双人小剧场、喂甜甜圈/喝咖啡、小紫猫随机彩虹彩蛋、偶尔自行抛起弹跳；滑块右侧实时换算实际占比 `%`，拉到 `0` 即关闭该项。
- **四种随机特效样式占比（`0–100`）**：角色原有专属特效、爱心、星芒、音符，角色特效样式设为「随机」时按此比例抽取。
- **四套快捷预设与即时控制**：内置 `均衡默认`、`热闹活泼`、`安静陪伴`、`特效狂欢` 四套预设，页脚实时显示当前阶段（活动中 / 休息中）与剩余倒计时，支持「立即切换活动/休息」和「恢复默认」。

### 4. 默认布局编辑与自由漫游物理

- **编辑默认布局**：右键点击「编辑默认布局…」，在输入框上沿直接拖动伙伴和摆件，把一只角色举到另一只头顶即可叠放；点击「保存布局」后，每次启动和回家休息都会回到这个队形。平时不进编辑模式的拖动属于临时摆放。
- **自由漫游与跨塔跳跃**：活动阶段里，伙伴在摆件右侧自由散步、触发动作与双人小剧场，不同体型的角色可以互相叠放，跨塔时会从塔顶按逐只、两只一批、随机分批或整塔起跳落到目标塔顶；迷你蟹被挡住一阵后会自己往旁边走出。时间一到，全员逐步走回默认布局并重新叠好休息。

### 5. 60fps 丝滑位移 + 100ms 经典像素帧融合

为了让像素伙伴既顺滑又不丢失像素画原本的节奏感，五端统一采用融合渲染策略：

- **按需 60fps 位移**：有角色散步、跳跃、跨塔或归位时自动启动 `requestAnimationFrame`，按真实经过毫秒计算位置与抛物线；静止、打盹或窗口隐藏后自动停掉高频循环省电。
- **原版 100ms 像素帧节奏**：眨眼、呼吸、挥手、喷火、小剧场等逐帧像素动画保持原有 `TICK = 100ms` 节拍，不会被加速拉快。
- **零滞后跟手拖拽**：主宠 `3px`、迷你蟹与摆件 `2px` 起手，指针移动直接同步更新位置与阻尼倾斜；拖拽期间保持原有的阴影和淡蓝柔光滤镜不闪烁，拖动彩虹形态的小紫猫还会洒出像素星屑拖尾。

---

## 安装与卸载

五端源码统一维护在同一个仓库中。你可以直接前往 [GitHub Releases](https://github.com/CryingCamel/Pixel-Companion/releases) 只下载对应客户端的压缩包（请先完整解压再运行脚本），也可以克隆整个仓库后进入对应目录操作；**DeepSeek Harness** 用户还支持直接通过 npm / 插件市场一键安装。

### 1. Google Antigravity（`packages/antigravity`）

```powershell
cd packages\antigravity
pwsh -File .\Install.ps1
```

> 没有 PowerShell 7 时，可改用 `powershell -ExecutionPolicy Bypass -File .\Install.ps1`。

- 脚本会将插件部署至 `%USERPROFILE%\.gemini\config\plugins\pixel-companion`，并在 `%USERPROFILE%\.gemini\config\pixel-companion.json` 初始化默认布局（再次运行升级会自动保留你现有的个人配置；如需恢复出厂布局可加 `-ResetConfig`）。
- 如果你同时安装了 **Obsidian Prism**，建议在 Obsidian Prism 设置中关闭其内置宠物，避免两套宠物重叠；此时 Antigravity 调试端口通常已开启，安装后几秒内即可生效。
- 若未使用 Obsidian Prism 且未开启 CDP 调试端口，请右键 Antigravity 快捷方式 → 属性 → 目标末尾追加 `--remote-debugging-port=0`，保存后重启一次 Antigravity。
- **卸载**：在 Antigravity 插件管理页禁用/卸载，或在目录内运行 `pwsh -File .\Uninstall.ps1`（加 `-RemoveConfig` 可一并删除个人配置）。

### 2. Codex / ChatGPT 桌面端（`packages/codex`）

```powershell
cd packages\codex
pwsh -File .\Install.ps1
```

- 脚本会下载锁定版本依赖、编译本地 Windows 辅助程序，并部署到 `%LOCALAPPDATA%\Codex Pixel Companion`（运行目录与源码目录分离），同时注册当前用户的「Codex Pixel Companion」登录任务。
- 再次运行 `Install.ps1` 可原地更新，角色、布局与行为设置保存在 `%APPDATA%\Codex Pixel Companion\config.json`（从旧版 `%APPDATA%\Prism Companion\config.json` 升级时会自动迁移）。
- **停用**：在 Windows「任务计划程序」中停止并禁用「Codex Pixel Companion」任务即可。

### 3. DeepSeek Harness（`packages/dsh` / npm 包 `dsh-pixel-companion`）

- **桌面端（推荐）**：打开 DeepSeek Harness → **设置 → 插件 / 插件市场**，搜索 **`dsh-pixel-companion`** 点击安装并启用，刷新窗口（`Ctrl+R`）即可看到像素伙伴。
- **Web 版**：一行命令安装：
  ```bash
  dsh plugin --profile web add dsh-pixel-companion
  ```
- **本地目录安装（离线或调试备选）**：
  1. 将 `packages\dsh` 目录放到一个长期保留的位置（本地模式以路径引用加载，移动或删除目录会让插件失效）。
  2. 在该目录运行一次自检与构建校验：
     ```powershell
     cd packages\dsh
     pwsh -File .\Install.ps1
     ```
  3. 打开 DeepSeek Harness → **设置 → 插件 → 从本地目录安装**，指向 `packages\dsh` 并启用，刷新窗口即可。
- **卸载**：在 DeepSeek Harness「设置 → 插件」中停用或移除「像素伙伴」即可（本地安装也可运行 `pwsh -File .\Uninstall.ps1` 核查状态）。

### 4. OpenCode (Rune) 桌面端（`packages/opencode`，v0.1.0 早期适配）

```powershell
cd packages\opencode
pwsh -File .\Install.ps1
```

> 没有 PowerShell 7 时，可改用系统自带 PowerShell 5.1：`powershell -ExecutionPolicy Bypass -File .\Install.ps1`。

- **适用范围与现状**：仅支持 Windows 下的 **OpenCode (Rune)** 原生桌面端（Rust + GPU 自绘，`opencode-desktop.exe`），**不适用于传统 Electron 桌面版或纯终端 TUI**。目前为 `v0.1.0` 早期适配，已在 Windows 10/11 x64 单屏环境实测；多屏不同 DPI 缩放及个别弹层避让如遇异常欢迎提 Issue。
- **部署与联动**：不修改 OpenCode 本体文件，会将运行环境部署到 `%LOCALAPPDATA%\OpenCode Pixel Companion`，编译 `ComposerBounds.exe` 与 `FollowOpenCode.exe` 并注册登录计划任务「OpenCode Pixel Companion」。运行时追踪 AccessKit 语义节点，并自动读取 `%USERPROFILE%\.config\opencode\service.json` 连接本机服务 `/api/event` SSE 事件流（连不上时自动回退 UIA 追踪）。
- 个人设置与默认布局保存在 `%APPDATA%\OpenCode Pixel Companion\config.json`（再次运行 `Install.ps1` 原地升级会自动保留配置）。
- **卸载**：运行 `pwsh -File .\Uninstall.ps1`（或 `powershell -ExecutionPolicy Bypass -File .\Uninstall.ps1`；加 `-RemoveConfig` 可一并删除个人配置）。

### 5. Alma 桌面端（`packages/alma`，v0.1.0）

```powershell
cd packages\alma
pwsh -File .\Install.ps1
```

> 没有 PowerShell 7 时，可改用系统自带 PowerShell 5.1：`powershell -ExecutionPolicy Bypass -File .\Install.ps1`。

- **适用范围与部署**：适用于 Windows 10/11 x64 原生桌面端 **Alma**（`Alma.exe` / `MyGoWindow`）。不修改 Alma 本体，会将运行环境部署到 `%LOCALAPPDATA%\Alma Pixel Companion`（升级确认运行后自动清理旧 `runtime-*` 目录），编译 `ComposerBounds.exe` 与 `FollowAlma.exe` 并注册登录计划任务「Alma Pixel Companion」。
- **追踪与联动**：高精度 Per-Monitor V2 DPI UIA 追踪输入框外框与框内附件条（自动排除框外快捷追问胶囊）、GPU 原生刷新率弹簧升降回弹、窄输入栏自适应缩放，并连接 Alma 本地服务（默认 `http://127.0.0.1:23001`，支持 `ALMA_SERVER_URL` 覆盖）的 `/ws/threads` 与 `/ws/settings` 同步亮/暗主题、模型阵营、流式状态、审批卡避让与压缩/计划/目标/Swarm 事件。
- 个人设置与默认布局保存在 `%APPDATA%\Alma Pixel Companion\config.json`（再次运行 `Install.ps1` 原地升级会自动保留配置）。
- **卸载**：运行 `pwsh -File .\Uninstall.ps1`（或 `powershell -ExecutionPolicy Bypass -File .\Uninstall.ps1`；加 `-RemoveConfig` 可一并删除个人配置）。

---

## 让 AI 帮你一键安装

不想自己敲命令或排查路径，可以直接让正在用的 AI（Codex、Antigravity、DeepSeek Harness、OpenCode 或 Alma）帮你装好并做完检查：

- **直接发链接**：把本仓库地址 `https://github.com/CryingCamel/Pixel-Companion` 发给对应的 AI（如果是 DeepSeek Harness，也可以只报 npm 包名 `dsh-pixel-companion`）；
- **或者发压缩包**：先从 [Releases](https://github.com/CryingCamel/Pixel-Companion/releases) 下载对应客户端的压缩包（`antigravity` / `codex` / `dsh` / `opencode` / `alma`），直接把压缩包或解压后的文件夹路径发给 AI。

随后复制下面这段提示词发给它即可：

```text
请帮我安装 Pixel Companion 像素伙伴插件（仓库地址：https://github.com/CryingCamel/Pixel-Companion ，若我已附带对应压缩包或本地目录，优先直接使用本地文件）。

请按你当前所处的客户端自动选择对应的安装路径：
1. 如果你是 Google Antigravity：使用 packages/antigravity，运行 Install.ps1 完成部署，检查 Node.js 版本与 DevToolsActivePort 调试端口状态，并提醒我若装了 Obsidian Prism 需关闭其内置宠物；
2. 如果你是 Codex / ChatGPT 桌面端：使用 packages/codex，检查 Node.js 22.12+ 与 PowerShell 7 环境，运行 Install.ps1 完成依赖安装、本地辅助程序编译与登录任务注册；
3. 如果你是 DeepSeek Harness：桌面端指导我在「设置 → 插件 / 插件市场」搜索安装 dsh-pixel-companion（或帮我完成本地目录 packages/dsh 的 Install.ps1 自检并告诉我选择的目录路径）；如果是 Web 版，直接帮我执行 `dsh plugin --profile web add dsh-pixel-companion`；
4. 如果你是 OpenCode：先确认当前运行的是 Windows 版 OpenCode (Rune) 原生桌面端（opencode-desktop.exe，非 Electron 版桌面端或纯终端 TUI）；确认符合后使用 packages/opencode，检查 Node.js 22.12+ 与 PowerShell 7/5.1 环境，运行 Install.ps1 完成依赖安装、原生辅助程序编译与计划任务注册，并确认伙伴已贴合在输入框上沿；
5. 如果你是 Alma：使用 packages/alma，检查 Node.js 22.12+ 与 PowerShell 7/5.1 环境，运行 Install.ps1 完成依赖安装、ComposerBounds.exe / FollowAlma.exe 编译与计划任务注册，并确认伙伴已贴合在 Alma 输入框上沿且无闪烁。

安装完成后请帮我复核状态，如果还有需要我手动点击或重启客户端的步骤，请直接列出清晰的操作指引。
```

---

## 仓库结构

```text
Pixel-Companion/
├── README.md                  # 简体中文说明（默认）
├── README.en.md               # English README
├── README.ja.md               # 日本語 README
├── README.fr.md               # Français README
├── LICENSE                    # GNU GPL v3.0 许可全文
├── NOTICE                     # 上游声明与衍生修改记录（GPL-3.0 Section 5 & 7）
├── THIRD_PARTY_NOTICES.md     # 第三方 MIT 开源组件版权与许可
├── assets/
│   ├── logo.svg
│   ├── icon-256.png
│   └── screenshots/           # 亮/暗双主题界面与设置面板预览图
├── shared/                    # 五端共享核心（零重复单一真相源）
│   ├── dual-mascot-rig.js     # 统一像素物理与按需 60fps 融合引擎（含预编译像素 Span 与挤压缓存）
│   ├── companion-ui.js        # Antigravity & DSH 共享菜单、设置面板、布局编辑与主题引擎
│   ├── companion.css          # 亮/暗双主题共享样式表
│   └── config.default.json    # 默认配置
└── packages/
    ├── alma/                  # Windows Alma 原生桌面端透明浮窗 + WebSocket 联动与 GPU 弹簧升降版
    ├── antigravity/           # Google Antigravity 原生 Sidecar 插件（轻量宿主适配层）
    ├── codex/                 # Windows Codex / ChatGPT 透明浮窗版
    ├── dsh/                   # DeepSeek Harness 客户端插件（npm 包 dsh-pixel-companion）
    └── opencode/              # Windows OpenCode (Rune) 透明浮窗 + 本地服务 SSE 联动版
```

---

## 相较原版的改动与上游致谢

本项目基于 **GPL-3.0-only** 许可发布（Copyright © 2026 [CryingCamel](https://github.com/CryingCamel)），完整保留上游许可与声明，详见 [`LICENSE`](./LICENSE)、[`NOTICE`](./NOTICE) 和 [`THIRD_PARTY_NOTICES.md`](./THIRD_PARTY_NOTICES.md)。

### 上游项目来源

- **[RMvdesi/obsidian-prism](https://github.com/RMvdesi/obsidian-prism)**（`GPL-3.0-only`，基线提交 `b41db8ab`）：提供了 `dual-mascot-rig.js` 的角色像素美术、姿势帧库、基础物理与 Antigravity 生态联动事件定义。
- **Obsidian Prism 吸收与致谢的像素伙伴上游（MIT / 设计灵感）**：
  - [0DNANCY/agy-claude-style](https://github.com/0DNANCY/agy-claude-style)（MIT）——像素伙伴骨架基础
  - [wp3171216237/dsh-TUI](https://github.com/wp3171216237/dsh-TUI)（MIT，by chimney）——Deepy DeepSeek 蓝鲸形象与喷水动画灵感
  - [claudenoshujin/claude-web](https://github.com/claudenoshujin/claude-web)（by lulu）——叠叠乐与微生态交互灵感

### 下游主要改进与贡献致谢

- **体验重构与五端适配（[CryingCamel](https://github.com/CryingCamel)，2026-11-25 – 2026-12-13）**：
  - 独立拆分为 Codex / Antigravity / DeepSeek Harness / OpenCode (Rune) / Alma 五端适配版本，其中 OpenCode (Rune) 端接入本机 `/api/event` SSE 事件流，Alma 端接入本机 `/ws/threads` 与 `/ws/settings` 事件流并实现框内附件避让、GPU 弹簧升降回弹与窄输入栏自适应缩放；
  - 加入整数像素塔体轮廓渲染、全员七只逐只配置（外观柔光、造型、动作、特效样式、彩虹形态）、自由漫游与多批次跨塔跳跃、默认布局编辑器、自定义周期与触发概率面板（15 滑块 + 4 预设），以及五端亮/暗主题实时自适应。
- **60fps 动效与零滞后拖拽贡献致谢**：特别感谢 **[NandaNg314](https://github.com/NandaNg314)** 提供的按需 60fps 丝滑运动、低阈值零滞后跟手拖拽、阻尼倾斜与彩虹小紫猫拖拽星屑拖尾改进，并在此基础上融合保留了原版 `100ms` 像素动画节拍与拖拽投影柔光。

---

## 反馈与参与贡献

欢迎通过 GitHub 一起完善这个项目：

- **提交 [Issue](https://github.com/CryingCamel/Pixel-Companion/issues)**：反馈使用中遇到的 Bug、界面错位、客户端版本兼容问题，或者提出新动作、新特效与新 AI 客户端的适配建议。
- **提交 [Pull Request](https://github.com/CryingCamel/Pixel-Companion/pulls)**：欢迎直接贡献修复、交互优化、更多语言文档或新客户端适配（请在 PR 中简要说明改动范围与测试过的客户端版本）。
