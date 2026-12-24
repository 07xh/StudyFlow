import type {XuexitongLiveChapter} from "../xuexitongCatalog";
import {AuthSecretInput} from "../ui/AuthSecretInput";
import {useCallback,useEffect,useMemo,useRef,useState} from "react";
import {CheckCircle2,ChevronDown} from "lucide-react";
import type {Course} from "../types";
import {friendlyBridgeError,request,type XuexitongTaskItem} from "../bridge";
import {
  chapterCompletion,chapterOverview,chapterStatus,filterXuexitongTasks,groupXuexitongChapters,matchesChapterFilter,matchesChapterSearch,parseXuexitongCourseProgress,
  type XuexitongChapter,type XuexitongCourseProgress,type ChapterFilter,type TaskFilter,type CompletionFilter
} from "../xuexitongCatalog";
import "./XuexitongPanels.css";
import {ChapterDetailDrawer,type ChapterDrawerItem} from "../ui/ChapterDetailDrawer";
import {ActivityRing} from "../ui/ActivityRing";
import {CourseChapterGroup,CourseRecordToolbar,CourseRecordWorkspace,CourseRecordRow} from "../ui/CourseRecordViews";

import {XuexitongQrPanel} from "./XuexitongQrPanel";

type Chapter = XuexitongChapter;
type ChapterCatalog={chapters:Chapter[];progress:XuexitongCourseProgress|null};
function XuexitongProgressRing({label,completed,size=32}:{label:string;completed:boolean|null;size?:number}){
  if(completed===true)return <span role="progressbar" aria-label={label+"学习通进度"} aria-valuemin={0} aria-valuemax={100} aria-valuenow={100}>
    <ActivityRing pct={100} size={size}/>
  </span>;
  return <span role="img" aria-label={label+(completed===false?"未完成，暂无可确认的百分比进度":"暂无可确认进度")}>
    <ActivityRing pct={null} state={completed===false?"incomplete":"unknown"} size={size}/>
  </span>;
}

const ringSource=(live:XuexitongLiveChapter)=>live.basis==="prior-readback"?"上次平台记录":live.basis==="readback"?"平台记录":"本机任务进度";

function XuexitongLocalRing({live}:{live:XuexitongLiveChapter}){
  const percent=live.percent;
  const spinning=percent===null&&live.state==="running";
  return <span role={percent===null&&!spinning?"img":"progressbar"} aria-label={live.title+" · "+ringSource(live)+(percent===null?" · 总时长未知":"")}
    aria-valuemin={percent===null?undefined:0} aria-valuemax={percent===null?undefined:100}
    aria-valuenow={percent??undefined}>
    <span aria-hidden="true"><ActivityRing pct={percent} size={32} showCompletionCheck={false} indeterminate={spinning}/></span>
  </span>;
}

const taskLabels:Record<string,string>={
  video:"视频",audio:"音频",document:"文档",workid:"章节测验",
  read:"阅读",live:"直播",flash:"交互课件"
};

