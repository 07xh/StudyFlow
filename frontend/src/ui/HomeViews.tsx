import {BookOpen,ChevronRight,RefreshCw} from "lucide-react";
import {ActivityRing} from "./ActivityRing";
import "./overview-2.0.30.css";
import type {Course,Platform,PlatformState} from "../types";
import {PlatformCard} from "./PlatformCard";
import {platformRegistry} from "./registry";
import {presentCourse,courseMetric,platformNames,type YuketangVideoSummary} from "../presentation";
import {EmptyState} from "./EmptyState";

type MetricsProps={courseCount:number;learningCount:number;completedCount:number;unverifiedCount:number};
export function CourseMetrics({courseCount,learningCount,completedCount,unverifiedCount}:MetricsProps){
  const cells=[
    {label:"全部课程",value:courseCount,tone:"neutral"},
    {label:"部分内容已完成",value:learningCount,tone:"accent"},
    {label:"内容全部完成",value:completedCount,tone:"ok"},
    {label:"待核验课程",value:unverifiedCount,tone:unverifiedCount?"warn":"neutral"}
  ];
  return <section className="sf-t1 sf-stat-grid sf-overview-stats" aria-label="学习统计">
    {cells.map(({label,value,tone})=><article className="sf-stat-cell" key={label}>
      <div className="sf-stat-label"><span className={"sf-stat-dot "+tone}/>{label}</div>
      <div className={"sf-stat-num "+tone}>{value}<small> 门</small></div>
    </article>)}
  </section>;
}

type RecentCoursesProps={
  courses:Course[];
  yuketangSummaries:Record<string,YuketangVideoSummary>;
  onOpenPlatforms:()=>void;
  inspectCourse:(course:Course)=>void;
};
export function RecentCourses({courses,yuketangSummaries,onOpenPlatforms,inspectCourse}:RecentCoursesProps){
  return <section className="sf-recent-section sf-overview-courses">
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
      :<div className="sf-t1 sf-overview-list sf-inset-list">
        {courses.slice(0,4).map(course=>{
          const data=presentCourse(course,course.platform==="yuketang"?yuketangSummaries[course.course_id]:undefined);
          return <article className="sf-overview-course-row" key={course.platform+":"+course.course_id}>
            <ActivityRing pct={data.percent} verifying={Boolean(course.stale)} size={40}/>
            <div className="sf-overview-course-main">
              <div className="sf-overview-course-title">
                <span className={"sf-course-platform-tag "+course.platform}>{platformNames[course.platform]}</span>
                <strong title={course.title}>{course.title}</strong>
                {data.percent===100&&<span className="sf-completed-tag">内容全部完成</span>}
              </div>
              <div className="sf-overview-course-meta">
                <span>{data.percent===null?"暂无平台核验记录":courseMetric(course,course.platform==="yuketang"?yuketangSummaries[course.course_id]:undefined).label+"："+data.percent.toFixed(1)+"%"}</span>
                {course.stale&&<span>数据可能已过期</span>}
              </div>
              {data.percent!==null&&<div className="sf-track" role="progressbar"
                aria-label="服务器已核验进度" aria-valuemin={0} aria-valuemax={100}
                aria-valuenow={data.percent}><span className={"sf-track-confirmed"+(data.percent===100&&!course.stale?" is-done":"")} style={{width:Math.max(0,Math.min(100,data.percent))+"%"}}/></div>}
            </div>
            <button className="sf-btn-ghost sf-overview-details" type="button"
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
  return <section className="sf-platform-section sf-overview-platforms">
    <div className="section-head">
      <h3>学习平台</h3>
      <button className="secondary sf-refresh" type="button" disabled={!desktop||busy}
        onClick={onRefresh}><RefreshCw size={15}/>检测连接</button>
    </div>
    <div className="platform-grid sf-platform-grid sf-overview-platform-grid">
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
