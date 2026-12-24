# 学习通本地心跳模块（M3）— 独立客户端进度包

目标：在学序 Windows EXE 的 Python Sidecar 内，**本地生成并发送**学习进度心跳包，
用于申报观看时长与完成状态。不走云端托管、不依赖官方网页播放器或浏览器扩展。

交付基线：`07xh/StudyFlow` 分支 `feat/xuexitong-unified-platform-20261116`
（`f91f1d68fa8acb1e9cc0c234179a0059a1335b5a`）。该文件下的 `adapter.py`、
`credentials.py`、`core/models.py`、`core/platform_api.py` 为分支原样快照，**未修改**。

---

## 一、交付清单

| 文件 | 作用 |
| --- | --- |
| `src/studyflow/platforms/xuexitong/heartbeat.py` | 心跳包生成、enc、rt、限流、本地发送、响应分类 |
| `src/studyflow/platforms/xuexitong/runner.py` | 速度、任务状态机、暂停/恢复/停止、章节并发队列 |
| `src/studyflow/platforms/xuexitong/state.py` | 原子持久化、断点续跑、不含凭据 |
| `src/studyflow/platforms/xuexitong/service.py` | Sidecar 唯一入口：凭据 → 任务发现 → 队列 → 日志 → JSONL IPC |
| `tests/test_xuexitong_heartbeat.py` | 27 项离线验证，注入假 session / 假时钟 |
| `docs/licenses/GPL-3.0-Samueli924-chaoxing.txt` | 上游 GPL-3.0 全文 |
| `docs/LICENSE_PROVENANCE.addendum.md` | 增量许可证登记 |

---

## 二、心跳包结构（与上游字节级一致）

`GET https://mooc1.chaoxing.com/mooc-ans/multimedia/log/a/{cpi}/{dtoken}`

| 参数 | 值 / 来源 | 说明 |
| --- | --- | --- |
| `clazzId` | `VideoTarget.clazz_id` | 教学班 |
| `courseId` | `VideoTarget.course_id` | 课程 |
| `cpi`（路径） | `VideoTarget.cpi` | 课程实例 |
| `dtoken`（路径） | `VideoTarget.dtoken` | `ananas/status` 返回，会过期 |
| `jobid` | `VideoTarget.job_id` | 任务点 |
| `objectId` | `VideoTarget.object_id` | 视频对象 |
| `otherInfo` | `VideoTarget.other_info` | 节点信息，含 `-rt_1` / `-rt_d` |
| `userid` | cookie `_uid` / `UID` | 由 `identity_from_cookies()` 提取 |
| `playingTime` | **本地生成** | 申报的观看秒数 |
| `duration` | `VideoTarget.duration` | 视频总长 |
| `clipTime` | `0_{duration}` | 固定拼法 |
| `isdrag` | `3` / `4` | `4` = 完成态首包 |
| `view` | `pc` | 客户端形态 |
| `dtype` | `Video` / `Audio` | 任务类型 |
| `enc` | **本地 MD5** | 见下 |
| `rt` | `0.9` / `1` | 只使用 `job.rt` 或 `otherInfo` 推导值；缺失时不猜测 |
| `_t` | 毫秒时间戳 | 每次发包重算 |
| `videoFaceCaptureEnc` / `attDuration` / `attDurationEnc` | 可选 | 由 adapter 透传 |

### enc 算法

```text
raw = f"[{clazzId}][{userid}][{jobid}][{objectId}][{playingTime * 1000}]"
      f"[d_yHJ!$pdA~5][{duration * 1000}][0_{duration}]"
enc  = md5(raw.encode()).hexdigest()
```

请求头：`Referer: https://mooc1.chaoxing.com/ananas/modules/video/index.html?v=2025-0725-1842`
（音频走 `index_new.html?v=2025-0725-1842`）。

### 两个申报入口

| 入口 | 调用 | 效果 |
| --- | --- | --- |
| 申报完成状态 | `build_completion_packet(target)` | `playingTime = duration`，`isdrag = 4`，即上游「任务瞬间完成」首包 |
| 申报任意观看时长 | `build_packet(target, playing_time)` | `playingTime = playing_time`，`isdrag = 3` |

