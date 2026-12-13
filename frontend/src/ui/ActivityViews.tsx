import {Activity,AlertTriangle,CheckCircle2,History,Info,Layers3,Plug,Search} from "lucide-react";
import {executionEvents,filterActivity,activityResultLabels,type ActivityEntry,type ActivityFilter} from "../activity";
import {platformNames} from "../presentation";
import type {Course,Platform,PlatformState} from "../types";
import type {RuntimeTask} from "../runtimeTasks";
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

type EngineOverviewProps={
  tasks:RuntimeTask[];
  platforms:Record<Platform,PlatformState>;
  activity:ActivityEntry[];
  courses:Course[];
  desktop:boolean;
  consentAccepted:boolean;
  loading:boolean;
  runningVideoCount:number|null;
  onOpenTasks:()=>void;
  onOpenLogs:()=>void;
  inspectCourse:(course:Course)=>void;
};

/** A production-safe version of the prototype engine overview, using only live local state. */
export function EngineOverview({tasks,platforms,activity,courses,desktop,consentAccepted,loading,runningVideoCount,onOpenTasks,onOpenLogs,inspectCourse}:EngineOverviewProps){
  const complete=desktop&&consentAccepted&&!loading&&tasks.length===3&&tasks.every(task=>!task.unavailable);
  const abnormal=tasks.filter(task=>task.unavailable||(task.state==="exited"&&typeof task.exitCode==="number"&&task.exitCode!==0));
  const connected=Object.values(platforms).filter(platform=>platform.status==="connected").length;
  const engineState=!desktop
    ?{label:"仅桌面版可用",detail:"请在 Windows 桌面版查看真实执行器状态",tone:"neutral"}
    :!consentAccepted
      ?{label:"等待授权",detail:"完成首次授权后读取本地执行器",tone:"warn"}
      :loading
        ?{label:"正在读取",detail:"正在读取三个已接入执行器的状态",tone:"accent"}
        :tasks.length!==3
          ?{label:"状态待核验",detail:"执行器状态尚未完整返回",tone:"warn"}
          :abnormal.length
            ?{label:"部分异常",detail:"至少一个执行器不可读或异常退出",tone:"warn"}
            :{label:"状态已核验",detail:"三个已接入执行器均已返回状态",tone:"ok"};
  const cells=[
    {label:"引擎状态",value:engineState.label,detail:engineState.detail,icon:Activity,tone:engineState.tone},
    {label:"已确认运行视频",value:runningVideoCount===null?"待核验":runningVideoCount+" 路",
      detail:runningVideoCount===null?"执行器或视频槽位快照不完整，不按空闲处理":"仅统计已确认的运行视频槽位",icon:Layers3,tone:runningVideoCount===null?"warn":runningVideoCount>0?"accent":"neutral"},
    {label:"平台连接",value:connected+" / 4",detail:"按当前会话连接状态统计",icon:Plug,tone:connected===4?"ok":"neutral"},
    {label:"运行异常",value:complete?String(abnormal.length):"待核验",
      detail:!complete?"执行器状态不完整，异常数量暂不可确认":abnormal.length?"状态不可读或进程异常退出":"未发现已接入执行器异常",
      icon:AlertTriangle,tone:!complete?"warn":abnormal.length?"warn":"ok"}
  ];
  const recent=activity.slice().sort((a,b)=>Date.parse(b.at)-Date.parse(a.at)).slice(0,3);
  return <section className="sf-engine-overview" aria-label="运行状态概览">
    <section className="sf-t1 sf-engine-overview-stats" aria-label="引擎状态指标">
      {cells.map(({label,value,detail,icon:Icon,tone})=><article className="sf-engine-overview-stat" data-tone={tone} key={label}>
        <span className="sf-engine-overview-icon"><Icon size={17} aria-hidden="true"/></span>
        <div><small>{label}</small><strong>{value}</strong><p>{detail}</p></div>
      </article>)}
    </section>
    <div className="section-head">
      <h3>最近关键事件</h3>
      <button type="button" className="text-button" onClick={onOpenLogs}>查看完整日志 <History size={15}/></button>
    </div>
    {recent.length===0
      ?<EmptyState icon={History} title="暂无关键事件" description="平台连接检测、课程同步和任务操作会显示在这里。"
          action={<button type="button" className="secondary" onClick={onOpenTasks}>查看运行任务</button>}/>
      :<div className="sf-engine-overview-events sf-t1 sf-inset-list">
        {recent.map(event=>{
          const course=event.courseId?courses.find(item=>platformNames[item.platform]===event.platform&&item.course_id===event.courseId&&!item.stale):undefined;
          return <article className="sf-engine-overview-event" key={event.id}>
            <EventIcon result={event.result}/>
            <div className="sf-engine-overview-event-main">
              <strong>{event.action}</strong>
              <span>{activityResultLabels[event.result]} · {event.platform} · {new Date(event.at).toLocaleString()}</span>
              <p>{event.detail}</p>
            </div>
            {course&&<button type="button" className="secondary" onClick={()=>inspectCourse(course)}>定位课程</button>}
          </article>;
        })}
      </div>}
    <div className="sf-engine-overview-footer">
      <span>进程状态仅反映本机运行，不代表平台学习完成。</span>
    </div>
  </section>;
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

function exportSanitizedDiagnostics(activity:ActivityEntry[],courseCount:number){
  if(typeof document==="undefined"||typeof Blob==="undefined"||typeof URL==="undefined")return;
  const payload={
    exported_at:new Date().toISOString(),
    schema:"studyflow.diagnostics.redacted.v1",
    course_count:courseCount,
    events:activity.slice(0,100).map(item=>({
      at:item.at,platform:item.platform,action:item.action,result:item.result,detail:item.detail,
      ...(item.runner?{runner:item.runner}:{})
    }))
  };
  const blob=new Blob([JSON.stringify(payload,null,2)],{type:"application/json;charset=utf-8"});
  const url=URL.createObjectURL(blob);
  const link=document.createElement("a");
  link.href=url;
  link.download=`studyflow-diagnostics-${new Date().toISOString().slice(0,10)}.json`;
  link.click();
  setTimeout(()=>URL.revokeObjectURL(url),1000);
}

export function OperationLogsView({activity,courses,filter:logFilter,onFilterChange,inspectCourse,onClear}:ActivityViewProps&{onClear:()=>void}){
  const visibleLogs=filterActivity(activity,logFilter);
  return <section className="sf-system-records">
    <div className="section-head"><h3>本机操作记录</h3>
      <div className="sf-overview-head-actions">
        <button className="secondary" type="button" disabled={activity.length===0}
          onClick={()=>exportSanitizedDiagnostics(activity,courses.length)}>
          导出脱敏诊断
        </button>
        <button className="secondary" type="button" disabled={activity.length===0}
          onClick={onClear}>
          清空记录
        </button>
      </div>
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
