# 学序 StudyFlow

**学序（StudyFlow）** 是面向个人学习场景的 Windows 桌面客户端（React + Tauri 2 + Python sidecar），将**知到、长江雨课堂、学习通、U校园**统一接入同一套 2.0.30 桌面工作台、账号管理与只读进度核验体系。

## 接入平台

| 平台 | 支持范围 |
| :--- | :--- |
| **知到（智慧树）** | 扫码 / Cookie 登录、真实课程同步、智慧课知识点与共享课视频明细、ZHS 0.1.5 原版任务调度、AI 掌握度练习与服务端只读核验 |
| **长江雨课堂** | 会话与课堂范围配置、章节视频元数据读取、原版 `exe_entry.py` 参数保存与独立 sidecar 运行监控 |
| **学习通** | 独立课程 / 章节 / 任务点读取与本地心跳运行管理，本机运行状态与服务端完成标记分开展示 |
| **U校园 5.0（AI 版）** | 课程 / 单元 / 任务只读接入与独立服务端进度核验（不合成虚假进度） |

## 核心设计原则

- **统一 2.0.30 桌面界面**：全高可折叠左侧栏、总览与并发工作台、单平台 Master-Detail 课程双栏、章节详情右滑抽屉、`Ctrl+K` 快捷指令面板与深/浅色主题。
- **进度证据诚实边界**：严格区分本机运行位置、进程退出状态与带时间戳的服务端只读核验；未取得有效服务端证据的课程保持未知，不填充为 `0%` 或伪装为已完成。
- **本机安全与兼容**：账号会话与题库 Token 经 Windows 凭据管理器 / DPAPI 保护；不覆盖或删除原有第三方客户端与本地目录。

## 本地构建

```powershell
powershell -NoProfile -File .\scripts\build-windows.ps1
```

> CI 构建成功仅代表安装包与自动化测试通过，正式发布前仍需在干净 Windows 环境以真实账号完成在线验收。

### 参考文档
- [Windows 构建与验收](docs/BUILD_WINDOWS.md)
- [知到 AI 掌握度纯 HTTP 接入](docs/ZHIDAO_MASTERY_HTTP.md)
- [原版功能接入与兼容性](docs/LEGACY_COMPATIBILITY.md)
- [原版任务迁移记录](docs/ORIGINAL_HEARTBEAT_RESTORE.md)
- [U校园接入状态与模块清单](docs/UCAMPUS_INTEGRATION.md)
- [知到源码与许可证说明](legacy/zhidao/SOURCE.md)

## 上游与免责声明

- 上游参考：`07xh/zhidao-assistant`、`pjm314159/zhs`（GPL-3.0）、`07xh/yuketang-heartbeat`。
- 本项目仅供个人学习辅助使用，不代表知到、智慧树、雨课堂、学习通或 U校园官方产品，请遵守所在学校与平台规则。
