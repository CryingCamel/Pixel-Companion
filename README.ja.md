<div align="center">

<img src="assets/logo.svg" width="88" height="88" alt="Pixel Companion Logo" />

# Pixel Companion

**AI クライアントの入力欄の上で暮らすピクセルパートナー（Codex / Antigravity / DeepSeek Harness / OpenCode Rune / Alma 対応）**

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
  <img src="assets/screenshots/hero-dark.png" width="100%" alt="Pixel Companion プレビュー" />
</picture>

<sub>本リポジトリのフロントエンド実コードをオフラインステージで直接描画したプレビューです。実際の会話内容は含まれません。</sub>

</div>

> **免責事項**：Pixel Companion は `GPL-3.0-only` の下で公開される独立したコミュニティ派生プロジェクトであり、Google LLC、OpenAI、DeepSeek、Anomaly / OpenCode、Alma および上流 Obsidian Prism の原著作者とは公式な提携・推奨関係にありません。

---

## 概要

Pixel Companion は、チャット入力欄の上辺で歩き回り、積み重なり、会話の状態に合わせて反応する 7 体のピクセルキャラクターと置物のプラグイン集です。1 つのリポジトリで以下の 5 クライアントに対応しています。

- **Codex / ChatGPT デスクトップ版**（[`packages/codex`](./packages/codex)）
- **Google Antigravity**（[`packages/antigravity`](./packages/antigravity)）
- **DeepSeek Harness (DSH)**（[`packages/dsh`](./packages/dsh)）
- **OpenCode (Rune) デスクトップ版（初期プレビュー）**（[`packages/opencode`](./packages/opencode)）— Windows の Rust/GPU ネイティブ版 OpenCode (Rune) 専用（Electron 版デスクトップおよびターミナル TUI は対象外）
- **Alma デスクトップ版**（[`packages/alma`](./packages/alma)）— Windows ネイティブ版 Alma デスクトップ（`Alma.exe` / `MyGoWindow`）対応

