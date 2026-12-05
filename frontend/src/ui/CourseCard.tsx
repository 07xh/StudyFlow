import {ChevronRight} from "lucide-react";
import type {Course} from "../types";
import {presentCourse,courseMetric,type YuketangVideoSummary} from "../presentation";
import {ActivityRing} from "./ActivityRing";

export function CourseCard({course,onInspect,yuketangSummary,selected=false,running=false}:{
  course:Course;onInspect:(item:Course)=>void;yuketangSummary?:YuketangVideoSummary;
  selected?:boolean;running?:boolean
}){
  const progress=presentCourse(course,yuketangSummary);
  const metric=courseMetric(course,yuketangSummary);
  return <button type="button"
    className={"sf-row sf-master-course-row"+(selected?" is-selected":"")+(running?" is-running":"")}
    aria-pressed={selected} aria-label={course.title+(running?"，正在运行":"")}
    onClick={()=>onInspect(course)} title={course.title+(running?" · 正在运行":"")}>
    <ActivityRing pct={progress.percent} verifying={Boolean(course.stale)} size={36}/>
    <span className="sf-master-course-copy">
      <strong>{running&&<span className="sf-course-run-dot" aria-hidden="true"/>}{course.title}</strong>
      {course.course_type&&<small>{course.course_type==="ai"?"智慧课程":"共享课程"}</small>}
      <small>{progress.percent===null?progress.label:metric.label+" · "+(progress.percent===100?"100%":(Math.floor(progress.percent*10)/10).toFixed(1)+"%")}</small>
      {course.stale&&<small>数据可能已过期</small>}
    </span>
    <ChevronRight size={14} aria-hidden="true"/>
  </button>;
}
