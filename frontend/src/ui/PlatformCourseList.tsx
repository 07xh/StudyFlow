import {useMemo} from "react";
import {BookOpen,RefreshCw,Search} from "lucide-react";
import type {Course,Platform,PlatformState} from "../types";
import type {RuntimeTask} from "../runtimeTasks";
import {platformNames,type YuketangVideoSummary} from "../presentation";
import {CourseCard} from "./CourseCard";
import {EmptyState} from "./EmptyState";
import {PlatformSessionFooter} from "./PlatformSessionFooter";
import "./workspace-2.0.30.css";

type Props={
  platform:Platform;
  state:PlatformState;
  checkingSession?:boolean;
  sessionCheckFailed?:boolean;
  query:string;
  selectedCourseId?:string;
  feedback:{phase:"idle"|"syncing"|"synced"|"failed";error:string};
  yuketangSummaries:Record<string,YuketangVideoSummary>;
  runtimeTasks?:RuntimeTask[];
  runtimeLoading?:boolean;
  favoriteCourseIds?:string[];
  onToggleFavorite?:(course:Course)=>void;
  onQueryChange:(value:string)=>void;
  onSync:()=>void;
  onOpenAccount:()=>void;
  onLogout:()=>void;
  inspectCourse:(course:Course)=>void;
};

/** Controlled course search and evidence-only course rows for every platform. */
export function PlatformCourseList({
  platform,state,query,selectedCourseId,feedback,yuketangSummaries,checkingSession=false,sessionCheckFailed=false,
  runtimeTasks=[],runtimeLoading=false,favoriteCourseIds=[],onToggleFavorite,onQueryChange,onSync,onOpenAccount,onLogout,inspectCourse
}:Props){
  const platformCourses=state.courses;
  const search=query.trim().toLocaleLowerCase();
  const searchableCourses=useMemo(()=>platformCourses.map(course=>({
    course,title:course.title.toLocaleLowerCase(),id:course.course_id.toLocaleLowerCase()
  })),[platformCourses]);
  const visible=useMemo(()=>search?searchableCourses.filter(item=>item.title.includes(search)||
    item.id.includes(search)).map(item=>item.course):platformCourses,[platformCourses,searchableCourses,search]);
  const favoriteIds=useMemo(()=>new Set(favoriteCourseIds),[favoriteCourseIds]);
  const monitoredRunnerCount=platform==="zhidao"?2:platform==="yuketang"?1:0;
  const platformRuntimeTasks=runtimeTasks.filter(task=>task.platform===platform);
  const runtimeKnown=monitoredRunnerCount>0&&!runtimeLoading&&
    platformRuntimeTasks.length===monitoredRunnerCount&&platformRuntimeTasks.every(task=>!task.unavailable);
  const runningCourseIds=new Set(platformRuntimeTasks
    .filter(task=>task.state==="running"&&!task.unavailable&&task.courseId)
    .map(task=>task.courseId as string));
  const running:Course[]=[];
  const remaining:Course[]=runningCourseIds.size?[]:visible;
  if(runningCourseIds.size){
    for(const course of visible){
      (runningCourseIds.has(course.course_id)?running:remaining).push(course);
    }
  }
  const showRuntimeGroups=running.length>0&&remaining.length>0;
  const runtimeNote=monitoredRunnerCount>0&&!runtimeKnown&&running.length===0
    ?runtimeLoading
      ?"正在读取执行器状态；暂不推断课程是否空闲"
      :"运行状态待核实；未确认的课程不会标记为未运行"
    :null;
  const groups=showRuntimeGroups?[
    {key:"running",title:"正在进行（"+running.length+"）",courses:running},
    {key:"other",title:(runtimeKnown?"未在运行":"状态待核实")+"（"+remaining.length+"）",courses:remaining}
  ]:[{key:"all",title:"",courses:visible}];
  const syncStatus=feedback.phase==="syncing"?"同步中":
    feedback.phase==="failed"?"同步失败":
    feedback.phase==="synced"?"已同步":"";
  const showSearch=platformCourses.length>2||query.trim().length>0;

  return <section className={"sf-platform-courses sf-master-pane"+(platformCourses.length===0?" sf-master-pane-empty":"")} aria-label={platformNames[platform]+"课程列表"}>
    <div className="section-head sf-platform-course-heading">
      <h3>{platformNames[platform]}课程（{platformCourses.length}）</h3>
      <div className="sf-platform-course-heading-actions">
        <span className={"sf-master-sync-status"+(feedback.phase==="failed"?" is-error":"")}
          role="status" aria-live="polite" title={feedback.phase==="failed"?feedback.error:undefined}>{syncStatus}</span>
        <button type="button" className="sf-platform-sync-action" title="同步课程列表"
          aria-label={platformNames[platform]+"同步课程列表"}
          disabled={state.status!=="connected"||feedback.phase==="syncing"}
          onClick={onSync}><RefreshCw size={14}/></button>
      </div>
    </div>
    {showSearch&&<div className="sf-search-toolbar">
      <label className="sf-search"><Search size={16}/><input type="search"
        placeholder="搜索本平台课程…" value={query} onChange={event=>onQueryChange(event.target.value)}
        aria-label="搜索当前平台课程"/></label>
    </div>}
    {visible.length>0
      ?<div className="sf-master-course-groups">
        {runtimeNote&&<p className="sf-master-runtime-note" role="status">{runtimeNote}</p>}
        {groups.map(group=><section className="sf-master-course-group" key={group.key}>
          {group.title&&<div className="sf-master-course-group-head"><strong>{group.title}</strong></div>}
          <div className="sf-master-course-list">{group.courses.map(course=>
            <CourseCard selected={selectedCourseId===course.course_id} running={runningCourseIds.has(course.course_id)}
              course={course} yuketangSummary={course.platform==="yuketang"?yuketangSummaries[course.course_id]:undefined}
              favorite={favoriteIds.has(course.platform+":"+course.course_id)}
              onToggleFavorite={onToggleFavorite} onInspect={inspectCourse} key={course.platform+":"+course.course_id}/>)}</div>
        </section>)}
      </div>
      :<EmptyState icon={BookOpen}
        title={platformCourses.length>0?"未找到匹配课程":feedback.phase==="syncing"?"正在同步课程":feedback.phase==="failed"?"课程同步失败":feedback.phase==="synced"?"已登录 · 暂无课程":"已登录 · 等待同步"}
        description={platformCourses.length>0
          ?"可以更换搜索词。当前只显示"+platformNames[platform]+"课程。"
          :feedback.phase==="syncing"?"正在读取课程。"
            :feedback.phase==="failed"?"读取失败："+feedback.error+"；请使用课程列表标题旁的同步按钮重试。"
            :feedback.phase==="synced"?"课程接口已返回空列表；可使用同步按钮重新读取。"
            :checkingSession?"正在重新检测登录状态，课程数据尚未确认。"
            :sessionCheckFailed?"本次登录状态检测失败，保留上次结果；请重新检测。"
            :"连接已验证，课程数据尚未确认。请使用同步按钮读取课程。"}/>}
    <PlatformSessionFooter status={state.status} onReauthenticate={onOpenAccount} onLogout={onLogout}
      checking={checkingSession} checkFailed={sessionCheckFailed}/>
  </section>;
}
