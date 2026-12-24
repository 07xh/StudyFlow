# Release Candidate 0.1.1-rc.84

- **学习通心跳与状态机全面加固**：
  - 拆分「上报 / 回读 / 确认」三态时间戳与首次回读基线，统一完整与紧凑诊断视图文案（`#302`）。
  - 仅在有效 JSON 心跳应答（`REPORTED`/`CONFIRMED`）时记录 `reported_at`，不再因 HTTP 200 验证码或登录页误记上报；`_classify()` 优先检查重定向 `response.url` 识别登录过期与风控。
  - 引入 `RLock` 保护任务快照与终态单调性，消除 `ChapterQueue` 暂停/恢复竞态与 Windows 休眠唤醒误报 `wall_timeout`。
  - 修复运行中切换至「未核验」/「已完成」筛选页签时章节分组错误自动折叠的问题。
- **雨课堂心跳协议、日志解析与进程生命周期修复**：
  - 对齐官方播放器实测基线（6 条事件攒一包、`waiting` 冻结播放头、`fp` 会话恒定），消除片尾 `videoend` 的 `sq` 序列号跳号、修复串行跨集序列号复用、401/403/重定向与连续失败立即中止、钳位 `start_position` 并兼容 `null` 进度字段。
  - 锚定 `yuketang_progress.py` 日志解析正则防止视频标题误触发，`SERVER_INITIAL` 补充 100% 上限、串行模式计入手动停止、瞬态读取错误保留已有进度快照。
  - 修复 Windows `taskkill` 退化路径自然退出竞态，并缩短雨课堂断管宽限窗口至 `0.2s`。
- **知到播放队列、上游补丁、掌握度与 U校园只读监控加固**：
  - `hike/video.py` 终包上报豁免 5 秒冷却，消除正常视频误报 `ZHS_HIKE_PROGRESS_UNCONFIRMED`。
  - `zhs_mastery_auto` 将 `"pausing"` 纳入手动写锁与重启恢复，防止 `control()` 覆写终态或 `stopping`，并在停止/异常时完整保留待核验提交记录。
  - `zhs_queue.py` 保留共享课 `baseline_progress` 浮点精度、容错 Windows 文件删除占用、确保致命诊断返回非零退出码；U校园 `readonly_monitor.tick(force=True)` 支持绕过 60 秒后台冷却。
- **架构与工程治理**：
  - 将 Python `bridge.py` 按平台与能力域拆分为 `bridge_handlers/` 模块（`#279`）；修复非发版主线提交误触发 `Build Windows EXE` 发布失败的问题；清理 69 条已直接合入主线的历史远程分支（`#280`）。
- 这是候选版，不代表已通过稳定版真实设备与真实账号验收。
