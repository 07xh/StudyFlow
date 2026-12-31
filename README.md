<div align="center">
  <img src="packaging/icon.svg" alt="学序 StudyFlow 图标" width="88" height="88" />
  <h1>⚡ 学序 StudyFlow · 多平台网课自动学习与挂机助手</h1>
  <p><strong>Windows 开源多平台网课自动挂机与进度核验客户端｜学习通（超星）· 知到（智慧树）· 雨课堂 · U校园</strong></p>
  <p>
    <a href="https://0701000.xyz/projects/studyflow/">官方网站</a> ·
    <a href="https://github.com/07xh/StudyFlow/releases">下载安装包</a> ·
    <a href="docs/BUILD_WINDOWS.md">打包说明</a> ·
    <a href="docs/IPC_CONTRACT.md">IPC 契约</a> ·
    <a href="https://github.com/07xh/StudyFlow/issues">问题反馈</a>
  </p>
  <p>
    <a href="https://github.com/07xh/StudyFlow/releases">
      <img src="https://img.shields.io/github/v/release/07xh/StudyFlow?include_prereleases&label=Release&color=6d54d8" alt="Release" />
    </a>
    <a href="https://github.com/07xh/StudyFlow/actions/workflows/test.yml">
      <img src="https://github.com/07xh/StudyFlow/actions/workflows/test.yml/badge.svg" alt="StudyFlow validation" />
    </a>
    <a href="https://github.com/07xh/StudyFlow/actions/workflows/build-windows.yml">
      <img src="https://github.com/07xh/StudyFlow/actions/workflows/build-windows.yml/badge.svg" alt="Build Windows EXE" />
    </a>
    <a href="LICENSE">
      <img src="https://img.shields.io/badge/License-GPL--3.0-blue.svg" alt="License: GPL-3.0" />
    </a>
    <img src="https://img.shields.io/badge/Platform-Windows%2010%20%2F%2011-0078d4.svg" alt="Platform: Windows 10 / 11" />
  </p>
</div>

> **告别浏览器标签页假死、切屏暂停与“本地显示 100% 实际没落库”。**
>
> **学序（StudyFlow）** 是一款完全运行在本机的 Windows 原生桌面网课辅助客户端，基于 **Tauri 2（Rust）+ React / TypeScript + Python Sidecar** 构建。在一个统一工作台中整合了 **学习通（超星）、知到（智慧树）、雨课堂** 的课程同步与自动挂机学习能力，并提供 **U校园** 只读监控与诊断——**无需注册账号、凭据 DPAPI 本机加密、支持系统托盘后台断点续跑，并坚持以平台服务端回读为准**。

---

## 🏆 为什么选学序？对比传统网课方案

| 对比维度 | 手动开网页看课 | 浏览器油猴脚本 / 扩展 | 普通 Python 命令行脚本 | **学序 StudyFlow** |
| :--- | :---: | :---: | :---: | :---: |
| **执行方式** | 人工守在电脑前 | 依赖浏览器前台页面注入 | 命令行黑框单平台脚本 | **原生桌面壳 + 多平台独立协议引擎** |
| **后台挂机体验** | ❌ 切屏/最小化易暂停 | ⚠️ 标签页易休眠假死、吃内存 | ⚠️ 需常开终端、无状态总览 | **✅ 系统托盘静默运行，零浏览器负担** |
| **进度真实性** | 肉眼刷新确认 | ❌ 常见本地假完成、服务端未落库 | ⚠️ 多数只管发包不管回读 | **✅ 上报 / 回读 / 确认三态追踪，以服务端为准** |
| **断点续跑与多课排队** | 人工逐节切换 | ⚠️ 掉登录或断网即中断 | ⚠️ 需手动改配置重跑 | **✅ 本地任务队列支持暂停、恢复与断点续跑** |
| **凭据与隐私安全** | 浏览器保存 | ⚠️ 第三方脚本权限过大 | ⚠️ 明文配置密码/Cookie | **✅ 零云端账号，DPAPI 本机加密 + IPC 白名单** |
| **上手门槛** | 零门槛 | 需装油猴、找脚本、配规则 | 需配 Python 环境与抓包 | **✅ Windows 一键安装包，扫码即用 + SHA-256 校验更新** |

---

## 支持平台与能力边界

