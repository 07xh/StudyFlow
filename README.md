# 学序 StudyFlow

## 项目简介

学序是面向 Windows 的**本地多平台课程与学习进度管理工具**。把学习通、知到和雨课堂的课程与进度集中到一个桌面工作台，方便按课查看状态、核对还有哪些任务未完成。U 校园只提供只读监控。应用在本机运行，不需要注册学序账号。

## 怎么判断进度

- **本机运行状态**：告诉你应用当前在做什么，不代表平台已记入学习进度。
- **本机任务退出**：即使进程正常退出，也不能据此判断平台任务已完成。
- **平台确认**：已完成状态以平台回读为准。未能核验时，不把本地结果当作平台已确认。

## 运行环境与安装

支持 Windows 10 和 11，需要 Microsoft Edge WebView2 Runtime。从 [GitHub Releases](https://github.com/07xh/StudyFlow/releases) 下载 Windows 安装包。首次启动时，请阅读并同意隐私政策与第三方声明后再连接平台账号。

## 隐私与本地存储边界

学习通、雨课堂和 U校园的会话凭据由当前 Windows 用户的 DPAPI 加密并保存在本机。知到沿用用户目录下的 `.zhs` 会话文件，以兼容上游 ZHS 运行时。

## 开发与测试命令

在仓库根目录执行 Python 回归和前端检查。

```powershell
python -m pip install -e '.[dev]'
python -X utf8 -m pytest
npm ci --prefix frontend
npm --prefix frontend test
npm --prefix frontend run build
```

Windows 打包需要 Python 3.13、Node.js 22、Rust stable、Visual Studio C++ Build Tools 和 WebView2。在仓库根目录运行 `powershell -NoProfile -File .\scripts\build-windows.ps1`。脚本构建 Python sidecar、运行 Rust 测试并使用 Tauri 生成 NSIS 安装包。详见 [Windows 打包说明](docs/BUILD_WINDOWS.md)。

## 开源协议与免责声明

项目采用 [GPL-3.0](LICENSE)。官方安装包免费提供，用于个人合规学习。请遵守学校规定及第三方平台条款。项目不提供付费代挂服务，也不授权以学序官方名义倒卖修改版或进行商业推广。复制、修改和分发软件须遵守 GPL-3.0。
