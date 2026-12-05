import {BookOpen,ChevronRight,Search} from "lucide-react";
import type {Course,Platform,PlatformState} from "../types";
import {platformNames,type YuketangVideoSummary,courseMetric,presentCourse} from "../presentation";
import {ActivityRing} from "./ActivityRing";
import {EmptyState} from "./EmptyState";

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
  const feedbackLabel=feedback.phase==="syncing"?"正在同步…":
    feedback.phase==="failed"?"同步失败":
    feedback.phase==="synced"?"课程已更新":"";
  return <section className="sf-platform-courses" aria-label={platformNames[platform]+"课程列表"}>
    {platformCourses.length>2&&<label className="sf-search-wrap mt-3">
      <Search size={14} className="sf-search-ico" aria-hidden="true"/>
      <input type="search" placeholder="搜索本平台课程…" value={query}
        onChange={event=>onQueryChange(event.target.value)}
        aria-label={"搜索"+platformNames[platform]+"课程"}
        className="sf-input sf-search-pill w-full py-1.5 pr-3"/>
    </label>}
    {feedbackLabel&&<div className="sf-meta mt-2" role="status" aria-live="polite">{feedbackLabel}{feedback.error? " · "+feedback.error:""}</div>}
    {visible.length>0
      ?<div className="sf-course-master-list mt-2.5" aria-label="已同步课程">
        {visible.map(course=>{
          const summary=course.platform==="yuketang"?yuketangSummaries[course.course_id]:undefined;
          const metric=courseMetric(course,summary);
          const evidence=presentCourse(course,summary);
          const selected=course.course_id===selectedCourseId;
          const dot=evidence.status==="verified"?"var(--sf-ok)":evidence.status==="cached"?"var(--sf-warn)":"var(--sf-ink-3)";
          return <button type="button"
            key={course.platform+":"+course.course_id}
            className={"sf-row w-full px-3 py-2.5 text-left"+(selected?" is-selected":"")}
            aria-pressed={selected}
            onClick={()=>inspectCourse(course)}>
            <div className="flex items-center justify-between gap-2.5">
              <div className="min-w-0 flex-1">
                <div className="flex items-baseline gap-1.5 min-w-0">
                  <span className="text-[14px] leading-snug font-medium sf-ink truncate">{course.title}</span>
                </div>
                <div className="sf-meta mt-0.5 tabular-nums flex items-center gap-1.5">
                  <span className="w-1.5 h-1.5 rounded-full flex-shrink-0" style={{background:dot}} aria-hidden="true"/>
                  <span className="truncate">{evidence.label}</span>
                  <span className="sf-ink-3 flex-shrink-0">· {metric.percent===null?"待核验":metric.percent.toFixed(1)+"%"}</span>
                </div>
              </div>
              <span className="flex items-center justify-center flex-shrink-0">
                {metric.percent!==null
                  ?<ActivityRing pct={metric.percent} verifying={metric.percent===100} size={32} label={metric.label}/>
                  :<ChevronRight size={16} className="sf-ink-3" aria-hidden="true"/>}
              </span>
            </div>
          </button>;
        })}
      </div>
      :<div className="py-6 text-center sf-meta">
        {platformCourses.length>0
          ?"没有匹配的课程"
          :state.status==="connected"
            ?(feedback.phase==="syncing"?"正在读取课程，请稍候。"
              :feedback.phase==="failed"?"读取失败："+feedback.error+"；请点击「同步课程」重试。"
              :"已自动尝试读取课程；如课程尚未出现，请点击「同步课程」重试。")
            :"请先登录当前平台，登录通过后会自动同步真实课程。"}
        {platformCourses.length===0&&state.status!=="connected"&&
          <div className="mt-3"><button className="sf-btn-ghost px-3 py-1.5 rounded-full text-[13px]" type="button" onClick={onLogin}>前往账号登录</button></div>}
      </div>}
  </section>;
}
