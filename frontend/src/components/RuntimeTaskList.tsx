import {useState} from 'react';
import type {ActivityEntry,TaskRecorder} from '../activity';
import type {Course,Platform} from '../types';
import {runnerNames,stopRuntime,type RuntimeTask} from '../runtimeTasks';
import {RunParameters} from './RunParameters';
export function RuntimeTaskList({tasks,courses,events,platform,onInspect,onRefresh,onEvent,desktop,compact=false,loading=false,layout="cards"}:{tasks:RuntimeTask[];courses:Course[];events:ActivityEntry[];platform?:Platform;onInspect:(course:Course)=>void;onRefresh:()=>Promise<void>;onEvent?:TaskRecorder;desktop:boolean;compact?:boolean;loading?:boolean;layout?:"cards"|"list"}){
 const [busy,setBusy]=useState(''),[message,setMessage]=useState('');
 const [refreshing,setRefreshing]=useState(false);
 async function refreshView(){if(refreshing||busy||!desktop)return;setRefreshing(true);setMessage("");try{await onRefresh();}catch{setMessage("状态刷新失败，请稍后重试。");}finally{setRefreshing(false);}}
 const visible=tasks.filter(task=>(!platform||task.platform===platform)&&(task.unavailable||task.state!=='idle'));
 async function stop(task:RuntimeTask){
  setBusy(task.runner);setMessage('');
  try{await stopRuntime(task);onEvent?.('停止运行任务','success',runnerNames[task.runner]+' 已停止',{runner:task.runner,courseId:task.courseId??undefined,runId:task.runId??undefined});await onRefresh();}
  catch(error){const message=error instanceof Error?error.message:'任务操作未完成';setMessage(message);onEvent?.('停止运行任务','warning',message,{runner:task.runner,courseId:task.courseId??undefined,runId:task.runId??undefined});}finally{setBusy('');}
 }
 if(compact){
  if(visible.length===0)return <div className={"sf-runtime-list "+(layout==="list"?"is-list":"is-cards")}>
    <div className="sf-t1 p-8 text-center sf-meta">
      {loading?"正在读取运行任务状态…":desktop?"当前没有正在运行的已接入任务":"请在 Windows 桌面版查看真实任务状态。"}
    </div>
  </div>;
  if(layout==="list")return <div className="sf-runtime-list is-list">
    <div className="sf-t1 sf-inset-list">
      {visible.map(task=>{
        const course=task.courseId?courses.find(item=>item.platform===task.platform&&item.course_id===task.courseId&&!item.stale):undefined;
        return <div className="px-4 py-3 flex flex-wrap items-center justify-between gap-3" key={task.runner}>
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2 min-w-0">
              <span className="w-2 h-2 rounded-full bg-[var(--sf-accent)] flex-shrink-0" aria-hidden="true"/>
              <button type="button" className="text-[14px] font-semibold sf-ink hover:underline truncate"
                onClick={()=>course&&onInspect(course)}>{course?.title??runnerNames[task.runner]}</button>
              <span className="sf-meta flex-shrink-0">· {runnerNames[task.runner]}</span>
            </div>
            <div className="sf-meta mt-0.5 truncate">{task.platform==="zhidao"?"知到":"雨课堂"} · 本机执行器运行中 · 学习进度需另行核验</div>
          </div>
          <div className="flex items-center gap-2 tabular-nums">
            {course&&<button type="button" className="sf-btn-ghost px-3 py-1 rounded-full text-[13px]" onClick={()=>onInspect(course)}>配置</button>}
            <button type="button" className="sf-btn-ghost px-3 py-1 rounded-full text-[13px]"
              disabled={!desktop||!!busy||task.unavailable||!task.runId}
              onClick={()=>void stop(task)}>{busy===task.runner?"停止中…":"停止"}</button>
          </div>
        </div>;
      })}
    </div>
  </div>;
  return <div className="sf-runtime-list is-cards">
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
      {visible.map(task=>{
        const course=task.courseId?courses.find(item=>item.platform===task.platform&&item.course_id===task.courseId&&!item.stale):undefined;
        const visual=task.platform==="zhidao"?{background:"#34C759",glyph:"知"}:{background:"#5856D6",glyph:"雨"};
        return <article className="sf-t1-stage p-5 flex flex-col justify-between gap-3.5" key={task.runner}>
          <div>
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <div className="flex items-center gap-2 text-[13px] sf-ink-2 tabular-nums">
                  <span className="sf-app-badge" style={{background:visual.background,color:"#fff"}} aria-hidden="true">{visual.glyph}</span>
                  <span>{task.platform==="zhidao"?"知到":"雨课堂"}</span>
                  <span>· {runnerNames[task.runner]}</span>
                </div>
                <div className="mt-1.5 text-[16px] font-semibold sf-ink truncate">{course?.title??"课程归属尚未核实"}</div>
              </div>
              <span className="sf-status-pill flex-shrink-0" style={{background:"var(--sf-ok-soft)",color:"var(--sf-ok)"}}>运行中</span>
            </div>
            <div className="mt-3 sf-meta">本机执行器运行中 · 服务器学习进度需另行核验</div>
          </div>
          <div className="pt-2.5 border-t sf-divider flex items-center justify-between gap-2 text-[13px] sf-ink-2">
            <span className="truncate">{course?"课程关联已确认":"课程归属尚未确认"}</span>
            <div className="flex items-center gap-2 flex-shrink-0">
              {course&&<button type="button" className="sf-btn-ghost px-3 py-1 rounded-full" onClick={()=>onInspect(course)}>配置</button>}
              <button type="button" className="sf-btn-ghost px-3 py-1 rounded-full"
                disabled={!desktop||!!busy||task.unavailable||!task.runId}
                onClick={()=>void stop(task)}>{busy===task.runner?"停止中…":"停止"}</button>
            </div>
          </div>
        </article>;
      })}
    </div>
  </div>;
 }
 return <section className={"sf-runtime-list "+(layout==="list"?"is-list":"is-cards")} aria-label="实际运行任务">
  {!compact&&<><div className="section-head"><span className="sf-muted">已接入全局监控的状态</span><button className="secondary" disabled={!desktop||!!busy||refreshing} aria-busy={refreshing} onClick={()=>void refreshView()}>{refreshing?"刷新中…":"刷新任务状态"}</button></div>{!platform&&<p className="sf-muted" role="note">此处显示知到与雨课堂的已接入状态；学习通和 U校园请在各自课程页面查看记录。未接入全局监控不代表没有任务。</p>}</> }
  {visible.length===0?<p className="sf-muted">{loading?'正在读取运行任务状态…':desktop?'已接入的监控暂未返回运行任务。':'请在 Windows 桌面版查看真实任务状态。'}</p>:visible.map(task=>{
   const course=task.courseId?courses.find(course=>course.platform===task.platform&&course.course_id===task.courseId&&!course.stale):undefined;
   const label=task.unavailable?'状态待刷新':task.state==='running'?'运行中':task.state==='stopped'?'已停止':task.exitCode===0?'进程已结束，完成情况待核验':'进程异常退出';
   const event=events.find(event=>event.runner===task.runner&&event.runId===task.runId&&event.parameters);
   return <article className="sf-runtime-task" key={task.runner}>
    <div className="section-head"><h4>{runnerNames[task.runner]}</h4><span className={'legacy-run-state'+(task.state==='running'&&!task.unavailable?' active':'')}>{label}</span></div>
    <strong>{task.runner==='yuketang'?'按雨课堂已配置的课堂范围批量运行':course?.title??'所属课程未在当前会话中确认'}</strong>
    <div className="actions">
     {course&&<button className="secondary" onClick={()=>onInspect(course)}>查看所属课程</button>}
     {!compact&&task.state==='running'&&<button className="secondary" disabled={!desktop||!!busy||task.unavailable||!task.runId} onClick={()=>void stop(task)}>{task.runner==='yuketang'?'停止雨课堂批量任务':'停止此运行任务'}</button>}
    </div>
    {!compact&&<RunParameters parameters={event?.parameters}/>}
   </article>;
  })}
  {message&&<p role="status">{message}</p>}
 </section>;
}
