# 学序 StudyFlow

## 项目简介

学序是面向 Windows 桌面的本地多平台学习进度管理与辅助客户端。支持同步学习通、知到和雨课堂的课程与进度，并提供 U校园只读监控。Tauri、React 和 Python 在本机运行，无需注册学序账号。

## 开发主线

学序的主线是 Windows 本地批量学习：选课入队、在支持的平台按序播放、中断后由用户确认续播，以及独立回读平台进度。把退出码、本地播放状态和平台确认的学习记录分开；核验不到就明确标为待核验。版本优先修复任务生命周期、账号隔离和更新安装问题，不以增加平台或套壳播放器为发版目标。未通过真实验收的能力不标为正式支持。

## 运行环境与安装

支持 Windows 10 和 11，需要 Microsoft Edge WebView2 Runtime。从 [GitHub Releases](https://github.com/07xh/StudyFlow/releases) 下载 Windows 安装包。首次启动时，请阅读并同意隐私政策与第三方声明后再连接平台账号。

## 隐私与本地存储边界

学习通、雨课堂和 U校园的会话凭据由当前 Windows 用户的 DPAPI 加密并保存在本机。知到沿用用户目录下的 `.zhs` 会话文件，以兼容上游 ZHS 运行时。已核验的进度以平台服务器回读为准。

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
