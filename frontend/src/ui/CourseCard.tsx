import {BookOpen,ChevronRight} from "lucide-react";
import type {Course} from "../types";
import {presentCourse,courseMetric,type YuketangVideoSummary} from "../presentation";
import {platformInfo} from "./registry";

/** A controlled selection row. Only evidence-backed progress is displayed. */
export function CourseCard({course,onInspect,yuketangSummary,selected=false}:{course:Course;onInspect:(item:Course)=>void;yuketangSummary?:YuketangVideoSummary;selected?:boolean}){
 const definition=platformInfo(course.platform);
 const progress=presentCourse(course,yuketangSummary);
 const metric=courseMetric(course,yuketangSummary);
 return <button type="button" className={"sf-row sf-preview-course-row"+(selected?" is-selected":"")} aria-pressed={selected} onClick={()=>onInspect(course)}>
   <span className={"sf-preview-course-icon "+course.platform}><BookOpen size={17}/></span>
   <span className="sf-preview-course-copy">
     <strong title={course.title}>{course.title}</strong>
     <span className="sf-preview-row-meta">{definition?.name??course.platform} · {course.course_type==="ai"?"智慧课程":course.course_type==="shared"?"共享课程":"课程"} · {progress.label}</span>
     <span className="sf-preview-progress-label"><span>{metric.label}</span><span>{progress.percent===null?"—":progress.percent.toFixed(1)+"%"}</span></span>
     {progress.percent!==null&&<span className="sf-track" role="progressbar" aria-label={metric.label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={progress.percent}><span className={"sf-track-confirmed"+(progress.percent===100?" is-done":"")} style={{width:progress.percent+"%"}}/></span>}
     <span className="sf-preview-row-meta sf-preview-evidence-label">{progress.detail}</span>
   </span>
   <ChevronRight size={14} className="sf-ink-3" aria-hidden="true"/>
 </button>;
}
