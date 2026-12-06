import {Activity,CheckCircle2,ShieldCheck} from "lucide-react";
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
  if(task.state==="exited")return task.exitCode===0?"进程已结束 · 完成情况待核验":"进程异常退出";
  return "空闲";
}
export function RuntimeGuardrailsSettings({desktop,consentAccepted,tasks,loading,courses,autoVerify,onOpenTasks,onOpenLogs}:Props){
  const observed=tasks.filter(task=>task.unavailable||task.state!=="idle");
  const running=observed.filter(task=>!task.unavailable&&task.state==="running").length;
  const unavailable=observed.filter(task=>task.unavailable).length;
  const autoCourse=courses.find(course=>course.platform==="zhidao"&&course.course_id===autoVerify.courseId);
  const consent=desktop?(consentAccepted?"已确认":"尚未确认"):"浏览器预览 · 不启动本机任务";
  const monitor=desktop?(loading?"正在读取任务状态":String(running)+" 个运行中 · "+String(unavailable)+" 个状态待刷新"):"仅 Windows 桌面端提供";
  return <section className="sf-t1 sf-system-card-2030 sf-guardrails-2030" aria-label="心跳与护栏">
    <div className="section-head"><h3>运行状态与核验边界</h3><span>只读状态</span></div>
    <p className="sf-guardrails-intro">展示当前应用实际读取到的本机运行状态与进度核验规则；本页不会启动任务或修改平台协议。</p>
    <div className="sf-settings-line">
      <div className="sf-setting-identity"><span className="sf-setting-icon is-teal"><ShieldCheck size={16}/></span><div><strong>首次使用声明</strong><p className="sf-muted">{desktop?"本机任务运行前需要确认使用声明":"浏览器预览不连接本机任务进程"}</p></div></div>
      <span className={"sf-guardrails-status"+(desktop&&consentAccepted?" is-ok":desktop?" is-warn":"")}>{consent}</span>
    </div>
    <div className="sf-settings-line">
      <div className="sf-setting-identity"><span className="sf-setting-icon is-blue"><Activity size={16}/></span><div><strong>后台任务监控</strong><p className="sf-muted">仅展示已接入状态读取的任务，不以进程状态代替课程完成记录</p></div></div>
      <span className="sf-guardrails-status">{monitor}</span>
    </div>
    <div className="sf-settings-line">
      <div className="sf-setting-identity"><span className="sf-setting-icon is-indigo"><CheckCircle2 size={16}/></span><div><strong>知到自动核验</strong><p className="sf-muted">{autoCourse?.title??"尚未选择知到课程"}</p></div></div>
      <span className={"sf-guardrails-status"+(autoVerify.enabled?" is-ok":"")}>{autoCourse?(autoVerify.enabled?"已开启":"已关闭"):"未选择课程"}</span>
    </div>
    <div className="sf-guardrails-task-list" aria-label="已接入监控的运行任务">
      <h4>当前任务状态</h4>
      {observed.length===0
        ?<p>{loading?"正在读取已接入的运行状态…":"当前没有检测到已接入监控的运行任务。"}</p>
        :observed.map(task=><div className="sf-guardrails-task-row" key={task.runner}>
          <div><strong>{runnerNames[task.runner]}</strong><small>{task.courseId?courses.find(course=>course.course_id===task.courseId&&course.platform===task.platform)?.title??"所属课程未在当前会话中确认":"未关联当前课程"}</small></div>
          <span className={"sf-guardrails-status"+(task.unavailable||task.state==="exited"&&task.exitCode!==0?" is-warn":task.state==="running"?" is-ok":"")}>{taskState(task)}</span>
        </div>)}
    </div>
    <div className="sf-settings-line">
      <div className="sf-setting-identity"><span className="sf-setting-icon is-blue"><ShieldCheck size={16}/></span><div><strong>进度确认规则</strong><p className="sf-muted">课程完成状态以平台服务端确认结果为准；本地执行与观看位置不会自动记为已完成。</p></div></div>
      <span className="sf-guardrails-status is-ok">服务端核验</span>
    </div>
    <p className="sf-guardrails-note">此处不展示原型演示中的模拟心跳开关，也不会恢复已清理的知到官方播放器心跳。</p>
    <div className="actions">
      <button className="secondary" type="button" onClick={onOpenTasks}>查看运行任务</button>
      <button className="secondary" type="button" onClick={onOpenLogs}>查看日志中心</button>
    </div>
  </section>;
}
