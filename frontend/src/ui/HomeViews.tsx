import {useState} from "react";
import {BookOpen,ChevronRight,GraduationCap,Play,RefreshCw} from "lucide-react";
import type {Course,Platform,PlatformState} from "../types";
import {runnerNames,type RuntimeTask} from "../runtimeTasks";
import {PlatformCard} from "./PlatformCard";
import {platformRegistry} from "./registry";
import {presentCourse,platformNames,type YuketangVideoSummary} from "../presentation";
import {EmptyState} from "./EmptyState";
import {ActivityRing} from "./ActivityRing";
import {DualTrackProgressBar} from "./CourseRecordViews";
import {SegmentedControl} from "./SegmentedControl";

const platformBadgeStyles:Record<Platform,{glyph:string;bg:string}>={
  zhidao:{glyph:"知",bg:"linear-gradient(145deg,#38A1FF,#0066D6)"},
  yuketang:{glyph:"雨",bg:"linear-gradient(145deg,#6E6CE8,#5856D6)"},
  xuexitong:{glyph:"学",bg:"linear-gradient(145deg,#34C759,#1E9E53)"},
  ucampus:{glyph:"U",bg:"linear-gradient(145deg,#8E95A2,#6B7280)"}
};

type MetricsProps={
  courseCount:number;
  learningCount:number;
  completedCount:number;
  unverifiedCount:number;
  runningCount?:number;
  onOpenTasks?:()=>void;
  onOpenPlatforms?:()=>void;
};

/** 4-cell unified Apple Sequoia ceramic stat strip. */
export function CourseMetrics({
  courseCount,learningCount,completedCount,unverifiedCount,runningCount=0,onOpenTasks,onOpenPlatforms
}:MetricsProps){
  return <section className="sf-v2-stat-grid sf-metrics-grid" aria-label="学习统计">
    <button type="button" className="sf-v2-stat-cell" onClick={onOpenTasks}>
      <span className="sf-v2-stat-label">
        <span className="sf-v2-stat-dot" style={{background:"var(--accent)"}} aria-hidden="true"/>
        <span>运行中任务</span>
      </span>
      <strong className="sf-v2-stat-num" style={{color:"var(--accent-text)"}}>
        {runningCount}<em className="sf-v2-stat-sub">项</em>
      </strong>
    </button>
    <button type="button" className="sf-v2-stat-cell" onClick={onOpenPlatforms}>
      <span className="sf-v2-stat-label">
        <span className="sf-v2-stat-dot" style={{background:"var(--success)"}} aria-hidden="true"/>
        <span>内容全部完成</span>
      </span>
      <strong className="sf-v2-stat-num" style={{color:"var(--success)"}}>
        {completedCount}<em className="sf-v2-stat-sub">门</em>
      </strong>
    </button>
    <button type="button" className="sf-v2-stat-cell" onClick={onOpenPlatforms}>
      <span className="sf-v2-stat-label">
        <span className="sf-v2-stat-dot" style={{background:"var(--warning)"}} aria-hidden="true"/>
        <span>部分完成 / 待核验</span>
      </span>
      <strong className="sf-v2-stat-num">
        {learningCount}<em className="sf-v2-stat-sub">学习中 · {unverifiedCount} 待核验</em>
      </strong>
    </button>
    <button type="button" className="sf-v2-stat-cell" onClick={onOpenPlatforms}>
      <span className="sf-v2-stat-label"><span>全部课程</span></span>
      <strong className="sf-v2-stat-num">
        {courseCount}<em className="sf-v2-stat-sub">门</em>
      </strong>
    </button>
  </section>;
}

type RunningStageProps={
  tasks:RuntimeTask[];
  courses:Course[];
  yuketangSummaries:Record<string,YuketangVideoSummary>;
  onInspectCourse:(course:Course)=>void;
  onOpenTasks:()=>void;
};

