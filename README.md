# ⚡ 学序 StudyFlow · 多平台全自动网课挂机与进度核验引擎

> **彻底告别浏览器卡顿、切屏暂停、收费代挂盗号与“本地显示 100% 实际没落库”。**
>
> 专为 Windows 打造的开源多平台网课桌面客户端（**一键安装包，开箱即用，零 Python / 浏览器插件配置**）。在一个原生工作台内统一搞定 **学习通（超星）、知到（智慧树）、雨课堂** 自动挂机学习与进度管理，并支持 **U校园** 只读进度监控——内置 **Tauri 2 原生托盘静默挂机、上报/回读/确认三态真落库核验、本地断点续跑任务队列、DPAPI 本机加密与 SHA-256 校验云更新**，把网课挂机的稳定性和安全性拉到桌面端天花板。

[![Release](https://img.shields.io/github/v/release/07xh/StudyFlow?include_prereleases&label=Release&color=6d54d8)](https://github.com/07xh/StudyFlow/releases)
[![Tests](https://github.com/07xh/StudyFlow/actions/workflows/test.yml/badge.svg)](https://github.com/07xh/StudyFlow/actions/workflows/test.yml)
[![Build Windows EXE](https://img.shields.io/github/actions/workflow/status/07xh/StudyFlow/build-windows.yml?label=Windows%20Installer)](https://github.com/07xh/StudyFlow/actions/workflows/build-windows.yml)
![Tech Stack](https://img.shields.io/badge/Stack-Tauri%202%20(Rust)%20%2B%20React%20%2B%20Python%20Sidecar-2ea44f)
![Platform](https://img.shields.io/badge/Platform-Windows%2010%20%2F%2011-0078d4?logo=windows)
[![License](https://img.shields.io/badge/License-GPL--3.0-blue.svg)](LICENSE)

[官方网站](https://0701000.xyz/projects/studyflow/) · [最新预览版 v0.1.1-rc.84](https://github.com/07xh/StudyFlow/releases/tag/v0.1.1-rc.84) · [全部版本](https://github.com/07xh/StudyFlow/releases) · [打包说明](docs/BUILD_WINDOWS.md) · [IPC 契约](docs/IPC_CONTRACT.md) · [问题反馈](https://github.com/07xh/StudyFlow/issues)

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/media/preview-dark.png" />
    <source media="(prefers-color-scheme: light)" srcset="docs/media/preview-light.png" />
    <img src="docs/media/preview-dark.png" alt="学序 StudyFlow 桌面工作台主界面预览" width="100%" />
  </picture>
</p>

---

## 🏆 为什么它够强？用实打实的体验对比说话

### 1. 市面同类方案横向对比

| 对比维度 | 手动开网页看课 | 浏览器油猴脚本 / 扩展 | 淘宝/微信收费代挂 | 普通 Python 命令行脚本 | **学序 StudyFlow** |
| :--- | :---: | :---: | :---: | :---: | :---: |
| **执行方式** | 人工守在电脑前 | 注入浏览器前台页面 | 把账号密码交给陌生人 | 黑框命令行单平台脚本 | **原生桌面壳 + 多平台独立协议引擎** |
| **后台挂机体验** | ❌ 切屏/最小化易暂停 | ❌ 标签页易休眠假死、吃满内存 | ⚠️ 异地登录易触发风控 | ⚠️ 需常开黑框、无状态看板 | **✅ 缩进右下角托盘静默跑，打游戏写论文两不误** |
| **进度真实性** | 肉眼刷新确认 | ❌ 常见本地假 100%，刷新归零 | ⚠️ 进度黑盒，出事找不到人 | ⚠️ 只管发包不管是否落库 | **✅ 上报 / 回读 / 确认三态核验，服务器认账才算完** |
| **断网 / 重启续跑** | 人工重新翻页 | ❌ 掉登录或关浏览器即断 | ⚠️ 排队慢、中断不通知 | ⚠️ 需手动改参数重跑 | **✅ 本地任务队列支持暂停、恢复与断点续跑** |
| **账号与隐私安全** | 浏览器保存 | ⚠️ 第三方脚本权限不可控 | ❌ **交出密码，高盗号/封号风险** | ⚠️ 明文保存密码/Cookie | **✅ 零云端账号，DPAPI 本机加密 + 零对外端口** |
| **上手门槛与费用** | 零门槛、极耗时间 | 需装油猴、到处找可用脚本 | 按门收费、反复割韭菜 | 需配 Python 环境与抓包 | **✅ 完全免费开源，EXE 一键安装、扫码即用** |

### 2. 一个客户端，四大网课平台全搞定

> 学序坚持**以平台服务端回读为准**——任何本地进度都不算数，只有平台服务器真正确认落库的数据才标记完成，未核验项会在界面明确标出。

| 平台 | 登录方式 | 核心能力 | 凭据存储 |
| :--- | :---: | :--- | :--- |
| **学习通（超星）** | 微信/App **扫码** 或会话接入 | 勾选课程与章节自动后台挂机、本地心跳队列（暂停/恢复/断点续跑）、三态进度真落库核验 | Windows 本机 **DPAPI** 加密 |
| **知到（智慧树）** | 软件内直接 **扫码登录** | 真实课程与学习记录同步、知识图谱与掌握度辅助、题库接入与单课进度核验 | 本机 `~/.zhs`（兼容上游运行时 + HMAC 校验） |
| **雨课堂** | 配置当前有效会话 | 课程与章节视频查询、12 项运行参数微调、独立 Sidecar 进程隔离运行 | Windows 本机 **DPAPI** 加密 |
| **U校园（5.0 / AI 版）** | 会话接入 | 只读课程同步、真实进度核验与 Socket 诊断监控 | Windows 本机 **DPAPI** 加密 |

### 3. 常见疑问与真实保障

- **进度会不会出现“假完成”？**
  不会。学序不修改前端进度条，每完成一节都会向平台服务端重新回读；只有服务器确认落库的记录才会标记完成，未核验项会在界面单独标注。
- **需要配置 Python 或浏览器插件吗？**
  不需要。前往 [Releases](https://github.com/07xh/StudyFlow/releases) 下载 Windows 安装包双击即可运行，扫码或填入会话就能开始，零环境配置。
- **后台挂机时影响正常使用电脑吗？**
  不影响。任务启动后可最小化到 Windows 系统托盘静默运行，不占浏览器内存、不弹窗口、不抢焦点，正常打游戏、看视频或写文档均不会中断。
- **是否免费？账号数据会上传到云端吗？**
  完全免费且以 GPL-3.0 协议开源。不设自有账号体系，不向任何第三方服务器上传凭据；登录态经 Windows 系统级 DPAPI 加密保存在本机。

---

## 🧠 核心执行架构

```mermaid
flowchart LR
    A["扫码 / 会话接入<br/>零云端账号 · DPAPI 本机加密"] --> B["Tauri 2 Rust 桌面壳<br/>操作白名单 · 系统托盘 · 零对外端口"]
    B --> C["Python Sidecar 引擎<br/>studyflow-bridge.exe · JSONL IPC"]
    C --> D["本地任务队列<br/>按章节勾选 · 暂停/恢复 · 断点续跑"]
    D --> E["多平台协议适配层<br/>学习通 · 知到 · 雨课堂 · U校园"]
    E --> F["服务端回读三态核验<br/>上报 → 回读 → 确认真落库"]
    F --> G["React 统一工作台<br/>全局总览 · 通知中心 · 脱敏日志"]
```

---

## ⚙️ 六大核心工程亮点

### 1. 上报 → 回读 → 确认：服务端真落库核验
- **拒绝虚假进度**：彻底告别油猴脚本“本地显示已完成、服务端未记录”的痛点，全部进度以平台服务端实际回读结果为准。
- **清晰三态追踪**：未完成服务端二次核验的条目会在界面显式标注，配合日志筛选与全局总览，每门课状态一目了然。

### 2. 多平台统一工作台 & 本地断点续跑队列
- **原生桌面体验**：Tauri 2 无边框现代界面 + 深浅主题自适应 + 系统托盘后台常驻，彻底脱离浏览器标签页限制。
- **抗中断编排**：支持按课程/章节自由勾选范围，任务队列支持随时暂停、恢复与断网/重启后续跑，挂完一节自动切下一节。

### 3. Rust + Python Sidecar 进程隔离（零本地端口）
- **无对外 HTTP 监听**：Rust 桌面壳通过严格操作白名单与冻结打包的 Python Sidecar（`bin/studyflow-bridge.exe`）走 `stdin / stdout` JSONL 通信，不开启任何本地 HTTP 端口，杜绝局域网/跨站攻击面。
- **前端零凭据接触**：React 前端无法执行任意 Shell，也拿不到原始 Cookie/Session ID，报错仅返回脱敏错误码。

### 4. Windows DPAPI 本机加密 & 零云端依赖
- **100% 本地运行**：没有自有账号体系，不上传任何用户凭据、课程或学习日志至第三方服务器。
- **系统级安全存储**：学习通、雨课堂、U校园凭据经当前 Windows 用户 **DPAPI** 加密落盘；知到兼容 `~/.zhs` 会话并执行同会话 HMAC 校验。

### 5. SHA-256 强制校验云更新 & 无损兼容旧数据
- **防篡改更新**：支持稳定版 / Beta 双通道自动检测 GitHub Releases，后台下载安装包后强制校验 **SHA-256** 摘要，通过后由用户手动安装升级。
- **零破坏迁移**：安装、升级与卸载流程绝不覆盖、不删除旧版 ZHSDesktop / 雨课堂目录及本地已有数据。

### 6. 三端自动化回归测试 & 源码许可透明
- **全栈测试门禁**：覆盖 Python 引擎（`pytest`）、React/TS 前端测试与 Tauri Rust（`cargo test`）三层回归测试及 Windows 自动构建 CI。
- **合规可溯源**：全部上游迁移代码与许可证清晰登记在 [`docs/SOURCE_PROVENANCE.md`](docs/SOURCE_PROVENANCE.md) 与 [`docs/LICENSE_PROVENANCE.md`](docs/LICENSE_PROVENANCE.md)。

---

## 🎨 桌面 UI 与交互亮点（原生级客户端质感）

学序不是简陋的命令行黑框或网页套壳，而是按现代桌面软件标准打磨的完整工作台：

- **🪟 原生无边框桌面壳 & 深浅主题**：Tauri 2 原生窗口，支持**浅色 / 深色 / 跟随系统**三模式无缝切换，关闭窗口自动缩进右下角系统托盘安静挂机。
- **📊 全局总览 & 双轨进度条**：首页卡片 + 环形进度一眼总览四大平台运行状态；独创**双轨进度条**，把「本地上报进度」与「服务端回读确认进度」分开呈现，真假落库一眼看穿。
- **🗂️ 卡片式课程工作台 & 章节侧滑抽屉**：点击任意课程卡即可滑出章节抽屉，精准勾选要跑的章节/视频；内置**参数预设与运行护栏**，小白不用手动折腾复杂参数。
- **⌨️ 全局命令面板 & 底部状态栏**：支持命令面板快速跳转平台与功能，底部常驻运行状态栏实时展示当前正在执行的课程与任务队列。
- **🔔 通知中心 & 活动日志筛选**：任务完成、服务端核验结果、会话过期与异常提醒全部归档到通知中心和可筛选活动流，出了任何状况一眼定位。
- **📦 应用内更新日志 & 一键下载**：内置版本更新面板与发行说明弹窗，新版自动后台下载并完成 SHA-256 校验。

> 💡 欢迎前往 [学序官方网站](https://0701000.xyz/projects/studyflow/) 查看更多版本动态，下方为深色 / 浅色双主题实机界面对比：

| 深色模式（Dark） | 浅色模式（Light） |
| :---: | :---: |
| ![学序深色模式](docs/media/preview-dark.png) | ![学序浅色模式](docs/media/preview-light.png) |

---

## 🚀 快速上手指南

### 准备工作
- **系统要求**：Windows 10 / Windows 11（64 位），无需安装 Python、Node.js 或任何浏览器插件（Windows 11 默认内置 WebView2）。

### 第一步：安装与启动
1. 打开 [GitHub Releases](https://github.com/07xh/StudyFlow/releases)，下载最新的 `.exe` 安装包。
2. 双击运行安装程序，安装完成后打开 **学序 StudyFlow**。
3. 首次打开会弹出隐私政策与第三方声明，阅读并同意后进入主界面。

### 第二步：按平台登录并开始挂机

| 平台 | 操作步骤（3 步搞定） |
| :--- | :--- |
| **学习通（超星）** | ① 左侧进入「学习通」→ 点击**扫码登录**（或填入会话）<br>② 自动同步你的真实课程 → 点进课程打开章节抽屉，勾选需要完成的章节<br>③ 点击加入本地任务队列并启动 → 观察**双轨进度条**，等待服务端回读确认 |
| **知到（智慧树）** | ① 左侧进入「知到」→ 在内置扫码窗直接扫码登录（支持自动迁移旧版 `~/.zhs` 数据）<br>② 自动同步课程列表与知识图谱 → 按需配置题库/掌握度辅助<br>③ 在任务队列面板一键启动，随时可暂停/恢复或点单课进度核验 |
| **雨课堂** | ① 左侧进入「雨课堂」→ 填入当前有效会话<br>② 同步课程与章节视频 → 勾选范围并选择默认/预设运行参数<br>③ 启动隔离任务，后台运行并实时观察视频进度回读 |
| **U校园（5.0 / AI 版）** | ① 左侧进入「U校园」→ 会话接入<br>② 同步课程列表 → 查看只读真实进度核验与 Socket 诊断状态 |

### 第三步：后台挂机与日常更新
- **后台挂机**：任务启动后直接最小化或关闭主窗口，学序会缩进 **Windows 右下角系统托盘** 静默继续跑；想暂停、切课或看进度时，双击托盘图标随时唤出。
- **断网/重启续跑**：本地任务队列会自动记录断点，下次打开学序直接接着跑，不用重新勾选。
- **软件升级**：在「设置 → 版本与更新」点击检查更新并下载（安装包保存在 `%LOCALAPPDATA%/StudyFlow/updates/`）；**先右键右下角托盘图标完全退出学序**，再双击新版安装包覆盖升级即可，原有登录与数据全部保留。

---

## 📁 仓库结构

```text
StudyFlow/
├── frontend/              # React 18 + TypeScript + Vite 桌面工作台前端与 UI/IPC 测试
├── src-tauri/             # Tauri 2 Rust 桌面壳、系统托盘、安全策略与 NSIS 打包配置
├── src/studyflow/         # Python 核心引擎、多平台适配层（xuexitong/zhidao/yuketang/ucampus）与 bridge_handlers
├── legacy/                # 受来源清单保护的上游兼容脚本与随包声明文件
├── packaging/             # PyInstaller Sidecar 打包配置与应用图标
├── scripts/               # Windows 一键构建、Sidecar 编译与安装升级验收脚本
├── tests/                 # Python 回归测试、引擎加固测试与构建契约测试
└── docs/                  # 打包指南、IPC 契约、更新机制与源码/许可证溯源记录
```

---

## 🛠️ 本地开发与一键打包

```powershell
# 1. Python 依赖与回归测试（建议 Python 3.10+，正式打包使用 3.13）
python -m pip install -e '.[dev]'
python -X utf8 -m pytest

# 2. 前端依赖、单元测试与生产构建（建议 Node.js 22）
npm ci --prefix frontend
npm --prefix frontend test
npm --prefix frontend run build

# 3. Rust 桌面壳测试（MSRV 1.77.2）
cargo test --locked --manifest-path src-tauri/Cargo.toml

# 4. 一键打包 Windows NSIS 安装包（产物位于 src-tauri/target/release/bundle/nsis/）
powershell -NoProfile -File .\scripts\build-windows.ps1
```

更多工程文档：[`docs/BUILD_WINDOWS.md`](docs/BUILD_WINDOWS.md) · [`docs/IPC_CONTRACT.md`](docs/IPC_CONTRACT.md) · [`docs/XUEXITONG_LOCAL_HEARTBEAT.md`](docs/XUEXITONG_LOCAL_HEARTBEAT.md) · [`docs/cloud-updates.md`](docs/cloud-updates.md)

---

## 🔒 安全、隐私与开源协议

- 本项目采用 **[GNU General Public License v3.0 (GPL-3.0)](LICENSE)** 协议开源，官方安装包完全免费。
- 仅限本人合法授权账号用于个人合规学习与进度管理，请严格遵守所在学校规定及各第三方平台服务条款。
- 本项目不提供任何形式的付费代挂服务，也不授权任何个人或组织以「学序 / StudyFlow 官方」名义倒卖修改版或进行商业推广。
- 任何复制、修改与再分发行为均须严格遵守 GPL-3.0 协议并保留源码来源与许可证声明。
