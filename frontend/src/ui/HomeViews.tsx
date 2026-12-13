import {Activity,AlertTriangle,BookOpen,ChevronDown,ChevronRight,LogIn,RefreshCw,LayoutGrid,List} from "lucide-react";
import {useId,useMemo,useState} from "react";
import {ActivityRing} from "./ActivityRing";
import "./overview-2.0.30.css";
import type {Course,Platform,PlatformState} from "../types";
import type {RuntimeTask,ObservedSlots} from "../runtimeTasks";
import {runnerNames} from "../runtimeTasks";
import {PlatformCard} from "./PlatformCard";
import {platformRegistry} from "./registry";
import {courseKey,courseMetric,platformNames,type YuketangVideoSummary} from "../presentation";
import {EmptyState} from "./EmptyState";

export type OverviewFilter="all"|"learning"|"completed"|"unverified";
type OverviewStatsProps={
  tasks:RuntimeTask[];courses:Course[];verifiedCourseCount:number;desktop:boolean;loading:boolean;
  onOpenTasks:()=>void;onOpenCourses:()=>void;onOpenResting:()=>void;
};
export function OverviewStats({tasks,courses,verifiedCourseCount,desktop,loading,onOpenTasks,onOpenCourses,onOpenResting}:OverviewStatsProps){
  const running=tasks.filter(task=>task.state==="running"&&!task.unavailable);
  const runningCourseKeys=new Set(running.filter(task=>task.courseId)
    .map(task=>task.platform+":"+task.courseId));
  const attention=tasks.filter(task=>task.unavailable||(task.state==="exited"&&typeof task.exitCode==="number"&&task.exitCode!==0));
  const runtimeComplete=desktop&&!loading&&tasks.length>=3&&tasks.every(task=>!task.unavailable);
  const queueKnown=runtimeComplete&&running.every(task=>task.slots!==undefined);
  const queuedOrPausedCount=queueKnown?running.reduce((sum,task)=>{
    const slots=task.slots?.items??[];
    const slotCount=slots.filter(slot=>slot.state==="queued"||slot.state==="paused").length;
    return sum+(slotCount>0?slotCount:task.paused?1:0);
  },0):null;
  const runningValue=running.length===0?"0":runningCourseKeys.size?String(runningCourseKeys.size):"—";
  const cards=[
    {id:"running",label:"运行中",value:runtimeComplete?runningValue:"—",unit:"课",
      detail:!desktop?"请在 Windows 桌面版查看真实状态":loading?"正在读取执行器状态":
        !runtimeComplete?"执行器状态尚未完整返回；暂不汇总数量":
        running.length===0?"未发现正在运行的已接入任务":
        runningCourseKeys.size?("已确认 "+running.length+" 个执行器运行 · "+runningCourseKeys.size+" 门课程"):"执行器正在运行，但课程归属尚未核实",
      action:onOpenTasks},
    {id:"attention",label:"待处理异常",value:runtimeComplete?String(attention.length):"—",unit:"项",
      detail:!desktop?"需要桌面端实时状态":loading?"正在核对任务状态":
        !runtimeComplete?"部分执行器状态不可读；异常数量不完整":
        attention.length?"运行状态不可读或进程异常退出":"未发现已接入执行器异常",
      action:onOpenTasks},
    {id:"queue",label:"排队与暂停",value:queuedOrPausedCount!==null?String(queuedOrPausedCount):"—",unit:queuedOrPausedCount!==null?"项":"",
      detail:!desktop?"需要桌面端实时状态":queuedOrPausedCount===null?"当前运行接口未提供完整队列状态":
        queuedOrPausedCount>0?`当前有 ${queuedOrPausedCount} 项排队或暂停任务`:"当前没有排队或暂停的任务",
      action:onOpenResting},
    {id:"courses",label:"全部课程",value:String(courses.length),unit:"门",
      detail:courses.length===0?"同步后自动显示核验状态":
        verifiedCourseCount===courses.length?"全部课程均有服务器核验记录":
        "已核验 "+verifiedCourseCount+" 门 · 其余待核验",
      action:onOpenCourses}
  ];
  return <section className="sf-t1 sf-stat-grid sf-overview-stats sf-runtime-overview-stats"
    aria-label="运行与课程总览">
    {cards.map(card=>{
      const tone=card.id==="running"?"accent":
        card.id==="attention"?(runtimeComplete?(attention.length?"warn":"ok"):"neutral"):"neutral";
      const showDot=card.id==="running"||card.id==="attention";
      return <button type="button" key={card.id} className="sf-stat-cell"
        title={card.detail} aria-label={card.label+"："+card.value+card.unit+"。"+card.detail}
        onClick={card.action}>
        <div className="sf-stat-label">
          {showDot&&<span className={"sf-stat-dot "+tone} aria-hidden="true"/>}
          <span>{card.label}</span>
        </div>
        <div className={"sf-stat-num "+tone}>{card.value}{card.unit&&<small> {card.unit}</small>}</div>
        <small className="sf-stat-detail">{card.detail}</small>
      </button>;
    })}
  </section>;
}