/** Overview live running tasks stage with card / compact list segmented switch. */
export function OverviewRunningStage({
  tasks,courses,yuketangSummaries,onInspectCourse,onOpenTasks
}:RunningStageProps){
  const [layout,setLayout]=useState<"cards"|"list">("cards");
  const running=tasks.filter(task=>task.state==="running"&&!task.unavailable);

  return <section className="sf-section" aria-label="正在运行">
    <div className="section-head">
      <h3>正在运行</h3>
      <div style={{display:"flex",alignItems:"center",gap:10}}>
        {running.length>0&&<SegmentedControl
          ariaLabel="运行视图切换"
          value={layout}
          onChange={setLayout}
          options={[{value:"cards",label:"槽位卡片"},{value:"list",label:"紧凑列表"}]}
        />}
        <button className="text-button" type="button" onClick={onOpenTasks}>
          任务中心<ChevronRight size={16}/>
        </button>
      </div>
    </div>
    {running.length===0
      ?<div className="sf-v2-stage-empty">当前没有正在运行的任务，可点击下方任意平台进入课程启动。</div>
      :layout==="list"
        ?<div className="sf-v2-compact-list">
          {running.map(task=>{
            const course=task.courseId
              ?courses.find(c=>c.platform===task.platform&&c.course_id===task.courseId&&!c.stale)
              :undefined;
            const data=course?presentCourse(course,course.platform==="yuketang"?yuketangSummaries[course.course_id]:undefined):null;
            return <div className="sf-v2-compact-row" key={task.runner+":"+(task.runId??"active")}>
              <div style={{minWidth:0,flex:1}}>
                <div style={{display:"flex",alignItems:"center",gap:8,flexWrap:"wrap"}}>
                  <span className="sf-sidebar-engine-dot is-running" aria-hidden="true"/>
                  <strong style={{fontSize:14}}>{course?.title??runnerNames[task.runner]}</strong>
                  <span className="sf-muted">· {platformNames[task.platform]} · {runnerNames[task.runner]}</span>
                </div>
              </div>
              <div style={{display:"flex",alignItems:"center",gap:10}}>
                {data&&data.percent!==null&&<strong style={{fontSize:13,fontVariantNumeric:"tabular-nums"}}>{data.percent.toFixed(1)}%</strong>}
                {course
                  ?<button type="button" className="secondary" onClick={()=>onInspectCourse(course)}>查看课程</button>
                  :<button type="button" className="secondary" onClick={onOpenTasks}>查看任务</button>}
              </div>
            </div>;
          })}
        </div>
        :<div className="sf-v2-stage-grid">
          {running.map(task=>{
            const course=task.courseId
              ?courses.find(c=>c.platform===task.platform&&c.course_id===task.courseId&&!c.stale)
              :undefined;
            const data=course?presentCourse(course,course.platform==="yuketang"?yuketangSummaries[course.course_id]:undefined):null;
            const badge=platformBadgeStyles[task.platform];
            return <article className="sf-v2-stage-card" key={task.runner+":"+(task.runId??"active")}>
              <div className="sf-v2-stage-head">
                <div style={{minWidth:0,flex:1}}>
                  <div className="sf-v2-stage-meta">
                    <span className="sf-v2-app-badge" style={{background:badge.bg}} aria-hidden="true">{badge.glyph}</span>
                    <span>{platformNames[task.platform]}</span>
                    <span>· {runnerNames[task.runner]}</span>
                  </div>
                  <h4 className="sf-v2-stage-title">{course?.title??"平台批量运行中"}</h4>
                </div>
                {data&&data.percent!==null&&<ActivityRing pct={data.percent} size={38}/>}
              </div>
              {data&&data.percent!==null
                ?<DualTrackProgressBar
                    confirmedPct={data.percent}
                    tone={data.percent>=100?"done":"default"}
                  />
                :<div className="sf-muted">正在运行 · 服务端核验进度将在下一轮回读后更新</div>}
              <div className="sf-v2-stage-foot">
                <span>运行标识：{task.runId?task.runId.slice(0,12):"已启动"}</span>
                {course
                  ?<button type="button" className="text-button" onClick={()=>onInspectCourse(course)}>进入课程<ChevronRight size={14}/></button>
                  :<button type="button" className="text-button" onClick={onOpenTasks}>管理任务<ChevronRight size={14}/></button>}
              </div>
            </article>;
          })}
        </div>}
  </section>;
}

type QuickDockProps={
  platforms:Record<Platform,PlatformState>;
  onEnterCourses:(platform:Platform)=>void;
  onLogin:(platform:Platform)=>void;
};

