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

## ✨ 30 秒看懂学序有多好用（小白必看）

不用懂任何代码，也不用折腾浏览器插件——下载安装、扫码登录就能直接用：

- **🎯 一个软件搞定全校网课**：把 **学习通（超星）、知到（智慧树）、雨课堂** 全部装进同一个客户端，不用东找一个插件、西装一个脚本。
- **🖥️ 挂在右下角，想干嘛干嘛**：独立桌面软件后台静默运行，最小化到系统托盘后，你照常打游戏、看视频、写论文，**不弹窗口、不切屏暂停、不把浏览器卡死**。
- **✅ 真落库，绝不“白刷”**：市面上很多油猴插件经常出现“进度条显示 100%，刷新网页直接归零”。学序每跑完一节都会去平台服务器重新核对，**服务器真正认账了才标记完成**。
- **⏯️ 断网重启也能接着跑**：中途想暂停、电脑重启或校园网断线？下次打开自动接着上次的位置继续，不用重头再选一遍。
- **🔒 完全免费开源，账号绝不上云**：不收一分钱、不用注册学序账号、不把你的账号密码发到任何陌生服务器，**全部数据只加密存在你自己电脑里**，告别收费代挂和盗号风险。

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

## ⚙️ 六大核心工程亮点

### 1. 上报 → 回读 → 确认：以服务端为准的三态核验
- **杜绝“假完成”**：传统油猴脚本常见“浏览器本地进度 100%，刷新网页归零”。学序坚持**以平台服务端回读数据为准**，任何本地心跳或任务完成状态均不等同于平台已确认结果。
- **状态透明可见**：未获得服务端二次核验的进度会在界面中明确标注，配合全局运行总览与可筛选日志，每一节课有没有真落库一目了然。

### 2. 多平台统一工作台 & 本地断点续跑队列
- **一个客户端管全校网课**：原生 Tauri 2 无边框桌面窗口 + 系统托盘后台运行 + 深浅主题自适应，告别同时开七八个浏览器标签页吃满内存。
- **可靠任务编排**：支持按课程与章节精细勾选范围、本地心跳任务队列**随时暂停 / 恢复 / 断点续跑**，断网或重启后无需从头配置。

### 3. Rust + Python Sidecar 进程隔离（零对外端口）
- **无本地 HTTP 服务**：Rust 桌面壳通过严格操作白名单与冻结打包的 Python Sidecar（`bin/studyflow-bridge.exe`）走 `stdin / stdout` JSONL 通信，不开启任何本地监听端口，彻底消除跨站/局域网暴露面。
- **前端零凭据接触**：前端 React 层无法执行任意 Shell 命令，也无法直接读取原始 Cookie 或 Session ID，所有异常仅返回脱敏后的公开错误码。

### 4. 零云端账号 & Windows DPAPI 本机加密
- **数据 100% 留在你本机**：无需注册学序账号，绝不向任何第三方服务器上传你的平台凭据或学习记录。
- **系统级凭据保护**：学习通、雨课堂与 U校园会话均通过当前 Windows 用户的 **DPAPI** 加密存储；知到（智慧树）兼容用户目录 `~/.zhs` 运行时，并做同会话 HMAC 校验。

### 5. SHA-256 校验云端更新 & 无损数据兼容
- **安全更新链路**：内置稳定版 / Beta 双通道检测 GitHub Releases，支持仅提示或后台下载，并强制校验安装包 **SHA-256** 摘要；校验通过后由用户手动运行 NSIS 安装包升级。
- **不破坏旧环境**：安装、覆盖升级与卸载流程均不覆盖、不删除旧版 ZHSDesktop / 雨课堂目录及本地用户数据。

### 6. 三端自动化回归测试 & 完整溯源文档
- **全栈质量门禁**：覆盖 Python 引擎（`pytest`）、React/TS 前端测试与 Tauri Rust（`cargo test`）三层测试，配合 GitHub Actions 自动验证与 Windows EXE 构建。
- **源码与许可透明**：所有上游参考来源与第三方许可证均清晰登记在 [`docs/SOURCE_PROVENANCE.md`](docs/SOURCE_PROVENANCE.md) 与 [`docs/LICENSE_PROVENANCE.md`](docs/LICENSE_PROVENANCE.md)。

---

## 🧠 系统架构与目录结构

```mermaid
flowchart LR
    UI["React 18 + TypeScript<br/>(Tauri WebView2 工作台)"]
    RUST["Tauri 2 Rust 桌面壳<br/>(操作白名单 · 系统托盘 · 窗口管理)"]
    PY["Python Sidecar<br/>(studyflow-bridge.exe · JSONL IPC)"]
    PLAT["多平台协议适配层<br/>学习通 · 知到 · 雨课堂 · U校园"]
    VERIFY["服务端回读核验<br/>上报 → 回读 → 确认三态追踪"]
    STORE["本机安全存储<br/>Windows DPAPI · ~/.zhs · %LOCALAPPDATA%"]

    UI <-->|"Tauri invoke"| RUST
    RUST <-->|"stdin / stdout JSONL"| PY
    PY <--> PLAT
    PLAT --> VERIFY
    VERIFY --> PY
    PY <--> STORE
```

