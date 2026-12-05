import {Activity,AlertTriangle,BookOpen,ChevronRight,GraduationCap,LogIn,RefreshCw} from "lucide-react";
import type {Course,Platform,PlatformState} from "../types";
import type {RuntimeTask} from "../runtimeTasks";
import {runnerNames} from "../runtimeTasks";
import {platformRegistry} from "./registry";
import {presentCourse,courseMetric,platformNames,type YuketangVideoSummary} from "../presentation";
import {EmptyState} from "./EmptyState";

type OverviewStatsProps={
  tasks:RuntimeTask[];courses:Course[];verifiedCourseCount:number;desktop:boolean;loading:boolean;
  onOpenTasks:()=>void;onOpenCourses:()=>void;onOpenResting:()=>void;
};
export function OverviewStats({tasks,courses,verifiedCourseCount,desktop,loading,onOpenTasks,onOpenCourses,onOpenResting}:OverviewStatsProps){
  const running=tasks.filter(task=>task.state==="running"&&!task.unavailable);
  const runningCourseKeys=new Set(running.filter(task=>task.courseId)
    .map(task=>task.platform+":"+task.courseId));
  const attention=tasks.filter(task=>task.unavailable||(task.state==="exited"&&typeof task.exitCode==="number"&&task.exitCode!==0));
  const available=desktop&&!loading;
  const runtimeComplete=available&&tasks.length===3&&tasks.every(task=>!task.unavailable);
  const runningValue=running.length===0?"0":runningCourseKeys.size?String(runningCourseKeys.size):"—";
  const cards=[
    {key:"running",label:"运行中",value:runtimeComplete?runningValue:"—",unit:"课",
      detail:!desktop?"请在 Windows 桌面版查看真实状态":loading?"正在读取执行器状态":
        !runtimeComplete?"执行器状态尚未完整返回；暂不汇总数量":
        running.length===0?"未发现正在运行的已接入任务":
        runningCourseKeys.size?("已确认 "+running.length+" 个执行器运行 · "+runningCourseKeys.size+" 门课程"):"执行器正在运行，但课程归属尚未核实",
      tone:"running",dot:true,action:onOpenTasks},
    {key:"attention",label:"待处理异常",value:runtimeComplete?String(attention.length):"—",unit:"项",
      detail:!desktop?"需要桌面端实时状态":loading?"正在核对任务状态":
        !runtimeComplete?"部分执行器状态不可读；异常数量不完整":
        attention.length?"运行状态不可读或进程异常退出":"未发现已接入执行器异常",
      tone:attention.length?"attention":"ok",dot:true,action:onOpenTasks},
    {key:"queue",label:"排队与暂停",value:"—",unit:"",
      detail:"当前运行接口未提供完整队列状态；点击查看其余课程",
      tone:"queue",dot:false,action:onOpenResting},
    {key:"courses",label:"全部课程",value:String(courses.length),unit:"门",
      detail:courses.length===0?"同步后自动显示核验状态":verifiedCourseCount===courses.length?"全部课程均有服务器核验记录":("已核验 "+verifiedCourseCount+" 门 · 其余待核验"),
      tone:"courses",dot:false,action:onOpenCourses}
  ];
  return <section className="sf-prototype-chrome sf-t1 overflow-hidden sf-stat-grid mb-5 tabular-nums" aria-label="运行与课程总览">
    {cards.map(card=>{
      const ink=card.key==="running"?"var(--sf-accent-text)":card.key==="attention"
        ?(runtimeComplete?(attention.length?"var(--sf-warn)":"var(--sf-ok)"):"var(--sf-ink-2)")
        :card.key==="queue"?"var(--sf-ink)":"var(--sf-ink-2)";
      return <button type="button" key={card.key} className="sf-stat-cell px-5 py-4"
        title={card.detail} aria-label={card.label+" "+card.value+" "+card.detail} onClick={card.action}>
        <div className={"sf-meta"+(card.dot?" flex items-center gap-1.5":"")}>
          {card.dot&&<span className="w-1.5 h-1.5 rounded-full" style={{background:card.key==="running"?"var(--sf-accent)":ink}} aria-hidden="true"/>}
          <span>{card.label}</span>
        </div>
        {card.key==="running"
          ?<div className="mt-1 flex items-baseline gap-2">
            <span className="text-[23px] sf-stat-num" style={{color:ink}}>{card.value} 课</span>
            {runtimeComplete&&<span className="sf-meta">{running.length} 个执行器</span>}
          </div>
          :<div className={(card.key==="attention"?"text-[23px] mt-1":"text-[21px] mt-1.5")+" sf-stat-num"} style={{color:ink}}>{card.value}</div>}
      </button>;
    })}
  </section>;
}

