import {useMemo,useState} from "react";
import {Search} from "lucide-react";
import type {Course,Platform,PlatformState} from "../types";
import {platformNames,presentCourse,type YuketangVideoSummary} from "../presentation";

export interface PlatformMasterPaneProps {
  platform: Platform;
  state: PlatformState;
  selectedCourseId: string;
  runningCourseIds?: string[];
  yuketangSummaries?: Record<string, YuketangVideoSummary>;
  onSelectCourse: (course: Course) => void;
  onOpenAccount: () => void;
}

/** 276px sticky Apple Sequoia Master List Pane for in-place course switching on platform detail pages. */
export function PlatformMasterPane({
  platform,
  state,
  selectedCourseId,
  runningCourseIds = [],
  yuketangSummaries = {},
  onSelectCourse,
  onOpenAccount
}: PlatformMasterPaneProps) {
  const [query, setQuery] = useState("");
  const validCourses = useMemo(
    () => state.courses.filter(course => !course.stale),
    [state.courses]
  );

  const visibleCourses = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return validCourses;
    return validCourses.filter(
      course =>
        course.title.toLowerCase().includes(q) ||
        course.course_id.toLowerCase().includes(q)
    );
  }, [validCourses, query]);

  const runningSet = useMemo(() => new Set(runningCourseIds), [runningCourseIds]);
  const runningList = visibleCourses.filter(c => runningSet.has(c.course_id));
  const otherList = visibleCourses.filter(c => !runningSet.has(c.course_id));

  const renderRow = (course: Course) => {
    const isSelected = course.course_id === selectedCourseId;
    const isRunning = runningSet.has(course.course_id);
    const data = presentCourse(
      course,
      course.platform === "yuketang" ? yuketangSummaries[course.course_id] : undefined
    );
    const isDone = data.percent !== null && data.percent >= 100;
    const statusText = isRunning
      ? "运行中"
      : isDone
      ? "已完成"
      : data.percent !== null
      ? "已核验"
      : "待核验";

    return (
      <button
        key={course.platform + ":" + course.course_id}
        type="button"
        className={[
          "sf-v2-master-row",
          isSelected ? "is-selected" : "",
          isRunning ? "is-running" : ""
        ]
          .filter(Boolean)
          .join(" ")}
        aria-current={isSelected ? "true" : undefined}
        onClick={() => onSelectCourse(course)}
      >
        <span className="sf-v2-master-row-title" title={course.title}>
          {course.title}
        </span>
        <span className="sf-v2-master-row-meta">
          <span
            className={
              "sf-v2-master-dot " +
              (isRunning ? "is-running" : isDone ? "is-done" : "")
            }
            aria-hidden="true"
          />
          <span className={isRunning ? "is-accent" : ""}>{statusText}</span>
          {data.percent !== null && (
            <span className="sf-v2-master-pct">· {data.percent.toFixed(0)}%</span>
          )}
        </span>
      </button>
    );
  };

  const connected = state.status === "connected";
  const hasError = state.status === "error";

  return (
    <aside className="sf-v2-master-pane" aria-label={platformNames[platform] + "课程切换栏"}>
      <div className="sf-v2-master-head">
        <h3>
          {platformNames[platform]}课程（{validCourses.length}）
        </h3>
        {platform === "ucampus" && <span className="sf-sidebar-badge is-idle">只读</span>}
      </div>

      {validCourses.length > 2 && (
        <label className="sf-v2-master-search">
          <Search size={14} aria-hidden="true" />
          <input
            type="search"
            value={query}
            onChange={e => setQuery(e.target.value)}
            placeholder="搜索本平台课程…"
            aria-label="搜索本平台课程"
          />
        </label>
      )}

      <div className="sf-v2-master-list">
        {visibleCourses.length === 0 ? (
          <div className="sf-v2-master-empty">没有匹配的课程</div>
        ) : runningList.length > 0 && otherList.length > 0 ? (
          <>
            <div className="sf-v2-master-group">正在进行（{runningList.length}）</div>
            {runningList.map(renderRow)}
            <div className="sf-v2-master-group">未在运行（{otherList.length}）</div>
            {otherList.map(renderRow)}
          </>
        ) : (
          visibleCourses.map(renderRow)
        )}
      </div>

      <div className="sf-v2-master-footer">
        <span className="sf-v2-master-conn">
          <span
            className={
              "sf-sidebar-engine-dot " +
              (hasError ? "is-warn" : connected ? "" : "is-warn")
            }
            style={hasError ? {background: "#ff554a"} : undefined}
            aria-hidden="true"
          />
          <span>{connected ? "会话已连接" : hasError ? "连接异常" : "未连接"}</span>
        </span>
        <button type="button" className="sf-v2-master-acct-btn" onClick={onOpenAccount}>
          账号与连接
        </button>
      </div>
    </aside>
  );
}