[RMvdesi/obsidian-prism](https://github.com/RMvdesi/obsidian-prism) のマスコット機構をベースに独立させ、キャラクターごとの個別設定、自由回遊サイクル、タワー間ジャンプ、デフォルト配置エディタ、行動周期と演出確率のカスタマイズ画面、60fps スムーズ移動＋100ms レトロドット刻みのハイブリッド描画、ライト／ダーク自動追従テーマを追加しています。

---

## クライアント別比較

| 項目 | Codex Desktop (`packages/codex`) | Antigravity (`packages/antigravity`) | DeepSeek Harness (`packages/dsh`) | OpenCode (Rune) (`packages/opencode`) | Alma Desktop (`packages/alma`) |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **動作方式** | 透過 Electron オーバーレイ＋Windows UI Automation で入力欄追従 | ネイティブ Sidecar デーモン＋CDP ライブ注入（ASAR 非改変） | ネイティブクライアントプラグイン（単一 `client.js` 出力） | 透過 Electron オーバーレイ＋AccessKit UIA 追従＋ローカル `/api/event` SSE 連動 | 透過 Electron オーバーレイ＋Per-Monitor V2 DPI UIA 追従＋ローカル REST/WS 連動（本体非改変） |
| **既定リーダー** | GPT 白龍（切替可） | 選択モデルに応じ自動切替（Claude / Gemini / GPT / DeepSeek） | DeepSeek 青鯨（モデルボタンに応じて切替） | セッションのモデルと推論強度に応じ自動切替（Claude / Gemini / GPT / DeepSeek） | セッションのモデルと推論強度に応じ自動切替（Claude / Gemini / GPT / DeepSeek） |
| **入力欄連動** | サイドバー伸縮追従、縮小時のバウンド、「ファイル変更」バー回避 | 入力・送信・スラッシュコマンド劇・生成中／完了／エラー・コピー・モデル切替・メニュー `peek` 回避 | 入力・送信・スラッシュコマンド・生成／長時間完了／エラー・コピー・モデル切替・承認カード `peek` 回避 | 入力・送信・圧縮／スラッシュ劇・生成／長時間完了／エラー・ファイル変更・モデル／推論強度切替・メニュー＆承認 `peek` 回避（ローカルサービス未接続時は UIA に自動フォールバック） | 入力・送信・添付増減時の GPU スプリング昇降バウンド・狭い入力欄の自動ズーム・圧縮／計画／目標／Swarm 劇・生成／完了／エラー・メニュー＆承認 `peek` 回避（UIA フォールバック対応） |
| **設定保存先** | `%APPDATA%\Codex Pixel Companion\config.json` | `~/.gemini/config/pixel-companion.json`（マルチウィンドウ同期） | レンダラ `localStorage`（`pixel-companion:config:v1`・ウィンドウ間同期） | `%APPDATA%\OpenCode Pixel Companion\config.json` | `%APPDATA%\Alma Pixel Companion\config.json` |
| **動作要件** | Windows 10/11 x64、Node.js 22.12+、PowerShell 7 | Windows（macOS/Linux 互換）、Node.js 22.12+（外部 npm 依存なし） | DeepSeek Harness Windows デスクトップ版（再ビルド時のみ Node.js 22+） | Windows 10/11 x64、OpenCode (Rune) ネイティブ版、Node.js 22.12+、PowerShell 7 / 5.1 | Windows 10/11 x64、Alma ネイティブ版、Node.js 22.12+、PowerShell 7 / 5.1 |

---

## 主な機能

### 1. 7 体のキャラクターと 3 種の置物
- **メイン 4 体**：Clawd カニ、紫ネコ、GPT 白龍、DeepSeek 青鯨
- **ミニカニ 3 体**：カウボーイ、サングラス、ウィザード
- **ドラッグ可能な置物**：サボテン、デスクランプ、砂時計（自動切替あり）
- 初期設定では全員登場、左端に砂時計、紫ネコのレインボー形態オン、3 組の積み重ね配置（カウボーイ→青鯨、サングラス→紫ネコ、ウィザード→Clawd）で起動します。

### 2. 個別設定＆クライアントのライト／ダークに自動追従する右クリックメニュー

キャラクターや置物を右クリックすると設定メニューが開きます。メニュー・配置編集バー・カスタム設定画面はいずれもクライアントのライト／ダークテーマ変更にリロードなしで即座に追従します。

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="assets/screenshots/menu-dark.png" />
    <source media="(prefers-color-scheme: light)" srcset="assets/screenshots/menu-light.png" />
    <img src="assets/screenshots/menu-dark.png" width="100%" alt="ライト・ダーク自動追従の右クリックメニュー" />
  </picture>
</p>

- **外観とポーズ**：各キャラごとに「オリジナルピクセル／ソフトグロー（淡い青縁光）」と待機ポーズを指定可能。
- **アクション**：ドーナツやコーヒーをあげたり、上に放り投げたりできるほか、キャラ固有アクション（炎・潮吹き・ハサミ持ち上げ・毛づくろい等）や日常・演出・スラッシュテーマ劇の待機モーションを個別に固定できます。
- **エフェクトとレインボー形態**：頭上エフェクトのオン／オフ、種類（キャラ固有／ランダム／ハート／星／音符）とプレビュー、紫ネコのレインボー形態（ランダム／常時オン／オフ）に対応。
- **グループ交流**：ランダム交流、全員タワー積み、集合、ミニ劇、レインボー演出、リーダー交代、みんなでうたた寝、起こす、既定配置へ戻す。

### 3. ビジュアル「カスタム設定…」パネル

右クリックメニュー下部の **「自定义设置…」** からリアルタイム設定パネルを開けます：

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="assets/screenshots/settings-dark.png" />
    <source media="(prefers-color-scheme: light)" srcset="assets/screenshots/settings-light.png" />
    <img src="assets/screenshots/settings-dark.png" width="100%" alt="カスタム設定パネル" />
  </picture>
</p>

- **周期とテンポ**：活動時間（`0.5–30` 分）、休憩時間（`0.5–20` 分）、アクション／エフェクト間隔（`0.5–10` 秒）、散歩間隔（`1–20` 秒）。
- **7 種アクション＆エフェクトの出現重み（`0–100`）**：右側に正規化確率（`%`）をリアルタイム表示、`0` で無効化。
- **ランダムエフェクト記号の比率（`0–100`）**：オリジナル／ハート／星／音符の抽選バランスを調整。
- **4 種のプリセットと即時切替**：バランス／にぎやか／おだやか／エフェクト重視の 4 プリセット、残り時間表示、「今すぐ活動／休憩切替」「初期化」ボタンを搭載。

### 4. デフォルト配置編集＆ハイブリッド 60fps 描画
- **配置編集**：ドラッグで位置と積み重ねを自由に組んで保存でき、起動時や休憩時の帰還位置として記憶されます。
- **60fps 移動＋100ms ドット刻み**：歩行・ジャンプ・タワー移動は `requestAnimationFrame` で 60fps 補間しつつ、まばたきや固有モーションのドットフレームは従来の `100ms` リズムを保持。停止時や非表示時は自動で省電力停止します。
- **ゼロ遅延ドラッグ**：メイン `3px`、ミニカニ・置物 `2px` の軽い開始しきい値で即座に追従し、滑らかな傾き減衰、ドラッグ中の影・グロー維持、レインボー紫ネコ移動時のピクセル星屑トレイルを備えます。

---

## インストールとアンインストール

5 クライアントすべてをこの 1 つのリポジトリにまとめています。[GitHub Releases](https://github.com/CryingCamel/Pixel-Companion/releases) から利用中のクライアント用 ZIP のみダウンロードして展開するか、リポジトリを取得して該当ディレクトリへ進んでください。**DeepSeek Harness** では npm／プラグインマーケットからのワンクリック導入にも対応しています。

### Google Antigravity (`packages/antigravity`)
```powershell
cd packages\antigravity
pwsh -File .\Install.ps1
```
- **Obsidian Prism** 併用時は、Prism 側の内蔵マスコットをオフにしてください。
- アンインストールは Antigravity のプラグイン管理画面、または `pwsh -File .\Uninstall.ps1` で行えます。

### Codex / ChatGPT Desktop (`packages/codex`)
```powershell
cd packages\codex
pwsh -File .\Install.ps1
```
- `%LOCALAPPDATA%\Codex Pixel Companion` に展開し、ユーザーログオンタスク「Codex Pixel Companion」を登録します。設定は `%APPDATA%\Codex Pixel Companion\config.json` に保存されます（旧版 `%APPDATA%\Prism Companion\config.json` からは自動移行）。停止は Windows タスクスケジューラから行えます。

### DeepSeek Harness (`packages/dsh` / npm `dsh-pixel-companion`)
- **デスクトップ版（推奨）**：**設定 → プラグイン／プラグインマーケット** で **`dsh-pixel-companion`** を検索してインストール・有効化し、ウィンドウを再読み込み（`Ctrl+R`）します。
- **Web 版**：次の 1 行で導入できます。
  ```bash
  dsh plugin --profile web add dsh-pixel-companion
  ```
- **ローカルフォルダから導入（オフライン／開発向け）**：`packages\dsh` を移動しない恒久フォルダに配置して `pwsh -File .\Install.ps1` で事前チェックを行い、DeepSeek Harness の **設定 → プラグイン → ローカルディレクトリからインストール** から選択・有効化してください。

### OpenCode (Rune) Desktop (`packages/opencode`・v0.1.0 初期プレビュー)
```powershell
cd packages\opencode
pwsh -File .\Install.ps1
```
> PowerShell 7 がない場合は Windows PowerShell 5.1 で `powershell -ExecutionPolicy Bypass -File .\Install.ps1` を実行できます。

- Windows の **OpenCode (Rune)** ネイティブデスクトップ版（Rust＋GPU 描画、`opencode-desktop.exe`）専用です。**従来の Electron 版デスクトップやターミナル TUI には対応していません**。現在はシングルモニタの Windows 10/11 x64 で検証済みの初期版（`v0.1.0`）のため、マルチ DPI 環境や一部ポップアップ回避でズレが出た場合は Issue でお知らせください。
- OpenCode 本体を改変せず、`%LOCALAPPDATA%\OpenCode Pixel Companion` へ展開してログオンタスク「OpenCode Pixel Companion」を登録します。AccessKit UIA とローカル `/api/event` SSE ストリーム（`%USERPROFILE%\.config\opencode\service.json` を自動読込、未接続時は UIA 追従に自動切替）を組み合わせて連動します。設定は `%APPDATA%\OpenCode Pixel Companion\config.json` に保存されます。
- アンインストールは `pwsh -File .\Uninstall.ps1`（または `powershell -ExecutionPolicy Bypass -File .\Uninstall.ps1`、`-RemoveConfig` で設定も削除）を実行してください。

### Alma Desktop (`packages/alma`・v0.1.0)
```powershell
cd packages\alma
pwsh -File .\Install.ps1
```
> PowerShell 7 がない場合は Windows PowerShell 5.1 で `powershell -ExecutionPolicy Bypass -File .\Install.ps1` を実行できます。

- Windows 10/11 x64 の **Alma** ネイティブデスクトップ版（`Alma.exe` / `MyGoWindow`）に対応し、本体を改変せず `%LOCALAPPDATA%\Alma Pixel Companion` へ展開（更新後に旧 `runtime-*` を自動整理）してログオンタスク「Alma Pixel Companion」を登録します。
- Per-Monitor V2 DPI 対応 UIA でカード内の添付ファイル領域を避けつつ枠外の提案ピルを除外し、GPU ネイティブリフレッシュレートのスプリング昇降バウンド、狭い入力欄の自動ズーム、ローカル WebSocket（既定 `http://127.0.0.1:23001`、`ALMA_SERVER_URL` で変更可）によるテーマ・生成状態・承認カード回避の即時同期を行います。設定は `%APPDATA%\Alma Pixel Companion\config.json` に保存されます。
- アンインストールは `pwsh -File .\Uninstall.ps1`（`-RemoveConfig` で設定も削除）を実行してください。

---

## AI にインストールを任せる

コマンド入力や環境チェックをまとめて任せたい場合は、お使いの AI（Codex / Antigravity / DeepSeek Harness / OpenCode / Alma）に本リポジトリ URL（`https://github.com/CryingCamel/Pixel-Companion`）または [Releases](https://github.com/CryingCamel/Pixel-Companion/releases) から取得した該当クライアントの ZIP／フォルダを渡し、以下のプロンプトをそのまま送信してください。

```text
Pixel Companion（https://github.com/CryingCamel/Pixel-Companion）をインストールしてください。ZIP やローカルフォルダを添付している場合はそちらを優先して使ってください。

現在のクライアントに合わせて対応パッケージを選んで導入・確認してください：
1. Google Antigravity：`packages/antigravity` の `Install.ps1` を実行し、Node.js 22+ と DevToolsActivePort を確認（Obsidian Prism 併用時は内蔵マスコット無効化も案内）。
2. Codex / ChatGPT Desktop：`packages/codex` で Node.js 22.12+ と PowerShell 7 を確認のうえ `Install.ps1` を実行。
3. DeepSeek Harness：デスクトップ版は「設定 → プラグイン」で `dsh-pixel-companion` を検索・導入する手順（または `packages/dsh` の `Install.ps1` チェック）を案内、Web 版は `dsh plugin --profile web add dsh-pixel-companion` を実行。
4. OpenCode：まず Windows 版 OpenCode (Rune) ネイティブデスクトップ（`opencode-desktop.exe`、Electron 版や TUI ではないこと）か確認したうえで `packages/opencode` を選び、Node.js 22.12+ と PowerShell 7/5.1 を確認し、`Install.ps1` を実行して入力欄の上辺に表示されることを確認。
5. Alma：`packages/alma` を選び、Node.js 22.12+ と PowerShell 7/5.1 を確認のうえ `Install.ps1` を実行し、`ComposerBounds.exe` と `FollowAlma.exe` のビルドおよび入力欄上辺での安定表示を確認。

完了後に状態を検証し、手動操作や再起動が必要なステップがあれば分かりやすくまとめてください。
```

---

## ライセンスと謝辞

**GPL-3.0-only**（Copyright © 2026 [CryingCamel](https://github.com/CryingCamel)）。詳細は [`LICENSE`](./LICENSE)、[`NOTICE`](./NOTICE)、[`THIRD_PARTY_NOTICES.md`](./THIRD_PARTY_NOTICES.md) を参照してください。

- **主要上流**：[RMvdesi/obsidian-prism](https://github.com/RMvdesi/obsidian-prism)（`GPL-3.0-only`、基線 `b41db8ab`）および関連 MIT 上流プロジェクト（[0DNANCY/agy-claude-style](https://github.com/0DNANCY/agy-claude-style)、[wp3171216237/dsh-TUI](https://github.com/wp3171216237/dsh-TUI)、[claudenoshujin/claude-web](https://github.com/claudenoshujin/claude-web)）。
- **60fps 動作・ゼロ遅延ドラッグへの貢献謝辞**：オンデマンド 60fps スムーズ移動、低しきい値・ゼロ遅延ドラッグ、傾きダンピング、レインボーネコの星屑トレイル改善を提供いただいた **[NandaNg314](https://github.com/NandaNg314)** に深く感謝します。

---

## コミュニティとコントリビューション

- **不具合報告・要望（[Issue](https://github.com/CryingCamel/Pixel-Companion/issues)）**：バグ、テーマ崩れ、クライアント更新による互換性問題、新モーションや他 AI クライアント対応のご提案などお気軽にどうぞ。
- **改善のご協力（[Pull Request](https://github.com/CryingCamel/Pixel-Companion/pulls)）**：修正・UI 改善・翻訳・新クライアント対応の PR を歓迎しています。変更内容と動作確認したクライアント環境を添えてお送りください。
