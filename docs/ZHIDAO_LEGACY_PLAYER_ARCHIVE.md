# 知到官方播放器历史源码归档说明

## 当前状态

当前 StudyFlow 主线已通过提交 [7cb2316](https://github.com/07xh/StudyFlow/commit/7cb2316ec111264603ef340ef3adaed16852abab) 退役知到官方 WebView2 播放器，不提供播放器启动入口，也不在 StudyFlow 安装包中部署播放器脚本。

## 历史源码保留

以下文件继续保留在 `legacy/zhidao/`，作为旧版独立知到助手的历史源码归档：

- `Official-Player.ps1`
- `Official-MediaController.js`
- `Install-WebView2.ps1`

旧版独立安装器资源清单与当前 StudyFlow NSIS 资源清单是不同的交付路径。保留这些文件不代表当前 StudyFlow 会调用或打包它们。

旧版 `README-使用说明.txt` 保持原始 Git Blob 不变，作为历史资料保存；不要将其中的旧版播放器步骤理解为当前 StudyFlow 的操作说明。

## 维护约束

1. 不删除、覆盖或重写上述历史源码。
2. 不将旧版播放器启动入口重新接回当前 StudyFlow，除非另有明确的产品决策和独立审查。
3. 当前知到课程进度以官方服务端只读同步与核验结果为准。
4. 对历史代码进行安全审查时，可以阅读和记录问题；修改旧版独立程序应另立任务，不与当前 StudyFlow 主线混为一谈。
