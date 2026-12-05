import {BookOpen,Search} from "lucide-react";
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
  onQueryChange:(value:string)=>void;
  inspectCourse:(course:Course)=>void;
  onLogin:()=>void;
};

/** Controlled course search and evidence-only course cards for every platform. */
export function PlatformCourseList({
  platform,state,query,selectedCourseId,feedback,yuketangSummaries,
  runtimeTasks=[],runtimeLoading=false,onQueryChange,inspectCourse,onLogin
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
  const groups=monitoredRunnerCount>0?[
    {
      key:"running",title:"正在进行（"+running.length+"）",
      description:runtimeLoading?"正在读取运行状态":
        running.length?"已确认的实时运行课程":
        runtimeKnown?"当前没有正在运行的课程":"暂未发现可确认的运行课程",
      courses:running,empty:"当前没有可确认的运行课程"
    },
    {
      key:"other",title:(runtimeKnown?"未在运行":"状态待核实")+"（"+remaining.length+"）",
      description:runtimeKnown?"已接入执行器均已返回可用状态":
        "部分执行器状态不可读；未确认的课程不会标记为未运行",
      courses:remaining,empty:runtimeKnown?"当前没有其他课程":"运行状态待核实"
    }
  ]:[
    {
      key:"catalog",title:"课程目录（"+visible.length+"）",
      description:"此平台的运行状态需进入课程工作台查看",
      courses:visible,empty:"当前没有课程"
    }
  ];
  return <section className="sf-platform-courses sf-master-pane" aria-label={platformNames[platform]+"课程列表"}>
    <div className="section-head"><h3>{platformNames[platform]}课程（{platformCourses.length}）</h3>
      <span className="sf-muted" role="status" aria-live="polite">
        {feedback.phase==="syncing"?"正在自动读取真实课程…":
         feedback.phase==="failed"?"课程同步失败，可点击「同步课程列表」重试":
         feedback.phase==="synced"?"已同步真实课程":""}
      </span>
    </div>
    <div className="sf-search-toolbar">
      <label className="sf-search"><Search size={16}/><input type="search"
        placeholder="搜索当前平台课程名称或 ID" value={query} onChange={event=>onQueryChange(event.target.value)}
        aria-label="搜索当前平台课程"/></label>
    </div>
    {visible.length>0
      ?<div className="sf-master-course-groups">
        {groups.map(group=><section className="sf-master-course-group" key={group.key}>
          <div className="sf-master-course-group-head">
            <strong>{group.title}</strong><small>{group.description}</small>
          </div>
          {group.courses.length>0
            ?<div className="sf-master-course-list">{group.courses.map(course=>
              <CourseCard selected={selectedCourseId===course.course_id} running={runningCourseIds.has(course.course_id)}
                course={course} yuketangSummary={course.platform==="yuketang"?yuketangSummaries[course.course_id]:undefined}
                onInspect={inspectCourse} key={course.platform+":"+course.course_id}/>)}</div>
            :<p className="sf-master-course-group-empty">{group.empty}</p>}
        </section>)}
      </div>
      :<EmptyState icon={BookOpen}
        title={platformCourses.length>0?"未找到匹配课程":"暂无真实课程数据"}
        description={platformCourses.length>0
          ?"可以更换搜索词。当前只显示"+platformNames[platform]+"课程。"
          :state.status==="connected"
            ?feedback.phase==="syncing"?"正在自动读取课程，请稍候。"
            :feedback.phase==="failed"
              ?"读取失败："+feedback.error+"；请点击「同步课程列表」重试。"
              :"已自动尝试读取当前平台课程；如课程尚未出现，可点击「同步课程列表」重试。"
            :"请点击上方「账号与连接」登录当前平台，登录通过后会自动同步真实课程。"}
        action={state.status!=="connected"
          ?<button className="secondary" type="button" onClick={onLogin}>前往账号登录</button>
          :undefined}/>}
    <div className="sf-master-footer"><span role="status"><i className={state.status==="connected"?"is-connected":""}/>{state.status==="connected"?"已连接":state.status==="connecting"?"连接中":state.status==="error"?"连接异常":"未连接"}</span></div>
  </section>;
}