两者都只生成本地数据包。**是否生效以服务端 `isPassed` 为准**，本地不自行判定完成。

---

## 三、状态分类（`SendState`）

| 状态 | 触发 | `sent` | `server_confirmed` | 处置 |
| --- | --- | --- | --- | --- |
| `CONFIRMED` | 200 且 `isPassed == true` | true | **true** | 唯一允许置 `SUCCEEDED` |
| `REPORTED` | 200 且 `isPassed == false` | true | false | 包已发出，继续推进播放时间 |
| `FORBIDDEN` | 403 | true | false | 只读核对现有状态；未确认完成则停止，不轮换 rt、不重发 |
| `CAPTCHA` | 响应含「验证码」/「validate」 | true | false | 终止该任务，待人工处理 |
| `SESSION_EXPIRED` | 返回登录页 | true | false | 终止，提示重新导入会话 |
| `PROTOCOL_ERROR` | 200 但非 JSON / 缺 `isPassed` | true | false | 继续推进，记录诊断 |
| `HTTP_ERROR` | 其他非 200 | true | false | 继续推进 |
| `NETWORK_ERROR` | 连接层异常 | **false** | false | 按 `max_network_retries` 重试 |
| `INVALID_TARGET` | 本地参数校验失败 | false | false | 不发包 |

验收标准 7（本地发送结果与服务器确认结果可区分）由 `sent` / `server_confirmed`
两个独立布尔字段落地；验收标准 6（不误显示已完成）由「仅 `CONFIRMED` 置成功」落地。

### 三态拆分（2026-12-13）

三个时刻互相独立，任何一个都不能替代另一个：

| 字段 | 含义 | 写入条件 |
| --- | --- | --- |
| `reported_at` | 本机发出心跳并收到 HTTP 200 | `sent == true` 且 `http_status == 200` |
| `progress_seen_at` | 只读回查确实看到该任务点位置变大 | `/ananas/status` 的 `playTime` 严格大于上一次记录 |
| `confirmed_at` | 平台明确判过 | 写回包或只读回查返回 `isPassed == true` |

- `reported_at` 只证明包被应答，**不证明平台接受了进度**。
- 单次运行的第一次只读回查只建立位置基线，不标成增长。之后 `progress_seen_at` 只在位置**变大**时更新；位置不变或回退都不更新。
- `confirmed_at` 与 `confirmation_source` 一起记录第一次平台明确确认，后续回查不覆盖来源。完整表和紧凑诊断表显示同一套三态。
- 任务终态只有三种：`confirmed`（有 `confirmed_at`）、`failed`（403 / 429 / 验证码 / 会话失效等致命错）、`unverified`（其余全部，含「已上报但平台未判过」）。

展示口径：

| 层 | 文案 |
| --- | --- |
| 本机 | 「已上报 HH:MM:SS」/「已发请求，未收到 200」/「未上报」 |
| 平台 | 「平台位置 mm:ss（HH:MM:SS 见到变化）」/「平台未回传位置」 |
| 结论 | 「平台已判通过」/「平台位置已变化 · 待核验」/「已上报 · 待核验」/「待核验」/「失败：<公开码>」 |

课程页的「已完成任务点 N/M」只用于章节汇总，**不能证明具体哪个任务点已完成**。单个任务点必须有自己的完成证据（`isPassed`，或只读回查明确通过）才能进「已完成」；本机 100%、收到 200、平台位置变了，三者都不能替代它。

---

## 四、运行参数（数值 + 范围 + 依据）