type RuntimeAttentionProps={
  tasks:RuntimeTask[];courses:Course[];desktop:boolean;loading:boolean;
  inspectCourse:(course:Course)=>void;onOpenTasks:()=>void;
};
export function RuntimeAttention({tasks,courses,desktop,loading,inspectCourse,onOpenTasks}:RuntimeAttentionProps){
  if(!desktop||loading)return null;
  const attention=tasks.filter(task=>task.unavailable||(task.state==="exited"&&typeof task.exitCode==="number"&&task.exitCode!==0));
  if(!attention.length)return null;
  return <section className="sf-runtime-attention" aria-label="待处理运行异常" role="status">
    {attention.map(task=>{
      const course=!task.unavailable&&task.courseId
        ?courses.find(item=>item.platform===task.platform&&item.course_id===task.courseId&&!item.stale)
        :undefined;
      const title=course?.title??runnerNames[task.runner];
      const detail=task.unavailable
        ?"运行状态暂时无法读取；旧状态不作为实时依据，请刷新核对。"
        :"进程异常退出；请查看操作记录，并重新核验平台进度。";
      return <article className="sf-runtime-attention-item" key={task.runner}>
        <div className="sf-runtime-attention-copy">
          <AlertTriangle size={16} aria-hidden="true"/>
          <div><strong>{title}</strong><span>{task.unavailable?"状态待核实":"进程异常退出"} · {detail}</span></div>
        </div>
        <div className="sf-runtime-attention-actions">
          {course&&<button type="button" className="sf-btn-ghost" onClick={()=>inspectCourse(course)}>查看课程</button>}
          <button type="button" className="sf-btn-ghost" onClick={onOpenTasks}>查看任务</button>
        </div>
      </article>;
    })}
  </section>;
}


