# Alma 像素伙伴 (Alma Pixel Companion)

贴在 Windows 版 **Alma** 原生桌面端聊天输入框上沿的像素伙伴（[CryingCamel/Pixel-Companion](https://github.com/CryingCamel/Pixel-Companion) 系列适配之一）。包含 Clawd 螃蟹、小紫猫、GPT 白龙、DeepSeek 蓝鲸以及牛仔、墨镜、巫师三只迷你蟹，支持 60fps 按需融合位移、零滞后跟手拖拽、亮/暗主题自适应右键菜单、默认布局编辑、自定义周期与概率设置面板，并实时联动 Alma 输入框与本地服务事件流。

> **免责声明**：本工具基于 `GPL-3.0-only` 开源，属于独立的社区衍生作品，与 Alma 及 Obsidian Prism 原作者无官方隶属或背书关系。

## 适用范围

- **适用于 Windows 10/11 x64 原生桌面端 Alma**（进程名 `Alma.exe`，窗口类 `MyGoWindow` / `MyGoSurface`）。
- **不修改 Alma 本体**：采用独立无边框透明 Electron 浮层紧贴 `Alma.exe` 窗口 Z-order，Alma 自身更新不会覆盖插件；关闭或最小化到托盘时自动隐藏浮层，唤起主窗口时瞬时恢复。

## 工作方式与联动能力

- **高精度 UIA 输入框追踪（Per-Monitor V2 DPI）**：`ComposerBounds.exe` 直接读取 `MyGoSurface` 的主聊天输入框、框内顶部附件/图片条、底部工具栏与顶部面包屑标题，精准贴合输入框卡片外框上沿（自动排除框外快捷追问胶囊与新对话欢迎语，并避让左侧边栏）。
- **GPU 原生刷新率弹簧升降与窄输入栏适配**：浮窗底边锚定输入框卡片底边并预留顶部透明升降缓冲，上传/删除附件或多行输入时在渲染层以显示器原生刷新率驱动真实弹簧物理（上升过冲回弹、下落重力二次弹跳），不触发 OS 窗口重绘抖动；窄输入框（如新对话页或分屏 `< 600 DIP`）自动启用平滑缩放并反向补偿菜单与布局栏字号。
- **Alma 本地服务 WebSocket 实时联动（支持 UIA 自动回退）**：连接本机 `http://127.0.0.1:23001`（可通过环境变量 `ALMA_SERVER_URL` 覆盖）的 `/api/settings`、`/api/threads`、`/ws/threads` 与 `/ws/settings`：
  - **亮/暗主题实时同步**：优先读取 Alma 设置与 `theme_preview` 推送，右键菜单、布局编辑栏与自定义设置窗即时切换配色，断连时回退 DWM/系统主题。
  - **模型阵营与思考档位**：按当前会话模型自动切换领队（Claude / Gemini / GPT / DeepSeek），高思考/推理档位提升流式动画强度。
  - **打字与斜杠指令**：打字点头、`?` 歪头、`!` 惊讶、消息发送反馈，响应 `/plan`、`/goal`、`/boost`、`/teamwork`、`/swarm`、`/browser`、`/compact`、`/schedule`、`/grill-me`、`/learn` 斜杠指令，以及上下文自动压缩（`context_compaction_started`）、计划更新（`plan_update`）、目标更新（`goal_updated` / `thread_goal_updated`）、Swarm/Lead/Legion 编排等实时事件。
  - **运行态与文件变更**：流式生成（`停止生成`按钮绝对优先于右侧`插话`/`发送消息`，且新对话与历史会话状态隔离）、常规完成庆祝、≥15 秒长任务全员庆典、执行报错与文件修改提示。
  - **弹层与审批卡避让**：弹出下拉菜单、模型选择、斜杠补全、权限审批按钮（允许/批准/拒绝）或浮窗（如 `MyGoFlyoutShadow`）覆盖舞台区时自动进入半透明 `peek` 探头避让并穿透鼠标点击。

## 安装方法（Windows 10/11 x64）

环境要求：已安装 Windows 版 **Alma** 桌面端、Node.js 22.12 或更新版本、PowerShell 7 或系统自带 Windows PowerShell 5.1。首次安装需要联网安装 Electron 与 `koffi` 依赖。

在源码目录运行：

```powershell
pwsh -File .\Install.ps1
```

（若未安装 PowerShell 7，也可运行 `powershell -ExecutionPolicy Bypass -File .\Install.ps1`。）

脚本会安装锁定版本依赖、编译本地辅助程序（`ComposerBounds.exe`、`FollowAlma.exe`）、部署运行文件到 `%LOCALAPPDATA%\Alma Pixel Companion`（与源码目录分离，并在升级确认运行后自动清理旧 `runtime-*` 目录），并注册当前用户的登录计划任务 `Alma Pixel Companion`。若 Alma 已打开，安装完成后几秒内即可在输入框上沿看到像素伙伴。

- 仅构建验证不注册计划任务：`pwsh -File .\Install.ps1 -PrepareOnly`（如需独立测试目录可附加 `-RuntimeRoot <路径>`）。
- 个人偏好与默认布局保存在 `%APPDATA%\Alma Pixel Companion\config.json`（再次运行 `Install.ps1` 原地升级会自动保留原有配置）。

## 卸载方法

```powershell
pwsh -File .\Uninstall.ps1
```

如需同时删除个人配置文件，附加 `-RemoveConfig` 参数。

## 许可与致谢

本项目采用 **GPL-3.0-only** 许可发布（详见 [LICENSE](LICENSE)、[NOTICE](NOTICE)、[THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md)），衍生自 RMvdesi 的 [Obsidian Prism](https://github.com/RMvdesi/obsidian-prism) 与 Codex / OpenCode Pixel Companion；60fps 动效与零滞后拖拽优化致谢 [NandaNg314](https://github.com/NandaNg314)。界面菜单与设置面板不展示版权或致谢注脚，完整声明保留在许可文件与文档中。
