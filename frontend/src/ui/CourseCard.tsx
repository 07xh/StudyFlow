import {Star} from "lucide-react";
import type {Course} from "../types";
import {presentCourse,courseMetric,type YuketangVideoSummary} from "../presentation";

export function CourseCard({course,onInspect,yuketangSummary,selected=false,running=false,favorite=false,onToggleFavorite}:{
  course:Course;onInspect:(item:Course)=>void;yuketangSummary?:YuketangVideoSummary;
  selected?:boolean;running?:boolean;favorite?:boolean;onToggleFavorite?:(course:Course)=>void
}){
  const progress=presentCourse(course,yuketangSummary);
  const metric=courseMetric(course,yuketangSummary);
  const verified=progress.percent!==null;
  const progressWidth=progress.percent===null?null:Math.max(0, Math.min(100, progress.percent));
  const tone=running?"running":course.stale?"stale":verified&&progress.percent===100?"done":verified?"verified":"unknown";
  const percentLabel=progress.percent===null?null:(progress.percent===100?"100%":(Math.floor(progress.percent*10)/10).toFixed(1)+"%");
  const courseTypeLabel=course.course_type==="ai"?"智慧课程":course.course_type==="shared"?"共享课程":null;
  const statusLabel=running?"正在运行":verified?metric.label:progress.label;
  return <div className={"sf-row sf-master-course-row"+(selected?" is-selected":"")+(running?" is-running":"")}>
    <button type="button" className="sf-master-course-select"
      aria-pressed={selected} aria-label={"打开课程 "+course.title+(running?"，正在运行":"")}
      onClick={()=>onInspect(course)} title={course.title+(running?" · 正在运行":"")}>
      <span className={"sf-master-course-status-dot is-"+tone} aria-hidden="true"/>
      <span className="sf-master-course-copy">
        <strong className="sf-master-course-title-row">{course.title}</strong>
        <span className="sf-master-course-meta" title={progress.detail}>
          {courseTypeLabel&&<small className="sf-master-course-type">{courseTypeLabel}</small>}
          <small className="sf-master-course-status">{statusLabel}</small>
        </span>
        {progressWidth!==null?<span className="sf-master-course-progress-row">
          <span className="sf-master-course-progress" aria-hidden="true">
            <span className={"sf-master-course-progress-fill"+(progressWidth===100?" is-complete":"")}
              style={{width:progressWidth+"%"}}/>
          </span>
          {percentLabel&&<small className="sf-master-course-percent">{percentLabel}</small>}
        </span>:!course.stale&&<span className="sf-master-course-progress-row">
          <span className="sf-master-course-progress is-unverified" role="img" aria-label="课程进度待核验"/>
        </span>}
      </span>
    </button>
    {onToggleFavorite&&<button type="button" className={"sf-master-course-favorite"+(favorite?" is-favorite":"")}
      aria-label={favorite?"取消收藏课程 "+course.title:"收藏课程 "+course.title}
      aria-pressed={favorite} title={favorite?"取消收藏":"收藏课程"}
      onClick={()=>onToggleFavorite(course)}>
      <Star size={14} fill={favorite?"currentColor":"none"} aria-hidden="true"/>
    </button>}
  </div>;
}