type ActiveRuntimeOverviewProps={
  tasks:RuntimeTask[];courses:Course[];yuketangSummaries:Record<string,YuketangVideoSummary>;yuketangSlots?:ObservedSlots;
  desktop:boolean;loading:boolean;inspectCourse:(course:Course)=>void;onOpenTasks:()=>void;
  onStopTask?:(task:RuntimeTask)=>Promise<void>;
  onTogglePauseTask?:(task:RuntimeTask)=>Promise<void>;
};
export function ActiveRuntimeOverview({tasks,courses,yuketangSummaries,yuketangSlots,desktop,loading,inspectCourse,onOpenTasks,onStopTask,onTogglePauseTask}:ActiveRuntimeOverviewProps){
  const [layout,setLayout]=useState<"cards"|"list">("cards");
  const [collapsed,setCollapsed]=useState<Record<string,boolean>>({});
  const [busyKey,setBusyKey]=useState("");
  const active=desktop?tasks.filter(task=>task.state==="running"&&!task.unavailable):[];
  const grouped=new Map<string,RuntimeTask[]>();
  for(const task of active){
    const key=task.courseId?task.platform+":"+task.courseId:"runner:"+task.runner;
    grouped.set(key,[...(grouped.get(key)??[]),task]);
  }
  const effectiveLayout=grouped.size>5?"list":layout;
  const complete=desktop&&!loading&&tasks.length>=3&&tasks.every(task=>!task.unavailable);
  const emptyMessage=!desktop
    ?"浏览器预览不模拟桌面执行器；请在 Windows 桌面版查看真实运行状态。"
    :loading
      ?"正在读取已接入执行器的真实状态…"
      :tasks.some(task=>task.unavailable)
        ?"有执行器状态暂时无法读取；不可读状态不会按空闲处理。"
        :tasks.length<3
          ?"执行器状态尚未完整返回；暂不判断是否空闲。"
          :complete
            ?"当前没有正在运行的已接入任务"
            :"运行状态核对中";
  return <section className="sf-active-runtime-section" aria-label="正在运行">
    <div className="section-head">
      <h3>正在运行</h3>
      <div className="sf-overview-segment" role="group" aria-label="运行任务展示方式">
        <button type="button" aria-pressed={effectiveLayout==="cards"} disabled={active.length===0||grouped.size>5} onClick={()=>setLayout("cards")}><LayoutGrid size={14}/>槽位卡片</button>
        <button type="button" aria-pressed={effectiveLayout==="list"} disabled={active.length===0} onClick={()=>setLayout("list")}><List size={14}/>紧凑列表</button>
      </div>
    </div>
    {active.length===0
      ?<div className="sf-t1 sf-active-runtime-empty" role="status">
        <span>{emptyMessage}</span>
        <button type="button" className="sf-btn-ghost sf-active-runtime-action" onClick={onOpenTasks}>查看学习任务</button>
      </div>
      :<div className={"sf-active-runtime-grid"+(effectiveLayout==="list"?" is-list":grouped.size===1?" is-single":"")}>
        {Array.from(grouped.entries()).map(([key,group])=>{
          const task=group[0];
          const candidate=task.courseId
            ?courses.find(item=>item.platform===task.platform&&item.course_id===task.courseId)
            :undefined;
          const course=candidate&&!candidate.stale?candidate:undefined;
          const summary=course?.platform==="yuketang"?yuketangSummaries[course.course_id]:undefined;
          const metric=course?courseMetric(course,summary):null;
          const percent=metric?.percent??null;
          const percentLabel=percent===100?"100%":percent!==null?(Math.floor(percent*10)/10).toFixed(1)+"%":"";
          const title=course?.title??(candidate?.stale?"课程记录已过期":"所属课程未在当前会话中确认");
          const slotGroups=group.map(runner=>({runner,slots:runner.runner==="yuketang"?yuketangSlots:runner.slots}));
          const isCollapsed=Boolean(collapsed[key]);
          const slotLabels={running:"运行中",preparing:"准备中",paused:"已暂停",queued:"排队中"};
          return <article className="sf-active-runtime-card sf-t1-stage" key={key}>
            <div className="sf-active-runtime-top">
              <div className="sf-active-runtime-ident">
                <ActivityRing pct={percent} size={44}/>
                <div>
                  <small>{platformNames[task.platform]} · {group.map(runner=>runnerNames[runner.runner]).join(" / ")}</small>
                  <strong title={title}>{title}</strong>
                </div>
              </div>
              <span className="sf-active-runtime-state">{task.paused?"已暂停":"运行中"}</span>
            </div>
            <div className="sf-active-runtime-progress">
              {percent!==null&&metric
                ?<>
                  <div className="sf-active-runtime-progress-head"><span>{metric.label}</span><strong>{percentLabel}</strong></div>
                  <div className="sf-track" role="progressbar" aria-label={metric.label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent}>
                    <span className={"sf-track-confirmed"+(percent===100?" is-done":"")} style={{width:Math.max(0,Math.min(100,percent))+"%"}}/>
                  </div>
                  <small>{metric.detail}</small>
                </>
                :<p>{course?metric?.detail:candidate?.stale?"历史课程记录仅供参考；请重新同步核验。":"当前未能确认课程归属；不显示课程进度。"}</p>}
            </div>
            <div className="sf-runtime-slot-summary">
              <span>已报告资源状态 · {slotGroups.every(item=>item.slots!==undefined)?slotGroups.reduce((sum,item)=>sum+(item.slots?.items.length??0),0)+" 项":"部分未知"}</span>
              <button type="button" className="sf-btn-ghost" aria-expanded={!isCollapsed} onClick={()=>setCollapsed(previous=>({...previous,[key]:!previous[key]}))}>{isCollapsed?"展开槽位":"收起槽位"}</button>
            </div>
            {!isCollapsed&&<div className="sf-runtime-slot-list">
              {slotGroups.map(({runner,slots})=><div className="sf-runtime-slot-group" key={runner.runner}>
                <small>{runnerNames[runner.runner]}{slots?.capacity!=null?" · 容量 "+slots.capacity:""}</small>
                {!slots?<p>当前无可确认的细粒度资源状态</p>:slots.items.length===0?<p>当前快照没有报告活动或排队资源</p>:slots.items.map(slot=><div className="sf-slot-row sf-runtime-slot-row" key={slot.id}>
                  <span className="sf-runtime-slot-indicator" data-state={slot.state} aria-hidden="true"/>
                  <span className="sf-runtime-slot-name" title={slot.name}>{slot.name}</span>
                  <small>{slot.kind==="video"?"视频":"资源"} · {slotLabels[slot.state]}</small>
                </div>)}
              </div>)}
            </div>}
            <div className="sf-active-runtime-actions">
              {course&&<button type="button" className="sf-btn-ghost sf-active-runtime-action" onClick={()=>inspectCourse(course)}>查看课程</button>}
              {task.runner==="xuexitong"&&onTogglePauseTask&&task.runId&&
                <button type="button" className="sf-btn-ghost sf-active-runtime-action" disabled={busyKey===key}
                  onClick={()=>{setBusyKey(key);void onTogglePauseTask(task).finally(()=>setBusyKey(""));}}>
                  {task.paused?"恢复运行":"暂停"}
                </button>}
              {onStopTask&&task.runId&&
                <button type="button" className="sf-btn-ghost sf-active-runtime-action" disabled={busyKey===key}
                  onClick={()=>{setBusyKey(key);void onStopTask(task).finally(()=>setBusyKey(""));}}>
                  停止
                </button>}
              <button type="button" className="sf-btn-ghost sf-active-runtime-action" onClick={onOpenTasks}>查看任务</button>
            </div>
          </article>;
        })}
      </div>}
  </section>;
}