| 参数 | 主值（范围） | 依据 |
| --- | --- | --- |
| `speed` | `1.0`（`1.0–2.0`） | 上游 `config_template.ini` `speed = 1`，`main.py` `min(2.0, max(1.0, ...))` |
| `max_workers` / `jobs` | `4`（`1–16`） | 上游 `jobs = 4`，章间并发 |
| 心跳间隔（视频秒） | `60`（`30–90`） | 上游 `wait_time = int(random.uniform(30, 90))` |
| `tick_seconds` | `1.0`（`>0`） | 上游 `gc.THRESHOLD = 1` |
| 上报限流 | `2.0s`（+ `0–2.0s` 抖动） | 上游 `video_log_limiter = RateLimiter(2)`，`random_max=2` |
| 请求超时 | `(5.0, 12.0)` 秒 | 上游 adapter 的连接/读取超时 |
| `max_forbidden_retries` | 固定 `0`（兼容字段） | 明确拒绝后不自动重试；非零配置直接拒绝 |
| `max_network_retries` | `3` | 本项目新增，连接层独立重试 |
| `rt` | 任务元数据中的值 | 不猜测、不在 403 后轮换 |
| 日志事件上限 | `500` 条 | 有界内存，避免长跑无限增长 |

速度推进公式：`play_time = min(duration, play_time + (now - last_iter) * speed)`。
`speed=2.0` 时每个 `tick_seconds` 推进 2 倍视频时间，测试已验证 `playingTime` 由 30 → 40。

---

## 五、Sidecar 内执行链路

```text
credentials.load()                    Windows DPAPI 加密会话 / 环境变量（兼容来源）
        ↓
adapter.list_video_tasks(course_key)  真实课程 → 章节 → 视频任务（现成实现，未改）
        ↓
VideoTarget.from_adapter_task()       + userid / fid
        ↓
HeartbeatSender.send(packet)          本地 GET，2s 限流，rt 只取任务元数据
        ↓
ChapterQueue / HeartbeatTaskRunner    章内顺序、章间并发、暂停/恢复/停止
        ↓
StateStore                            原子 JSON，仅存进度与状态，不存 dtoken/cookie/enc
        ↓
on_event → 统一日志中心               heartbeat.sent / task.state / task.finished
        ↓
service.handle() → JSONL IPC          只输出公开错误码与状态
```

---

## 六、JSONL IPC 契约（新增 6 个 operation）

| operation | 输入 | 返回要点 |
| --- | --- | --- |
| `xuexitong.heartbeat.start` | `course_key`, `speed`, `jobs`, `instant_complete`, `heartbeat_interval_video_seconds`, `dtype` | `started`, `task_count`, `chapter_count`, `speed`, `jobs` |
| `xuexitong.heartbeat.status` | 无 | `running`, `config`, `tasks[]`, `heartbeats{sent, server_confirmed}`, `queue_controls` |
| `xuexitong.heartbeat.pause` | 无 | `ok`, `action` |
| `xuexitong.heartbeat.resume` | 无 | `ok`, `action` |
| `xuexitong.heartbeat.stop` | 无 | `ok`, `action` |
| `xuexitong.heartbeat.logs` | `limit`（≤500） | `events[]` |

公开错误码：`XUEXITONG_SESSION_MISSING`、`XUEXITONG_COURSE_REQUIRED`、
`XUEXITONG_INVALID_PARAMETER`、`XUEXITONG_INVALID_TARGET`、
`XUEXITONG_TASK_ALREADY_RUNNING`、`XUEXITONG_NO_ACTIVE_TASK`、
`XUEXITONG_UNKNOWN_OPERATION`、`XUEXITONG_INTERNAL_ERROR`。

### 接线点（增量，不另起 UI）

1. **Rust 侧 operation 白名单**：把 `service.OPERATIONS` 六个名字加入现有白名单，
   输入大小沿用既有上限；不新增 HTTP 监听端口。
2. **`src/studyflow/services/bridge.py`**：新增一个单例分发，例如

   ```python
   from studyflow.platforms.xuexitong.service import XuexitongHeartbeatService, OPERATIONS

   _xxt = XuexitongHeartbeatService(os.path.join(app_data_dir(), "xuexitong-heartbeat-state.json"))

   # 在现有 operation 分发分支中：
   if operation in OPERATIONS:
       return _xxt.handle(operation, request.get("payload") or {})
   ```

   `handle()` 已把所有异常收敛成公开错误码，stdout 不会混入业务日志。
3. **`frontend/src/bridge.ts`**：新增对应 6 个 typed wrapper，沿用现有 `bridge_request`
   的 `id` 校验与平台身份核对。
