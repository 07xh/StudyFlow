import {ChevronRight} from "lucide-react";
import type {Course} from "../types";
import {presentCourse,courseMetric,type YuketangVideoSummary} from "../presentation";

export function CourseCard({course,onInspect,yuketangSummary,selected=false,running=false}:{
  course:Course;onInspect:(item:Course)=>void;yuketangSummary?:YuketangVideoSummary;
  selected?:boolean;running?:boolean
}){
  const progress=presentCourse(course,yuketangSummary);
  const metric=courseMetric(course,yuketangSummary);
  const verified=progress.percent!==null;
  const tone=running?"running":course.stale?"stale":verified&&progress.percent===100?"done":verified?"verified":"unknown";
  const percentLabel=progress.percent===null?null:(progress.percent===100?"100%":(Math.floor(progress.percent*10)/10).toFixed(1)+"%");
  const courseTypeLabel=course.course_type==="ai"?"智慧课程":course.course_type==="shared"?"共享课程":null;
  const statusLabel=running?"正在运行":verified?metric.label:progress.label;
  return <button type="button"
    className={"sf-row sf-master-course-row"+(selected?" is-selected":"")+(running?" is-running":"")}
    aria-pressed={selected} aria-label={course.title+(running?"，正在运行":"")}
    onClick={()=>onInspect(course)} title={course.title+(running?" · 正在运行":"")}>
    <span className={"sf-master-course-status-dot is-"+tone} aria-hidden="true"/>
    <span className="sf-master-course-copy">
      <strong className="sf-master-course-title-row"><span>{course.title}</span>{courseTypeLabel&&<small className="sf-master-course-type">{courseTypeLabel}</small>}</strong>
      <span className="sf-master-course-meta" title={progress.detail}>
        <small>{statusLabel}</small>
        {percentLabel&&<><span aria-hidden="true">·</span><small className="sf-master-course-percent">{percentLabel}</small></>}
      </span>
    </span>
    <ChevronRight size={14} aria-hidden="true"/>
  </button>;
}