type MetricsProps={courseCount:number;learningCount:number;completedCount:number;unverifiedCount:number;filter?:OverviewFilter;onFilter?:(value:OverviewFilter)=>void};
export function CourseMetrics({courseCount,learningCount,completedCount,unverifiedCount,filter="all",onFilter}:MetricsProps){
  const cells=[
    {id:"all",label:"全部课程",value:courseCount,tone:"neutral"},
    {id:"learning",label:"部分内容已完成",value:learningCount,tone:"accent"},
    {id:"completed",label:"内容全部完成",value:completedCount,tone:"ok"},
    {id:"unverified",label:"待核验课程",value:unverifiedCount,tone:unverifiedCount?"warn":"neutral"}
  ] as const;
  return <section className="sf-t1 sf-stat-grid sf-overview-stats" aria-label="学习统计">
    {cells.map(({id,label,value,tone})=><button type="button" aria-pressed={filter===id} onClick={()=>onFilter?.(id)} disabled={!onFilter} className={"sf-stat-cell"+(filter===id?" is-selected":"")} key={id}>
      <div className="sf-stat-label"><span className={"sf-stat-dot "+tone}/>{label}</div>
      <div className={"sf-stat-num "+tone}>{value}<small> 门</small></div>
    </button>)}
  </section>;
}

