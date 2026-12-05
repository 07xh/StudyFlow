import {BookOpen,ChevronRight,Search} from "lucide-react";
import type {Course,Platform,PlatformState} from "../types";
import {platformNames,type YuketangVideoSummary,courseMetric,presentCourse} from "../presentation";
import {ActivityRing} from "./ActivityRing";
import {EmptyState} from "./EmptyState";
import {platformInfo} from "./registry";

type Props={
  platform:Platform;
  state:PlatformState;
  query:string;
  selectedCourseId:string;
  feedback:{phase:"idle"|"syncing"|"synced"|"failed";error:string};
  yuketangSummaries:Record<string,YuketangVideoSummary>;
  onQueryChange:(value:string)=>void;
  inspectCourse:(course:Course)=>void;
  onLogin:()=>void;
};

/** Master-list navigation over real course records; selection never changes the source data. */
export function PlatformCourseList({
  platform,state,query,selectedCourseId,feedback,yuketangSummaries,
  onQueryChange,inspectCourse,onLogin
}:Props){
  const platformCourses=state.courses;
  const search=query.trim().toLocaleLowerCase();
  const visible=platformCourses.filter(course=>
    course.title.toLocaleLowerCase().includes(search)||
    course.course_id.toLocaleLowerCase().includes(search));
  const definition=platformInfo(platform);
  return <section className="sf-platform-courses" aria-label={platformNames[platform]+"课程列表"}>
    <div className="section-head sf-master-list-heading">
      <div>
        <h3>课程列表</h3>
        <span className="sf-muted">{visible.length} / {platformCourses.length} 门课程</span>
      </div>
      <span className="sf-muted" role="status" aria-live="polite">
        {feedback.phase==="syncing"?"正在同步…":
         feedback.phase==="failed"?"同步失败":
         feedback.phase==="synced"?"已更新":""}
      </span>
    </div>
    <label className="sf-search sf-master-list-search">
      <Search size={15}/>
      <input type="search" placeholder="搜索课程名称或 ID" value={query}
        onChange={event=>onQueryChange(event.target.value)}
        aria-label={"搜索"+platformNames[platform]+"课程"}/>
    </label>
    {visible.length>0
      ?<div className="sf-course-master-list" role="list" aria-label="已同步课程">
        {visible.map(course=>{
          const summary=course.platform==="yuketang"?yuketangSummaries[course.course_id]:undefined;
          const metric=courseMetric(course,summary);
          const evidence=presentCourse(course,summary);
          const selected=course.course_id===selectedCourseId;
          return <button type="button" role="listitem"
            key={course.platform+":"+course.course_id}
            className={"sf-master-course-row"+(selected?" is-selected":"")}
            aria-pressed={selected}
            onClick={()=>inspectCourse(course)}>
            <span className={"sf-master-course-icon sf-provider-"+(definition?.color??"neutral")}
              aria-hidden="true">{definition?.mark??"课"}</span>
            <span className="sf-master-course-copy">
              <strong title={course.title}>{course.title}</strong>
              <span>{course.course_type==="ai"?"智慧课程":course.course_type==="shared"?"共享课程":"课程"} · {evidence.label}</span>
              {course.stale&&<small>历史缓存 · 需要重新核验</small>}
            </span>
            <span className="sf-master-course-trailing">
              {metric.percent!==null
                ?<ActivityRing pct={metric.percent} verifying={metric.percent===100} size={32} label={metric.label}/>
                :<ChevronRight size={16} aria-hidden="true"/>}
            </span>
          </button>;
        })}
      </div>
      :<EmptyState icon={BookOpen}
        title={platformCourses.length>0?"未找到匹配课程":"暂无真实课程数据"}
        description={platformCourses.length>0
          ?"可以更换搜索词。当前只显示"+platformNames[platform]+"课程。"
          :state.status==="connected"
            ?feedback.phase==="syncing"?"正在自动读取课程，请稍候。"
            :feedback.phase==="failed"
              ?"读取失败："+feedback.error+"；请点击「同步课程列表」重试。"
              :"已自动尝试读取当前平台课程；如课程尚未出现，可点击「同步课程列表」重试。"
            :"请先登录当前平台，登录通过后会自动同步真实课程。"}
        action={state.status!=="connected"
          ?<button className="secondary" type="button" onClick={onLogin}>前往账号登录</button>
          :undefined}/>}
  </section>;
}