export function XuexitongLoginPanel({desktop,onConnected,mode="reauth"}:{
  desktop:boolean;onConnected:()=>void;mode?:"auth"|"reauth"|"logout";
}){
  const [method,setMethod]=useState<"qr"|"cookie">("qr");
  const [cookie,setCookie]=useState("");
  const [busy,setBusy]=useState(false);
  const [message,setMessage]=useState("");
  const save=async()=>{
    if(!cookie.trim()||busy||!desktop)return;
    setBusy(true);setMessage("");
    try{
      await request<{saved:boolean}>({operation:"xuexitong.session.configure",cookie:cookie.trim()});
      setCookie("");
      setMessage("会话已安全保存。学序正在重新检测登录和课程状态。");
      onConnected();
    }catch(error){setMessage(friendlyBridgeError(error));}
    finally{setBusy(false);}
  };
  const clear=async()=>{
    if(busy||!desktop)return;
    setBusy(true);setMessage("");
    try{
      await request<{cleared:boolean}>({operation:"xuexitong.session.clear"});
      setCookie("");setMessage("已清除学序保存的学习通会话。");onConnected();
    }catch(error){setMessage(friendlyBridgeError(error));}
    finally{setBusy(false);}
  };
  return <div className="sf-auth-form" aria-label="学习通账号与连接">
    {mode!=="logout"?<>
      <div className="sf-auth-method-bar" role="group" aria-label="学习通登录方式">
        <button type="button" className={method==="qr"?"active":""} aria-pressed={method==="qr"} disabled={busy}
          onClick={()=>{setMessage("");setMethod("qr");}}>学习通扫码</button>
        <button type="button" className={method==="cookie"?"active":""} aria-pressed={method==="cookie"} disabled={busy}
          onClick={()=>{setMessage("");setMethod("cookie");}}>Cookie 会话登录</button>
      </div>
      {method==="qr"?<XuexitongQrPanel desktop={desktop} onVerified={onConnected}/>:
      <form className="sf-auth-content" onSubmit={event=>{event.preventDefault();void save();}}>
        <div className="sf-auth-fields">
          <div className="sf-auth-field">
            <label htmlFor="xuexitong-session-cookie">学习通 Cookie <small>需包含 _uid 或 UID</small></label>
            <AuthSecretInput id="xuexitong-session-cookie" type="password" autoComplete="off" spellCheck={false}
              placeholder="粘贴本人当前有效的学习通 Cookie" value={cookie}
              onChange={event=>setCookie(event.target.value)} disabled={!desktop||busy}/>
          </div>
          <p className="sf-auth-hint">在浏览器登录学习通网页版后复制请求头中的 Cookie；变更凭据前会自动停止旧心跳任务。</p>
        </div>
        <div className="sf-auth-actions">
          {message&&<p className="sf-auth-hint" role="status">{message}</p>}
          <button className="primary sf-auth-main-action" type="submit" disabled={!desktop||busy||!cookie.trim()}>
            {busy?"处理中…":"保存并连接"}
          </button>
          {mode==="reauth"&&<button type="button" className="secondary" disabled={!desktop||busy} onClick={()=>void clear()}>退出并清除</button>}
        </div>
      </form>}
    </>:<div className="sf-auth-actions">
      <button type="button" className="secondary" disabled={!desktop||busy} onClick={()=>void clear()}>退出并清除</button>
      {message&&<p role="status">{message}</p>}
    </div>}
  </div>;
}