```text
StudyFlow/
├── frontend/          # React 18 + TypeScript + Vite 桌面前端与 UI/IPC 测试
├── src-tauri/         # Tauri 2 Rust 桌面壳、托盘、安全策略与 NSIS 打包配置
├── src/studyflow/     # Python 核心引擎、平台适配层（xuexitong/zhidao/yuketang/ucampus）与 bridge_handlers
├── legacy/            # 受来源清单保护的上游兼容脚本与随包声明文件
├── packaging/         # PyInstaller Sidecar 打包配置与应用图标
├── scripts/           # Windows 一键构建、Sidecar 编译与安装升级验收脚本
├── tests/             # Python 回归测试、引擎加固测试与构建契约测试
└── docs/              # 打包指南、IPC 契约、更新机制与源码/许可证溯源记录
```

---

## 🚀 快速开始（3 分钟上手）

### 运行环境
- **系统**：Windows 10 / Windows 11（x64）
- **依赖**：Microsoft Edge WebView2 Runtime（Windows 11 默认内置）

### 安装步骤
1. 前往 [GitHub Releases](https://github.com/07xh/StudyFlow/releases) 下载最新 Windows x64 NSIS 安装包（`.exe`）。
2. 运行安装程序，完成后启动 **学序 StudyFlow**。
3. 首次启动请先阅读并同意**隐私政策与第三方声明**。
4. 在对应平台页面完成**扫码登录或会话配置** → 同步课程 → 勾选章节即可开始后台挂机与进度核验。

> **升级提示**：通过「设置 → 版本与更新」下载的新版安装包保存在 `%LOCALAPPDATA%/StudyFlow/updates/`；请先**完全退出托盘中的学序**后再运行覆盖安装。

---

## 🛠️ 本地开发与一键打包

<details>
<summary>展开查看开发者环境、三端测试与 NSIS 打包命令</summary>

### 推荐环境

| 工具 | 建议版本 |
| :--- | :--- |
| **Python** | 3.10+（Windows 正式打包使用 **3.13**） |
| **Node.js** | **22** |
| **Rust** | stable（MSRV `1.77.2`） |
| **Windows 工具链** | Visual Studio C++ Build Tools + WebView2 |

### 三端测试命令

```powershell
# 1. Python 依赖与回归测试
python -m pip install -e '.[dev]'
python -X utf8 -m pytest

# 2. 前端依赖、单元测试与生产构建
npm ci --prefix frontend
npm --prefix frontend test
npm --prefix frontend run build

# 3. Rust 桌面壳测试
cargo test --locked --manifest-path src-tauri/Cargo.toml
```

### 一键构建 Windows NSIS 安装包

```powershell
powershell -NoProfile -File .\scripts\build-windows.ps1
```

脚本将依次执行依赖安装、Python 测试、PyInstaller 构建 `studyflow-bridge.exe`、Rust 测试、前端构建与 Tauri 2 NSIS 打包，产物输出至 `src-tauri/target/release/bundle/nsis/`。详见 [`docs/BUILD_WINDOWS.md`](docs/BUILD_WINDOWS.md)。

</details>

---

## 📚 相关文档

| 文档 | 说明 |
| :--- | :--- |
| [`docs/BUILD_WINDOWS.md`](docs/BUILD_WINDOWS.md) | Windows 完整打包流程、依赖锁定与真机安装升级验收 |
| [`docs/IPC_CONTRACT.md`](docs/IPC_CONTRACT.md) | Tauri 2 与 Python Sidecar 本地 JSONL IPC 契约 |
| [`docs/XUEXITONG_LOCAL_HEARTBEAT.md`](docs/XUEXITONG_LOCAL_HEARTBEAT.md) | 学习通本地心跳任务队列与三态核验设计 |
| [`docs/cloud-updates.md`](docs/cloud-updates.md) | 云端版本检查与 SHA-256 校验下载机制 |
| [`docs/SOURCE_PROVENANCE.md`](docs/SOURCE_PROVENANCE.md) | 上游源码来源与迁移登记 |
| [`docs/LICENSE_PROVENANCE.md`](docs/LICENSE_PROVENANCE.md) | 第三方代码与许可证审查记录 |

---

## ⚖️ 开源协议与免责声明

本项目采用 **[GNU General Public License v3.0 (GPL-3.0)](LICENSE)** 协议开源。

- 官方安装包完全免费，仅限个人合规学习与进度管理使用，请自觉遵守所在学校规定及各第三方平台服务条款。
- 本项目不提供任何形式的付费代挂服务，也不授权任何个人或组织以「学序 / StudyFlow 官方」名义倒卖修改版或进行商业推广。
- 任何复制、修改与再分发行为均须严格遵守 GPL-3.0 协议并保留源码来源与许可证声明。