> 学序坚持**以平台服务端回读为准**。任何本地任务状态均不等同于平台已确认的学习结果，未获得服务器核验的数据会在界面中明确标注。

| 平台 | 认证方式 | 核心能力 | 凭据与会话存储 |
| --- | --- | --- | --- |
| **学习通（超星）** | 扫码 / 会话接入 | 课程与章节范围选择、本地心跳任务队列（暂停/恢复/断点续跑）、上报/回读/确认三态追踪、全局运行总览 | 当前 Windows 用户 **DPAPI** 本机加密 |
| **知到（智慧树）** | 内置扫码登录 | 真实课程与学习记录同步、知识图谱与掌握度辅助、题库接入与单课进度核验 | 用户目录 `~/.zhs`（兼容上游 ZHS 运行时） |
| **雨课堂** | 手动配置当前有效会话 | 课程与章节视频查询、12 项非凭据运行参数配置、隔离 Sidecar 运行 | 当前 Windows 用户 **DPAPI** 本机加密 |
| **U校园（5.0 / AI 版）** | 会话接入 | 只读课程同步、进度核验与 Socket 诊断监控 | 当前 Windows 用户 **DPAPI** 本机加密 |

---

## 核心特性

- **统一桌面工作台**：原生 Tauri 2 无边框窗口与系统托盘支持、深浅主题自适应、全局运行总览、通知中心与日志筛选。
- **本地隔离架构**：Rust 桌面壳通过操作白名单调用冻结的 Python Sidecar（JSONL stdin/stdout），不开启对外 HTTP 监听端口，不向前端暴露原始凭据。
- **云端版本检查与校验下载**：支持稳定版 / Beta 通道检测 GitHub Releases，支持仅提示或后台下载，并强制校验 Release 资产的 **SHA-256** 摘要；下载完成后由用户手动运行 NSIS 安装包升级。
- **兼容与数据保留**：安装、升级与卸载流程不覆盖、不删除旧版 ZHSDesktop / 雨课堂目录及本地用户数据。
- **合规引导与脱敏诊断**：首次启动需阅读并同意隐私政策与第三方声明后方可连接平台账号；内置运行护栏配置与诊断信息导出。

---

## 安装与使用

### 运行环境

- **操作系统**：Windows 10 / Windows 11（x64）
- **运行依赖**：Microsoft Edge WebView2 Runtime（Windows 11 默认内置）

### 快速开始