type RuntimeAttentionProps={
  tasks:RuntimeTask[];courses:Course[];desktop:boolean;loading:boolean;
  inspectCourse:(course:Course)=>void;
};
export function RuntimeAttention({tasks,courses,desktop,loading,inspectCourse}:RuntimeAttentionProps){
  if(!desktop||loading)return null;
  const attention=tasks.filter(task=>task.unavailable||(task.state==="exited"&&typeof task.exitCode==="number"&&task.exitCode!==0));
  if(!attention.length)return null;
  return <section className="sf-overview-alert" aria-label="待处理运行异常">
    {attention.map(task=>{
      const course=task.courseId?courses.find(item=>item.platform===task.platform&&item.course_id===task.courseId&&!item.stale):undefined;
      const title=course?.title??runnerNames[task.runner];
      const detail=task.unavailable
        ?"运行状态暂时无法读取；旧状态不作为实时依据，请刷新核对。"
        :"进程异常退出；请查看操作记录，并重新核验平台进度。";
      return <article className="sf-overview-alert-row" key={task.runner}>
        <span className="sf-overview-alert-icon"><AlertTriangle size={16}/></span>
        <div className="sf-overview-alert-copy">
          <strong>{title}</strong>
          <span>{task.unavailable?"状态待核实":"进程异常退出"} · {detail}</span>
        </div>
        {course&&<button className="secondary" type="button" onClick={()=>inspectCourse(course)}>查看课程</button>}
      </article>;
    })}
  </section>;
}

type RecentCoursesProps={
  courses:Course[];
  tasks:RuntimeTask[];
  yuketangSummaries:Record<string,YuketangVideoSummary>;
  onOpenPlatforms:()=>void;
  inspectCourse:(course:Course)=>void;
};
export function RecentCourses({courses,tasks,yuketangSummaries,onOpenPlatforms,inspectCourse}:RecentCoursesProps){
  const activeKeys=new Set(tasks.filter(task=>task.state==="running"&&!task.unavailable&&task.courseId)
    .map(task=>task.platform+":"+task.courseId));
  const attentionKeys=new Set(tasks.filter(task=>task.unavailable||(task.state==="exited"&&typeof task.exitCode==="number"&&task.exitCode!==0))
    .map(task=>task.courseId?task.platform+":"+task.courseId:""));
  const resting=courses.filter(course=>
    !activeKeys.has(course.platform+":"+course.course_id)&&
    !attentionKeys.has(course.platform+":"+course.course_id)
  );
  const pending=resting.filter(course=>
    courseMetric(course,course.platform==="yuketang"?yuketangSummaries[course.course_id]:undefined).percent!==100
  );
  const completed=resting.filter(course=>
    courseMetric(course,course.platform==="yuketang"?yuketangSummaries[course.course_id]:undefined).percent===100
  );
  const rows=(items:Course[])=> <div className="sf-recent-list">
    {items.map(course=>{
      const summary=course.platform==="yuketang"?yuketangSummaries[course.course_id]:undefined;
      const data=presentCourse(course,summary);
      const metric=courseMetric(course,summary);
      return <article className="sf-recent-row" key={course.platform+":"+course.course_id}>
        <div className={"sf-recent-thumb "+course.platform}>
          {course.platform==="zhidao"?<GraduationCap size={27}/>:<BookOpen size={27}/>}
        </div>
        <div className="sf-recent-main">
          <div className="sf-recent-title-line">
            <span className={"sf-course-platform-tag "+course.platform}>{platformNames[course.platform]}</span>
            <strong title={course.title}>{course.title}</strong>
            {data.percent===100&&<span className="sf-completed-tag">核验指标已达 100%</span>}
          </div>
          <div className="sf-recent-progress-label">
            <span>{data.percent===null?"暂无平台核验记录":metric.label+"："+data.percent.toFixed(1)+"%"}</span>
            {course.stale&&<span>数据可能已过期</span>}
          </div>
          {data.percent!==null&&<div className="sf-recent-track" role="progressbar"
            aria-label="服务器已核验进度" aria-valuemin={0} aria-valuemax={100}
            aria-valuenow={data.percent}><span style={{width:data.percent+"%"}}/></div>}
        </div>
        <button className="secondary sf-recent-detail" type="button" onClick={()=>inspectCourse(course)}>
          课程详情
        </button>
      </article>;
    })}
  </div>;
  return <section id="sf-resting-courses" className="sf-recent-section" aria-label="排队与其余课程">
    <div className="section-head">
      <div>
        <h3>排队与其余课程（{resting.length}）</h3>
        <p>不包含已确认运行或异常课程；完成状态仅依据平台核验记录</p>
      </div>
      <button className="text-button" type="button" onClick={onOpenPlatforms}>
        查看学习平台<ChevronRight size={16}/>
      </button>
    </div>
    {resting.length===0
      ?<EmptyState icon={BookOpen} title="暂无其余课程"
          description="已确认运行和异常的课程会单独展示；其他课程同步后显示在这里。"
          action={<button className="secondary" type="button" onClick={onOpenPlatforms}>查看学习平台</button>}/>
      :<div className="sf-resting-groups">
        {pending.length>0&&<section>
          <div className="sf-resting-group-label">未确认运行 / 待核验（{pending.length}）</div>
          {rows(pending)}
        </section>}
        {completed.length>0&&<details className="sf-resting-completed">
          <summary>已核验指标 100%（{completed.length}）</summary>
          {rows(completed)}
        </details>}
      </div>}
  </section>;
}


