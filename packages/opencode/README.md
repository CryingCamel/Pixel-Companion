# OpenCode (Rune) 像素伙伴 (OpenCode Pixel Companion)

贴在 Windows 版 **OpenCode (Rune)** 聊天输入框上沿的像素伙伴（[CryingCamel/Pixel-Companion](https://github.com/CryingCamel/Pixel-Companion) 四端合集的一部分）。包含 Clawd 螃蟹、小紫猫、GPT 白龙、DeepSeek 蓝鲸以及牛仔、墨镜、巫师三只迷你蟹，支持 60fps 融合位移、亮/暗主题自适应右键菜单、默认布局编辑、自定义周期与概率设置面板，并联动 OpenCode (Rune) 的输入框状态与本地服务事件流。

> **免责声明**：本工具基于 `GPL-3.0-only` 开源，属于独立的社区衍生作品，与 OpenCode / Anomaly 及 Obsidian Prism 原作者无官方隶属或背书关系。

## 适用范围与当前状态（v0.1.0 早期适配）

- **仅适用于 Windows 版 OpenCode (Rune) 原生桌面端**：针对 Anomaly 基于 Rust + GPU 自绘的原生桌面客户端（进程名 `opencode-desktop.exe`，暴露 AccessKit 语义无障碍树）。**不适用于纯终端 TUI，也不适用于传统 Electron / WebView 版 OpenCode 桌面端**。
- **不修改客户端本体**：采用独立无边框透明 Electron 浮层随 `opencode-desktop.exe` 窗口 Z-order 贴合，OpenCode 自身升级不会覆盖插件。
- **已知边界**：当前为 `v0.1.0` 早期适配，已在 Windows 10/11 x64 单屏环境实测贴合、模型/档位联动与流式响应；多屏不同 DPI 缩放以及个别下拉菜单、审批卡组合的 `peek` 避让仍在持续完善，如遇错位或未避让的弹层欢迎提 [Issue](https://github.com/CryingCamel/Pixel-Companion/issues)。

## 工作方式与联动能力

- **语义 UIA 追踪**：`ComposerBounds.exe` 读取 OpenCode (Rune) 的 AccessKit 节点（`composer`、`prompt`、`model-name`、`preset-variant`、`agent`、`submit`、`session-content-*`），随侧栏收展、窗口缩放、多行输入与附件区域增高自动贴合，并排除聊天正文中的 Markdown 列表避免误触避让。
- **本地服务 SSE 联动（支持自动回退）**：自动读取 `%USERPROFILE%\.config\opencode\service.json` 并连接本机 OpenCode 服务 `/api/event` 实时事件流；若未找到本地服务或连接断开，会自动回退为基于 UIA `submit` 按钮状态的轻量联动。
  - 模型与思考档位识别：按当前会话模型自动切换领队（Claude / Gemini / GPT / DeepSeek），`High` / `XHigh` 思考档位提升流式动画强度。
  - 输入与斜杠反馈：打字点头、`?` 歪头、`!` 惊讶、消息发送反馈，响应会话压缩事件（`session.compaction.started`）及输入 `/plan`、`/compact` 等斜杠指令时触发对应小剧场动画。
  - 运行态反馈：流式运行、常规完成庆祝、≥15 秒长任务全员庆典、执行报错与文件变更提示。
  - 弹层避让：弹出下拉菜单、权限审批或表单提问卡片时自动进入半透明 `peek` 探头避让并穿透鼠标点击。

## 安装方法（Windows 10/11 x64）

环境要求：已安装 Windows 版 **OpenCode (Rune)** 原生桌面端、Node.js 22.12 或更新版本、PowerShell 7 或系统自带 Windows PowerShell 5.1。首次安装需联网下载依赖。

在解压目录（或仓库的 `packages\opencode` 目录）运行：

```powershell
pwsh -File .\Install.ps1
```

若未安装 PowerShell 7，可改用系统自带 Windows PowerShell 5.1：

```powershell
powershell -ExecutionPolicy Bypass -File .\Install.ps1
```

脚本会安装锁定版本依赖、编译本地辅助程序（`ComposerBounds.exe`、`FollowOpenCode.exe`）、部署运行文件到 `%LOCALAPPDATA%\OpenCode Pixel Companion`（与源码目录分离），并注册当前用户的登录计划任务 `OpenCode Pixel Companion`。若 OpenCode (Rune) 已打开，安装完成后几秒内即可在输入框上沿看到伙伴。

- 仅构建验证不注册计划任务：`pwsh -File .\Install.ps1 -PrepareOnly`（如需独立测试目录可附加 `-RuntimeRoot <路径>`）。
- 个人偏好与默认布局保存在 `%APPDATA%\OpenCode Pixel Companion\config.json`（再次运行 `Install.ps1` 原地升级会自动保留原有配置）。

## 卸载方法

```powershell
pwsh -File .\Uninstall.ps1
```

没有 PowerShell 7 时可用 `powershell -ExecutionPolicy Bypass -File .\Uninstall.ps1`。如需同时删除个人配置文件，附加 `-RemoveConfig` 参数。

## 许可与致谢

本项目采用 **GPL-3.0-only** 许可发布（详见 [LICENSE](LICENSE)、[NOTICE](NOTICE)、[THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md)），衍生自 RMvdesi 的 [Obsidian Prism](https://github.com/RMvdesi/obsidian-prism) 与 Codex Pixel Companion；60fps 动效与零滞后拖拽优化致谢 [NandaNg314](https://github.com/NandaNg314)。界面菜单与设置面板不展示版权或致谢注脚，完整声明保留在许可文件与文档中。
