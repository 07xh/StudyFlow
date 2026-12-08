import {Activity,CheckCircle2,FileText,ListChecks,ShieldCheck} from "lucide-react";
import type {Course} from "../types";
import {runnerNames,type RuntimeTask} from "../runtimeTasks";
type Props={
  desktop:boolean;consentAccepted:boolean;tasks:RuntimeTask[];loading:boolean;
  courses:Course[];autoVerify:{courseId:string;enabled:boolean};
  onOpenTasks:()=>void;onOpenLogs:()=>void;
};
function taskState(task:RuntimeTask){
  if(task.unavailable)return "状态暂不可用";
  if(task.state==="running")return "运行中";
  if(task.state==="stopped")return "已停止";
  if(task.state==="exited")return task.exitCode===0?"已结束 · 待核验":"异常退出";
  return "空闲";
}
export function RuntimeGuardrailsSettings({desktop,consentAccepted,tasks,loading,courses,autoVerify,onOpenTasks,onOpenLogs}:Props){
  const observed=tasks.filter(task=>task.unavailable||task.state!=="idle");
  const running=observed.filter(task=>!task.unavailable&&task.state==="running").length;
  const unavailable=observed.filter(task=>task.unavailable).length;
  const autoCourse=courses.find(course=>course.platform==="zhidao"&&course.course_id===autoVerify.courseId);
  const consent=desktop?(consentAccepted?"已确认":"待确认"):"预览模式";
  const monitor=desktop
    ?(loading?"读取中":unavailable>0?`${running} 运行中 · ${unavailable} 待刷新`:running>0?`${running} 个运行中`:"空闲")
    :"仅桌面端";
  return <section className="sf-t1 sf-system-card-2030 sf-guardrails-2030" aria-label="心跳与护栏">
    <div className="sf-guardrails-header">
      <h3>运行状态与核验边界</h3>
      <span className="sf-guardrails-badge">只读状态</span>
    </div>
    <div className="sf-settings-line">
      <div className="sf-setting-identity">
        <span className="sf-setting-icon is-teal"><ShieldCheck size={16} aria-hidden="true"/></span>
        <div><strong>首次使用声明</strong><p className="sf-muted">{desktop?"启动本机任务前需确认使用声明":"预览模式不连接本机任务进程"}</p></div>
      </div>
      <span className={"sf-guardrails-status"+(desktop&&consentAccepted?" is-ok":desktop?" is-warn":"")}>{consent}</span>
    </div>
    <div className="sf-settings-line">
      <div className="sf-setting-identity">
        <span className="sf-setting-icon is-blue"><Activity size={16} aria-hidden="true"/></span>
        <div><strong>后台任务监控</strong><p className="sf-muted">{desktop?"实时读取已接入监控的本机执行器状态":"仅 Windows 桌面端提供后台监控"}</p></div>
      </div>
      <span className={"sf-guardrails-status"+(running>0?" is-ok":unavailable>0?" is-warn":"")}>{monitor}</span>
    </div>
    {observed.length>0&&<div className="sf-guardrails-task-list" aria-label="已接入监控的运行任务">
      {observed.map(task=><div className="sf-guardrails-task-row" key={task.runner}>
        <div><strong>{runnerNames[task.runner]}</strong><small>{task.courseId?courses.find(course=>course.course_id===task.courseId&&course.platform===task.platform)?.title??"未确认所属课程":"未关联课程"}</small></div>
        <span className={"sf-guardrails-status"+(task.unavailable||task.state==="exited"&&task.exitCode!==0?" is-warn":task.state==="running"?" is-ok":"")}>{taskState(task)}</span>
      </div>)}
    </div>}
    <div className="sf-settings-line">
      <div className="sf-setting-identity">
        <span className="sf-setting-icon is-indigo"><CheckCircle2 size={16} aria-hidden="true"/></span>
        <div><strong>知到自动核验</strong><p className="sf-muted">{autoCourse?.title??"尚未选择知到课程"}</p></div>
      </div>
      <span className={"sf-guardrails-status"+(autoCourse&&autoVerify.enabled?" is-ok":"")}>{autoCourse?(autoVerify.enabled?"已开启":"已关闭"):"未选择"}</span>
    </div>
    <div className="sf-settings-line sf-guardrails-final-row">
      <div className="sf-setting-identity">
        <span className="sf-setting-icon is-blue"><ShieldCheck size={16} aria-hidden="true"/></span>
        <div><strong>进度确认规则</strong><p className="sf-muted">课程完成状态以平台服务端确认结果为准</p></div>
      </div>
      <span className="sf-guardrails-status is-ok">服务端核验</span>
    </div>
    <div className="sf-guardrails-footer">
      <button className="secondary" type="button" onClick={onOpenTasks}><ListChecks size={14}/>查看运行任务</button>
      <button className="secondary" type="button" onClick={onOpenLogs}><FileText size={14}/>查看日志中心</button>
    </div>
  </section>;
}