export function XuexitongCourseDetailPanel({course,desktop,dark=false,liveChapters=[],refreshSignal=0,settledChapterIds,onCourseProgress,onSelectionChange}:{
  course:Course;desktop:boolean;dark?:boolean;liveChapters?:readonly XuexitongLiveChapter[];refreshSignal?:number;
  settledChapterIds?:readonly string[];
  onCourseProgress?:(courseId:string,progress:XuexitongCourseProgress|null)=>void;
  onSelectionChange?:(courseId:string,chapterIds:readonly string[]|null)=>void;
}){
  const [drawer,setDrawer]=useState<ChapterDrawerItem|null>(null);
  const [chapters,setChapters]=useState<Chapter[]>([]);
  const [loading,setLoading]=useState(desktop);
  const [message,setMessage]=useState("");
  const [chapterError,setChapterError]=useState("");
  const [revision,setRevision]=useState(0);
  const [expanded,setExpanded]=useState<string|null>(null);
  const [taskLoading,setTaskLoading]=useState(false);
  const [tasks,setTasks]=useState<XuexitongTaskItem[]>([]);
  const [taskError,setTaskError]=useState("");
  const [recheckingTask,setRecheckingTask]=useState<string|null>(null);
  const recheckRevision=useRef(0);
  const [recheckFeedback,setRecheckFeedback]=useState<{text:string;error:boolean}|null>(null);
  const [chapterSearch,setChapterSearch]=useState("");
  const [chapterFilter,setChapterFilter]=useState<ChapterFilter>("all");
  const filterPinned=useRef(false);
  const [customScope,setCustomScope]=useState(false);
  const [selectedIds,setSelectedIds]=useState<string[]>([]);
  const [taskSearch,setTaskSearch]=useState("");
  const [taskFilter,setTaskFilter]=useState<TaskFilter>("all");
  const [taskCompletion,setTaskCompletion]=useState<CompletionFilter>("all");
  const taskCache=useRef(new Map<string,{items:XuexitongTaskItem[];readAt:number}>());
  const expandedRef=useRef<string|null>(expanded);
  expandedRef.current=expanded;
  const lastRefreshSignal=useRef(refreshSignal);
  const catalogInFlight=useRef<{courseId:string;promise:Promise<ChapterCatalog>}|null>(null);
  const quietBlockedFor=useRef<string|null>(null);
  const readChapterCatalog=useCallback(()=>{
    const courseId=course.course_id;
    if(catalogInFlight.current?.courseId===courseId)return catalogInFlight.current.promise;
    const promise=request<Chapter[]|{chapters:Chapter[];progress:unknown}>({
      operation:"xuexitong.chapters.list",course_id:courseId,include_progress:true
    }).then(result=>{
      const chapters=Array.isArray(result)?result:result?.chapters;
      if(!Array.isArray(chapters))throw Error("INVALID_IPC_RESPONSE");
      return {chapters,progress:parseXuexitongCourseProgress(Array.isArray(result)?null:result?.progress)};
    }).finally(()=>{
      if(catalogInFlight.current?.promise===promise)catalogInFlight.current=null;
    });
    catalogInFlight.current={courseId,promise};
    return promise;
  },[course.course_id]);
  useEffect(()=>{
    recheckRevision.current++;
    setRecheckingTask(null);
    setDrawer(null);
    taskCache.current.clear();
    setChapterSearch("");
    filterPinned.current=false;
    setChapterFilter("all");
    setCustomScope(false);
    setSelectedIds([]);
    onSelectionChange?.(course.course_id,null);
  },[course.course_id,onSelectionChange]);

  const progressByChapter=useMemo(()=>{
    const groups=new Map<string,XuexitongLiveChapter[]>();
    for(const progress of liveChapters){
      const peers=groups.get(progress.chapterId)??[];
      peers.push(progress);groups.set(progress.chapterId,peers);
    }
    return groups;
  },[liveChapters]);
  const findLiveTask=(task:XuexitongTaskItem,records:readonly XuexitongLiveChapter[])=>{
    if(task.type!=="video"&&task.type!=="audio")return undefined;
    const matches=records.filter(progress=>progress.jobId&&task.id===task.type+":"+progress.jobId&&task.title===progress.title);
    if(matches.length!==1)return undefined;
    return tasks.filter(candidate=>candidate.id===task.id&&candidate.title===task.title).length===1?matches[0]:undefined;
  };
  const activeChapterIds=useMemo(()=>new Set(liveChapters
    .filter(progress=>progress.state==="running"||progress.state==="paused")
    .map(progress=>progress.chapterId)),[liveChapters]);
  const localCompleteChapterIds=useMemo(()=>{
    const ids=new Set<string>();
    for(const [chapterId,records] of progressByChapter){
      if(activeChapterIds.has(chapterId)||!records.length)continue;
      if(records.every(record=>record.state==="recorded"&&record.percent===100)){
        ids.add(chapterId);
      }
    }
    return ids;
  },[progressByChapter,activeChapterIds]);
  const matchedChapters=useMemo(()=>chapters.filter(chapter=>matchesChapterSearch(chapter,chapterSearch)),[chapters,chapterSearch]);
  const overview=useMemo(()=>chapterOverview(matchedChapters,activeChapterIds),[matchedChapters,activeChapterIds]);
  useEffect(()=>{
    if(filterPinned.current||chapters.length===0)return;
    const hasUnfinished=overview.pending+overview.active>0;
    setChapterFilter(hasUnfinished?"pending":"all");
  },[chapters.length,overview.pending,overview.active]);
  const visibleChapters=useMemo(()=>chapterFilter==="all"?matchedChapters:
    matchedChapters.filter(chapter=>matchesChapterFilter(chapter,chapterFilter,activeChapterIds)),
    [chapterFilter,matchedChapters,activeChapterIds]);
  const visibleGroups=useMemo(()=>groupXuexitongChapters(visibleChapters,activeChapterIds,localCompleteChapterIds),[visibleChapters,activeChapterIds,localCompleteChapterIds]);
  const visibleTasks=filterXuexitongTasks(tasks,taskSearch,taskFilter,taskCompletion);
  useEffect(()=>{recheckRevision.current++;setRecheckingTask(null);},[expanded]);
  useEffect(()=>()=>{recheckRevision.current++;},[]);
  const recheckTask=async(id:string)=>{
    if(!desktop||!expanded||recheckingTask!==null)return;
    const courseId=course.course_id,chapterId=expanded,token=++recheckRevision.current;
    setRecheckFeedback(null);setRecheckingTask(id);
    let timeout:ReturnType<typeof setTimeout>|undefined;
    try{
      const fresh=await Promise.race([
        request<XuexitongTaskItem[]>({operation:"xuexitong.chapter.tasks",course_id:courseId,chapter_id:chapterId}),
        new Promise<never>((_,reject)=>{timeout=setTimeout(()=>reject(new Error("XUEXITONG_RECHECK_TIMEOUT")),25_000);})
      ]);
      if(token!==recheckRevision.current)return;
      if(!Array.isArray(fresh))throw Error("INVALID_IPC_RESPONSE");
      taskCache.current.set(courseId+":"+chapterId,{items:fresh,readAt:Date.now()});
      setTasks(fresh);
      const latest=fresh.find(item=>item.id===id);
      if(!latest){
        setDrawer(null);setTaskError("最新章节目录中已没有该任务，已关闭过期详情。");
        return;
      }
      setRecheckFeedback({text:typeof latest.completed==="boolean"?"已重新读取学习通页面。":"已重新读取，但学习通页面仍未提供完成状态。",error:false});
      setDrawer(previous=>previous?.id===id?{
        ...previous,
        status:latest.completed===true?"done":latest.completed===false?"queued":"unknown",
        verified:typeof latest.completed==="boolean",
        verificationLabel:typeof latest.completed==="boolean"?"页面状态已读取":"待核验",
        evidenceLabel:latest.completed===true?"学习通页面标记已完成":
          latest.completed===false?"学习通页面标记未完成":"当前页面未提供完成标记"
      }:previous);
    }catch(error){
      if(token===recheckRevision.current)setRecheckFeedback({
        text:error instanceof Error&&error.message==="XUEXITONG_RECHECK_TIMEOUT"
          ?"重新读取超时，未更新上次记录。你可以重试。"
          :"重新读取失败："+friendlyBridgeError(error),
        error:true
      });
    }finally{
      if(timeout!==undefined)clearTimeout(timeout);
      if(token===recheckRevision.current)setRecheckingTask(null);
    }
  };

  useEffect(()=>{
    onCourseProgress?.(course.course_id,null);
    if(!desktop){setLoading(false);return;}
    let live=true;
    setLoading(true);setMessage("");setChapterError("");
    setChapters([]);
    taskCache.current.clear();
    setExpanded(null);setTasks([]);setTaskError("");
    quietBlockedFor.current=null;
    void readChapterCatalog().then(({chapters:list,progress})=>{
      if(!live)return;
      setChapters(list);
      onCourseProgress?.(course.course_id,progress);
      if(!list.length)setMessage("当前课程未返回可读取的章节。");
    }).catch(error=>{
      if(!live)return;
      quietBlockedFor.current=course.course_id;
      setChapterError(friendlyBridgeError(error));
    }).finally(()=>{if(live)setLoading(false);});
    return ()=>{live=false;onCourseProgress?.(course.course_id,null);};
  },[desktop,course.course_id,revision,onCourseProgress,readChapterCatalog]);

  // The local ring updates independently. Platform totals are only refreshed
  // when opening the catalog, explicitly refreshing it, or settling a run.
  useEffect(()=>{
    if(refreshSignal===lastRefreshSignal.current)return;
    lastRefreshSignal.current=refreshSignal;
    const id=course.course_id;
    if(!desktop||quietBlockedFor.current===id)return;
    let live=true;
    let recheckTimer:ReturnType<typeof setTimeout>|null=null;
    const settled=settledChapterIds&&settledChapterIds.length>0?settledChapterIds:null;
    const invalidateAffectedCache=()=>{
      if(settled){
        for(const chapterId of settled)taskCache.current.delete(id+":"+chapterId);
      }else{
        taskCache.current.clear();
      }
    };
    const refreshExpandedChapter=async()=>{
      const currentExpanded=expandedRef.current;
      if(!currentExpanded||(settled&&!settled.includes(currentExpanded)))return;
      try{
        const items=await request<XuexitongTaskItem[]>({
          operation:"xuexitong.chapter.tasks",course_id:id,chapter_id:currentExpanded
        });
        if(!live||expandedRef.current!==currentExpanded||!Array.isArray(items))return;
        taskCache.current.set(id+":"+currentExpanded,{items,readAt:Date.now()});
        setTasks(items);
      }catch{/* Keep previous chapter tasks on transient error. */}
    };
    const refreshAfterRun=async(allowSecondaryCheck:boolean)=>{
      // An earlier sample cannot confirm the post-run value. Wait for it to
      // finish before the final read rather than overlapping requests.
      if(catalogInFlight.current?.courseId===id)await catalogInFlight.current.promise;
      if(!live||quietBlockedFor.current===id)return;
      const {chapters:list,progress}=await readChapterCatalog();
      if(!live)return;
      invalidateAffectedCache();
      setChapters(list);
      setExpanded(previous=>previous&&list.some(item=>item.id===previous)?previous:null);
      onCourseProgress?.(id,progress);
      await refreshExpandedChapter();
      if(!live||!allowSecondaryCheck||!progress||progress.total<=0)return;
      const pct=(progress.completed*100)/progress.total;
      // Bounded secondary confirmation for server settlement lag (95%–99%).
      if(progress.completed<progress.total&&pct>=95){
        recheckTimer=setTimeout(()=>{
          recheckTimer=null;
          if(live)void refreshAfterRun(false).catch(()=>{});
        },18_000);
        if(typeof recheckTimer==="object"&&recheckTimer!==null&&"unref" in recheckTimer&&
           typeof (recheckTimer as {unref?:()=>void}).unref==="function"){
          (recheckTimer as {unref:()=>void}).unref();
        }
      }
    };
    void refreshAfterRun(true).catch(()=>{
      if(!live)return;
      quietBlockedFor.current=id;
      onCourseProgress?.(id,null);
    });
    return ()=>{
      live=false;
      if(recheckTimer!==null)clearTimeout(recheckTimer);
    };
  },[desktop,course.course_id,refreshSignal,settledChapterIds,readChapterCatalog,onCourseProgress]);

  useEffect(()=>{
    if(!desktop||expanded===null){setTaskLoading(false);return;}
    let live=true;
    const key=course.course_id+":"+expanded;
    const cached=taskCache.current.get(key);
    setTaskError("");
    if(cached&&Date.now()-cached.readAt<120000){
      setTasks(cached.items);setTaskLoading(false);
      return;
    }
    setTasks([]);setTaskLoading(true);
    void request<XuexitongTaskItem[]>({
      operation:"xuexitong.chapter.tasks",course_id:course.course_id,chapter_id:expanded
    }).then(items=>{
      if(!live)return;
      if(!Array.isArray(items))throw Error("INVALID_IPC_RESPONSE");
      taskCache.current.set(key,{items,readAt:Date.now()});
      setTasks(items);
    }).catch(error=>{if(live)setTaskError(friendlyBridgeError(error));})
      .finally(()=>{if(live)setTaskLoading(false);});
    return ()=>{live=false;};
  },[desktop,course.course_id,expanded,revision]);

  return <CourseRecordWorkspace label="学习通章节与任务点"
    className="sf-xxt-catalog sf-unified-records"
    summary={<p className="sf-record-verification-meta" role="status">
      {loading?"正在读取章节…":chapterError?"章节读取失败":!desktop?"请在 Windows 桌面版读取":`显示 ${visibleChapters.length} / ${chapters.length} 个章节`}
    </p>}
    status={Boolean(chapterError||(!loading&&!chapterError&&message)||(!loading&&chapters.length>0&&visibleChapters.length===0))&&<>
      {chapterError&&<p role="alert">{chapterError}</p>}
    {!loading&&!chapterError&&message&&<p role="status" className="sf-muted">{message}</p>}
    {!loading&&chapters.length>0&&visibleChapters.length===0&&
      <p className="sf-muted" role="status">没有符合当前筛选条件的章节。{activeChapterIds.size>0&&chapterFilter!=="all"?
        "运行或暂停的任务仍显示在上方，可切到「全部」查看所在章节。":""}</p>}
    </>}
    toolbar={<CourseRecordToolbar
      filters={[
        {id:"pending",label:"未完成",count:overview.pending+overview.active},
        {id:"all",label:"全部",count:overview.total},
        {id:"completed",label:"已完成",count:overview.completed},
        {id:"unverified",label:"未核验",count:overview.unverified}
      ]}
      activeFilter={chapterFilter} onFilter={value=>{filterPinned.current=true;setChapterFilter(value as ChapterFilter);}}
      search={chapterSearch} onSearch={setChapterSearch}
      chapters={[]} chapter="" onChapter={()=>{}} onExpandAll={()=>{}}
      showChapterSelect={false} showExpandAll={false}
      extraActions={<>
        {onSelectionChange&&<button type="button" className={"secondary"+(customScope?" is-active":"")}
          disabled={!desktop||loading||chapters.length===0}
          onClick={()=>{
            const next=!customScope;
            setCustomScope(next);
            if(!next){
              setSelectedIds([]);
              onSelectionChange(course.course_id,null);
            }else{
              const pendingIds=chapters.filter(item=>!item.locked&&chapterCompletion(item)!==true).map(item=>item.id);
              setSelectedIds(pendingIds);
              onSelectionChange(course.course_id,pendingIds);
            }
          }}>
          {customScope?`退出自选 (${selectedIds.length})`:"自选章节"}
        </button>}
        <button type="button" className="secondary sf-record-refresh" disabled={!desktop||loading}
          onClick={()=>{setLoading(true);setExpanded(null);setTasks([]);setTaskError("");setChapterError("");taskCache.current.clear();setRevision(value=>value+1);}}>
          {loading?"读取中…":"刷新章节"}
        </button>
      </>}
    />}
    footer={<details className="sf-technical-note"><summary>数据口径</summary><p className="sf-muted sf-xxt-evidence-note">未完成包含平台明确标记未完成以及正在运行或暂停的章节；没有完成标记的章节归入未核验。未解锁章节在「全部」中保留。本机已达 100% 但平台尚未确认的章节会单独分组，不视为平台已完成。</p></details>}
    drawer={<ChapterDetailDrawer item={drawer?(()=>{
      const chapterLives=expanded?progressByChapter.get(expanded)??[]:[];
      const currentTask=tasks.find(t=>t.id===drawer.id);
      const taskLive=currentTask?findLiveTask(currentTask,chapterLives):undefined;
      return taskLive
        ?{...drawer,pct:taskLive.percent,status:taskLive.state==="paused"?"paused":taskLive.state==="running"?"running":drawer.status}
        :drawer;
    })():null} dark={dark}
      onClose={()=>{recheckRevision.current++;setRecheckingTask(null);setRecheckFeedback(null);setDrawer(null);}}
      onRecheck={id=>void recheckTask(id)} recheckBusy={recheckingTask===drawer?.id} recheckFeedback={recheckFeedback}/>}>


    {liveChapters.some(task=>task.state!=="recorded"&&!visibleChapters.some(item=>item.id===task.chapterId))&&
      <p className="sf-xxt-running-hint">
        <button type="button" className="secondary" onClick={()=>{setChapterSearch("");setChapterFilter("pending");}}>
          查看运行章节
        </button>
      </p>}
    <div className="sf-xxt-chapters">
      {visibleGroups.map(group=>{
        const rows=group.items.map(item=>{
        const records=item.locked?[]:progressByChapter.get(item.id)??[];
        const active=records.filter(progress=>progress.state!=="recorded");
        const runtimeState=active.length?(active.every(progress=>progress.state==="paused")?"paused":"running"):undefined;
        const latest=active.find(progress=>progress.state==="running")??active[0]??(records.length===1?records[0]:undefined);
        const hasPrimaryRow=latest&&expanded===item.id&&!taskLoading&&!taskError&&visibleTasks.some(task=>findLiveTask(task,records)===latest);
        const completion=chapterCompletion(item);
        const chapterLive=hasPrimaryRow||completion===true&&!active.length?undefined:latest;
        const chapterLabel=item.locked?"未解锁":completion===true?"已完成":completion===false?"未完成":"待核验";
        const isSelected=selectedIds.includes(item.id);
        const toggleSelect=(checked:boolean)=>{
          const next=checked?[...new Set([...selectedIds,item.id])]:selectedIds.filter(cid=>cid!==item.id);
          setSelectedIds(next);
          onSelectionChange?.(course.course_id,next);
        };
        return <CourseChapterGroup key={item.id} title={item.title} runtimeState={runtimeState} subtitle={runtimeState&&latest&&latest.title!==item.title?latest.title:undefined}
        leading={customScope
          ?<input type="checkbox" className="sf-xxt-scope-check" checked={isSelected} disabled={item.locked}
              aria-label={"选择章节："+item.title}
              onClick={event=>event.stopPropagation()}
              onChange={event=>toggleSelect(event.target.checked)}/>
          :chapterLive?<XuexitongLocalRing live={chapterLive}/>:<XuexitongProgressRing label={item.title} completed={item.locked?null:completion}/>}
        toggleLabel={item.title+"："+(expanded===item.id?"收起任务点":"查看任务点")+
          (chapterLive?"，"+chapterLive.title+" · "+ringSource(chapterLive)+(chapterLive.percent===null?"，总时长未知":chapterLive.percent+"%"):"")}
        meta={runtimeState?(runtimeState==="paused"?"已暂停":"正在运行")+(active.length>1?" · "+active.length+" 项任务"+(runtimeState==="running"?"运行中":"已暂停"):""):chapterLabel}
        metaClassName={"sf-xxt-state "+(runtimeState??chapterStatus(item))}
        expanded={expanded===item.id} disabled={!desktop||loading||item.locked}
        onToggle={()=>{
          const next=expanded===item.id?null:item.id;
          setTasks([]);setTaskError("");setTaskLoading(next!==null);setExpanded(next);
          setTaskSearch("");setTaskFilter("all");setTaskCompletion("all");
        }}>
        <div className="sf-xxt-task-panel sf-xxt-lesson-panel" data-chapter-queue aria-label={item.title+"的任务点"}>
          <div className="sf-xxt-filters sf-xxt-task-filters" role="group" aria-label="任务点筛选">
            <label className="sf-xxt-search"><span className="sf-visually-hidden">搜索任务</span>
              <input type="search" data-chapter-search value={taskSearch} placeholder="搜索任务名称…"
                onChange={event=>setTaskSearch(event.target.value)}/>
            </label>
            <label className="sf-xxt-select"><span className="sf-visually-hidden">任务类型</span>
              <select aria-label="任务类型" value={taskFilter} onChange={event=>setTaskFilter(event.target.value as TaskFilter)}>
                <option value="all">全部类型</option><option value="video">视频</option>
                <option value="audio">音频</option><option value="document">文档</option>
                <option value="read">阅读</option><option value="workid">测验</option>
                <option value="live">直播</option><option value="flash">交互课件</option>
                <option value="other">其他</option>
              </select>
            </label>
            <label className="sf-xxt-select"><span className="sf-visually-hidden">任务状态</span>
              <select aria-label="任务状态" value={taskCompletion} onChange={event=>setTaskCompletion(event.target.value as CompletionFilter)}>
                <option value="all">全部状态</option><option value="pending">未完成</option>
                <option value="completed">已标记完成</option><option value="unknown">待核验</option>
              </select>
            </label>
          </div>
          {taskLoading&&<p role="status" className="sf-muted">读取本章节任务点…</p>}
          {taskError&&<p role="alert">{taskError}</p>}
          {!taskLoading&&!taskError&&
            <p className="sf-xxt-task-summary">{visibleTasks.length}/{tasks.length} 项任务
              {tasks.length>0?" · 已标记完成 "+tasks.filter(task=>task.completed===true).length+" 项 · 待核验 "+tasks.filter(task=>task.completed===null).length+" 项":""}
            </p>}
          {!taskLoading&&!taskError&&visibleTasks.length===0&&
            <p className="sf-muted" role="status">
              {tasks.length===0?"本章节未返回可识别的任务点。":"没有符合筛选条件的任务。"}
            </p>}
          <ul className="sf-xxt-task-list">
            {!taskLoading&&!taskError&&visibleTasks.map(task=>{
              const taskLive=findLiveTask(task,records);
              return <CourseRecordRow as="li" key={task.id} rowClassName="sf-xxt-task-item sf-record-item"
              leading={taskLive?<XuexitongLocalRing live={taskLive}/>:<XuexitongProgressRing label={task.title} completed={task.completed}/>}
              meta={<small>{taskLabels[task.type]??"其他任务"}{taskLive?" · "+(taskLive.state==="recorded"?(taskLive.basis?ringSource(taskLive):"本机记录"):taskLive.state==="paused"?"已暂停":"运行中")+(taskLive.percent===null?" · 总时长未知":taskLive.basis&&taskLive.state!=="recorded"?" · "+ringSource(taskLive):""):""}</small>}
              title={task.title}
              status={<span className={"sf-xxt-state "+(taskLive&&taskLive.state!=="recorded"?taskLive.state:task.completed===true?"completed":task.completed===false?"pending":"unknown")}>
                {taskLive&&taskLive.state!=="recorded"?(taskLive.state==="paused"?"已暂停":"运行中"):task.completed===true?"已标记完成":task.completed===false?"未完成":"待核验"}
              </span>}
              onOpen={()=>setDrawer({
                id:task.id,courseTitle:course.title,platformLabel:"学习通",group:item.title,title:task.title,
                kind:taskLabels[task.type]??"其他任务",duration:"未知",scopeLabel:"当前课程 · 当前章节任务",
                pct:taskLive?.percent??null,confirmedPct:null,
                status:taskLive&&taskLive.state!=="recorded"?(taskLive.state==="paused"?"paused":"running"):task.completed===true?"done":task.completed===false?"queued":"unknown",
                verified:typeof task.completed==="boolean",
                verificationLabel:typeof task.completed==="boolean"?"页面状态已读取":"待核验",
                recheckLabel:"重新读取任务点",
                evidenceLabel:task.completed===true?"学习通页面标记已完成":task.completed===false?"学习通页面标记未完成":"当前页面未提供完成标记"
              })}
            />;})}
          </ul>
        </div>
      </CourseChapterGroup>;});
        if(!group.title)return <div className="sf-xxt-unit" key={group.key}>{rows}</div>;
        const containsExpanded=group.items.some(item=>item.id===expanded);
        const hasVisibleActiveGroup=visibleGroups.some(candidate=>candidate.hasActive);
        const shouldCollapse=!chapterSearch.trim()&&!containsExpanded&&(
          group.localComplete||
          (chapterFilter==="all"&&group.allDone)||
          (hasVisibleActiveGroup&&!group.hasActive)
        );
        if(shouldCollapse){
          const badgeClass=group.allDone?"completed":group.localComplete?"unknown":"pending";
          const badgeText=group.allDone
            ?`已完成 ${group.items.length} 节`
            :group.localComplete
              ?`本机 100% · ${group.items.length} 节`
              :`共 ${group.items.length} 节`;
          return <details className={"sf-xxt-done-unit"+(group.localComplete?" sf-xxt-local-done-unit":"")} key={group.key}>
            <summary>
              <span className="sf-xxt-done-unit-head">
                {group.allDone&&<CheckCircle2 size={15} className="sf-xxt-done-unit-icon" aria-hidden="true"/>}
                <span className="sf-xxt-done-unit-title">{group.title}</span>
                <span className={"sf-xxt-state "+badgeClass}>{badgeText}</span>
              </span>
              <ChevronDown size={15} className="sf-xxt-done-unit-chevron" aria-hidden="true"/>
            </summary>
            <div className="sf-xxt-unit">{rows}</div>
          </details>;
        }
        return <section className="sf-xxt-unit" key={group.key} aria-label={group.title}>
          <h4>{group.title}</h4>{rows}
        </section>;
      })}
      {chapterFilter==="pending"&&!chapterSearch.trim()&&overview.completed>0&&
        <div className="sf-record-hidden-done-bar">
          <button type="button" className="secondary sf-record-show-all-pill"
            onClick={()=>{filterPinned.current=true;setChapterFilter("all");}}>
            <CheckCircle2 size={14} aria-hidden="true"/>
            <span>已自动收起 {overview.completed} 节已完成章节 · 查看全部</span>
          </button>
        </div>}
    </div>


  </CourseRecordWorkspace>;
}
