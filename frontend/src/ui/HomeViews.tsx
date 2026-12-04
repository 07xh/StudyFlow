import {BookOpen,ChevronRight,RefreshCw,LayoutGrid,List} from "lucide-react";
import {useState} from "react";
import {ActivityRing} from "./ActivityRing";
import "./overview-2.0.30.css";
import type {Course,Platform,PlatformState} from "../types";
import {PlatformCard} from "./PlatformCard";
import {platformRegistry} from "./registry";
import {presentCourse,courseMetric,platformNames,type YuketangVideoSummary} from "../presentation";
import {EmptyState} from "./EmptyState";

export type OverviewFilter="all"|"learning"|"completed"|"unverified";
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
  return <section className="sf-recent-section sf-overview-courses">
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
      <h3>学习平台</h3>
      <button className="secondary sf-refresh" type="button" disabled={!desktop||busy}
        onClick={onRefresh}><RefreshCw size={15}/>检测连接</button>
    </div>
    {compact?<div className="sf-t1 sf-platform-strip">
      {(["xuexitong","zhidao","yuketang","ucampus"] as Platform[]).map(id=>{
        const definition=platformRegistry.find(item=>item.id===id);
        if(!definition)return null;
        const state=platforms[id];
        const connected=state.status==="connected";
        return <div className="sf-platform-strip-cell" key={id}>
          <button type="button" className="sf-platform-strip-link" onClick={()=>onEnterCourses(id)}>
            <span className={"sf-app-badge sf-strip-badge "+id} aria-hidden="true">{definition.mark}</span>
            <span><strong>{definition.name}</strong><small>{connected?"已连接":state.status==="connecting"?"连接中":state.status==="error"?"连接异常":"未连接"} · {state.courses.length} 门</small></span>
          </button>
          <button type="button" className="sf-btn-ghost sf-strip-account" onClick={()=>onLogin(id)}>{connected?"账号":"登录"}</button>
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
