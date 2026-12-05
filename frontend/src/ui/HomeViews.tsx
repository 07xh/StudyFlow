import {Activity,AlertTriangle,BookOpen,ChevronDown,GraduationCap,LogIn,RefreshCw} from "lucide-react";
import {useState} from "react";
import type {Course,Platform,PlatformState} from "../types";
import type {RuntimeTask} from "../runtimeTasks";
import {runnerNames} from "../runtimeTasks";
import {platformRegistry} from "./registry";
import {presentCourse,courseMetric,platformNames,type YuketangVideoSummary} from "../presentation";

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
  return <div className="sf-prototype-chrome"><section className="sf-t1 overflow-hidden sf-stat-grid mb-5 tabular-nums" aria-label="运行与课程总览">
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
  </section></div>;
}

type RuntimeAttentionProps={
  tasks:RuntimeTask[];courses:Course[];desktop:boolean;loading:boolean;
  inspectCourse:(course:Course)=>void;onOpenTasks:()=>void;
};
export function RuntimeAttention({tasks,courses,desktop,loading,inspectCourse,onOpenTasks}:RuntimeAttentionProps){
  if(!desktop||loading)return null;
  const attention=tasks.filter(task=>task.unavailable||(task.state==="exited"&&typeof task.exitCode==="number"&&task.exitCode!==0));
  if(!attention.length)return null;
  return <div className="sf-prototype-chrome" aria-label="待处理运行异常">
    {attention.map(task=>{
      const course=task.courseId?courses.find(item=>item.platform===task.platform&&item.course_id===task.courseId&&!item.stale):undefined;
      const title=course?.title??runnerNames[task.runner];
      const detail=task.unavailable
        ?"运行状态暂时无法读取；旧状态不作为实时依据，请刷新核对。"
        :"进程异常退出；请查看操作记录，并重新核验平台进度。";
      return <section className="sf-alert-bar px-4 py-3 mb-5 flex flex-wrap items-center justify-between gap-3" key={task.runner}>
        <div className="flex items-center gap-3 min-w-0">
          <AlertTriangle size={16} className="flex-shrink-0" style={{color:"var(--sf-warn)"}} aria-hidden="true"/>
          <div className="min-w-0">
            <span className="text-[14px] font-semibold sf-ink">{title}</span>
            <span className="sf-meta ml-2 tabular-nums">{task.unavailable?"状态待核实":"进程异常退出"} · {detail}</span>
          </div>
        </div>
        <div className="flex items-center gap-2 flex-shrink-0">
          {course&&<button type="button" className="sf-btn-ghost px-3 py-1.5 rounded-full text-[13px]" onClick={()=>inspectCourse(course)}>查看问题</button>}
          <button type="button" className="sf-btn-ghost px-3 py-1.5 rounded-full text-[13px]" onClick={onOpenTasks}>查看任务</button>
        </div>
      </section>;
    })}
  </div>;
}

type RecentCoursesProps={
  courses:Course[];
  tasks:RuntimeTask[];
  yuketangSummaries:Record<string,YuketangVideoSummary>;
  onOpenPlatforms:()=>void;
  inspectCourse:(course:Course)=>void;
};
export function RecentCourses({courses,tasks,yuketangSummaries,onOpenPlatforms,inspectCourse}:RecentCoursesProps){
  const [completedOpen,setCompletedOpen]=useState(false);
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
  const platformVisual={
    xuexitong:{background:"#007AFF",glyph:"学"},
    zhidao:{background:"#34C759",glyph:"知"},
    yuketang:{background:"#5856D6",glyph:"雨"},
    ucampus:{background:"#8E8E93",glyph:"U"}
  } as const;
  const rows=(items:Course[])=><div className="sf-inset-list">
    {items.map(course=>{
      const summary=course.platform==="yuketang"?yuketangSummaries[course.course_id]:undefined;
      const data=presentCourse(course,summary);
      const metric=courseMetric(course,summary);
      const visual=platformVisual[course.platform];
      const statusColor=data.percent===100?"var(--sf-ok)":data.status==="cached"?"var(--sf-warn)":"var(--sf-ink-3)";
      return <article className="sf-row px-3 py-2.5" key={course.platform+":"+course.course_id}>
        <div className="flex items-center justify-between gap-2.5">
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2 min-w-0">
              <span className="sf-app-badge" style={{background:visual.background,color:"#fff"}} aria-hidden="true">{visual.glyph}</span>
              <div className="min-w-0 flex-1">
                <div className="flex items-baseline gap-1.5 min-w-0">
                  <button type="button" onClick={()=>inspectCourse(course)}
                    className="text-left text-[14px] font-medium sf-ink hover:text-[var(--sf-accent-text)] truncate">
                    {course.title}
                  </button>
                  <span className="text-[13px] sf-ink-3 flex-shrink-0">· {platformNames[course.platform]}</span>
                </div>
                <div className="sf-meta mt-0.5 tabular-nums truncate" title={data.detail}>
                  {metric.label} · {data.label}{data.percent!==null?" · "+data.percent.toFixed(1)+"%":""}
                  {course.stale?" · 历史缓存":""}
                </div>
              </div>
            </div>
            {data.percent!==null&&<div className="mt-2 ml-[34px] h-1 rounded-full overflow-hidden" role="progressbar"
              aria-label={metric.label+"（服务器已核验）"} aria-valuemin={0} aria-valuemax={100} aria-valuenow={data.percent}
              style={{background:"var(--sf-track-bg)"}}>
              <span className="block h-full rounded-full" style={{width:data.percent+"%",background:"var(--sf-accent)"}}/>
            </div>}
          </div>
          <div className="flex items-center gap-2 flex-shrink-0">
            <span className="sf-status-pill" style={{background:data.percent===100?"var(--sf-ok-soft)":"var(--sf-surface-2)",color:statusColor}}>
              {data.percent===100?"已核验 100%":data.status==="cached"?"待重新核验":"待核验"}
            </span>
            <button type="button" className="sf-btn-ghost px-3 py-1 rounded-full text-[13px]" onClick={()=>inspectCourse(course)}>配置</button>
          </div>
        </div>
      </article>;
    })}
  </div>;
  return <div className="sf-prototype-chrome">
    <section id="sf-resting-courses" className="sf-t1 p-5 space-y-4" aria-label="排队与其余课程">
      <div className="flex items-center justify-between pb-3 border-b sf-divider">
        <h2 className="sf-h2">排队与其余课程（{resting.length}）</h2>
        <button type="button" className="sf-meta sf-btn-ghost px-3 py-1.5 rounded-full" onClick={onOpenPlatforms}>查看学习平台</button>
      </div>
      {pending.length>0&&<div>
        <div className="text-[13px] font-medium sf-ink-3 px-1 mb-1">未核验与未完成（{pending.length}）</div>
        {rows(pending)}
      </div>}
      {completed.length>0&&<div className="sf-t2 px-3.5 py-2.5">
        <button type="button" aria-expanded={completedOpen}
          onClick={()=>setCompletedOpen(value=>!value)}
          className="w-full flex items-center justify-between gap-3 text-left">
          <span className="text-[13px] font-medium sf-ink-2">已核验指标 100%（{completed.length}）</span>
          <ChevronDown size={16} className={"sf-chevron sf-ink-3"+(completedOpen?" is-rotated":"")}/>
        </button>
        <div className={"sf-collapse "+(completedOpen?"mt-2 pt-2 border-t sf-divider":"is-closed")}>
          <div className="sf-collapse-inner sf-inset-list">{rows(completed)}</div>
        </div>
      </div>}
      {resting.length===0&&<div className="py-5 text-center sf-meta">当前没有其余已同步课程</div>}
    </section>
  </div>;
}