4. **`frontend/src/ui/registry.ts`**：学习通 `capabilities.videoList` 置 `true`，
   复用现有 `RuntimeTaskList` / `RunParameters` / 日志中心组件，不新建页面框架。
5. **`AppShell.tsx` / 任务中心**：消费 `status.tasks[]` 的 `state`、
   `last_send_state`、`server_confirmed`、`resumable`；进度条只由 `server_confirmed`
   驱动，未确认时显示「已发送 / 待服务端确认」。

---

## 七、源码溯源与许可证

| 项目 | 版本 | 取用内容 | 许可证 |
| --- | --- | --- | --- |
| `Samueli924/chaoxing` | `45d2106b16764231c2de2038fb042e71b23d878f` | `api/base.py`：`get_enc()`、`video_progress_log()`、`study_video()`；`api/config.py`：`VIDEO_HEADERS` / `THRESHOLD`；`config_template.ini`：`speed` / `jobs` | **GNU GPL v3**（全文见 `docs/licenses/`） |
| `lispringing/SuperStar` | `1f93cd18b6738e88dc4138545a99e87145c19350` | `api/base.py`：同源 `get_enc()` / `video_progress_log()`，仅用于算法一致性比对 | 仓库根目录**未见 LICENSE**。属同源派生，不作为主集成来源，须补做许可证核对 |
| `07xh/StudyFlow` 开发分支 | `f91f1d68fa8acb1e9cc0c234179a0059a1335b5a` | `adapter.py` / `credentials.py` / `core` 契约，原样保留 | 项目自有 |

差异结论：两个上游的心跳包构造与 `enc` 拼串**完全一致**；`chaoxing` 另有验证码处理与 403 会话恢复。
本项目保留只读状态校准，但不复制 403 后轮换 rt 或重发的行为。
本模块删去题库、通知、Captcha OCR、tqdm 终端进度条，保留限流与基于任务元数据的 rt 解析；明确 403 后不轮换 rt、不重发。

GPL-3.0 属强 copyleft：本模块为衍生实现，公开分发时须随包提供许可证全文、
标注来源与修改记录。登记见 `docs/LICENSE_PROVENANCE.addendum.md`。

---

## 八、验证结果

```text
python -m unittest discover -s tests -p "test_xuexitong_heartbeat.py" -v
Ran 27 tests in 0.15s — OK（连续 5 次重复运行全绿）
python -m compileall -q src/studyflow/platforms/xuexitong tests/... — COMPILE_OK
```

| 覆盖项 | 结论 |
| --- | --- |
| `enc` 与上游公式字节一致 | 通过（含不同 playingTime 的对照） |
| 完成态首包 `playingTime=duration` / `isdrag=4` | 通过 |
| 任意观看时长包 `isdrag=3` | 通过 |
| 参数齐全、可选人脸/时长字段、rt 解析；403 后不轮换 rt、不重发 | 通过 |
| 200+`isPassed=true` → `CONFIRMED`；`false` → `REPORTED` 且不置成功 | 通过 |
| 403 / 验证码 / 会话失效 / 协议异常 / 网络异常 / HTTP 异常分类 | 通过 |
| `speed=1.0→30s`、`speed=2.0→40s` 实际作用于 `playingTime` | 通过 |
| 暂停 / 继续 / 停止、状态持久化与断点恢复、凭据不落盘 | 通过 |
| 章内顺序、章间并发、重复提交拦截、失败隔离 | 通过 |
| Sidecar IPC：start/status/pause/resume/stop/logs、公开输出不泄露凭据 | 通过 |
| `public_dict()` 不含 dtoken / userid / URL / enc | 通过 |

### 未验证（需真实环境）

- 未对真实学习通账号发送任何心跳包，全部测试使用注入的假 session。
- `isPassed` 的实际返回结构、`dtoken` 有效期、风控/验证码触发阈值需实机判定。
- 完成态首包在目标课程上是否被服务端接受，需用真实课程章节验证。
- Windows 打包后 Sidecar 路径、DPAPI 会话读取、NSIS 安装与升级未做端到端测试。
- 知到、雨课堂功能回归未执行（本模块不改动其代码路径）。

### 观测边界（2026-12-13 补记）