type RecentCoursesProps={
  courses:Course[];
  filter?:OverviewFilter;
  runtimeTasks?:RuntimeTask[];
  yuketangSummaries:Record<string,YuketangVideoSummary>;
  onOpenPlatforms:()=>void;
  inspectCourse:(course:Course)=>void;
};
const emptyRuntimeTasks:RuntimeTask[]=[];
export function RecentCourses({courses,filter="all",runtimeTasks=emptyRuntimeTasks,yuketangSummaries,onOpenPlatforms,inspectCourse}:RecentCoursesProps){
  const [layout,setLayout]=useState<"cards"|"list">("list");
  const [expanded,setExpanded]=useState(false);
  const [archiveOpen,setArchiveOpen]=useState(false);
  const archiveId=useId();
  const {visible,pending,archive}=useMemo(()=>{
    const runningKeys=new Set(runtimeTasks.filter(task=>task.state==="running"&&!task.unavailable&&task.courseId)
      .map(task=>task.platform+":"+task.courseId));
    const visible=courses.filter(course=>!runningKeys.has(courseKey(course))).map(course=>({
      course,data:courseMetric(course,course.platform==="yuketang"?yuketangSummaries[course.course_id]:undefined)
    })).filter(({data:{percent}})=>filter==="all"||
      (filter==="unverified"?percent===null:filter==="learning"?percent!==null&&percent>0&&percent<100:percent===100));
    if(filter!=="all")return {visible,pending:visible,archive:[]};
    const pending:typeof visible=[];
    const archive:typeof visible=[];
    for(const item of visible){
      (item.data.percent===100||item.course.platform==="ucampus"?archive:pending).push(item);
    }
    return {visible,pending,archive};
  },[courses,filter,runtimeTasks,yuketangSummaries]);

  function renderRows(items:typeof visible){
    return <div className={"sf-overview-list "+(layout==="cards"?"sf-overview-card-grid":"sf-t1 sf-inset-list")}>
      {items.map(({course,data})=><article className={"sf-overview-course-row"+(layout==="cards"?" sf-t1-stage":"")} key={courseKey(course)}>
        <button type="button" className="sf-overview-course-open"
          aria-label={"打开课程："+course.title} onClick={()=>inspectCourse(course)}>
          <ActivityRing pct={data.percent} verifying={Boolean(course.stale)} size={40}/>
          <div className="sf-overview-course-main">
            <div className="sf-overview-course-title">
              <span className={"sf-course-platform-tag "+course.platform}>{platformNames[course.platform]}</span>
              <strong title={course.title}>{course.title}</strong>
              {data.percent===100&&<span className="sf-completed-tag">内容全部完成</span>}
            </div>
            <div className="sf-overview-course-meta">
              <span>{data.percent===null?"待核验":(data.percent===100?"100":(Math.floor(data.percent*10)/10).toFixed(1))+"%"}</span>
              {course.platform==="ucampus"&&<span>只读</span>}
              {course.stale&&<span>待刷新</span>}
            </div>
            {data.percent!==null&&<div className="sf-track" role="progressbar"
              aria-label={data.label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={data.percent}>
              <span className={"sf-track-confirmed"+(data.percent===100?" is-done":"")} style={{width:data.percent+"%"}}/>
            </div>}
          </div>
        </button>
        <button className="sf-btn-ghost sf-overview-details" type="button"
          aria-label={"查看课程详情："+course.title} onClick={()=>inspectCourse(course)}>课程详情</button>
      </article>)}
    </div>;
  }
  return <section id="sf-resting-courses" className="sf-recent-section sf-overview-courses">
    <div className="section-head">
      <h3>排队与其余课程（{visible.length}）</h3>
      <div className="sf-overview-head-actions">
        <div className="sf-overview-segment" role="group" aria-label="课程展示方式"><button type="button" aria-pressed={layout==="cards"} onClick={()=>setLayout("cards")}><LayoutGrid size={14}/>槽位卡片</button><button type="button" aria-pressed={layout==="list"} onClick={()=>setLayout("list")}><List size={14}/>紧凑列表</button></div>
        <button className="text-button" type="button" onClick={onOpenPlatforms}>
          查看学习平台<ChevronRight size={16}/>
        </button>
      </div>
    </div>
    {visible.length===0&&<EmptyState icon={BookOpen}
      title={courses.length?filter==="all"?"暂无待学或归档课程":"没有符合筛选条件的课程":"暂无已同步课程"}
      description={courses.length?undefined:"先完成平台登录，连接验证通过后会自动同步真实课程。"}
      action={courses.length?undefined:<button className="secondary" type="button" onClick={onOpenPlatforms}>管理平台登录</button>}/>}
    {pending.length>0&&<>
      {filter==="all"&&<h4 className="sf-overview-group-heading">待学与暂停（{pending.length}）</h4>}
      {renderRows(expanded?pending:pending.slice(0,4))}
      {pending.length>4&&<button type="button" className="sf-btn-ghost sf-overview-expand" aria-expanded={expanded}
        onClick={()=>setExpanded(value=>!value)}>{expanded?"收起课程":"显示全部 "+pending.length+" 门课程"}</button>}
    </>}
    {archive.length>0&&<div className="sf-overview-archive sf-t1">
      <button type="button" className="sf-overview-archive-toggle" aria-expanded={archiveOpen}
        aria-controls={archiveId} onClick={()=>setArchiveOpen(value=>!value)}>
        已完成与只读归档（{archive.length}）<ChevronDown size={16} aria-hidden="true"/>
      </button>
      <div id={archiveId} hidden={!archiveOpen}>{archiveOpen&&renderRows(archive)}</div>
    </div>}
  </section>;
}

type PlatformOverviewProps={
  compact?:boolean;
  platforms:Record<Platform,PlatformState>;
  desktop:boolean;
  busy:boolean;
  syncing:Record<Platform,boolean>;
  onRefresh:()=>void;
  onSync:(platform:Platform)=>void;
  onLogin:(platform:Platform)=>void;
  onEnterCourses:(platform:Platform)=>void;
};
export function PlatformOverview({compact=false,platforms,desktop,busy,syncing,onRefresh,onSync,onLogin,onEnterCourses}:PlatformOverviewProps){
  return <section className="sf-platform-section sf-overview-platforms">
    <div className="section-head">
      <h3>{compact?"单平台直控":"学习平台"}</h3>
      <button className="secondary sf-refresh" type="button" disabled={!desktop||busy}
        onClick={onRefresh}><RefreshCw size={15}/>检测连接</button>
    </div>
    {compact?<div className="sf-t1 sf-platform-strip">
      {(["xuexitong","zhidao","yuketang","ucampus"] as Platform[]).map(id=>{
        const definition=platformRegistry.find(item=>item.id===id);
        if(!definition)return null;
        const state=platforms[id];
        const connected=state.status==="connected";
        const status=connected?"已连接":state.status==="connecting"?"连接中":state.status==="error"?"连接异常":"未连接";
        const action=connected?()=>onSync(id):()=>onLogin(id);
        const Icon=connected?(id==="ucampus"?Activity:RefreshCw):LogIn;
        const actionLabel=syncing[id]?"同步中…":connected?(id==="ucampus"?"复测":"同步"):"登录";
        return <div className="sf-platform-strip-cell" key={id}>
          <button type="button" className="sf-platform-strip-link" onClick={()=>onEnterCourses(id)}>
            <span className={"sf-app-badge sf-strip-badge "+id} aria-hidden="true">{definition.mark}</span>
            <span className="sf-platform-dock-copy">
              <strong>{definition.name}</strong>
              <small>{status} · {state.courses.length} 门课程</small>
            </span>
            <ChevronRight size={14} className="sf-strip-chevron" aria-hidden="true"/>
          </button>
          <button type="button" className="sf-btn-ghost sf-strip-account" disabled={connected&&(!desktop||busy||syncing[id])}
            onClick={action}>
            <Icon size={13} aria-hidden="true"/>
            <span>{actionLabel}</span>
          </button>
        </div>;
      })}
    </div>:<div className="platform-grid sf-platform-grid sf-overview-platform-grid">
      {platformRegistry.map(definition=><PlatformCard key={definition.id}
        definition={definition} state={platforms[definition.id]} desktop={desktop}
        busy={busy||syncing[definition.id]} expanded={false}
        onSync={()=>onSync(definition.id)}
        onToggleLogin={()=>onLogin(definition.id)}
        onEnterCourses={()=>onEnterCourses(definition.id)}>
        {null}
      </PlatformCard>)}
    </div>}
  </section>;
}
