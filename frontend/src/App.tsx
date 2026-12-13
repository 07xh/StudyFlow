import type {XuexitongCourseProgress,XuexitongLiveChapter} from "./xuexitongCatalog";
import {cleanContext,courseEvents,storedActivity,type ActivityFilter,type ActivityEntry,type EventContext,type EventResult} from "./activity";
import {useRuntimeTasks,observeYuketangSlots,stopRuntime,runnerNames,type ObservedSlots,type RuntimeTask} from "./runtimeTasks";
import {useXuexitongRuntimeTask,togglePauseXuexitongRuntime} from "./xuexitongRuntime";
import {TaskRecoveryPanel} from "./taskRecovery";
import {getYuketangLiveProgress} from "./legacyPlayback";
import {yuketangScopeIssues} from "./yuketangScopeValidation";
import {RuntimeTaskList} from "./components/RuntimeTaskList";
import {EngineOverview,ExecutionRecordsView,OperationLogsView} from "./ui/ActivityViews";
import {OverviewStats,RuntimeAttention,ActiveRuntimeOverview,RecentCourses,PlatformOverview} from "./ui/HomeViews";
import {YuketangContentPanel} from "./components/YuketangContentPanel";
import {XuexitongLoginPanel,XuexitongCourseDetailPanel} from "./components/XuexitongPanels";
import {XuexitongHeartbeatPanel} from "./components/XuexitongHeartbeatPanel";
import {UCampusLoginPanel} from "./components/UCampusLoginPanel";
import {UCampusCourseDetailPanel} from "./components/UCampusCourseDetailPanel";
import {UCampusProgressVerifyPanel,resetUCampusVerificationCache} from "./components/UCampusProgressVerifyPanel";
import {lazy,Suspense,useCallback,useEffect,useMemo,useRef,useState,useSyncExternalStore} from "react";
import {ArrowLeft,SlidersHorizontal} from "lucide-react";
import {initialPlatforms} from "./platforms";
import {invalidateCourseSync,newCourseSyncCheckpoint,shouldStartCourseSync} from "./courseAutoSync";
import {mergeZhidaoEvidence} from "./progressMerge";
import {useZhidaoAutoVerify} from "./zhidaoAutoVerify";
import {LegacyPlaybackPanel} from "./components/LegacyPlaybackPanel";
import {YuketangTaskArea} from "./components/YuketangTaskArea";
import {YuketangCourseDetailPanel,resetYuketangVerification,verifyYuketangPlayedVideo,verifyYuketangCourse,getYuketangVideoSummary,subscribeYuketangVerification,getYuketangVerificationRevision} from "./components/YuketangCourseDetailPanel";
import {UpdatePanel} from "./components/UpdatePanel";
import {ReleaseNotesDialog} from "./ui/ReleaseNotesDialog";
import {useReleaseChangelog} from "./useReleaseChangelog";
import {ZhidaoProgressPanel} from "./components/ZhidaoProgressPanel";
import {ZhidaoAccountTools} from "./components/ZhidaoAccountTools";
import {ZhidaoCourseDetailPanel} from "./components/ZhidaoCourseDetailPanel";
import {StudyFlowConsentGate} from "./components/StudyFlowConsentGate";
import {ZhidaoActivityPanel} from "./components/ZhidaoActivityPanel";
import {ZhidaoLoginPanel} from "./components/ZhidaoMigration";
import {YuketangLoginPanel} from "./components/YuketangLoginPanel";
import {
  fetchStatuses,fetchCoursesFromDesktop,friendlyBridgeError,isDesktop,request
} from "./bridge";
import type {Config,UCampusMonitorStatus,Video,YuketangScope} from "./bridge";
import type {Course,Platform,PlatformState} from "./types";
import {AppShell,readSidebarCollapsed,type Page} from "./ui/AppShell";
import {PlatformCourseWorkspace} from "./ui/PlatformCourseWorkspace";
import {DualTrackProgressBar} from "./ui/DualTrackProgressBar";
import {courseMetric,defaultPlatformCourse,platformNames,selectedSessionCourse,type YuketangVideoSummary} from "./presentation";
import {formatPercent} from "./percent";
import {PlatformCourseList} from "./ui/PlatformCourseList";
import {PlatformAuthView} from "./ui/PlatformAuthView";
import {platformInfo} from "./ui/registry";
import {useAppearance} from "./ui/useAppearance";
import {AppearanceSettings} from "./ui/AppearanceSettings";
import {ConfirmDialog} from "./ui/ConfirmDialog";
import {SettingsDialog} from "./ui/SettingsDialog";
import {SystemSettingsView,type SystemSettingsTab} from "./ui/SystemSettingsView";
import {RuntimeGuardrailsSettings} from "./ui/RuntimeGuardrailsSettings";
import {DeveloperSitePanel} from "./ui/DeveloperSitePanel";
import {AboutOpenSourcePanel} from "./ui/AboutOpenSourcePanel";

const emptyConfiguration:Config={session_id:"",csrf_token:"",classroom_id:"",university_id:"",sign:""};
const ACTIVITY_KEY="studyflow.activity.v1";
const FAVORITE_COURSES_KEY="studyflow.favorite-courses.v1";
const PLATFORM_LOGIN_EXPANDED_KEY="studyflow.platform-login.expanded.v1";
const MasteryPanel=lazy(()=>import("./components/MasteryPanel").then(module=>({default:module.MasteryPanel})));
const MasteryAutoPanel=lazy(()=>import("./components/MasteryAutoPanel").then(module=>({default:module.MasteryAutoPanel})));
const QuestionBankSettingsPanel=lazy(()=>import("./components/QuestionBankSettingsPanel").then(module=>({default:module.QuestionBankSettingsPanel})));

function favoriteCourseKey(course:Pick<Course,"platform"|"course_id">):string{
  return course.platform+":"+course.course_id;
}
function readFavoriteCourseIds():string[]{
  try{
    const value=JSON.parse(window.localStorage.getItem(FAVORITE_COURSES_KEY)||"[]");
    return Array.isArray(value)?[...new Set(value.filter((item):item is string=>typeof item==="string"&&item.length>0))]:[];
  }catch{return [];}
}
type CourseSyncPhase="idle"|"syncing"|"synced"|"failed";
type CourseSyncFeedback={phase:CourseSyncPhase;error:string};
function readPlatformLoginExpanded():Record<Platform,boolean>{
  try{
    const saved=JSON.parse(window.localStorage.getItem(PLATFORM_LOGIN_EXPANDED_KEY)||"{}");
    return {zhidao:saved.zhidao===true,yuketang:saved.yuketang===true,xuexitong:saved.xuexitong===true,ucampus:saved.ucampus===true};
  }catch{return {zhidao:false,yuketang:false,xuexitong:false,ucampus:false};}
}

function readActivity():ActivityEntry[]{
  try{
    const value=JSON.parse(window.localStorage.getItem(ACTIVITY_KEY)||"[]");
    return storedActivity(value);
  }catch{return [];}
}