以下三条都只是样本结果，**不作为平台规则**写进实现：

- 单任务点相邻心跳间隔实测约 60 秒（三次观测 60.03 / 60.15 / 60.15），只代表该次会话；平台是否强制该节奏未验证。
- 旧 `build_enc()` 的 MD5 拼串复现不出这一批 `enc`，只能说明旧算法不能解释这批样本；新票据的生成规则、有效期与可缓存性均未验证。
- 一个样本里 `headOffset` 高于 `playTime`，只能说明这两个字段语义不同、不能混用；`headOffset` 是否恒为历史最大位置未验证。

三态验收只看状态迁移：

| 情形 | 结束时应为 |
| --- | --- |
| 收到 200，但平台位置不变 | `unverified`（待核验） |
| 平台位置变了，但没判过 | `unverified`（待核验） |
| 运行中断后只读回查明确判过 | `succeeded`（已完成，`confirmation_source = readback`） |

---

## 九、合入开发分支

```bash
# 在 feat/xuexitong-unified-platform-20261116 的工作副本中执行
cp src/studyflow/platforms/xuexitong/{heartbeat.py,runner.py,state.py,service.py,pacing.py,taskparse.py,adapter.py,settings.py} \
   <REPO>/src/studyflow/platforms/xuexitong/
cp src/studyflow/services/xuexitong_heartbeat_bridge.py <REPO>/src/studyflow/services/
cp tests/test_xuexitong*.py <REPO>/tests/
cp docs/XUEXITONG_LOCAL_HEARTBEAT.md docs/XUEXITONG_HEARTBEAT_INTEGRATION.md \
   docs/LICENSE_PROVENANCE.addendum.md <REPO>/docs/
cp docs/licenses/GPL-3.0-Samueli924-chaoxing.txt <REPO>/docs/licenses/
cp integration/frontend/XuexitongHeartbeatPanel.tsx <REPO>/frontend/src/components/
# 再按 XUEXITONG_HEARTBEAT_INTEGRATION.md 应用 bridge.py / lib.rs / bridge.ts / Panels 四处增量
python -m unittest discover -s tests -p "test_xuexitong*.py" -v
```

`research/upstream/` 与 `audit/remote/` 仅保存上游源码与远端快照用于比对，不参与打包。

---

## 十、v2 整改记录（2026-11-16）

**方向不变：本模块始终是自生成虚构心跳**——`build_completion_packet()` 首包申报整段完成
（`playingTime=duration`、`isdrag=4`），`build_packet(target, N)` 申报任意观看时长，
两者都只生成本地数据包。**没有**改成官方网页播放器、浏览器扩展或真实观看模拟。

### 借鉴上游新增的模拟策略

| 上游 `Samueli924/chaoxing` | v2 落地 |
| --- | --- |
| `study_video()` 每次上报后重抽 `wait_time = random.uniform(30, 90)` 视频秒 | `pacing.PacingPolicy.next_interval()`，生产路径默认开启 |
| 403 后只读 `/ananas/status` 刷新 dtoken/duration/playTime | `runner._recover_after_forbidden()` 只校准快照；不轮换 rt、不重发被拒绝请求 |
| `_job["playTime"] // 1000`（毫秒） | `pacing._as_seconds()` 按「超过时长即降级」自适应，修掉旧的 `duration*100` 阈值误判 |
| 首包 `_isdrag=4` 申报完成、后续 `isdrag=3` | 保持；并隔离首包对本地渐进进度的影响 |
| `attachments[].objectId/jobid/property/otherInfo/playTime` | `taskparse.normalize_card_fields()` 统一字段别名与大小写 |

### 审计问题逐条处置