1. 前往 [GitHub Releases](https://github.com/07xh/StudyFlow/releases) 下载最新的 Windows x64 NSIS 安装包。
2. 运行安装程序完成安装并启动 **学序 StudyFlow**。
3. 首次启动时，请先阅读并同意**隐私政策与第三方声明**。
4. 在对应平台页面完成扫码或会话配置，即可同步真实课程与进度。

> **关于升级**：在「设置 → 版本与更新」下载的新版本安装包保存在 `%LOCALAPPDATA%/StudyFlow/updates/` 目录中；请先完全退出学序后再运行安装包进行覆盖升级。

---

## 隐私与安全边界

- **零云端账号**：学序不提供自有账号体系，也不会将平台凭据上传至第三方服务器。
- **本机加密存储**：学习通、雨课堂与 U校园的会话凭据通过当前 Windows 用户的 **DPAPI** 加密存储在本机；知到沿用用户目录下的 `.zhs` 会话文件，并做同会话 HMAC 校验。
- **受控本地 IPC**：前端仅能通过 Rust 白名单命令与 `bin/studyflow-bridge.exe` 通信，无法执行任意 Shell 命令；错误响应仅返回公开错误码，不泄露 Cookie、Session ID 或原始凭据。
- **源码与依赖透明**：所有迁移自上游的代码与许可证信息均登记在 [`docs/SOURCE_PROVENANCE.md`](docs/SOURCE_PROVENANCE.md) 与 [`docs/LICENSE_PROVENANCE.md`](docs/LICENSE_PROVENANCE.md)。

---

## 技术架构与目录结构

```mermaid
flowchart LR
    UI["React 18 + TypeScript<br/>(Tauri WebView2 前端)"]
    RUST["Tauri 2 Rust 桌面壳<br/>(IPC 白名单 / 托盘 / 窗口)"]
    PY["Python Sidecar<br/>(studyflow-bridge.exe · JSONL)"]
    PLAT["平台适配层<br/>学习通 · 知到 · 雨课堂 · U校园"]
    STORE["本机存储<br/>DPAPI / ~/.zhs / %LOCALAPPDATA%"]

    UI <-->|"Tauri invoke"| RUST
    RUST <-->|"stdin / stdout JSONL"| PY
    PY <--> PLAT
    PY <--> STORE
```

```text
StudyFlow/
├── frontend/          # React 18 + TypeScript + Vite 桌面前端与 UI/IPC 测试
├── src-tauri/         # Tauri 2 Rust 桌面壳、托盘、安全策略与 NSIS 打包配置
├── src/studyflow/     # Python 核心逻辑、平台适配层（xuexitong/zhidao/yuketang/ucampus）与服务层
├── legacy/            # 受来源清单保护的上游兼容脚本与随包法律声明文件
├── packaging/         # PyInstaller sidecar 打包配置与应用图标
├── scripts/           # Windows 完整构建、sidecar 编译与安装升级验收脚本
├── tests/             # Python 回归测试与构建契约测试
└── docs/              # 打包文档、IPC 契约、更新机制与源码/许可证溯源记录
```

---

## 开发、测试与打包

### 本地开发环境

| 工具 | 建议版本 |
| --- | --- |
| Python | 3.10+（Windows 正式打包使用 **3.13**） |
| Node.js | **22** |
| Rust | stable（MSRV `1.77.2`） |
| Windows 构建工具 | Visual Studio C++ Build Tools + WebView2 |

### 常用开发与测试命令

在仓库根目录执行 Python 回归测试、前端依赖安装、测试与构建，以及 Rust 单元测试：

```powershell
# Python 依赖与回归测试
python -m pip install -e '.[dev]'
python -X utf8 -m pytest

# 前端依赖、单元测试与生产构建
npm ci --prefix frontend
npm --prefix frontend test
npm --prefix frontend run build

# Rust 桌面壳测试
cargo test --locked --manifest-path src-tauri/Cargo.toml
```

### 构建 Windows NSIS 安装包

在仓库根目录执行一键打包脚本：

```powershell
powershell -NoProfile -File .\scripts\build-windows.ps1
```

脚本会依次安装已锁定的依赖、执行 Python 测试、使用 PyInstaller 构建 `studyflow-bridge.exe` Sidecar、生成应用图标、运行 Rust 测试，并通过 Tauri 2 构建前端并生成 NSIS 安装包。产物位于 `src-tauri/target/release/bundle/nsis/`。

完整构建细节、CI 门禁与真机验收清单见 [`docs/BUILD_WINDOWS.md`](docs/BUILD_WINDOWS.md)。

---

## 相关文档

- [`docs/BUILD_WINDOWS.md`](docs/BUILD_WINDOWS.md) — Windows 打包流程、依赖锁定与安装升级验收说明
- [`docs/IPC_CONTRACT.md`](docs/IPC_CONTRACT.md) — Tauri 2 与 Python Sidecar 本地 JSONL IPC 契约
- [`docs/cloud-updates.md`](docs/cloud-updates.md) — 云端更新检测与 SHA-256 校验机制说明
- [`docs/XUEXITONG_LOCAL_HEARTBEAT.md`](docs/XUEXITONG_LOCAL_HEARTBEAT.md) — 学习通本地心跳模块设计说明
- [`docs/SOURCE_PROVENANCE.md`](docs/SOURCE_PROVENANCE.md) — 上游源码来源与迁移记录
- [`docs/LICENSE_PROVENANCE.md`](docs/LICENSE_PROVENANCE.md) — 第三方代码与许可证审查记录

---

## 开源协议与免责声明

本项目采用 **[GNU General Public License v3.0 (GPL-3.0)](LICENSE)** 协议开源。

- 官方安装包免费提供，仅用于个人合规学习与进度管理，请严格遵守所在学校规定及各第三方平台服务条款。
- 本项目不提供任何形式的付费代挂服务，也不授权任何个人或组织以「学序 / StudyFlow 官方」名义倒卖修改版或进行商业推广。
- 任何对本软件的复制、修改与再分发行为，均须严格遵守 GPL-3.0 协议并保留源码来源与许可证声明。
