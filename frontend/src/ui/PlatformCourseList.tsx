import {BookOpen,RefreshCw,Search} from "lucide-react";
import type {Course,Platform,PlatformState} from "../types";
import type {RuntimeTask} from "../runtimeTasks";
import {platformNames,type YuketangVideoSummary} from "../presentation";
import {CourseCard} from "./CourseCard";
import {EmptyState} from "./EmptyState";
import "./workspace-2.0.30.css";

type Props={
  platform:Platform;
  state:PlatformState;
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
  inspectCourse:(course:Course)=>void;
};

/** Controlled course search and evidence-only course rows for every platform. */
export function PlatformCourseList({
  platform,state,query,selectedCourseId,feedback,yuketangSummaries,
  runtimeTasks=[],runtimeLoading=false,favoriteCourseIds=[],onToggleFavorite,onQueryChange,onSync,onOpenAccount,inspectCourse
}:Props){
  const platformCourses=state.courses;
  const search=query.trim().toLocaleLowerCase();
  const visible=platformCourses.filter(course=>
    course.title.toLocaleLowerCase().includes(search)||
    course.course_id.toLocaleLowerCase().includes(search));
  const monitoredRunnerCount=platform==="zhidao"?2:platform==="yuketang"?1:0;
  const platformRuntimeTasks=runtimeTasks.filter(task=>task.platform===platform);
  const runtimeKnown=monitoredRunnerCount>0&&!runtimeLoading&&
    platformRuntimeTasks.length===monitoredRunnerCount&&platformRuntimeTasks.every(task=>!task.unavailable);
  const runningCourseIds=new Set(platformRuntimeTasks
    .filter(task=>task.state==="running"&&!task.unavailable&&task.courseId)
    .map(task=>task.courseId as string));
  const running=visible.filter(course=>runningCourseIds.has(course.course_id));
  const remaining=visible.filter(course=>!runningCourseIds.has(course.course_id));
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
              favorite={favoriteCourseIds.includes(course.platform+":"+course.course_id)}
              onToggleFavorite={onToggleFavorite} onInspect={inspectCourse} key={course.platform+":"+course.course_id}/>)}</div>
        </section>)}
      </div>
      :<EmptyState icon={BookOpen}
        title={platformCourses.length>0?"未找到匹配课程":"暂无真实课程数据"}
        description={platformCourses.length>0
          ?"可以更换搜索词。当前只显示"+platformNames[platform]+"课程。"
          :state.status==="connected"
            ?feedback.phase==="syncing"?"正在自动读取课程，请稍候。"
            :feedback.phase==="failed"
              ?"读取失败："+feedback.error+"；请使用课程列表标题旁的同步按钮重试。"
              :"已尝试自动读取当前平台课程；如课程尚未出现，请使用课程列表标题旁的同步按钮重试。"
            :state.status==="connecting"
              ?"正在验证平台连接，验证通过后会自动同步真实课程。"
              :state.status==="error"
                ?"平台连接异常，请使用课程列表底部的账号与连接重新检查登录状态。"
                :"请使用课程列表底部的账号与连接登录当前平台，登录通过后会自动同步真实课程。"}/>}
    <div className="sf-master-footer">
      <span role="status"><i className={state.status==="connected"?"is-connected":""}/>{state.status==="connected"?"已连接":state.status==="connecting"?"连接中":state.status==="error"?"连接异常":"未连接"}</span>
      <button type="button" className="sf-master-account-action" onClick={onOpenAccount}>账号与连接</button>
    </div>
  </section>;
}
