import {Activity,AlertTriangle,CheckCircle2,History,Info,Search} from "lucide-react";
import {executionEvents,filterActivity,activityResultLabels,type ActivityEntry,type ActivityFilter} from "../activity";
import {platformNames} from "../presentation";
import type {Course} from "../types";
import {ActivityFilterBar} from "./ActivityFilterBar";
import {EmptyState} from "./EmptyState";
import "./system-surfaces-2.0.30.css";

type ActivityViewProps={
  activity:ActivityEntry[];
  courses:Course[];
  filter:ActivityFilter;
  onFilterChange:(filter:ActivityFilter)=>void;
  inspectCourse:(course:Course)=>void;
};

// Layout follows the original 2.0.30 diagnostic stat strip. Counts describe
// retained local events, never inferred engine health or platform completion.
function EventSummary({events,filter,onChange}:{events:ActivityEntry[];filter:ActivityFilter;onChange:(filter:ActivityFilter)=>void}){
  const cells=[
    {id:"all",label:"全部事件",count:events.length,icon:Activity,tone:"neutral"},
    {id:"success",label:"成功事件",count:events.filter(e=>e.result==="success").length,icon:CheckCircle2,tone:"ok"},
    {id:"warning",label:"异常事件",count:events.filter(e=>e.result==="warning").length,icon:AlertTriangle,tone:"warn"},
    {id:"info",label:"信息事件",count:events.filter(e=>e.result==="info").length,icon:Info,tone:"accent"}
  ] as const;
  return <section className="sf-t1 sf-diagnostic-summary" aria-label="本机事件统计">
    {cells.map(({id,label,count,icon:Icon,tone})=><button key={id} type="button" className={"sf-diagnostic-cell"+(filter.result===id?" is-selected":"")}
      aria-pressed={filter.result===id} onClick={()=>onChange({...filter,result:id})}>
      <span className={"sf-event-icon "+tone}><Icon size={16} aria-hidden="true"/></span>
      <span className="sf-diagnostic-copy"><small>{label}</small><strong>{count}</strong></span>
    </button>)}
  </section>;
}

function EventIcon({result}:{result:ActivityEntry["result"]}){
  return <span className={"sf-event-icon "+(result==="success"?"ok":result==="warning"?"warn":"accent")} aria-hidden="true">{result==="success"?<CheckCircle2 size={16}/>:result==="warning"?<AlertTriangle size={16}/>:<Info size={16}/>}</span>;
}

export function ExecutionRecordsView({activity,courses,filter:recordFilter,onFilterChange,inspectCourse}:ActivityViewProps){
  const recordedEvents=executionEvents(activity);
  const visibleRecords=filterActivity(recordedEvents,recordFilter);
  return <section className="sf-section sf-system-records">
    <div className="section-head"><h3>执行与核验记录</h3></div>
    <p className="sf-muted">本机最近记录，进程结束不代表平台确认完成。</p>
    <EventSummary events={recordedEvents} filter={recordFilter} onChange={onFilterChange}/>
    <ActivityFilterBar events={recordedEvents} filter={recordFilter} onChange={onFilterChange} visibleCount={visibleRecords.length}/>
    {recordedEvents.length===0?<EmptyState icon={History} title="暂无执行或核验记录" description="实际启动、停止和核验后会在这里留下记录。"/>:visibleRecords.length===0?<EmptyState icon={Search} title="没有符合筛选条件的记录" description="请调整平台、结果或搜索条件。"/>:<div className="sf-history-list sf-t1 sf-inset-list">{visibleRecords.map(event=>{
      const course=event.courseId?courses.find(course=>platformNames[course.platform]===event.platform&&course.course_id===event.courseId&&!course.stale):undefined;
      return <article key={event.id}><EventIcon result={event.result}/><time dateTime={event.at}>{new Date(event.at).toLocaleString()}</time><div><strong>{event.action}</strong><span>{activityResultLabels[event.result]} · {event.platform}{course?" · "+course.title:event.courseId?" · 历史课程":" · 平台记录"}</span><p>{event.detail}</p></div>{course&&<button className="secondary" onClick={()=>inspectCourse(course)}>查看课程</button>}</article>;
    })}</div>}
  </section>;
}

export function OperationLogsView({activity,courses,filter:logFilter,onFilterChange,inspectCourse,onClear}:ActivityViewProps&{onClear:()=>void}){
  const visibleLogs=filterActivity(activity,logFilter);
  return <section className="sf-system-records">
    <div className="section-head"><h3>本机操作记录</h3>
      <button className="secondary" type="button" disabled={activity.length===0}
        onClick={onClear}>
        清空记录
      </button>
    </div>
    <EventSummary events={activity} filter={logFilter} onChange={onFilterChange}/>
    <ActivityFilterBar events={activity} filter={logFilter} onChange={onFilterChange} visibleCount={visibleLogs.length}/>
    {activity.length===0
      ?<EmptyState icon={Activity} title="暂无操作记录" description="平台连接检测、课程同步和任务操作会显示在这里。"/>
      :visibleLogs.length===0?<EmptyState icon={Search} title="没有符合筛选条件的记录" description="请调整平台、结果或搜索条件。"/>
      :<div className="sf-log-list sf-t1 sf-inset-list">{visibleLogs.map(item=>{const course=item.courseId?courses.find(course=>platformNames[course.platform]===item.platform&&course.course_id===item.courseId&&!course.stale):undefined;return <article className="sf-log-row" key={item.id}>
        <EventIcon result={item.result}/>
        <div className="sf-log-main"><div><strong>{item.action}</strong><span>{activityResultLabels[item.result]} · {item.platform}{course?" · "+course.title:""}</span></div>
          <p>{item.detail}</p></div>
        <time dateTime={item.at}>{new Date(item.at).toLocaleString()}</time>
        {course&&<button type="button" className="secondary sf-log-course" onClick={()=>inspectCourse(course)}>查看课程</button>}
      </article>})}</div>}
  </section>;
}