type PlatformOverviewProps={
  platforms:Record<Platform,PlatformState>;
  desktop:boolean;
  busy:boolean;
  syncing:Record<Platform,boolean>;
  onSync:(platform:Platform)=>void;
  onLogin:(platform:Platform)=>void;
  onEnterCourses:(platform:Platform)=>void;
};
export function PlatformOverview({platforms,desktop,busy,syncing,onSync,onLogin,onEnterCourses}:PlatformOverviewProps){
  const visual={
    xuexitong:{background:"#007AFF",foreground:"#FFFFFF",glyph:"学"},
    zhidao:{background:"#34C759",foreground:"#FFFFFF",glyph:"知"},
    yuketang:{background:"#5856D6",foreground:"#FFFFFF",glyph:"雨"},
    ucampus:{background:"#8E8E93",foreground:"#FFFFFF",glyph:"U"}
  } as const;
  const dockOrder:Platform[]=["xuexitong","zhidao","yuketang","ucampus"];
  return <section className="mb-6 sf-prototype-chrome" aria-label="学习平台直控">
    <h2 className="sf-h2 mb-2.5">单平台直控</h2>
    <div className="sf-t1 grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x sf-divider sf-prototype-platform-dock">
      {dockOrder.map(platform=>{
        const definition=platformRegistry.find(item=>item.id===platform);
        if(!definition)return null;
        const state=platforms[definition.id];
        const connected=state.status==="connected";
        const status=connected
          ?state.courses.length+" 门课程 · 已连接"
          :state.status==="connecting"?"正在连接"
          :state.status==="error"?"连接异常":"尚未连接";
        const actionLabel=definition.id==="ucampus"?"复测":connected?"同步":"登录";
        const action=definition.id==="ucampus"
          ?()=>onSync(definition.id)
          :connected?()=>onSync(definition.id):()=>onLogin(definition.id);
        const Icon=definition.id==="ucampus"?Activity:connected?RefreshCw:LogIn;
        return <div className="px-4 py-3 flex items-center justify-between gap-2.5 sf-prototype-platform-cell" key={definition.id}>
          <button type="button" data-platform={definition.id}
            className="flex items-center gap-2.5 min-w-0 text-left group sf-prototype-platform-main"
            onClick={()=>onEnterCourses(definition.id)}>
            <span className="sf-app-badge" style={{background:visual[definition.id].background,color:visual[definition.id].foreground}} aria-hidden="true">
              {visual[definition.id].glyph}
            </span>
            <span className="min-w-0">
              <strong className="block text-[14px] font-semibold sf-ink group-hover:text-[var(--sf-accent-text)] transition-colors truncate">{definition.name}</strong>
              <small className="block text-[13px] sf-ink-2 tabular-nums truncate">{status}</small>
            </span>
          </button>
          <button type="button" className="sf-dock-btn px-3 py-1 rounded-full text-[13px] inline-flex items-center gap-1 flex-shrink-0 sf-prototype-platform-action"
            disabled={!desktop||busy||syncing[definition.id]}
            onClick={action}>
            <Icon size={13}/><span>{syncing[definition.id]?"同步中…":actionLabel}</span>
          </button>
        </div>;
      })}
    </div>
  </section>;
}