export default function App({onStartupReady}: {onStartupReady?:()=>void}={}){
  const [page,setPage]=useState<Page>("home");
  const headerPlatform:Platform|null=page==="platform-zhidao"?"zhidao":page==="platform-yuketang"?"yuketang":page==="platform-xuexitong"?"xuexitong":page==="platform-ucampus"?"ucampus":null;
  const [engineTab,setEngineTab]=useState<"overview"|"tasks"|"records"|"logs">("overview");
  const [zhidaoWorkspaceMode,setZhidaoWorkspaceMode]=useState<"video"|"mastery">("video");
  const [systemSettingsTab,setSystemSettingsTab]=useState<SystemSettingsTab>("appearance");
  function openSystemSettings(tab?:SystemSettingsTab){
    if(tab)setSystemSettingsTab(tab);
    else if(page!=="settings")setSystemSettingsTab("appearance");
    setZhsCourseSettingsOpen(false);
    setYuketangCourseSettingsOpen(false);
    setPage("settings");
  }
  const {dark,mode,setMode,toggleTheme}=useAppearance();
  const sidebarState=useState(readSidebarCollapsed);
  const [compactCards,setCompactCards]=useState(()=>{
    try{return window.localStorage.getItem("studyflow.cards.compact")==="true";}
    catch{return false;}
  });
  useEffect(()=>{
    try{window.localStorage.setItem("studyflow.cards.compact",String(compactCards));}
    catch{/* Preference remains available for this session. */}
  },[compactCards]);

  const [platforms,setPlatforms]=useState<Record<Platform,PlatformState>>(initialPlatforms);
  const [favoriteCourseIds,setFavoriteCourseIds]=useState<string[]>(readFavoriteCourseIds);
  useEffect(()=>{
    try{window.localStorage.setItem(FAVORITE_COURSES_KEY,JSON.stringify(favoriteCourseIds));}
    catch{/* Favorites remain available for this session. */}
  },[favoriteCourseIds]);
  const yuketangRevision=useSyncExternalStore(
    subscribeYuketangVerification,getYuketangVerificationRevision,getYuketangVerificationRevision);
  const platformsRef=useRef(platforms);
  platformsRef.current=platforms;
  const syncCheckpoints=useRef({zhidao:newCourseSyncCheckpoint(),yuketang:newCourseSyncCheckpoint(),xuexitong:newCourseSyncCheckpoint(),ucampus:newCourseSyncCheckpoint()});
  const [syncFeedback,setSyncFeedback]=useState<Record<Platform,CourseSyncFeedback>>({
    zhidao:{phase:"idle",error:""},yuketang:{phase:"idle",error:""},xuexitong:{phase:"idle",error:""},ucampus:{phase:"idle",error:""}
  });
  const [statusCheckRevision,setStatusCheckRevision]=useState(0);
  const lastStatusCheckAt=useRef(0);
  const statusRequestRevision=useRef(0);
  const [busy,setBusy]=useState("");
  const [statusCheckFailed,setStatusCheckFailed]=useState(false);
  const [selectedCourse,setSelectedCourse]=useState<Course|null>(null);
  const [xuexitongCourseProgress,setXuexitongCourseProgress]=useState<{courseId:string;record:XuexitongCourseProgress}|null>(null);
  const captureXuexitongCourseProgress=useCallback((courseId:string,record:XuexitongCourseProgress|null)=>{
    setXuexitongCourseProgress(previous=>{
      if(!record)return previous?.courseId===courseId?null:previous;
      if(previous?.courseId===courseId&&previous.record.completed===record.completed&&previous.record.total===record.total)
        return previous;
      return {courseId,record};
    });
  },[]);
  const [xuexitongLive,setXuexitongLive]=useState<{courseId:string;chapters:readonly XuexitongLiveChapter[]}|null>(null);
  const captureXuexitongLive=useCallback((courseId:string,chapters:readonly XuexitongLiveChapter[])=>{
    setXuexitongLive(previous=>{
      if(!chapters.length)return previous?.courseId===courseId?null:previous;
      if(previous?.courseId===courseId&&previous.chapters.length===chapters.length&&
        chapters.every((next,index)=>{
          const last=previous.chapters[index];
          return next.chapterId===last.chapterId&&next.jobId===last.jobId&&next.title===last.title&&
            next.percent===last.percent&&next.state===last.state&&next.basis===last.basis;
        }))return previous;
      return {courseId,chapters};
    });
  },[]);
  const [xuexitongRefreshSignal,setXuexitongRefreshSignal]=useState(0);
  const [xuexitongSettledChapters,setXuexitongSettledChapters]=useState<readonly string[]>([]);
  const [xuexitongSelection,setXuexitongSelection]=useState<{courseId:string;chapterIds:readonly string[]|null}|null>(null);
  const handleXuexitongSelection=useCallback((courseId:string,chapterIds:readonly string[]|null)=>{
    setXuexitongSelection(chapterIds===null?null:{courseId,chapterIds});
  },[]);
  const triggerXuexitongRefresh=useCallback((_courseId:string,chapterIds?:readonly string[])=>{
    setXuexitongSettledChapters(chapterIds??[]);
    setXuexitongRefreshSignal(previous=>previous+1);
  },[]);
  // One monitored course across the entire app, with explicit per-course off/on choices.
  // No session credentials or polling preferences are persisted on disk.
  const [autoVerify,setAutoVerify]=useState<{
    courseId:string;enabled:boolean;preferences:Record<string,boolean>;
  }>({courseId:"",enabled:false,preferences:{}});
  const [notice,setNotice]=useState("");
  const [scopeDirty,setScopeDirty]=useState(false);
  const [hasYuketangSession,setHasYuketangSession]=useState(false);
  const [hasYuketangSign,setHasYuketangSign]=useState(false);
  const [signDirty,setSignDirty]=useState(false);
  const configurationRevision=useRef(0);
  const [clearDialogOpen,setClearDialogOpen]=useState(false);
  const [clearLogsOpen,setClearLogsOpen]=useState(false);
  const [videos,setVideos]=useState<Video[]>([]);
  const [config,setConfig]=useState<Config>(emptyConfiguration);
  const [courseQueries,setCourseQueries]=useState<Record<Platform,string>>({zhidao:"",yuketang:"",xuexitong:"",ucampus:""});
  const [activity,setActivity]=useState<ActivityEntry[]>(readActivity);
  const [recordFilter,setRecordFilter]=useState<ActivityFilter>({platform:"all",result:"all",query:""});
  const [logFilter,setLogFilter]=useState<ActivityFilter>({platform:"all",result:"all",query:""});
  // A course has ONE visible settings action. ZHS uses its course-scoped
  // editor; other platforms use the platform preset view.
  const [zhsCourseSettingsOpen,setZhsCourseSettingsOpen]=useState(false);
  const [yuketangCourseSettingsOpen,setYuketangCourseSettingsOpen]=useState(false);
  const [courseLogsOpen,setCourseLogsOpen]=useState(false);
  const [headerRunSlot,setHeaderRunSlot]=useState<HTMLSpanElement|null>(null);
  const [xuexitongHeaderStatus,setXuexitongHeaderStatus]=useState<HTMLSpanElement|null>(null);
  const [xuexitongDiagnosticsSlot,setXuexitongDiagnosticsSlot]=useState<HTMLDivElement|null>(null);
  const [platformLoginExpanded,setPlatformLoginExpanded]=useState<Record<Platform,boolean>>(readPlatformLoginExpanded);
  const [yuketangScopeOpen,setYuketangScopeOpen]=useState(false);
  const [platformAccountIntent,setPlatformAccountIntent]=useState<"reauth"|"logout">("reauth");
  useEffect(()=>{
    try{window.localStorage.setItem(PLATFORM_LOGIN_EXPANDED_KEY,JSON.stringify(platformLoginExpanded));}
    catch{/* Local visual preference only. */}
  },[platformLoginExpanded]);
  const initialized=useRef(false);
  const desktop=isDesktop();
  const [consentAccepted,setConsentAccepted]=useState(!desktop);
  const runtime=useRuntimeTasks(desktop&&consentAccepted);
  const xuexitongRuntime=useXuexitongRuntimeTask(desktop&&consentAccepted&&platforms.xuexitong.status==="connected")??{task:null,refresh:async()=>{}};
  const allRuntimeTasks=useMemo(
    ()=>xuexitongRuntime.task?[...runtime.tasks,xuexitongRuntime.task]:runtime.tasks,
    [runtime.tasks,xuexitongRuntime.task]
  );
  const refreshAllRuntime=useCallback(async()=>{
    await Promise.all([runtime.refresh(),xuexitongRuntime.refresh()]);
  },[runtime.refresh,xuexitongRuntime.refresh]);
  // Restore only an explicitly enabled read-only U校园 progress check after
  // StudyFlow restarts. The backend persists a scoped checkpoint and rate-limits
  // GET requests; this never resumes fabricated playback or sends heartbeats.
  // Stops automatic ticks on 401/403/session expiry and pauses while hidden.
  useEffect(()=>{
    if(!desktop||!consentAccepted)return;
    let live=true;
    let inFlight=false;
    let stoppedByAuthOrDisabled=false;
    let lastTickAt=0;
    const stopStates=new Set([
      "UCAMPUS_CONTENT_AUTH_REJECTED",
      "UCAMPUS_CONTENT_ACCESS_DENIED",
      "UCAMPUS_SESSION_EXPIRED",
      "UCAMPUS_SESSION_MISSING",
      "account_changed",
    ]);
    const tick=async(ignoreHidden=false)=>{
      if(!live||inFlight||stoppedByAuthOrDisabled)return;
      if(!ignoreHidden&&typeof document!=="undefined"&&document.hidden)return;
      inFlight=true;
      lastTickAt=Date.now();
      try{
        const status=await request<UCampusMonitorStatus>({operation:"ucampus.monitor.tick"});
        if(status&&(!status.enabled||stopStates.has(status.state))){
          stoppedByAuthOrDisabled=true;
        }
      }
      catch{/* Fail closed; do not infer progress from a failed readback. */}
      finally{inFlight=false;}
    };
    void tick(true);
    const timer=typeof window.setInterval==="function"
      ?window.setInterval(()=>void tick(false),90_000):null;
    const onVisibility=()=>{
      if(typeof document!=="undefined"&&!document.hidden&&Date.now()-lastTickAt>=60_000){
        void tick(false);
      }
    };
    if(typeof document!=="undefined"&&typeof document.addEventListener==="function"){
      document.addEventListener("visibilitychange",onVisibility);
    }
    return()=>{
      live=false;
      if(timer!==null&&typeof window.clearInterval==="function")window.clearInterval(timer);
      if(typeof document!=="undefined"&&typeof document.removeEventListener==="function"){
        document.removeEventListener("visibilitychange",onVisibility);
      }
    };
  },[desktop,consentAccepted,platforms.ucampus.status,statusCheckRevision]);

  const releaseChangelog=useReleaseChangelog(desktop,consentAccepted);
  const yuketangRun=runtime.tasks.find(task=>task.runner==="yuketang"&&!task.unavailable);
  const yuketangRunId=yuketangRun?.runId??"";
  const yuketangRunState=yuketangRun?.state??"idle";
  const [yuketangObservedSlots,setYuketangObservedSlots]=useState<{runId:string;slots:ObservedSlots}|null>(null);
  const yuketangCourseId=(selectedCourse?.platform==="yuketang"&&!selectedCourse.stale?selectedCourse.course_id:null)
    ??platforms.yuketang.courses.find(course=>!course.stale)?.course_id??"";
  const playbackObservations=useRef({
    runId:"",seen:new Map<string,{at:number;signature:string;finalChecks:number}>()
  });

  // Playback is observed at app scope, so navigating away does not break sync.
  // Real progress is verified through the bounded single-video server read.
  // Never count the legacy executor's local percentage as a confirmed result.
  useEffect(()=>{
    if(!desktop||!consentAccepted||platforms.yuketang.status!=="connected"||
       scopeDirty||!yuketangRunId||!yuketangCourseId||
       !["running","exited","stopped"].includes(yuketangRunState))return;
    if(playbackObservations.current.runId!==yuketangRunId){
      playbackObservations.current={runId:yuketangRunId,seen:new Map()};
    }
    const observed=playbackObservations.current.seen;
    let live=true;
    let inFlight=false;
    const check=async()=>{
      if(!live||inFlight)return;
      inFlight=true;
      try{
        const snapshot=await getYuketangLiveProgress(yuketangRunId);
        if(!live)return;
        const slots=observeYuketangSlots(snapshot);
        setYuketangObservedSlots(previous=>{
          if(!slots||yuketangRunState!=="running")return null;
          return previous?.runId===yuketangRunId&&JSON.stringify(previous.slots)===JSON.stringify(slots)?previous:{runId:yuketangRunId,slots};
        });
        if(!snapshot.available||!Array.isArray(snapshot.video_tasks))return;
        const now=Date.now();
        for(const video of snapshot.video_tasks){
          if(!video||(!video.name&&!video.leaf_id)||!Number.isInteger(video.video_index)||
             !["watching","completed","skipped"].includes(video.state))continue;
          const key=video.video_index+":"+(video.leaf_id||video.name||"");
          const signature=[video.state,video.server_source,video.server_percent].join(":");
          const last=observed.get(key);
          // After a completed/skipped worker, allow up to three bounded server
          // checks. The server may publish the final rate after the worker exits.
          // This is one-video read-only verification, never another full scan.
          const terminal=video.state==="completed"||video.state==="skipped";
          if(terminal&&(last?.finalChecks??0)>=3)continue;
          const final=terminal&&last?.signature!==signature;
          if(!final&&last&&now-last.at<30_000)continue;
          observed.set(key,{at:now,signature,
            finalChecks:terminal?(last?.finalChecks??0)+1:0});
          void verifyYuketangPlayedVideo(yuketangCourseId,video.name??"",{
            desktop:true,connected:true,scopeDirty:false
          },final,video.leaf_id);
        }
      }catch{
        if(live)setYuketangObservedSlots(null);
        // No progress update is displayed without a successful server query.
      }finally{inFlight=false;}
    };
    void check();
    // Keep the single-video observer briefly after a task exits so delayed
    // server confirmation is not stranded at the first post-playback result.
    const timer=window.setInterval(()=>void check(),10_000);
    const expiry=yuketangRunState==="running"?null
      :window.setTimeout(()=>window.clearInterval(timer),65_000);
    return ()=>{
      live=false;
      window.clearInterval(timer);
      if(expiry!==null)window.clearTimeout(expiry);
    };
  },[desktop,consentAccepted,platforms.yuketang.status,scopeDirty,
     yuketangCourseId,yuketangRunId,yuketangRunState]);
  const recordEvent=useCallback((platform:string,action:string,result:EventResult,detail:string,context:EventContext={})=>{
    const item:ActivityEntry={
      id:Date.now().toString(36)+"-"+Math.random().toString(36).slice(2,7),
      at:new Date().toISOString(),platform,action,result,detail,...cleanContext(context)
    };
    setActivity(previous=>{
      const next=[item,...previous].slice(0,100);
      try{window.localStorage.setItem(ACTIVITY_KEY,JSON.stringify(next));}
      catch{/* Activity history is best-effort and contains no credentials. */}
      return next;
    });
  },[]);
  const handleStopRuntimeTask=useCallback(async(task:RuntimeTask)=>{
    try{
      await stopRuntime(task);
      recordEvent(platformNames[task.platform],"停止运行任务","success",runnerNames[task.runner]+" 已停止",{runner:task.runner,courseId:task.courseId??undefined,runId:task.runId??undefined});
      await refreshAllRuntime();
    }catch(error){
      setNotice(friendlyBridgeError(error));
    }
  },[recordEvent,refreshAllRuntime]);
  const handleTogglePauseRuntimeTask=useCallback(async(task:RuntimeTask)=>{
    try{
      await togglePauseXuexitongRuntime(task);
      recordEvent("学习通",task.paused?"恢复运行任务":"暂停运行任务","success",runnerNames[task.runner]+(task.paused?" 已恢复":" 已暂停"),{runner:task.runner,courseId:task.courseId??undefined,runId:task.runId??undefined});
      await refreshAllRuntime();
    }catch(error){
      setNotice(friendlyBridgeError(error));
    }
  },[recordEvent,refreshAllRuntime]);

  const zhidaoCourseRunning=runtime.tasks.some(task=>
    task.runner==="zhs"&&task.state==="running"&&!task.unavailable&&
    (!task.courseId||task.courseId===autoVerify.courseId));
  const autoVerifyError=useZhidaoAutoVerify({
    desktop:desktop&&consentAccepted,
    connected:platforms.zhidao.status==="connected"&&platforms.zhidao.courses.some(
      item=>item.course_id===autoVerify.courseId&&!item.stale),
    enabled:autoVerify.enabled,
    courseId:autoVerify.courseId,
    running:zhidaoCourseRunning,
    onSnapshot:snapshot=>setPlatforms(previous=>({
      ...previous,zhidao:{...previous.zhidao,
        courses:mergeZhidaoEvidence(previous.zhidao.courses,snapshot.courses)}
    }))
  });

  function configureAutoVerify(courseId:string,enabled:boolean){
    if(!courseId)return;
    setAutoVerify(previous=>({
      courseId,enabled,preferences:{...previous.preferences,[courseId]:enabled}
    }));
  }
  const toggleFavoriteCourse=useCallback((course:Course)=>{
    const key=favoriteCourseKey(course);
    setFavoriteCourseIds(previous=>previous.includes(key)
      ?previous.filter(item=>item!==key):[...previous,key]);
  },[]);

  const courses=useMemo(()=>Object.values(platforms).flatMap(item=>item.courses),[platforms]);
  const commandCourses=useMemo(()=>{
    const commandCourses=courses.filter(course=>!course.stale&&platforms[course.platform].status==="connected");
    return {
      options:commandCourses.map(course=>({id:favoriteCourseKey(course),title:course.title,platform:course.platform})),
      byId:new Map(commandCourses.map(course=>[favoriteCourseKey(course),course]))
    };
  },[courses,platforms]);
  const favoriteCourses=useMemo(()=>{
    const ids=new Set(favoriteCourseIds);
    const items=courses.filter(course=>!course.stale&&ids.has(favoriteCourseKey(course)));
    return {
      options:items.map(course=>({id:favoriteCourseKey(course),title:course.title})),
      byId:new Map(items.map(course=>[favoriteCourseKey(course),course]))
    };
  },[courses,favoriteCourseIds]);
  const yuketangSummaries=useMemo(()=>{
    const results:Record<string,YuketangVideoSummary>={};
    for(const course of platforms.yuketang.courses){
      const summary=getYuketangVideoSummary(course.course_id);
      if(summary)results[course.course_id]=summary;
    }
    return results;
  },[platforms.yuketang.courses,yuketangRevision]);
  // First visit verifies the real classroom videos even without selecting a course.
  // Subsequent visits share the in-session cache rather than rescanning.
  useEffect(()=>{
    if(page!=="platform-yuketang"||!desktop||!consentAccepted||
       platforms.yuketang.status!=="connected"||scopeDirty||
       syncFeedback.yuketang.phase==="syncing")return;
    for(const course of platforms.yuketang.courses){
      if(!course.stale)void verifyYuketangCourse(course.course_id,{desktop,connected:true,scopeDirty:false});
    }
  },[page,desktop,consentAccepted,platforms.yuketang.status,
    platforms.yuketang.courses,scopeDirty,syncFeedback.yuketang.phase]);
  const verifiedCourses=useMemo(()=>courses.filter(course=>
    !course.stale&&(course.platform==="yuketang"
      ?courseMetric(course,yuketangSummaries[course.course_id]).percent!==null
      :course.progress_evidence==="server_verified"&&typeof course.verified_at==="string"&&
       course.verified_at.length>0&&course.progress_percent!==null)
  ),[courses,yuketangSummaries]);
  const refresh=useCallback(async()=>{
    if(!desktop)return;
    const requestRevision=++statusRequestRevision.current;
    lastStatusCheckAt.current=Date.now();
    setBusy("status");setNotice("");setStatusCheckFailed(false);
    try{
      const statuses=await fetchStatuses();
      if(requestRevision!==statusRequestRevision.current)return;
      // A signed-out platform must invalidate older asynchronous course responses.
      for(const status of statuses){
        if(platformInfo(status.platform)&&status.status!=="connected"){
          invalidateCourseSync(syncCheckpoints.current[status.platform]);
          if(status.platform==="yuketang")resetYuketangVerification();
          if(status.platform==="ucampus")resetUCampusVerificationCache();
        }
      }
      setSyncFeedback(previous=>{
        const next={...previous};
        for(const status of statuses){
          if(platformInfo(status.platform)&&status.status!=="connected"){
            next[status.platform]={phase:"idle",error:""};
          }
        }
        return next;
      });
      setPlatforms(previous=>{
        const next={...previous};
        for(const status of statuses){
          if(!platformInfo(status.platform))continue;
          next[status.platform]={...status,courses:status.status==="connected"&&previous[status.platform].status==="connected"?previous[status.platform].courses:[]};
        }
        return next;
      });
      setPlatformLoginExpanded(previous=>{
        const next={...previous};
        for(const status of statuses){if(platformInfo(status.platform)&&status.status!=="connected")next[status.platform]=false;}
        return next;
      });
      setStatusCheckRevision(previous=>previous+1);
      recordEvent("系统","检测平台连接","success","已读取平台真实登录状态");
    }catch(error){
      if(requestRevision!==statusRequestRevision.current)return;
      const message=friendlyBridgeError(error);
      setStatusCheckFailed(true);setNotice(message);recordEvent("系统","检测平台连接","warning",message);
    }finally{
      if(requestRevision===statusRequestRevision.current)setBusy("");
    }
  },[desktop,recordEvent]);

  useEffect(()=>{
    if(!consentAccepted||initialized.current)return;
    initialized.current=true;
    void refresh();
    if(desktop){
      const revision=configurationRevision.current;
      void request<YuketangScope>({operation:"yuketang.scope.get"}).then(scope=>{
        if(revision!==configurationRevision.current||typeof scope.classroom_id!=="string"||typeof scope.university_id!=="string")return;
        setConfig(previous=>({...previous,classroom_id:scope.classroom_id,university_id:scope.university_id}));
        setHasYuketangSession(scope.has_session===true);setHasYuketangSign(scope.has_sign===true);
      }).catch(()=>{});
    }
  },[refresh,consentAccepted]);

  function updateVerifiedZhidaoCourse(course:Course) {
    if (course.platform !== "zhidao") return;
    setPlatforms(previous=>({
      ...previous,zhidao:{
        ...previous.zhidao,
        courses:mergeZhidaoEvidence(previous.zhidao.courses,previous.zhidao.courses.map(item=>
          item.platform==="zhidao"&&item.course_id===course.course_id?course:item))
      }
    }));
  }

  const sync=useCallback(async(platform:Platform,manual=false)=>{
    if(!desktop||!consentAccepted||!platformInfo(platform))return;
    if(platformsRef.current[platform].status!=="connected")return;
    if(!manual&&typeof document!=="undefined"&&document.hidden)return;
    const checkpoint=syncCheckpoints.current[platform];
    if(!shouldStartCourseSync(checkpoint,Date.now(),manual))return;
    const name=platformNames[platform]??platform;
    const epoch=checkpoint.epoch;
    checkpoint.inFlight=true;
    checkpoint.lastAttempt=Date.now();
    setSyncFeedback(previous=>({...previous,[platform]:{phase:"syncing",error:""}}));
    if(manual){setBusy(platform);setNotice("");}
    try{
      const list=await fetchCoursesFromDesktop(platform);
      if(checkpoint.epoch!==epoch||platformsRef.current[platform].status!=="connected")return;
      checkpoint.lastSuccess=Date.now();
      setPlatforms(previous=>({...previous,[platform]:{...previous[platform],
        courses:platform==="zhidao"?mergeZhidaoEvidence(previous.zhidao.courses,list):list}}));
      setSyncFeedback(previous=>({...previous,[platform]:{phase:"synced",error:""}}));
      if(manual)setNotice(name+"已同步 "+list.length+" 门真实课程");
      recordEvent(name,manual?"同步课程":"自动同步课程","success","读取到 "+list.length+" 门真实课程");
    }catch(error){
      if(checkpoint.epoch!==epoch)return;
      const message=friendlyBridgeError(error);
      setSyncFeedback(previous=>({...previous,[platform]:{phase:"failed",error:message}}));
      if(manual)setNotice(message);
      recordEvent(name,manual?"同步课程":"自动同步课程","warning",message);
    }finally{
      if(checkpoint.epoch===epoch)checkpoint.inFlight=false;
      // Even a superseded manual request must release its own button lock.
      if(manual)setBusy(previous=>previous===platform?"":previous);
    }
  },[desktop,consentAccepted,recordEvent]);

  // Startup/status recheck: load both connected platforms. Entering or focusing
  // a platform only refreshes stale data; the gate prevents duplicate requests.
  const lastObservedStatusCheck=useRef(0);
  useEffect(()=>{
    if(!desktop||!consentAccepted)return;
    const newStatusCheck=statusCheckRevision!==lastObservedStatusCheck.current;
    lastObservedStatusCheck.current=statusCheckRevision;
    for(const platform of ["zhidao","yuketang","xuexitong","ucampus"] as const){
      if(platforms[platform].status!=="connected")continue;
      if(newStatusCheck||page==="platform-"+platform)void sync(platform);
    }
  },[desktop,consentAccepted,page,platforms.zhidao.status,platforms.yuketang.status,platforms.xuexitong.status,platforms.ucampus.status,statusCheckRevision,sync]);

  // Laptop sleep/overnight use may preserve an old UI "connected" flag.
  // Recheck the real session on wake before relying on cached course progress.
  // This does not start playback, mutate login data or submit study records.
  useEffect(()=>{
    if(!desktop||!consentAccepted||typeof window.addEventListener!=="function")return;
    const onWake=()=>{
      if(Date.now()-lastStatusCheckAt.current>=5*60*1000)void refresh();
    };
    window.addEventListener("focus",onWake);
    return ()=>window.removeEventListener("focus",onWake);
  },[desktop,consentAccepted,refresh]);

  useEffect(()=>{
    if(!desktop||!consentAccepted||typeof window.addEventListener!=="function")return;
    const onFocus=()=>{
      if(typeof document!=="undefined"&&document.hidden)return;
      const platform=page==="platform-zhidao"?"zhidao":page==="platform-yuketang"?"yuketang":page==="platform-xuexitong"?"xuexitong":page==="platform-ucampus"?"ucampus":null;
      if(platform&&platformsRef.current[platform].status==="connected")void sync(platform);
    };
    window.addEventListener("focus",onFocus);
    if(typeof document!=="undefined"&&typeof document.addEventListener==="function"){
      document.addEventListener("visibilitychange",onFocus);
    }
    return ()=>{
      window.removeEventListener("focus",onFocus);
      if(typeof document!=="undefined"&&typeof document.removeEventListener==="function"){
        document.removeEventListener("visibilitychange",onFocus);
      }
    };
  },[desktop,consentAccepted,page,sync]);

  async function clear(){
    setBusy("clear");setNotice("");
    try{
      await request<{cleared:boolean}>({operation:"yuketang.clear"});
      invalidatePlatform("yuketang",true);
      configurationRevision.current++;
      setConfig(emptyConfiguration);setScopeDirty(false);setSignDirty(false);setHasYuketangSession(false);setHasYuketangSign(false);setClearDialogOpen(false);
      await refresh();
      setNotice("已清除学序保存的雨课堂凭据；原版客户端不受影响。");
      recordEvent("雨课堂","退出并清除凭据","success","已清除学序凭据");
    }catch(error){
      const message=friendlyBridgeError(error);
      setNotice(message);recordEvent("雨课堂","清除凭据","warning",message);
    }finally{setBusy("");}
  }

  async function showVideos(){
    setBusy("videos");setNotice("");
    try{
      const result=await request<Video[]>({operation:"videos.list",platform:"yuketang"});
      setVideos(result);
      setNotice(result.length===0?"未读取到章节视频，请检查当前课堂配置。":"已读取 "+result.length+" 条章节视频信息");
      recordEvent("雨课堂","读取章节视频","success","读取到 "+result.length+" 条元数据");
    }catch(error){
      const message=friendlyBridgeError(error);
      setNotice(message);recordEvent("雨课堂","读取章节视频","warning",message);
    }finally{setBusy("");}
  }

  function openPlatformAccount(platform:Platform){
    if(platform==="yuketang")setYuketangScopeOpen(false);
    setPlatformAccountIntent("reauth");
    enterCourses(platform);
    setPlatformLoginExpanded(previous=>({...previous,[platform]:platforms[platform].status==="connected"}));
  }
  function enterCourses(platform:Platform){
    setZhsCourseSettingsOpen(false);
    setYuketangCourseSettingsOpen(false);
    setCourseLogsOpen(false);
    setPage("platform-"+platform as Page);
  }

  function goPlatform(platform:Platform,openLogin=false){
    if(openLogin)openPlatformAccount(platform);
    else enterCourses(platform);
  }

  function updateConfiguration(field:keyof Config,value:string){
    resetYuketangVerification();
    configurationRevision.current++;
    setConfig(previous=>({...previous,[field]:value}));
    if(field==="classroom_id"||field==="university_id"||field==="sign"){setVideos([]);setScopeDirty(true);}
    if(field==="sign")setSignDirty(true);
  }
  const inspectCourse=useCallback(function inspectCourse(course:Course){
    if(course.platform==="zhidao"){
      setAutoVerify(previous=>previous.courseId===course.course_id?previous:{
        ...previous,courseId:course.course_id,
        enabled:previous.preferences[course.course_id]??true
      });
    }
    setZhsCourseSettingsOpen(false);
    setYuketangCourseSettingsOpen(false);
    setPlatformLoginExpanded(previous=>({...previous,[course.platform]:false}));
    setCourseLogsOpen(false);setSelectedCourse(course);setPage("platform-"+course.platform as Page);
  },[]);
  function renderPlatformLogin(platform:Platform,mode:"auth"|"reauth"|"logout"){
    if(platform==="zhidao")return <>{mode!=="logout"&&<ZhidaoLoginPanel desktop={desktop} busy={Boolean(busy)} dark={dark}
      onQrVerified={()=>{invalidatePlatform("zhidao");recordEvent("知到","扫码登录","success","知到服务端验证通过");void refresh().then(()=>setNotice(previous=>previous||"知到登录已通过服务端核验。"));}}
      onImported={()=>{invalidatePlatform("zhidao");recordEvent("知到","导入 Cookie","success","服务器已确认会话");void refresh();}}/>}
      {mode!=="auth"&&<ZhidaoAccountTools desktop={desktop} dark={dark} onDataChanged={()=>{invalidatePlatform("zhidao",true);void refresh();}}/>}</>;
    if(platform==="yuketang")return <YuketangLoginPanel config={config}
      desktop={desktop} busy={Boolean(busy)}
      onChange={updateConfiguration}
      onSubmit={()=>void configureFromPanel()} mode={mode}
      onClear={()=>setClearDialogOpen(true)}
      scopeOpen={yuketangScopeOpen} onScopeOpenChange={setYuketangScopeOpen}
      scopeContent={mode==="reauth"?<YuketangContentPanel config={config} videos={videos} desktop={desktop}
        busy={Boolean(busy)} connected={platforms.yuketang.status==="connected"}
        dirty={scopeDirty} hasSession={hasYuketangSession} hasSign={hasYuketangSign}
        onChange={updateConfiguration} onSave={()=>void saveYuketangScope()}
        onShowVideos={()=>void showVideos()}/>:undefined}/>;
    if(platform==="xuexitong")return <XuexitongLoginPanel desktop={desktop} mode={mode} onConnected={()=>{invalidatePlatform("xuexitong",true);void refresh();}}/>;
    if(platform==="ucampus")return <UCampusLoginPanel desktop={desktop} mode={mode} onChanged={()=>{invalidatePlatform("ucampus",true);void refresh();}}/>;
    return null;
  }

  const renderPlatforms=(compact=false)=> <PlatformOverview compact={compact} platforms={platforms} desktop={desktop} busy={Boolean(busy)}
    syncing={{zhidao:syncFeedback.zhidao.phase==="syncing",yuketang:syncFeedback.yuketang.phase==="syncing",xuexitong:syncFeedback.xuexitong.phase==="syncing",ucampus:syncFeedback.ucampus.phase==="syncing"}}
    onRefresh={()=>void refresh()} onSync={platform=>void sync(platform,true)}
    onLogin={platform=>goPlatform(platform,true)} onEnterCourses={enterCourses}/>;

  const renderPlatformDetail=(platform:Platform)=>{
    const definition=platformInfo(platform);
    if(!definition)return null;
    const state=platforms[platform];
    const accountContent=renderPlatformLogin(platform,state.status!=="connected"?"auth":platformAccountIntent==="logout"?"logout":"reauth");
    // Only verified connections enter the course workspace.
    if(state.status!=="connected")return <PlatformAuthView key={platform} definition={definition}
      state={state} checking={busy==="status"} checkFailed={statusCheckFailed}
      desktop={desktop} onRetry={()=>void refresh()}>{accountContent}</PlatformAuthView>;
    const selected=activeSelectedCourse?.platform===platform?activeSelectedCourse:null;
    const hasCourseData=platforms[platform].courses.length>0;
    return <div className={"sf-platform-workspace sf-platform-workspace-2030"+(!hasCourseData?" sf-platform-workspace-empty":"")}>
      {hasCourseData&&platform==="zhidao"&&<div className="sf-zhidao-mode-bar">
        <div className="sf-zhidao-mode-switch" role="tablist" aria-label="知到学习模式">
          <button type="button" role="tab" aria-selected={zhidaoWorkspaceMode==="video"} className={zhidaoWorkspaceMode==="video"?"is-active":""} onClick={()=>setZhidaoWorkspaceMode("video")}>视频播放与 ZHS 并发</button>
          <button type="button" role="tab" aria-selected={zhidaoWorkspaceMode==="mastery"} className={zhidaoWorkspaceMode==="mastery"?"is-active":""} onClick={()=>setZhidaoWorkspaceMode("mastery")}>AI 自动掌握度</button>
        </div>
      </div>}
      {hasCourseData
        ?<div className="sf-platform-split">
          {renderCourses(platform)}
          <div className="sf-platform-detail-stage">
            {selected?renderCourseWorkspace(selected):<div className="sf-t1 sf-platform-select-hint"><h2>选择课程</h2><p>从左侧课程列表选择课程，查看章节、学习记录及相关设置。</p></div>}
          </div>
        </div>
        :<div className="sf-platform-empty-layout">{renderCourses(platform)}</div>}
      <SettingsDialog open={platformLoginExpanded[platform]} dark={dark}
        title={platformAccountIntent==="logout"?"退出登录":"重新登录 · 账号与连接"} kicker={platformNames[platform]}
        onClose={()=>setPlatformLoginExpanded(previous=>({...previous,[platform]:false}))}
        footer={<><span className="sf-course-settings-draft-note">登录会话由学序安全保存在本机。</span>
          <button type="button" className="primary" onClick={()=>setPlatformLoginExpanded(previous=>({...previous,[platform]:false}))}>完成</button></>}>
        {platformAccountIntent==="logout"&&<p className="sf-muted" role="note">请使用下方对应平台的退出或清除学序凭据操作。确认完成前，当前登录状态不会改变。</p>}
        {accountContent}
      </SettingsDialog>
    </div>;
  };

  async function configureFromPanel(){
    const issues=yuketangScopeIssues(config);
    if(issues.length){
      setNotice("雨课堂会话尚未保存："+issues.join("；")+"。请先填写课堂 ID、学校 ID，再保存会话。");return;
    }
    setBusy("configure");setNotice("");
    try{
      await request<{saved:boolean}>({operation:"yuketang.configure",configuration:config});
      invalidatePlatform("yuketang");
      configurationRevision.current++;
      setHasYuketangSession(true);setHasYuketangSign(Boolean(config.sign));setSignDirty(false);
      setConfig(previous=>({...previous,session_id:"",csrf_token:"",sign:""}));
      recordEvent("雨课堂","保存登录会话","success","会话已使用 Windows DPAPI 加密并保存在本机");
      setScopeDirty(false);
      await refresh();
      setNotice("雨课堂会话已保存；连接验证通过后会自动同步真实课程。");
    }catch(error){
      const message=friendlyBridgeError(error);
      setNotice(message);recordEvent("雨课堂","保存登录会话","warning",message);
    }finally{setBusy("");}
  }

  async function saveYuketangScope(){
    setBusy("scope");setNotice("");
    try{
      const saved=await request<YuketangScope>({operation:"yuketang.scope.save",scope:{
        classroom_id:config.classroom_id,university_id:config.university_id,...(signDirty?{sign:config.sign}:{})
      }});
      configurationRevision.current++;
      invalidatePlatform("yuketang",true);
      setConfig(previous=>({...previous,classroom_id:saved.classroom_id,university_id:saved.university_id,sign:""}));
      setHasYuketangSession(saved.has_session);setHasYuketangSign(saved.has_sign);setSignDirty(false);setScopeDirty(false);
      recordEvent("雨课堂","保存课堂范围","success","已保存课堂范围并保留登录凭据");
      await refresh();setNotice("课堂范围已保存，将自动同步当前课程；也可读取章节视频。");
    }catch(error){setNotice(friendlyBridgeError(error));}
    finally{setBusy("");}
  }

  function invalidatePlatform(platform:Platform, resetStatus = false){
    invalidateCourseSync(syncCheckpoints.current[platform]);
    if(platform==="yuketang")resetYuketangVerification();
    if(platform==="ucampus")resetUCampusVerificationCache();
    setSyncFeedback(previous=>({...previous,[platform]:{phase:"idle",error:""}}));
    setPlatforms(previous=>({...previous,[platform]:resetStatus
      ?initialPlatforms[platform]
      :{...previous[platform],courses:[]}}));
    setSelectedCourse(previous=>previous?.platform===platform?null:previous);
    if(platform==="yuketang")setVideos([]);
  }

  const renderCourseWorkspace=(course:Course)=>{
    const updateCourses=(list:Course[])=>setPlatforms(previous=>({...previous,[course.platform]:{
      ...previous[course.platform],courses:course.platform==="zhidao"
        ?mergeZhidaoEvidence(previous.zhidao.courses,list):list}}));
    const catalogOnly=course.platform==="xuexitong"||course.platform==="ucampus";
    const showMastery=course.platform==="zhidao";
    const courseSummary=course.platform==="yuketang"?yuketangSummaries[course.course_id]:undefined;
    const metric=courseMetric(course,courseSummary);
    const zhsRun=course.platform==="zhidao"?runtime.tasks.find(task=>task.runner==="zhs"&&
      task.platform===course.platform&&task.courseId===course.course_id&&task.runId&&task.state==="running"&&!task.unavailable):undefined;
    const sentPct=zhsRun?.localVideoPct??null;
    const xxtProgress=course.platform==="xuexitong"&&xuexitongCourseProgress?.courseId===course.course_id
      ?xuexitongCourseProgress.record:null;
    const completedUnits=courseSummary?.complete&&!course.stale?courseSummary.completed:undefined;
    const totalUnits=courseSummary?.complete&&!course.stale?courseSummary.total:undefined;
    const progressTone=course.platform==="ucampus"
      ?"readonly"
      :metric.status==="cached"
        ?"warn"
        :metric.status==="verified"&&metric.percent===100
          ?"done"
          :"default";
    return <PlatformCourseWorkspace course={course}>
      {showMastery&&zhidaoWorkspaceMode==="mastery"
        ?course.course_type==="ai"
          ?<div className="sf-mastery-workspace-layout" aria-label="AI 掌握度双栏工作台">
            <Suspense fallback={<div className="sf-lazy-workspace-fallback" role="status">正在加载掌握度面板…</div>}>
              <MasteryPanel key={"mastery:"+course.course_id} courseKey={course.course_id} courseTitle={course.title} desktop={desktop}/>
            </Suspense>
            <Suspense fallback={<div className="sf-lazy-workspace-fallback" role="status">正在加载自动掌握度工具…</div>}>
              <MasteryAutoPanel key={"mastery-auto:"+course.course_id} courseKey={course.course_id} desktop={desktop}/>
            </Suspense>
          </div>
          :<div className="sf-mastery-workspace-empty" role="status">
            <h3>当前课程没有 AI 掌握度练习</h3>
            <p>当前课程类型为共享课，未返回 AI 掌握度知识点目录。不会将共享课误判为 AI 课程或提交练习。</p>
            <button type="button" className="secondary" onClick={()=>setZhidaoWorkspaceMode("video")}>返回视频学习</button>
          </div>
        :<>
      <div className="sf-course-detail-topline">
        <div className="sf-course-context">
          <button className="secondary sf-course-back" type="button" onClick={()=>{
            setZhsCourseSettingsOpen(false);setYuketangCourseSettingsOpen(false);setCourseLogsOpen(false);
            setSelectedCourse(null);
          }}><ArrowLeft size={15}/>打开课程列表</button>
          <div className="sf-course-title-block">
            <h2 title={course.title}>{course.title}</h2>
            <div className="sf-course-context-meta">
              <span className={"sf-course-evidence-chip is-"+(xxtProgress?"verified":metric.status)}>
                {xxtProgress?"平台已读取":metric.evidenceLabel}</span>
              <span>{course.course_type==="ai"?"智慧课程":course.course_type==="shared"?"共享课程":platformNames[course.platform]}</span>
              {course.platform==="xuexitong"&&<span className="sf-xxt-header-status" ref={setXuexitongHeaderStatus}/>}
            </div>
          </div>
        </div>
        <div className="sf-course-top-actions">
          <button className="secondary sf-course-settings-action" type="button"
            aria-expanded={course.platform==="yuketang"?yuketangCourseSettingsOpen:zhsCourseSettingsOpen}
            onClick={()=>{
              setCourseLogsOpen(false);
              if(course.platform!=="yuketang"){
                setYuketangCourseSettingsOpen(false);
                setZhsCourseSettingsOpen(true);
              }else{
                setYuketangCourseSettingsOpen(true);
              }
            }}>
            <SlidersHorizontal size={15}/>{course.platform==="ucampus"?"本课监控":"本课设置"}
          </button>
          <button className="secondary sf-course-logs-action" type="button"
            onClick={()=>{setCourseLogsOpen(true);}}>日志与诊断</button>
          <span className="sf-course-header-run-slot" ref={setHeaderRunSlot}/>
        </div>
      </div>
      {course.platform==="xuexitong"?xxtProgress&&<div className="sf-course-progress-evidence" aria-label="当前课程进度">
        <DualTrackProgressBar confirmedPct={Math.floor(xxtProgress.completed*100/xxtProgress.total)} sentPct={null}
          metricLabel="平台任务点进度" completedUnits={xxtProgress.completed} totalUnits={xxtProgress.total} unitLabel="任务点"
          tone={xxtProgress.completed===xxtProgress.total?"done":"readonly"}/>
      </div>:<div className="sf-course-progress-evidence" aria-label="当前课程进度">
        <DualTrackProgressBar confirmedPct={metric.percent} sentPct={sentPct} sentLabel="当前资源本机进度"
          metricLabel={metric.label} lastSyncAt={metric.verifiedAt??undefined}
          completedUnits={completedUnits} totalUnits={totalUnits} tone={progressTone}/>
        <p className="sf-course-progress-note">{metric.detail}</p>
      </div>}
      <section className="sf-course-playback-stage" aria-label={catalogOnly?"任务模块状态":"播放控制"}>
        <div className="sf-course-runtime-area">
          {course.platform==="zhidao"?<>
            <LegacyPlaybackPanel platform="zhidao" key={"zhs:"+course.course_id} dark={dark} courses={platforms.zhidao.courses} courseId={course.course_id} detailMode
                headerActionSlot={headerRunSlot}
                diagnosticsSlot={xuexitongDiagnosticsSlot}
                onOpenDiagnostics={()=>setCourseLogsOpen(true)}
                serverVerifySection={course.platform==="zhidao"&&<ZhidaoProgressPanel key={"server:"+course.course_id} courses={platforms.zhidao.courses} desktop={desktop} connected={platforms.zhidao.status==="connected"} onCoursesUpdated={updateCourses} courseId={course.course_id} courseTitle={course.title} detailMode
                  autoVerifyCourseId={autoVerify.courseId} autoVerifyEnabled={autoVerify.enabled} autoVerifyError={autoVerifyError}
                  onAutoVerifyChange={configureAutoVerify}
                  onEvent={(action,result,detail,context)=>recordEvent("知到",action,result,detail,context)}/>}
                courseSettingsOpen={zhsCourseSettingsOpen}
                onCourseSettingsClose={()=>setZhsCourseSettingsOpen(false)}
                onCourseVerified={updateVerifiedZhidaoCourse} desktop={desktop} connected={platforms.zhidao.status==="connected"} events={activity} onOpenTasks={()=>openEngineTab("tasks")}
                onEvent={(action,result,detail,context)=>recordEvent("知到",action,result,detail,context)}/>
          </>:course.platform==="ucampus"?<>
            <UCampusProgressVerifyPanel course={course} desktop={desktop}
              headerActionSlot={headerRunSlot}
              diagnosticsSlot={xuexitongDiagnosticsSlot}
              onOpenDiagnostics={()=>setCourseLogsOpen(true)}/>
          </>:course.platform==="xuexitong"?<>
            <XuexitongHeartbeatPanel course={course} desktop={desktop} parametersOpen={zhsCourseSettingsOpen}
              headerActionSlot={headerRunSlot}
              compact headerStatusSlot={xuexitongHeaderStatus} diagnosticsSlot={xuexitongDiagnosticsSlot}
              selectedChapterIds={xuexitongSelection?.courseId===course.course_id?xuexitongSelection.chapterIds:null}
              onLiveChapters={captureXuexitongLive}
              onRunSettled={triggerXuexitongRefresh}
              onParametersClose={()=>setZhsCourseSettingsOpen(false)} dark={dark}/>
          </>:<>
            <YuketangTaskArea courses={platforms.yuketang.courses} view="player" detailMode
              headerActionSlot={headerRunSlot}
              diagnosticsSlot={xuexitongDiagnosticsSlot}
              onOpenDiagnostics={()=>setCourseLogsOpen(true)}
              desktop={desktop} connected={platforms.yuketang.status==="connected"&&!scopeDirty}
              events={activity}
              onEvent={(action,result,detail,context)=>recordEvent("雨课堂",action,result,detail,context)}/>
          </>}
        </div>
      </section>

      {course.platform==="zhidao"?<>
        <ZhidaoCourseDetailPanel key={"chapters:"+course.course_id} course={course} desktop={desktop} dark={dark}
            onCoursesUpdated={updateCourses}
            autoVerifyActive={autoVerify.enabled&&autoVerify.courseId===course.course_id&&
              platforms.zhidao.status==="connected"}/>

      </>:course.platform==="ucampus"?<>
        <UCampusCourseDetailPanel key={"ucampus-catalog:"+course.course_id} course={course} desktop={desktop} dark={dark}/>
      </>:course.platform==="xuexitong"?<>
        <XuexitongCourseDetailPanel key={"xuexitong-catalog:"+course.course_id} course={course} desktop={desktop} dark={dark}
          liveChapters={xuexitongLive?.courseId===course.course_id?xuexitongLive.chapters:undefined}
          refreshSignal={xuexitongRefreshSignal} settledChapterIds={xuexitongSettledChapters}
          onSelectionChange={handleXuexitongSelection}
          onCourseProgress={captureXuexitongCourseProgress}/>
      </>:<>
        <YuketangCourseDetailPanel key={"yuketang-catalog:"+course.course_id} course={course} desktop={desktop} dark={dark}
            connected={platforms.yuketang.status==="connected"} scopeDirty={scopeDirty}/>
      </>}
      {course.platform==="ucampus"&&<SettingsDialog open={zhsCourseSettingsOpen} dark={dark} drawer
        title="本课监控" kicker={"U校园 · "+course.title} onClose={()=>setZhsCourseSettingsOpen(false)}
        footer={<><span className="sf-course-settings-draft-note">仅显示只读监控信息</span>
          <button type="button" className="primary" onClick={()=>setZhsCourseSettingsOpen(false)}>完成</button></>}>
        <div className="sf-course-prototype-form">
          <section className="sf-course-setting-group" aria-label="当前课程监控信息">
            <div className="sf-course-setting-row">
              <div className="sf-course-setting-copy"><strong>只读监控模式</strong><small>课程进度以服务器返回为准</small></div>
              <span className="sf-course-readonly-status">仅读取状态</span>
            </div>
            <div className="sf-course-setting-row">
              <div className="sf-course-setting-copy"><strong>平台连接状态</strong><small>当前会话状态</small></div>
              <span className="sf-course-readonly-status">{({connected:"已连接",connecting:"连接中",not_connected:"未连接",error:"连接异常"} as const)[platforms.ucampus.status]}</span>
            </div>
            <div className="sf-course-setting-row">
              <div className="sf-course-setting-copy"><strong>服务器确认进度</strong><small>未核验或过期记录不显示为已确认</small></div>
              <span className="sf-course-readonly-value">{!course.stale&&course.progress_evidence==="server_verified"?formatPercent(course.progress_percent,"待核验"):"待核验"}</span>
            </div>
          </section>
          <p className="sf-course-settings-draft-note">详细单元状态及核验结果可在课程工作台查看。</p>
        </div>
      </SettingsDialog>}
      {course.platform==="yuketang"&&<SettingsDialog open={yuketangCourseSettingsOpen} dark={dark} drawer
        title="本课设置" kicker={"雨课堂 · "+course.title}
        onClose={()=>setYuketangCourseSettingsOpen(false)}
        footer={<><span className="sf-course-settings-draft-note">播放参数为平台默认配置；课堂阈值按当前课堂保存</span>
          <button type="button" className="secondary" onClick={()=>setYuketangCourseSettingsOpen(false)}>关闭</button></>}>
        <div className="sf-course-scope-note" role="note">
          <span>当前课堂范围可能包含其他课程。</span>
          <details><summary>范围说明</summary><p>当前范围与「{course.title}」不一定相同。请在雨课堂平台页的「课堂范围与章节内容」中核对。</p></details>
        </div>
        <YuketangTaskArea courses={platforms.yuketang.courses} view="settings" detailMode
          desktop={desktop} connected={platforms.yuketang.status==="connected"&&!scopeDirty}
          events={activity}
          onEvent={(action,result,detail,context)=>recordEvent("雨课堂",action,result,detail,context)}/>
      </SettingsDialog>}
      </>}
      <SettingsDialog open={courseLogsOpen} dark={dark} drawer title={course.title+" · 日志与诊断"}
        kicker={platformNames[course.platform]}
        onClose={()=>setCourseLogsOpen(false)}
        footer={<button className="secondary" type="button" onClick={()=>{setCourseLogsOpen(false);openEngineTab("logs");}}>
          查看完整操作日志
        </button>}>
        <div ref={setXuexitongDiagnosticsSlot}/>
        <ZhidaoActivityPanel embedded events={courseEvents(activity,course.platform,course.course_id)}/>
      </SettingsDialog>
    </PlatformCourseWorkspace>;
  };

  const platformWorkspace=headerPlatform?platforms[headerPlatform]:null;
  const activeSelectedCourse=platformWorkspace?.status==="connected"&&selectedCourse?.platform===headerPlatform
    ?selectedSessionCourse(platformWorkspace.courses,selectedCourse):null;
  useEffect(()=>{
    if(activeSelectedCourse)return;
    const wide=typeof window.matchMedia==="function"&&window.matchMedia("(min-width: 1024px)").matches;
    const preferred=wide&&consentAccepted&&headerPlatform&&platformWorkspace&&!runtime.loading
      ?defaultPlatformCourse(headerPlatform,platformWorkspace,runtime.tasks):null;
    if(preferred?.platform==="zhidao"){
      setAutoVerify(previous=>previous.courseId===preferred.course_id?previous:{
        ...previous,courseId:preferred.course_id,
        enabled:previous.preferences[preferred.course_id]??true
      });
    }
    setSelectedCourse(preferred);
  },[activeSelectedCourse,selectedCourse,consentAccepted,headerPlatform,platformWorkspace,runtime.loading,runtime.tasks]);
  useEffect(()=>{setZhidaoWorkspaceMode("video");},[activeSelectedCourse?.platform,activeSelectedCourse?.course_id]);

  const renderCourses=(platform:Platform)=> <PlatformCourseList platform={platform} state={platforms[platform]}
    checkingSession={busy==="status"} sessionCheckFailed={statusCheckFailed}
    query={courseQueries[platform]} feedback={syncFeedback[platform]} yuketangSummaries={yuketangSummaries}
    runtimeTasks={allRuntimeTasks} runtimeLoading={runtime.loading}
    favoriteCourseIds={favoriteCourseIds} onToggleFavorite={toggleFavoriteCourse}
    selectedCourseId={activeSelectedCourse?.platform===platform?activeSelectedCourse.course_id:undefined}
    onQueryChange={value=>setCourseQueries(previous=>({...previous,[platform]:value}))}
    onSync={()=>void sync(platform,true)}
    onOpenAccount={()=>{setPlatformAccountIntent("reauth");setPlatformLoginExpanded(previous=>({...previous,[platform]:true}));}}
    onLogout={()=>{setPlatformAccountIntent("logout");setPlatformLoginExpanded(previous=>({...previous,[platform]:true}));}}
    inspectCourse={inspectCourse}/>;

  const renderTasks=()=> <RuntimeTaskList loading={runtime.loading} tasks={allRuntimeTasks} courses={courses} events={activity} desktop={desktop} onRefresh={refreshAllRuntime} onInspect={inspectCourse}
    onEvent={(action,result,detail,context)=>recordEvent(context?.runner==="yuketang"?"雨课堂":context?.runner==="xuexitong"?"学习通":"知到",action,result,detail,context)}/>;
  const openEngineTab=(tab:"tasks"|"records"|"logs")=>{
    setEngineTab(tab);setZhsCourseSettingsOpen(false);setYuketangCourseSettingsOpen(false);
    setSelectedCourse(null);setPage("engine");
  };
  const runtimeSnapshotComplete=desktop&&consentAccepted&&!runtime.loading&&runtime.tasks.length===3&&runtime.tasks.every(task=>!task.unavailable);
  const activeRuntimeTasks=allRuntimeTasks.filter(task=>task.state==="running"&&!task.unavailable);
  const currentYuketangSlots=desktop&&consentAccepted&&platforms.yuketang.status==="connected"&&!scopeDirty&&yuketangRunState==="running"&&yuketangObservedSlots?.runId===yuketangRunId?yuketangObservedSlots.slots:undefined;
  const activeZhsTasks=activeRuntimeTasks.filter(task=>task.runner==="zhs");
  const unsupportedActiveTasks=activeRuntimeTasks.some(task=>task.runner!=="zhs"&&task.runner!=="yuketang"&&task.runner!=="xuexitong");
  const yuketangSnapshotExpected=activeRuntimeTasks.some(task=>task.runner==="yuketang")||yuketangRunState==="running";
  const slotsFullyObserved=!unsupportedActiveTasks&&activeZhsTasks.every(task=>Boolean(task.slots))&&(!yuketangSnapshotExpected||Boolean(currentYuketangSlots));
  const slotSnapshots=[...activeZhsTasks.map(task=>task.slots),...(currentYuketangSlots?[currentYuketangSlots]:[])];
  const xuexitongAppRunningCount=xuexitongRuntime.task?.slots?.items.filter(item=>item.state==="running").length??0;
  const xuexitongRunningCount=Math.max(
    xuexitongLive?xuexitongLive.chapters.filter(item=>item.state==="running").length:0,
    xuexitongAppRunningCount
  );
  const runningVideoCount=runtimeSnapshotComplete&&slotsFullyObserved
    ?slotSnapshots.reduce((count,slots)=>count+(slots?.items.filter(item=>item.kind==="video"&&item.state==="running").length??0),0)+xuexitongRunningCount
    :xuexitongRunningCount>0?xuexitongRunningCount:null;

  return <>
    <AppShell sidebarState={sidebarState} page={page} onOpenSettings={()=>openSystemSettings()} onOpenUpdates={()=>openSystemSettings("updates")} onOpenQuestionBank={()=>setPage("questionbank")}
      favoriteCourses={favoriteCourses.options}
      onFavoriteCourseSelect={id=>{const course=favoriteCourses.byId.get(id);if(course)inspectCourse(course);}}
      engineStatus={!desktop?"desktop-only":!consentAccepted||runtime.loading||runtime.tasks.length!==3?"checking":runtime.tasks.some(task=>task.unavailable)?"unavailable":"ready"}
      engineDetail={!desktop?"浏览器预览不连接本地引擎":!consentAccepted?"等待首次授权":runtime.loading?"正在读取执行器状态":
        runtime.tasks.length!==3?"执行器状态尚未完整返回":runtime.tasks.some(task=>task.unavailable)?"部分执行器状态不可用":runtime.tasks.length+" 个执行器已核验"}
      runningVideoCount={runningVideoCount}
      platformStatuses={{zhidao:platforms.zhidao.status,yuketang:platforms.yuketang.status,xuexitong:platforms.xuexitong.status,ucampus:platforms.ucampus.status}}
      onNavigate={next=>{
      if(next==="tasks"||next==="records"||next==="logs"){openEngineTab(next);return;}
      if(next==="platform-zhidao"){goPlatform("zhidao");return;}
      if(next==="platform-yuketang"){goPlatform("yuketang");return;}
      if(next==="platform-xuexitong"){goPlatform("xuexitong");return;}
      if(next==="platform-ucampus"){goPlatform("ucampus");return;}
      setZhsCourseSettingsOpen(false);
      setYuketangCourseSettingsOpen(false);
      setSelectedCourse(null);
      setPage(next);
    }}
      dark={dark} onThemeToggle={toggleTheme} onRefresh={()=>void refresh()} refreshBusy={Boolean(busy)} refreshing={busy==="status"}
      desktop={desktop} activity={activity} notice={notice} onDismissNotice={()=>setNotice("")}
      compact={compactCards}
      runningTaskCount={desktop&&consentAccepted&&!runtime.loading&&runtime.tasks.length===3&&runtime.tasks.every(task=>!task.unavailable)
        ?runtime.tasks.filter(task=>task.state==="running"&&!task.unavailable).length+(xuexitongRuntime.task?1:0):null}
      currentPlatform={headerPlatform?platformNames[headerPlatform]:undefined}
      currentPlatformStatus={headerPlatform?platforms[headerPlatform].status:undefined}
      courseOptions={commandCourses.options}
      onCourseSelect={id=>{
        const course=commandCourses.byId.get(id);
        if(course)inspectCourse(course);
      }}>
      <TaskRecoveryPanel desktop={desktop} consentAccepted={consentAccepted}
        visible={page==="home"||page==="tasks"||(page==="engine"&&engineTab==="tasks")} tasks={runtime.tasks} loading={runtime.loading}
        connected={{zhidao:platforms.zhidao.status==="connected",yuketang:platforms.yuketang.status==="connected"}}
        courses={courses} onRefresh={runtime.refresh}/>
      {page==="home"&&<>
        <OverviewStats tasks={allRuntimeTasks} courses={courses} verifiedCourseCount={verifiedCourses.length}
          desktop={desktop&&consentAccepted} loading={runtime.loading}
          onOpenTasks={()=>openEngineTab("tasks")} onOpenCourses={()=>setPage("platforms")}
          onOpenResting={()=>document.getElementById("sf-resting-courses")?.scrollIntoView({behavior:"smooth",block:"start"})}/>
        <RuntimeAttention tasks={allRuntimeTasks} courses={courses} desktop={desktop&&consentAccepted}
          loading={runtime.loading} inspectCourse={inspectCourse} onOpenTasks={()=>openEngineTab("tasks")}/>
        <ActiveRuntimeOverview tasks={allRuntimeTasks} courses={courses} yuketangSummaries={yuketangSummaries}
          yuketangSlots={desktop&&consentAccepted&&platforms.yuketang.status==="connected"&&!scopeDirty&&yuketangRunState==="running"&&yuketangObservedSlots?.runId===yuketangRunId?yuketangObservedSlots.slots:undefined}
          desktop={desktop&&consentAccepted} loading={runtime.loading}
          onStopTask={handleStopRuntimeTask} onTogglePauseTask={handleTogglePauseRuntimeTask}
          inspectCourse={inspectCourse} onOpenTasks={()=>openEngineTab("tasks")}/>
        {renderPlatforms(true)}
        <RecentCourses courses={courses} yuketangSummaries={yuketangSummaries}
           runtimeTasks={desktop&&consentAccepted?allRuntimeTasks:undefined}
          onOpenPlatforms={()=>setPage("platforms")} inspectCourse={inspectCourse}/>
      </>}
      {page==="engine"&&<section className="sf-engine-workspace" aria-label="运行与诊断工作区">
        <div className="sf-engine-tabs" role="tablist" aria-label="运行与诊断分类">
          <button type="button" role="tab" aria-selected={engineTab==="overview"} className={engineTab==="overview"?"is-active":""} onClick={()=>setEngineTab("overview")}>状态概览</button>
          <button type="button" role="tab" aria-selected={engineTab==="tasks"} className={engineTab==="tasks"?"is-active":""} onClick={()=>setEngineTab("tasks")}>运行任务</button>
          <button type="button" role="tab" aria-selected={engineTab==="records"} className={engineTab==="records"?"is-active":""} onClick={()=>setEngineTab("records")}>执行记录</button>
          <button type="button" role="tab" aria-selected={engineTab==="logs"} className={engineTab==="logs"?"is-active":""} onClick={()=>setEngineTab("logs")}>操作日志</button>
        </div>
        {engineTab==="overview"&&<EngineOverview tasks={allRuntimeTasks} platforms={platforms}
          activity={activity} courses={courses} desktop={desktop} consentAccepted={consentAccepted}
          loading={runtime.loading} runningVideoCount={runningVideoCount}
          onOpenTasks={()=>openEngineTab("tasks")} onOpenLogs={()=>openEngineTab("logs")}
          inspectCourse={inspectCourse}/>}
        {engineTab==="tasks"&&renderTasks()}
        {engineTab==="records"&&<ExecutionRecordsView activity={activity} courses={courses} filter={recordFilter} onFilterChange={setRecordFilter} inspectCourse={inspectCourse}/>}
        {engineTab==="logs"&&<OperationLogsView activity={activity} courses={courses} filter={logFilter} onFilterChange={setLogFilter} inspectCourse={inspectCourse} onClear={()=>setClearLogsOpen(true)}/>}
      </section>}
      {page==="tasks"&&renderTasks()}
      {page==="platforms"&&renderPlatforms()}
      {page==="platform-zhidao"&&renderPlatformDetail("zhidao")}
      {page==="platform-yuketang"&&renderPlatformDetail("yuketang")}
      {page==="platform-xuexitong"&&renderPlatformDetail("xuexitong")}
      {page==="platform-ucampus"&&renderPlatformDetail("ucampus")}

      {page==="records"&&<ExecutionRecordsView activity={activity} courses={courses} filter={recordFilter} onFilterChange={setRecordFilter} inspectCourse={inspectCourse}/>}
      {page==="logs"&&<OperationLogsView activity={activity} courses={courses} filter={logFilter} onFilterChange={setLogFilter} inspectCourse={inspectCourse} onClear={()=>setClearLogsOpen(true)}/>}
      {page==="questionbank"&&<Suspense fallback={<div className="sf-lazy-workspace-fallback is-page" role="status">正在加载题库中心…</div>}>
        <QuestionBankSettingsPanel desktop={desktop&&consentAccepted} dark={dark}/>
      </Suspense>}
      {page==="settings"&&<SystemSettingsView activeTab={systemSettingsTab} onTabChange={setSystemSettingsTab}>
        {systemSettingsTab==="appearance"&&<AppearanceSettings mode={mode} onModeChange={setMode} compactCards={compactCards} onCompactChange={setCompactCards} sidebarCollapsed={sidebarState[0]} onSidebarChange={sidebarState[1]}/>}
        {systemSettingsTab==="guardrails"&&<RuntimeGuardrailsSettings desktop={desktop} consentAccepted={consentAccepted}
          tasks={allRuntimeTasks} loading={runtime.loading} courses={courses} autoVerify={autoVerify}
          onOpenTasks={()=>openEngineTab("tasks")} onOpenLogs={()=>openEngineTab("logs")}/>}
        {systemSettingsTab==="updates"&&<UpdatePanel desktop={desktop&&consentAccepted}
          visible={true} embedded onDownloaded={setNotice} onOpenChangelog={releaseChangelog.openHistory}/>}
        {systemSettingsTab==="about"&&<AboutOpenSourcePanel desktop={desktop} onOpenDeveloper={()=>setSystemSettingsTab("developer")}/>}
        {systemSettingsTab==="developer"&&<DeveloperSitePanel desktop={desktop} onBack={()=>setSystemSettingsTab("about")}/>}
      </SystemSettingsView>}
    </AppShell>
    <StudyFlowConsentGate desktop={desktop} dark={dark} onAccepted={()=>setConsentAccepted(true)} onResolved={onStartupReady}/>
    <ReleaseNotesDialog state={releaseChangelog.dialog} dark={dark} onClose={releaseChangelog.close}
      onRetry={releaseChangelog.retry}
      onOpenUpdates={()=>{releaseChangelog.close();openSystemSettings("updates");}}/>
    <ConfirmDialog open={clearLogsOpen} dark={dark} danger
      title="清空本机操作记录？"
      description="将删除学序保存在本机的操作与核验记录。"
      warning="不会删除平台课程、官方学习记录或账号凭据。清空后无法恢复这些本机记录。"
      confirmLabel="清空记录" cancelLabel="取消"
      onConfirm={()=>{setActivity([]);try{window.localStorage.removeItem(ACTIVITY_KEY);}catch{};setClearLogsOpen(false);}}
      onCancel={()=>setClearLogsOpen(false)}/>
    <ConfirmDialog open={clearDialogOpen} dark={dark} danger busy={busy==="clear"}
      title="清除学序保存的雨课堂凭据？"
      description="此操作将清除学序保存在本机的雨课堂登录会话。"
      warning="需要重新配置会话才能继续读取课程；不会删除原版雨课堂文件或课程记录。"
      confirmLabel="确认清除" cancelLabel="保留登录"
      onConfirm={()=>void clear()} onCancel={()=>setClearDialogOpen(false)}/>
  </>;
}