/** Compact 4-column single-row platform dock matching 2.0.30 preview. */
export function PlatformQuickDock({platforms,onEnterCourses,onLogin}:QuickDockProps){
  return <section className="sf-section" aria-label="单平台直控">
    <div className="section-head"><h3>单平台直控</h3></div>
    <div className="sf-v2-platform-dock">
      {platformRegistry.map(def=>{
        const state=platforms[def.id];
        const badge=platformBadgeStyles[def.id];
        const connected=state.status==="connected";
        const count=state.courses.filter(c=>!c.stale).length;
        const subtitle=def.id==="ucampus"
          ?(connected?`只读 · ${count} 门课`:"只读 · 未连接")
          :connected?`已连接 · ${count} 门课`
          :state.status==="error"?"连接异常"
          :"未连接";
        return <div className="sf-v2-dock-item" key={def.id}>
          <button type="button" className="sf-v2-dock-main" onClick={()=>onEnterCourses(def.id)}>
            <span className="sf-v2-app-badge" style={{background:badge.bg}} aria-hidden="true">{badge.glyph}</span>
            <span className="sf-v2-dock-copy">
              <strong>{def.name}</strong>
              <small>{subtitle}</small>
            </span>
          </button>
          <button type="button" className="secondary"
            onClick={()=>connected?onEnterCourses(def.id):onLogin(def.id)}>
            <Play size={12}/><span>{connected?"进入":"登录"}</span>
          </button>
        </div>;
      })}
    </div>
  </section>;
}

type RecentCoursesProps={
  courses:Course[];
  yuketangSummaries:Record<string,YuketangVideoSummary>;
  onOpenPlatforms:()=>void;
  inspectCourse:(course:Course)=>void;
};
export function RecentCourses({courses,yuketangSummaries,onOpenPlatforms,inspectCourse}:RecentCoursesProps){
  return <section className="sf-recent-section">
    <div className="section-head">
      <h3>课程概览</h3>
      <button className="text-button" type="button" onClick={onOpenPlatforms}>
        查看学习平台<ChevronRight size={16}/>
      </button>
    </div>
    {courses.length===0
      ?<EmptyState icon={BookOpen} title="暂无已同步课程"
          description="先完成平台登录，连接验证通过后会自动同步真实课程。"
          action={<button className="secondary" type="button" onClick={onOpenPlatforms}>管理平台登录</button>}/>
      :<div className="sf-recent-list">
        {courses.slice(0,4).map(course=>{
          const data=presentCourse(course,course.platform==="yuketang"?yuketangSummaries[course.course_id]:undefined);
          return <article className="sf-recent-row" key={course.platform+":"+course.course_id}>
            <div className={"sf-recent-thumb "+course.platform}>
              {course.platform==="zhidao"?<GraduationCap size={27}/>:<BookOpen size={27}/>}
            </div>
            <div className="sf-recent-main">
              <div className="sf-recent-title-line">
                <span className={"sf-course-platform-tag "+course.platform}>{platformNames[course.platform]}</span>
                <strong title={course.title}>{course.title}</strong>
                {data.percent===100&&<span className="sf-completed-tag">内容全部完成</span>}
              </div>
              {data.percent!==null
                ?<DualTrackProgressBar
                    confirmedPct={data.percent}
                    tone={data.percent>=100?"done":"default"}
                  />
                :<div className="sf-recent-progress-label">
                  <span>暂无平台核验记录</span>
                  {course.stale&&<span>数据可能已过期</span>}
                </div>}
            </div>
            <button className="secondary sf-recent-detail" type="button"
              onClick={()=>inspectCourse(course)}>
              课程详情
            </button>
          </article>;
        })}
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
  return <section className="sf-platform-section">
    <div className="section-head">
      <h3>学习平台</h3>
      <button className="secondary sf-refresh" type="button" disabled={!desktop||busy}
        onClick={onRefresh}><RefreshCw size={15}/>检测连接</button>
    </div>
    <div className="platform-grid sf-platform-grid">
      {platformRegistry.map(definition=><PlatformCard key={definition.id}
        definition={definition} state={platforms[definition.id]} desktop={desktop}
        busy={busy||syncing[definition.id]} expanded={false}
        onSync={()=>onSync(definition.id)}
        onToggleLogin={()=>onLogin(definition.id)}
        onEnterCourses={()=>onEnterCourses(definition.id)}>
        {null}
      </PlatformCard>)}
    </div>
  </section>;
}