| 优先级 | 问题 | 处置 |
| --- | --- | --- |
| P0 | 一次性 Sidecar 与持续任务不兼容 | 复用既有 `QrBridgeWorker` 长驻 JSONL 通道，服务单例放进程内；补丁见 `XUEXITONG_HEARTBEAT_INTEGRATION.md` |
| P0 | IPC 白名单、前端、服务未接通 | 分支并发提交已接通长驻 IPC / 白名单 / 前端 / 服务并挂载任务面板；`9f762e5b` 补队列级暂停与退出前 `stop` 刷盘 |
| P1 | 未确认完成缺少退出条件 | `max_wall_seconds` / `max_unconfirmed_rounds` / `completion_rounds` 三级边界，终态 `INTERRUPTED` 且带 `end_reason` |
| P1 | 暂停期间时间计入进度 | `_wait_while_paused()` 持续重置 `_last_iter` 并累计 `_paused_wall`，墙钟超时预算排除暂停时长 |
| P1 | 停止只作用于已创建运行器 | `ChapterQueue._cancelled` 队列级事件；`run()` 不再自动 clear，「启动后立即停止」生效 |
| P1 | 任务解析方法不一致 | `adapter.py` 两处统一走 `taskparse.extract_marg_payload()` 平衡括号解析 |
| P1 | UI 设置与运行参数不同步 | `RunConfig.from_settings()` 映射 `playback_speed` / `concurrency` / `skip_completed` / `verify_after_run` |
| P2 | 历史状态未按课程过滤 | `status()` 按 `run_id` → `course_key` 过滤；断点恢复限制同课程 |
| P2 | 缺少 run_id 归属 | 对齐 `runner_port.py`：`start` 返回唯一 `run_id`，控制操作校验，快照与任务面板携带 |

### 契约与输出变化

- `start()` 新增返回 `run_id`；`pause/resume/stop` 接受可选 `run_id`（不匹配返回 `XUEXITONG_RUN_ID_MISMATCH`）。
- `status()` 新增 `run_id`、`config.randomize_interval`；任务项新增 `run_id` / `course_key` / `server_play_time` / `end_reason`。
- 2026-12-13：`TaskSnapshot` 与 `status()` 任务项新增 `reported_at` / `progress_seen_at` / `confirmed_at`，分别对应「收到 200」「只读回查看到位置变大」「平台明确判过」；旧记录缺这三个键时按 0 读取，`STATE_VERSION` 不变。
- 状态文件升到 `STATE_VERSION = 2`，`from_dict()` 兼容 v1 记录。
- 结束时若只读 `status` 显示 `isPassed=true`，用服务端记录纠正本地终态；这**只认定该任务点**，
  不推断整门课程完成。
- 首包完成申报被服务端确认时把展示进度对齐到 `duration`；未确认时不再污染本地进度，
  保证 `speed` / 心跳间隔 / 暂停计时真实生效。

### 验证

```text
Ran 68 tests in 0.391s — OK（当前分支快照）
COMPILE_OK
npm ci                       -> 74 packages installed
npx tsc -b                   -> type check OK (exit 0)
npx vite build               -> 1672 modules, dist 395 kB JS / 113 kB CSS
npm test                     -> 189 tests / 176 pass / 13 fail
  13 项为仓库既有 ZHS（知到）与 classroom scope 用例；用提交前基底
  c466574f 的 bridge.ts 对照同为 188 / 175 / 13（对照时尚无 copy-sync 用例），
  失败项完全一致，与心跳改动无关
node --test tests/xuexitongHeartbeatPlacement.test.cjs \
             tests/xuexitongCatalog.test.cjs \
             tests/xuexitongChapterUI.test.cjs \
             tests/xuexitongHeartbeatCopySync.test.cjs  -> 7 / 7 PASS
```

覆盖：47 项心跳模块与审计整改用例（含账号隔离恢复、真实发送计数、队列级暂停）
+ 8 项长驻桥接层用例（含登出安全 worker）+ 10 项视频 / 音频 dtype 分流入库用例
+ 3 项运行作用域隔离用例，共 68 项（`test_xuexitong_platform.py` 需 `pytest`，本机未装）；
全部使用假 session / 假时钟，未对真实账号发包。
四处应用级接线已合入并通过三方 operation 一致性校验（Python / Rust / TypeScript 各 6 个）；
`npx tsc -b` 类型检查与 `npx vite build` 生产构建已通过；Rust 工具链残缺
（缺 `rustc.exe`，报 Win32 错误 193）导致 `cargo check` 无法执行，
Windows NSIS 安装包与真实账号联调仍未做。