type PlatformOverviewProps={
  platforms:Record<Platform,PlatformState>;
  desktop:boolean;
  busy:boolean;
  syncing:Record<Platform,boolean>;
  onRefresh:()=>void;
  onSync:(platform:Platform)=>void;
  onLogin:(platform:Platform)=>void;
  onEnterCourses:(platform:Platform)=>void;
};
export function PlatformOverview({platforms,desktop,busy,syncing,onRefresh,onSync,onLogin,onEnterCourses}:PlatformOverviewProps){
  const visual={
    xuexitong:{background:"#007AFF",foreground:"#FFFFFF"},
    zhidao:{background:"#34C759",foreground:"#FFFFFF"},
    yuketang:{background:"#5856D6",foreground:"#FFFFFF"},
    ucampus:{background:"#8E8E93",foreground:"#FFFFFF"}
  } as const;
  const dockOrder:Platform[]=["xuexitong","zhidao","yuketang","ucampus"];
  return <section className="sf-platform-section sf-prototype-platform-section">
    <div className="section-head">
      <h3>单平台直控</h3>
      <button className="text-button sf-platform-dock-refresh" type="button" disabled={!desktop||busy}
        onClick={onRefresh}><RefreshCw size={14}/>检测连接</button>
    </div>
    <div className="sf-prototype-platform-dock">
      {dockOrder.map(platform=>{
        const definition=platformRegistry.find(item=>item.id===platform);
        if(!definition)return null;
        const state=platforms[definition.id];
        const connected=state.status==="connected";
        const status=connected
          ?state.courses.length+" 门课程 · 已连接"
          :state.status==="connecting"?"正在连接"
          :state.status==="error"?"连接异常":"尚未登录";
        const actionLabel=definition.id==="ucampus"?"复测":connected?"同步":"登录";
        const action=definition.id==="ucampus"
          ?()=>onSync(definition.id)
          :connected?()=>onSync(definition.id):()=>onLogin(definition.id);
        const Icon=definition.id==="ucampus"?Activity:connected?RefreshCw:LogIn;
        return <div className="sf-prototype-platform-cell" key={definition.id}>
          <button type="button" className="sf-prototype-platform-main" onClick={()=>onEnterCourses(definition.id)}>
            <span className="sf-app-badge" style={{background:visual[definition.id].background,color:visual[definition.id].foreground}}>
              {definition.id==="xuexitong"?"学":definition.id==="zhidao"?"知":definition.id==="yuketang"?"雨":"U"}
            </span>
            <span className="sf-prototype-platform-copy">
              <strong>{definition.name}</strong>
              <small>{status}</small>
            </span>
          </button>
          <button type="button" className="sf-dock-btn sf-prototype-platform-action"
            disabled={!desktop||busy||syncing[definition.id]}
            onClick={action}>
            <Icon size={13}/><span>{syncing[definition.id]?"同步中":actionLabel}</span>
          </button>
        </div>;
      })}
    </div>
  </section>;
}
