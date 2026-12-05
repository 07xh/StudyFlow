import {Activity,AlertTriangle,BookOpen,ChevronRight,LogIn,RefreshCw,LayoutGrid,List} from "lucide-react";
import {useState} from "react";
import {ActivityRing} from "./ActivityRing";
import "./overview-2.0.30.css";
import type {Course,Platform,PlatformState} from "../types";
import type {RuntimeTask} from "../runtimeTasks";
import {runnerNames} from "../runtimeTasks";
import {PlatformCard} from "./PlatformCard";
import {platformRegistry} from "./registry";
import {presentCourse,courseMetric,platformNames,type YuketangVideoSummary} from "../presentation";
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
  const runtimeComplete=desktop&&!loading&&tasks.length===3&&tasks.every(task=>!task.unavailable);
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
    {id:"queue",label:"排队与暂停",value:"—",unit:"",
      detail:"当前运行接口未提供完整队列状态；点击查看课程概览",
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
  yuketangSummaries:Record<string,YuketangVideoSummary>;
  onOpenPlatforms:()=>void;
  inspectCourse:(course:Course)=>void;
};
export function RecentCourses({courses,filter="all",yuketangSummaries,onOpenPlatforms,inspectCourse}:RecentCoursesProps){
  const [layout,setLayout]=useState<"cards"|"list">("list");
  const visible=courses.filter(course=>{
    const pct=presentCourse(course,course.platform==="yuketang"?yuketangSummaries[course.course_id]:undefined).percent;
    return filter==="all"|| (filter==="unverified"?pct===null:filter==="learning"?pct!==null&&pct>0&&pct<100:pct===100);
  });
  const [expanded,setExpanded]=useState(false);
  return <section id="sf-resting-courses" className="sf-recent-section sf-overview-courses">
    <div className="section-head">
      <h3>课程概览（{visible.length}）</h3>
      <div className="sf-overview-segment" role="group" aria-label="课程展示方式"><button type="button" aria-pressed={layout==="cards"} onClick={()=>setLayout("cards")}><LayoutGrid size={14}/>卡片</button><button type="button" aria-pressed={layout==="list"} onClick={()=>setLayout("list")}><List size={14}/>紧凑列表</button></div>
      <button className="text-button" type="button" onClick={onOpenPlatforms}>
        查看学习平台<ChevronRight size={16}/>
      </button>
    </div>
    {visible.length===0
      ?<EmptyState icon={BookOpen} title={courses.length?"没有符合筛选条件的课程":"暂无已同步课程"}
          description={courses.length?"可点击上方统计项切换筛选。":"先完成平台登录，连接验证通过后会自动同步真实课程。"}
          action={<button className="secondary" type="button" onClick={onOpenPlatforms}>管理平台登录</button>}/>
      :<div className={"sf-overview-list "+(layout==="cards"?"sf-overview-card-grid":"sf-t1 sf-inset-list")}>
        {(expanded?visible:visible.slice(0,4)).map(course=>{
          const data=presentCourse(course,course.platform==="yuketang"?yuketangSummaries[course.course_id]:undefined);
          return <article className={"sf-overview-course-row"+(layout==="cards"?" sf-t1-stage":"")} key={course.platform+":"+course.course_id}>
            <ActivityRing pct={data.percent} verifying={Boolean(course.stale)} size={40}/>
            <div className="sf-overview-course-main">
              <div className="sf-overview-course-title">
                <span className={"sf-course-platform-tag "+course.platform}>{platformNames[course.platform]}</span>
                <strong title={course.title}>{course.title}</strong>
                {data.percent===100&&!course.stale&&<span className="sf-completed-tag">内容全部完成</span>}
              </div>
              <div className="sf-overview-course-meta">
                <span>{data.percent===null?"暂无平台核验记录":courseMetric(course,course.platform==="yuketang"?yuketangSummaries[course.course_id]:undefined).label+"："+(data.percent===100?"100":(Math.floor(data.percent*10)/10).toFixed(1))+"%"}</span>
                {course.stale&&<span>数据可能已过期</span>}
              </div>
              {data.percent!==null&&<div className="sf-track" role="progressbar"
                aria-label={courseMetric(course,course.platform==="yuketang"?yuketangSummaries[course.course_id]:undefined).label} aria-valuemin={0} aria-valuemax={100}
                aria-valuenow={data.percent}><span className={"sf-track-confirmed"+(data.percent===100&&!course.stale?" is-done":"")} style={{width:Math.max(0,Math.min(100,data.percent))+"%"}}/></div>}
            </div>
            <button className="sf-btn-ghost sf-overview-details" type="button"
              onClick={()=>inspectCourse(course)}>
              课程详情
            </button>
          </article>;
        })}
      </div>}
    {visible.length>4&&<button type="button" className="sf-btn-ghost sf-overview-expand" aria-expanded={expanded} onClick={()=>setExpanded(v=>!v)}>{expanded?"收起课程":"显示全部 "+visible.length+" 门课程"}</button>}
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
    {compact?<div className="sf-platform-dock">
      {(["xuexitong","zhidao","yuketang","ucampus"] as Platform[]).map(id=>{
        const definition=platformRegistry.find(item=>item.id===id);
        if(!definition)return null;
        const state=platforms[id];
        const connected=state.status==="connected";
        const status=connected?"已连接":state.status==="connecting"?"连接中":state.status==="error"?"连接异常":"未连接";
        const action=connected?()=>onSync(id):()=>onLogin(id);
        const Icon=connected?(id==="ucampus"?Activity:RefreshCw):LogIn;
        return <article className="sf-platform-dock-card" key={id}>
          <button type="button" className="sf-platform-dock-main" onClick={()=>onEnterCourses(id)}>
            <span className={"sf-app-badge sf-strip-badge "+id} aria-hidden="true">{definition.mark}</span>
            <span className="sf-platform-dock-copy">
              <strong>{definition.name}</strong>
              <small>{status} · {state.courses.length} 门课程</small>
            </span>
            <ChevronRight size={15} aria-hidden="true"/>
          </button>
          <button type="button" className="sf-dock-btn" disabled={connected&&(!desktop||busy||syncing[id])}
            onClick={action}>
            <Icon size={13} aria-hidden="true"/>
            <span>{syncing[id]?"同步中…":connected?(id==="ucampus"?"刷新目录":"同步课程"):"登录"}</span>
          </button>
        </article>;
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
