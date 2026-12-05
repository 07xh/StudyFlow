import {cleanContext,courseEvents,storedActivity,type ActivityFilter,type ActivityEntry,type EventContext,type EventResult} from "./activity";
import {runnerNames,useRuntimeTasks} from "./runtimeTasks";
import {TaskRecoveryPanel} from "./taskRecovery";
import {getYuketangLiveProgress} from "./legacyPlayback";
import {yuketangScopeIssues} from "./yuketangScopeValidation";
import {RuntimeTaskList} from "./components/RuntimeTaskList";
import {ExecutionRecordsView,OperationLogsView} from "./ui/ActivityViews";
import {CourseMetrics,RecentCourses,PlatformOverview} from "./ui/HomeViews";
import {YuketangContentPanel} from "./components/YuketangContentPanel";
import {XuexitongLoginPanel,XuexitongCourseDetailPanel,XuexitongSettingsPanel} from "./components/XuexitongPanels";
import {XuexitongHeartbeatPanel} from "./components/XuexitongHeartbeatPanel";
import {UCampusLoginPanel} from "./components/UCampusLoginPanel";
import {UCampusCourseDetailPanel} from "./components/UCampusCourseDetailPanel";
import {UCampusProgressVerifyPanel} from "./components/UCampusProgressVerifyPanel";
import {UCampusFabricatedPanel} from "./components/UCampusFabricatedPanel";
import {useCallback,useEffect,useMemo,useRef,useState,useSyncExternalStore} from "react";
import {
  ArrowLeft,ListChecks,SlidersHorizontal
} from "lucide-react";
import {initialPlatforms} from "./platforms";
import {invalidateCourseSync,newCourseSyncCheckpoint,shouldStartCourseSync} from "./courseAutoSync";
import {mergeZhidaoEvidence} from "./progressMerge";
import {useZhidaoAutoVerify} from "./zhidaoAutoVerify";
import ZhidaoQrDialog from "./ZhidaoQrDialog";
import {LegacyPlaybackPanel} from "./components/LegacyPlaybackPanel";
import {MasteryPanel} from "./components/MasteryPanel";
import {QuestionBankSettingsPanel} from "./components/QuestionBankSettingsPanel";
import {MasteryAutoPanel} from "./components/MasteryAutoPanel";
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
import type {Config,Video,YuketangScope} from "./bridge";
import type {Course,Platform,PlatformState} from "./types";
import {AppShell,type Page} from "./ui/AppShell";
import {Workspace,type WorkspaceEngineTab} from "./prototype2030/Workspace";
import {PlatformConnections} from "./prototype2030/PlatformConnections";
import {adaptReadOnlyDirectory} from "./prototype2030/directoryAdapter";
import {courseIdentity,type Page as WorkspacePage,type RecordItem,type Lesson,type TaskDetail} from "./prototype2030/model";
import {loadCourseChapterDirectory,loadLessonTaskDetails,type ReadOnlyRequest,type ReadOnlySource} from "./prototype2030/readOnlySource";
import type {ChapterDirectory} from "./prototype2030/chapterAdapter";
import {CollapsibleSection} from "./ui/CollapsibleSection";
import {courseMetric,platformNames,selectedSessionCourse,platformProgressOverview,type YuketangVideoSummary} from "./presentation";
import {PlatformCourseList} from "./ui/PlatformCourseList";
import {PlatformCard} from "./ui/PlatformCard";
import {platformInfo} from "./ui/registry";
import {useAppearance} from "./ui/useAppearance";
import {AppearanceSettings} from "./ui/AppearanceSettings";
import {ConfirmDialog} from "./ui/ConfirmDialog";
import {SettingsDialog} from "./ui/SettingsDialog";
import {GlobalSettingsModal,type GlobalSettingsTab} from "./ui/GlobalSettingsModal";
import {DeveloperSitePanel} from "./ui/DeveloperSitePanel";
import {AboutOpenSourcePanel} from "./ui/AboutOpenSourcePanel";

const emptyConfiguration:Config={session_id:"",csrf_token:"",classroom_id:"",university_id:"",sign:""};
const workspaceReadOnlySource:ReadOnlySource={
  fetchStatuses,
  fetchCourses:fetchCoursesFromDesktop,
  request:<T,>(message:ReadOnlyRequest)=>request<T>(message)
};
function workspacePageFromLegacy(page:Page):WorkspacePage{
  if(page.startsWith("platform-"))return page.slice("platform-".length) as WorkspacePage;
  if(page==="tasks"||page==="records"||page==="logs")return "engine";
  return "overview";
}
function legacyPageFromWorkspace(page:WorkspacePage):Page{
  if(page==="zhidao"||page==="yuketang"||page==="xuexitong"||page==="ucampus")return "platform-"+page as Page;
  if(page==="engine")return "tasks";
  return "home";
}
const ACTIVITY_KEY="studyflow.activity.v1";
const PLATFORM_LOGIN_EXPANDED_KEY="studyflow.platform-login.expanded.v1";
type CourseSyncPhase="idle"|"syncing"|"synced"|"failed";
type PlatformSettingsSection="account"|"parameters"|"advanced";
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

export type AppProps={onStartupReady?:()=>void;uiMode?:"legacy"|"prototype2030"};
export default function App({onStartupReady,uiMode="legacy"}:AppProps={}){
  const [page,setPage]=useState<Page>("home");
  const [workspacePage,setWorkspacePage]=useState<WorkspacePage>("overview");
  const [workspaceEngineTab,setWorkspaceEngineTab]=useState<WorkspaceEngineTab>("tasks");
  const workspacePageOrigin=useRef<Page|null>(null);
  const handleWorkspacePageChange=useCallback((next:WorkspacePage)=>{
    setWorkspacePage(next);
    const legacy=legacyPageFromWorkspace(next);
    if(legacy!==page){workspacePageOrigin.current=legacy;setPage(legacy);}
    else workspacePageOrigin.current=null;
    setPlatformSettingsOpen(null);
    setZhsCourseSettingsOpen(false);
    setSelectedCourse(null);
  },[page]);
  useEffect(()=>{
    if(workspacePageOrigin.current===page){workspacePageOrigin.current=null;return;}
    workspacePageOrigin.current=null;
    setWorkspacePage(workspacePageFromLegacy(page));
    if(page==="tasks")setWorkspaceEngineTab("tasks");
    else if(page==="records")setWorkspaceEngineTab("records");
    else if(page==="logs")setWorkspaceEngineTab("logs");
  },[page]);
  const [globalSettingsOpen,setGlobalSettingsOpen]=useState(false);
  const [globalSettingsTab,setGlobalSettingsTab]=useState<GlobalSettingsTab>("general");
  function openGlobalSettings(tab:GlobalSettingsTab="general"){
    setGlobalSettingsTab(tab);
    setGlobalSettingsOpen(true);
  }
  const {dark,mode,setMode,toggleTheme}=useAppearance();
  const [compactCards,setCompactCards]=useState(()=>{
    try{return window.localStorage.getItem("studyflow.cards.compact")==="true";}
    catch{return false;}
  });
  useEffect(()=>{
    try{window.localStorage.setItem("studyflow.cards.compact",String(compactCards));}
    catch{/* Preference remains available for this session. */}
  },[compactCards]);

  const [platforms,setPlatforms]=useState<Record<Platform,PlatformState>>(initialPlatforms);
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
  const [selectedCourse,setSelectedCourse]=useState<Course|null>(null);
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
  const [qrOpen,setQrOpen]=useState(false);
  const [videos,setVideos]=useState<Video[]>([]);
  const [config,setConfig]=useState<Config>(emptyConfiguration);
  const [courseQueries,setCourseQueries]=useState<Record<Platform,string>>({zhidao:"",yuketang:"",xuexitong:"",ucampus:""});
  const [activity,setActivity]=useState<ActivityEntry[]>(readActivity);
  const [recordFilter,setRecordFilter]=useState<ActivityFilter>({platform:"all",result:"all",query:""});
  const [logFilter,setLogFilter]=useState<ActivityFilter>({platform:"all",result:"all",query:""});
  const [platformSettingsOpen,setPlatformSettingsOpen]=useState<Platform|null>(null);
  const [settingsDraft,setSettingsDraft]=useState({dirty:false,saving:false});
  const pendingSettingsNavigation=useRef<(()=>void)|null>(null);
  const [discardSettingsOpen,setDiscardSettingsOpen]=useState(false);
  // A course has ONE visible settings action. ZHS uses its course-scoped
  // editor; other platforms use the platform preset view.
  const [zhsCourseSettingsOpen,setZhsCourseSettingsOpen]=useState(false);
  const [platformSettingsSection,setPlatformSettingsSection]=useState<PlatformSettingsSection>("parameters");
  const [yuketangScopeJumpRequest,setYuketangScopeJumpRequest]=useState(0);
  const [courseLogsOpen,setCourseLogsOpen]=useState(false);
  // Open a prominent mastery task page without mounting a second auto worker.
  // Keep the course identity so switching courses never opens the wrong panel.
  const [masteryDialogCourseKey,setMasteryDialogCourseKey]=useState<string|null>(null);
  const [platformLoginExpanded,setPlatformLoginExpanded]=useState<Record<Platform,boolean>>(readPlatformLoginExpanded);
  useEffect(()=>{
    try{window.localStorage.setItem(PLATFORM_LOGIN_EXPANDED_KEY,JSON.stringify(platformLoginExpanded));}
    catch{/* Local visual preference only. */}
  },[platformLoginExpanded]);
  const initialized=useRef(false);
  const desktop=isDesktop();
  const [consentAccepted,setConsentAccepted]=useState(!desktop);
  const runtime=useRuntimeTasks(desktop&&consentAccepted);
  const [workspaceChapters,setWorkspaceChapters]=useState<ChapterDirectory[]>([]);
  const [workspaceChapterStates,setWorkspaceChapterStates]=useState<Partial<Record<string,{status:"loading"|"error";message?:string}>>>({});
  const [workspaceLessonDetails,setWorkspaceLessonDetails]=useState<Record<string,TaskDetail[]>>({});
  const [workspaceLessonDetailStates,setWorkspaceLessonDetailStates]=useState<Record<string,{status:"loading"|"error"|"ready";message?:string}>>({});
  const workspaceDirectoryGeneration=useRef<Record<Platform,number>>({zhidao:0,yuketang:0,xuexitong:0,ucampus:0});
  const workspaceLoadedCourses=useRef(new Set<string>());
  const workspaceLoadingCourses=useRef(new Map<string,number>());
  const workspaceLoadedLessons=useRef(new Set<string>());
  const workspaceLoadingLessons=useRef(new Map<string,number>());
  // Restore only an explicitly enabled read-only U校园 progress check after
  // StudyFlow restarts. The backend persists a scoped checkpoint and rate-limits
  // GET requests; this never resumes fabricated playback or sends heartbeats.
  useEffect(()=>{
    if(!desktop||!consentAccepted)return;
    let live=true;
    let inFlight=false;
    const tick=async()=>{
      if(!live||inFlight)return;
      inFlight=true;
      try{await request({operation:"ucampus.monitor.tick"});}
      catch{/* Fail closed; do not infer progress from a failed readback. */}
      finally{inFlight=false;}
    };
    void tick();
    const timer=typeof window.setInterval==="function"
      ?window.setInterval(()=>void tick(),90_000):null;
    return()=>{live=false;if(timer!==null&&typeof window.clearInterval==="function")
      window.clearInterval(timer);};
  },[desktop,consentAccepted]);

  const releaseChangelog=useReleaseChangelog(desktop,consentAccepted);
  const yuketangRun=runtime.tasks.find(task=>task.runner==="yuketang"&&!task.unavailable);
  const yuketangRunId=yuketangRun?.runId??"";
  const yuketangRunState=yuketangRun?.state??"idle";
  const yuketangCourseId=platforms.yuketang.courses.find(course=>!course.stale)?.course_id??"";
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
        if(!live||!snapshot.available||!Array.isArray(snapshot.video_tasks))return;
        const now=Date.now();
        for(const video of snapshot.video_tasks){
          if(!video||!video.name||!Number.isInteger(video.video_index)||
             !["watching","completed","skipped"].includes(video.state))continue;
          const key=video.video_index+":"+video.name;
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
          void verifyYuketangPlayedVideo(yuketangCourseId,video.name,{
            desktop:true,connected:true,scopeDirty:false
          },final);
        }
      }catch{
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

  const autoVerifyError=useZhidaoAutoVerify({
    desktop:desktop&&consentAccepted,
    connected:platforms.zhidao.status==="connected"&&platforms.zhidao.courses.some(
      item=>item.course_id===autoVerify.courseId&&!item.stale),
    enabled:autoVerify.enabled,
    courseId:autoVerify.courseId,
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

  const courses=useMemo(()=>Object.values(platforms).flatMap(item=>item.courses),[platforms]);
  const workspaceSnapshot=useMemo(()=>({
    ...adaptReadOnlyDirectory(Object.values(platforms),workspaceChapters),
    chapterStates:workspaceChapterStates
  }),[platforms,workspaceChapters,workspaceChapterStates]);
  const workspaceRuntimeSlots=useMemo(()=>runtime.tasks.map(task=>{
    const sourceCourse=task.courseId?platforms[task.platform].courses.find(candidate=>candidate.course_id===task.courseId&&!candidate.stale):undefined;
    const record=task.courseId?workspaceSnapshot.courses.find(candidate=>candidate.platform===task.platform&&candidate.id===task.courseId):undefined;
    const verified=record?.evidence==="server_verified";
    return {id:task.runner,runner:runnerNames[task.runner],platform:task.platform,courseId:task.courseId,courseTitle:sourceCourse?.title??(task.courseId?"课程待匹配":"未关联具体课程"),state:task.unavailable?"unavailable":task.state,percent:verified?record?.percent??null:null,evidence:verified?"server_verified" as const:"unknown" as const};
  }),[runtime.tasks,platforms,workspaceSnapshot.courses]);
  function clearWorkspacePlatformCache(platform:Platform){
    workspaceDirectoryGeneration.current[platform]++;
    const prefix=platform+":";
    for(const key of [...workspaceLoadedCourses.current])if(key.startsWith(prefix))workspaceLoadedCourses.current.delete(key);
    for(const key of [...workspaceLoadingCourses.current.keys()])if(key.startsWith(prefix))workspaceLoadingCourses.current.delete(key);
    for(const key of [...workspaceLoadedLessons.current])if(key.startsWith(prefix))workspaceLoadedLessons.current.delete(key);
    for(const key of [...workspaceLoadingLessons.current.keys()])if(key.startsWith(prefix))workspaceLoadingLessons.current.delete(key);
    setWorkspaceChapters(previous=>previous.filter(entry=>entry.platform!==platform));
    setWorkspaceChapterStates(previous=>{const next={...previous};for(const key of Object.keys(next))if(key.startsWith(prefix))delete next[key];return next;});
    setWorkspaceLessonDetails(previous=>{const next={...previous};for(const key of Object.keys(next))if(key.startsWith(prefix))delete next[key];return next;});
    setWorkspaceLessonDetailStates(previous=>{const next={...previous};for(const key of Object.keys(next))if(key.startsWith(prefix))delete next[key];return next;});
  }
  const loadWorkspaceCourse=useCallback(async(item:RecordItem,force=false)=>{
    if(!desktop||!consentAccepted)return;
    const key=courseIdentity(item);
    if(workspaceLoadingCourses.current.has(key)||(!force&&workspaceLoadedCourses.current.has(key)))return;
    const course=platforms[item.platform].courses.find(candidate=>candidate.course_id===item.id&&!candidate.stale);
    if(!course||platforms[item.platform].status!=="connected")return;
    const revision=workspaceDirectoryGeneration.current[item.platform];
    const requestId=Date.now()+Math.random();
    workspaceLoadingCourses.current.set(key,requestId);
    setWorkspaceChapterStates(previous=>({...previous,[key]:{status:"loading"}}));
    try{
      const entry=await loadCourseChapterDirectory(workspaceReadOnlySource,course);
      if(revision!==workspaceDirectoryGeneration.current[item.platform])return;
      setWorkspaceChapters(previous=>[...previous.filter(existing=>!(existing.platform===entry.platform&&existing.courseId===entry.courseId)),entry]);
      workspaceLoadedCourses.current.add(key);
      setWorkspaceChapterStates(previous=>{const next={...previous};delete next[key];return next;});
    }catch(error){
      if(revision===workspaceDirectoryGeneration.current[item.platform])
        setWorkspaceChapterStates(previous=>({...previous,[key]:{status:"error",message:friendlyBridgeError(error)}}));
    }finally{if(workspaceLoadingCourses.current.get(key)===requestId)workspaceLoadingCourses.current.delete(key);}
  },[desktop,consentAccepted,platforms]);
  const loadWorkspaceLesson=useCallback(async(item:RecordItem,lesson:Lesson)=>{
    if(!desktop||!consentAccepted||(item.platform!=="xuexitong"&&item.platform!=="ucampus"))return;
    const key=courseIdentity(item)+"|"+lesson.id;
    if(workspaceLoadedLessons.current.has(key)||workspaceLoadingLessons.current.has(key))return;
    const course=platforms[item.platform].courses.find(candidate=>candidate.course_id===item.id&&!candidate.stale);
    if(!course||platforms[item.platform].status!=="connected")return;
    const revision=workspaceDirectoryGeneration.current[item.platform];
    const requestId=Date.now()+Math.random();
    workspaceLoadingLessons.current.set(key,requestId);
    setWorkspaceLessonDetailStates(previous=>({...previous,[key]:{status:"loading"}}));
    try{
      const details=await loadLessonTaskDetails(workspaceReadOnlySource,course,lesson);
      if(revision!==workspaceDirectoryGeneration.current[item.platform])return;
      setWorkspaceLessonDetails(previous=>({...previous,[key]:details}));
      setWorkspaceLessonDetailStates(previous=>({...previous,[key]:{status:"ready"}}));
      workspaceLoadedLessons.current.add(key);
    }catch(error){
      if(revision===workspaceDirectoryGeneration.current[item.platform])
        setWorkspaceLessonDetailStates(previous=>({...previous,[key]:{status:"error",message:friendlyBridgeError(error)}}));
    }finally{if(workspaceLoadingLessons.current.get(key)===requestId)workspaceLoadingLessons.current.delete(key);}
  },[desktop,consentAccepted,platforms]);
  const refreshWorkspaceCourse=useCallback((item:RecordItem)=>{
    clearWorkspacePlatformCache(item.platform);
    void loadWorkspaceCourse(item,true);
  },[loadWorkspaceCourse]);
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
  useEffect(()=>{
    if(!selectedCourse)return;
    if(!selectedSessionCourse(courses,selectedCourse))setSelectedCourse(null);
  },[courses,selectedCourse]);
  const verifiedCourses=useMemo(()=>courses.filter(course=>
    !course.stale&&(course.platform==="yuketang"
      ?courseMetric(course,yuketangSummaries[course.course_id]).percent!==null
      :course.progress_evidence==="server_verified"&&typeof course.verified_at==="string"&&
       course.verified_at.length>0&&course.progress_percent!==null)
  ),[courses,yuketangSummaries]);
  const learningCount=verifiedCourses.filter(course=>
    course.progress_percent!==null&&course.progress_percent>0&&course.progress_percent<100).length;
  const completedCount=verifiedCourses.filter(course=>
    course.progress_percent!==null&&course.progress_percent>=100).length;


  const refresh=useCallback(async()=>{
    if(!desktop)return;
    const requestRevision=++statusRequestRevision.current;
    lastStatusCheckAt.current=Date.now();
    setBusy("status");setNotice("");
    try{
      const statuses=await fetchStatuses();
      if(requestRevision!==statusRequestRevision.current)return;
      // A signed-out platform must invalidate older asynchronous course responses.
      for(const status of statuses){
        if(platformInfo(status.platform)&&status.status!=="connected"){
          clearWorkspacePlatformCache(status.platform);
          invalidateCourseSync(syncCheckpoints.current[status.platform]);
          if(status.platform==="yuketang")resetYuketangVerification();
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
      setStatusCheckRevision(previous=>previous+1);
      recordEvent("系统","检测平台连接","success","已读取平台真实登录状态");
    }catch(error){
      if(requestRevision!==statusRequestRevision.current)return;
      const message=friendlyBridgeError(error);
      setNotice(message);recordEvent("系统","检测平台连接","warning",message);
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
      const platform=page==="platform-zhidao"?"zhidao":page==="platform-yuketang"?"yuketang":page==="platform-xuexitong"?"xuexitong":page==="platform-ucampus"?"ucampus":null;
      if(platform&&platformsRef.current[platform].status==="connected")void sync(platform);
    };
    window.addEventListener("focus",onFocus);
    return ()=>window.removeEventListener("focus",onFocus);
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

  function openPlatformSettings(platform:Platform,section:PlatformSettingsSection="parameters"){
    setZhsCourseSettingsOpen(false);
    setYuketangScopeJumpRequest(0);
    setCourseLogsOpen(false);
    setPlatformSettingsSection(section);
    setPlatformSettingsOpen(platform);
  }
  function openYuketangScopeFields(){
    // Preserve the in-memory session fields while navigating inside the modal.
    setPlatformSettingsOpen("yuketang");
    setPlatformSettingsSection("advanced");
    setYuketangScopeJumpRequest(previous=>previous+1);
  }
  function enterCourses(platform:Platform){
    setZhsCourseSettingsOpen(false);
    setCourseLogsOpen(false);
    setPlatformSettingsOpen(null);
    setSelectedCourse(null);
    setPage("platform-"+platform as Page);
  }

  function goPlatform(platform:Platform,openLogin=false){
    enterCourses(platform);
    if(openLogin){
      setPlatformLoginExpanded(previous=>({...previous,[platform]:true}));
      openPlatformSettings(platform,"account");
    }
  }

  function updateConfiguration(field:keyof Config,value:string){
    resetYuketangVerification();
    configurationRevision.current++;
    setConfig(previous=>({...previous,[field]:value}));
    if(field==="classroom_id"||field==="university_id"||field==="sign"){setVideos([]);setScopeDirty(true);}
    if(field==="sign")setSignDirty(true);
  }
  function inspectCourse(course:Course){
    if(course.platform==="zhidao"){
      setAutoVerify(previous=>previous.courseId===course.course_id?previous:{
        ...previous,courseId:course.course_id,
        enabled:previous.preferences[course.course_id]??true
      });
    }
    setZhsCourseSettingsOpen(false);
    setPlatformSettingsOpen(null);setCourseLogsOpen(false);setSelectedCourse(course);setPage("platform-"+course.platform as Page);
  }
  function renderPlatformLogin(platform:Platform){
    if(platform==="zhidao")return <><ZhidaoLoginPanel desktop={desktop} busy={Boolean(busy)}
      onOpenNative={()=>setQrOpen(true)}
      onImported={()=>{invalidatePlatform("zhidao");recordEvent("知到","导入 Cookie","success","服务器已确认会话");void refresh();}}/><ZhidaoAccountTools desktop={desktop} dark={dark} onDataChanged={()=>{invalidatePlatform("zhidao",true);void refresh();}}/></>;
    if(platform==="yuketang")return <YuketangLoginPanel config={config}
      desktop={desktop} busy={Boolean(busy)}
      connected={platforms.yuketang.status==="connected"}
      onChange={updateConfiguration}
      onSubmit={()=>void configureFromPanel()} onOpenScope={openYuketangScopeFields}
      onClear={()=>setClearDialogOpen(true)}/>;
    if(platform==="xuexitong")return <XuexitongLoginPanel desktop={desktop} onConnected={()=>{invalidatePlatform("xuexitong",true);void refresh();}}/>;
    if(platform==="ucampus")return <UCampusLoginPanel desktop={desktop} onChanged={()=>{invalidatePlatform("ucampus",true);void refresh();}}/>;
    return null;
  }

  const renderPlatforms=()=> <PlatformOverview platforms={platforms} desktop={desktop} busy={Boolean(busy)}
    syncing={{zhidao:syncFeedback.zhidao.phase==="syncing",yuketang:syncFeedback.yuketang.phase==="syncing",xuexitong:syncFeedback.xuexitong.phase==="syncing",ucampus:syncFeedback.ucampus.phase==="syncing"}}
    onRefresh={()=>void refresh()} onSync={platform=>void sync(platform,true)}
    onLogin={platform=>goPlatform(platform,true)} onEnterCourses={enterCourses}/>;

  function guardSettingsNavigation(action:()=>void){
    if(settingsDraft.saving)return;
    if(settingsDraft.dirty){pendingSettingsNavigation.current=action;setDiscardSettingsOpen(true);return;}
    action();
  }
  function closePlatformSettings(){guardSettingsNavigation(()=>setPlatformSettingsOpen(null));}
  function resolveSettingsDiscard(discard:boolean){
    const action=pendingSettingsNavigation.current;
    pendingSettingsNavigation.current=null;
    setDiscardSettingsOpen(false);
    if(discard&&action){setSettingsDraft({dirty:false,saving:false});action();}
  }
  const renderSettingsNavigation=(platform:Platform)=>
    <nav className="sf-settings-menu" aria-label="平台设置分类">
      {([["account","账号与连接"],["parameters",platform==="ucampus"?"只读接口说明":"平台默认参数"],["advanced","高级管理"]] as const).map(([section,label])=>
        <button type="button" key={section} aria-pressed={platformSettingsSection===section}
          disabled={settingsDraft.saving} onClick={()=>{if(section!==platformSettingsSection)guardSettingsNavigation(()=>{setYuketangScopeJumpRequest(0);setPlatformSettingsSection(section);});}}>{label}</button>)}
    </nav>;
  const renderPlatformSettings=(platform:Platform)=>{
    if(uiMode==="prototype2030"&&platformSettingsSection==="account")
      return <section className="sf-platform-settings-view" aria-label={platformNames[platform]+"账号连接说明"}>
        <p className="sf-muted">账号连接已经迁移到当前平台页面顶部的「账号与连接」面板。请在那里完成登录、会话配置和凭据维护。</p>
      </section>;
    return <section className="sf-platform-settings-view" aria-label={platformNames[platform]+"参数设置"}>
    {platformSettingsSection==="account"&&<PlatformCard definition={platformInfo(platform)!} state={platforms[platform]}
      desktop={desktop} busy={Boolean(busy)||syncFeedback[platform].phase==="syncing"} variant="account"
      expanded={platformLoginExpanded[platform]} onSync={()=>void sync(platform,true)}
      onEnterCourses={()=>enterCourses(platform)}
      onToggleLogin={()=>setPlatformLoginExpanded(previous=>({...previous,[platform]:!previous[platform]}))}>
      {renderPlatformLogin(platform)}
    </PlatformCard>}
    {platformSettingsSection!=="account"&&(platform==="zhidao"?<>
      {platformSettingsSection==="parameters"&&<CollapsibleSection id="platform:zhidao:defaults" title="课程参数" defaultExpanded={true}>
       <p className="sf-muted">请在对应课程页顶部打开「本课参数」。</p>
      </CollapsibleSection>}
      {platformSettingsSection==="advanced"&&<>
      <CollapsibleSection id="platform:zhidao:progress" title="进度核验" defaultExpanded={true}>
      <ZhidaoProgressPanel courses={platforms.zhidao.courses} desktop={desktop} connected={platforms.zhidao.status==="connected"}
      autoVerifyCourseId={autoVerify.courseId} autoVerifyEnabled={autoVerify.enabled} autoVerifyError={autoVerifyError}
      onAutoVerifyChange={configureAutoVerify}
      onCoursesUpdated={list=>setPlatforms(previous=>({...previous,zhidao:{...previous.zhidao,courses:mergeZhidaoEvidence(previous.zhidao.courses,list)}}))}
      onEvent={(action,result,detail,context)=>recordEvent("知到",action,result,detail,context)}/>
      </CollapsibleSection>
      <CollapsibleSection id="platform:zhidao:data" title="本地数据维护" defaultExpanded={false}>
      <ZhidaoAccountTools desktop={desktop} dark={dark} view="data" onDataChanged={()=>{invalidatePlatform("zhidao");void refresh();}}/>
      </CollapsibleSection>

      </>}
    </>:platform==="xuexitong"?<>
      {platformSettingsSection==="parameters"&&<XuexitongSettingsPanel desktop={desktop} onDraftChange={setSettingsDraft}/>}
      {platformSettingsSection==="advanced"&&<p className="sf-muted">已保存的登录会话使用 Windows 凭据管理器；可在「账号与连接」清除。</p>}
    </>:platform==="ucampus"?<>
      {platformSettingsSection==="parameters"&&<p className="sf-muted">U校园5.0 目前只读接入：请在「账号与连接」配置已经核验的真实课程接口。尚未实现课程行为写入、播放、章节与进度核验。</p>}
      {platformSettingsSection==="advanced"&&<p className="sf-muted">U校园会话保存在 Windows 凭据管理器。未确认的学习进度不会填充到课程进度条。</p>}
    </>:<>
      {platformSettingsSection==="parameters"&&<YuketangTaskArea courses={platforms.yuketang.courses} view="settings"
        desktop={desktop} connected={platforms.yuketang.status==="connected"&&!scopeDirty}
        events={activity} onEvent={(action,result,detail,context)=>recordEvent("雨课堂",action,result,detail,context)}/>}
      {platformSettingsSection==="advanced"&&uiMode==="prototype2030"&&<p className="sf-muted">课堂范围、Session、CSRF 与章节视频读取已迁移到当前雨课堂页面顶部的「账号与连接」面板。</p>}
      {platformSettingsSection==="advanced"&&uiMode!=="prototype2030"&&<>
      <CollapsibleSection id="platform:yuketang:content" title="课堂范围与章节内容" defaultExpanded={false}
        expandRequest={yuketangScopeJumpRequest}>
        <YuketangContentPanel config={config} videos={videos} desktop={desktop}
          busy={Boolean(busy)} connected={platforms.yuketang.status==="connected"}
          dirty={scopeDirty} hasSession={hasYuketangSession} hasSign={hasYuketangSign}
          onChange={updateConfiguration} onSave={()=>void saveYuketangScope()}
          onShowVideos={()=>void showVideos()}/>
      </CollapsibleSection>

      </>}
    </>)}
    {platformSettingsSection==="advanced"&&<div className="actions">
      <button className="secondary" type="button" onClick={()=>{setPlatformSettingsOpen(null);setPage("tasks");}}>
        打开学习任务
      </button>
    </div>}
  </section>;
  };

  // Platform configuration is a second-level overlay; the live course stays mounted.
  const renderPlatformDetail=(platform:Platform)=>{
    if(!platformInfo(platform))return null;
    const selected=activeSelectedCourse?.platform===platform?activeSelectedCourse:null;
    return <div className="sf-platform-workspace">
      {!selected&&<div className="sf-platform-toolbar actions" role="group" aria-label="平台操作">
        <button type="button" className="secondary" onClick={()=>{
          setPlatformLoginExpanded(previous=>({...previous,[platform]:true}));
          openPlatformSettings(platform,"account");
        }}>账号与连接</button>
        <button type="button" className="secondary sf-platform-settings-action"
          onClick={()=>openPlatformSettings(platform,"parameters")}>
          <SlidersHorizontal size={15}/>平台设置
        </button>
        <button type="button" className="secondary"
          disabled={!desktop||Boolean(busy)||syncFeedback[platform].phase==="syncing"||platforms[platform].status!=="connected"}
          onClick={()=>void sync(platform,true)}>{syncFeedback[platform].phase==="syncing"?"课程同步中…":"同步课程列表"}</button>
      </div>}
      {selected?renderCourseWorkspace(selected):renderCourses(platform)}
      <SettingsDialog open={platformSettingsOpen===platform} dark={dark}
        navigation={renderSettingsNavigation(platform)} contentKey={platformSettingsSection}
        title={platformNames[platform]+" · 设置"} onClose={closePlatformSettings}
        footer={<div className="actions">
          <button className="secondary" type="button"
            disabled={settingsDraft.saving} onClick={()=>guardSettingsNavigation(()=>{setPlatformSettingsOpen(null);setPage("logs");})}>日志与诊断</button>
          <button className="secondary" type="button"
            disabled={settingsDraft.saving} onClick={closePlatformSettings}>关闭</button>
        </div>}>
        {platformSettingsOpen===platform&&renderPlatformSettings(platform)}
      </SettingsDialog>
    </div>;
  };

  async function configureFromPanel(){
    const issues=yuketangScopeIssues(config);
    if(issues.length){
      setNotice("雨课堂会话尚未保存："+issues.join("；")+"。请先打开高级管理中的课堂范围与章节内容。");return;
    }
    setBusy("configure");setNotice("");
    try{
      await request<{saved:boolean}>({operation:"yuketang.configure",configuration:config});
      invalidatePlatform("yuketang");
      configurationRevision.current++;
      setHasYuketangSession(true);setHasYuketangSign(Boolean(config.sign));setSignDirty(false);
      setConfig(previous=>({...previous,session_id:"",csrf_token:"",sign:""}));
      recordEvent("雨课堂","保存登录会话","success","凭据已写入 Windows 凭据管理器");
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
    clearWorkspacePlatformCache(platform);
    invalidateCourseSync(syncCheckpoints.current[platform]);
    if(platform==="yuketang")resetYuketangVerification();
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
    const scope="course:"+course.platform+":"+course.course_id+":";
    const catalogOnly=course.platform==="xuexitong"||course.platform==="ucampus";
    return <section className="sf-course-workspace" aria-label={course.title+" · 课程工作台"}>
      <div className="sf-course-detail-topline">
        <div className="sf-course-context">
          <button className="secondary sf-course-back" type="button" onClick={()=>enterCourses(course.platform)}><ArrowLeft size={15}/>课程列表</button>
          <h2 title={course.title}>{course.title}</h2>
        </div>
        <div className="sf-course-top-actions">
          {course.platform==="zhidao"&&<button
            className="secondary sf-course-mastery-action" type="button"
            onClick={()=>setMasteryDialogCourseKey(course.course_id)}>
            <ListChecks size={15}/>全自动掌握度
          </button>}
          <button className="secondary sf-course-settings-action" type="button"
            onClick={()=>{
              setCourseLogsOpen(false);
              if(course.platform==="zhidao"){
                setPlatformSettingsOpen(null);
                setZhsCourseSettingsOpen(true);
              }else{
                openPlatformSettings(course.platform,"parameters");
              }
            }}>
            <SlidersHorizontal size={15}/>{course.platform==="zhidao"?"本课参数":"平台设置"}
          </button>
          <button className="secondary sf-course-logs-action" type="button"
            onClick={()=>{setPlatformSettingsOpen(null);setCourseLogsOpen(true);}}>日志与诊断</button>
          {!catalogOnly&&<button className="secondary" onClick={()=>{setCourseLogsOpen(false);setPage("tasks");}}>运行任务</button>}
        </div>
      </div>
      <section className="sf-course-playback-stage" aria-label={catalogOnly?"任务模块状态":"播放控制"}>
        <div className="sf-course-player-heading">
          <h3>{catalogOnly?"任务模块状态":"播放控制"}</h3>
          <span className="sf-visually-hidden">{catalogOnly?"本机执行记录与服务端核验分开展示":"运行状态与课程进度分别显示，互不替代"}</span>
        </div>
        {course.platform==="zhidao"?<>
          <LegacyPlaybackPanel platform="zhidao" key={"zhs:"+course.course_id} dark={dark} courses={platforms.zhidao.courses} courseId={course.course_id} detailMode
              courseSettingsOpen={zhsCourseSettingsOpen}
              onCourseSettingsClose={()=>setZhsCourseSettingsOpen(false)}
              onCourseVerified={updateVerifiedZhidaoCourse} desktop={desktop} connected={platforms.zhidao.status==="connected"} events={activity} onOpenTasks={()=>setPage("tasks")}
              onEvent={(action,result,detail,context)=>recordEvent("知到",action,result,detail,context)}/>
        </>:course.platform==="ucampus"?<>
          <UCampusProgressVerifyPanel course={course} desktop={desktop}/>
          <UCampusFabricatedPanel course={course} desktop={desktop}/>
        </>:course.platform==="xuexitong"?<>
          <XuexitongHeartbeatPanel course={course} desktop={desktop}/>
        </>:<>
          <div className="sf-course-scope-note" role="note">
            <span>当前课堂范围可能包含其他课程。</span>
            <details>
              <summary>范围说明</summary>
              <p>当前范围与「{course.title}」不一定相同。请在平台设置中核对课堂范围。</p>
            </details>
          </div>
          <YuketangTaskArea courses={platforms.yuketang.courses} view="player" detailMode
            desktop={desktop} connected={platforms.yuketang.status==="connected"&&!scopeDirty}
            events={activity}
            onEvent={(action,result,detail,context)=>recordEvent("雨课堂",action,result,detail,context)}/>
        </>}
      </section>
      {course.platform==="zhidao"?<>
        <CollapsibleSection id={scope+"chapters"} title="课程章节与资源" defaultExpanded={true}>
          <ZhidaoCourseDetailPanel key={"chapters:"+course.course_id} course={course} desktop={desktop}
            onCoursesUpdated={updateCourses}
            autoVerifyActive={autoVerify.enabled&&autoVerify.courseId===course.course_id&&
              platforms.zhidao.status==="connected"}/>
        </CollapsibleSection>
        <CollapsibleSection id={scope+"mastery"} title="AI 掌握度" defaultExpanded={false} lazy>
          {course.course_type==="ai"
            ?<>
              <div className="sf-mastery-start-shortcut">
                <span>全课程自动练习：四种首轮策略、后台续轮、服务器掌握度核验。</span>
                <button type="button" className="secondary"
                  onClick={()=>setMasteryDialogCourseKey(course.course_id)}>
                  <ListChecks size={15}/>配置并启动全自动
                </button>
              </div>
              <MasteryPanel key={"mastery:"+course.course_id} courseKey={course.course_id}
                courseTitle={course.title} desktop={desktop}/>
            </>
            :<p className="sf-muted" role="note">
              掌握度习题只存在于知到 AI 课程。当前课程是共享课，
              知识点掌握度请以课程页的服务器进度为准。
            </p>}
        </CollapsibleSection>
        <CollapsibleSection id={scope+"server"} title="服务器进度核验" defaultExpanded={false}>
          <ZhidaoProgressPanel key={"server:"+course.course_id} courses={platforms.zhidao.courses} desktop={desktop} connected={platforms.zhidao.status==="connected"} onCoursesUpdated={updateCourses} courseId={course.course_id} courseTitle={course.title} detailMode
            autoVerifyCourseId={autoVerify.courseId} autoVerifyEnabled={autoVerify.enabled} autoVerifyError={autoVerifyError}
            onAutoVerifyChange={configureAutoVerify}
            onEvent={(action,result,detail,context)=>recordEvent("知到",action,result,detail,context)}/>
        </CollapsibleSection>
      </>:course.platform==="ucampus"?<>
        <CollapsibleSection id={scope+"chapters"} title="课程章节与资源" defaultExpanded={true}>
          <UCampusCourseDetailPanel key={"ucampus-catalog:"+course.course_id} course={course} desktop={desktop}/>
        </CollapsibleSection>
      </>:course.platform==="xuexitong"?<>
        <CollapsibleSection id={scope+"chapters"} title="课程章节与资源" defaultExpanded={true}>
          <XuexitongCourseDetailPanel key={"xuexitong-catalog:"+course.course_id} course={course} desktop={desktop}/>
        </CollapsibleSection>
      </>:<>
        <CollapsibleSection id={scope+"chapters"} title="课程章节与资源" defaultExpanded={true}>
          <YuketangCourseDetailPanel key={"yuketang-catalog:"+course.course_id} course={course} desktop={desktop}
            connected={platforms.yuketang.status==="connected"} scopeDirty={scopeDirty}/>
        </CollapsibleSection>
      </>}
      {course.platform==="zhidao"&&<SettingsDialog
        wide
        open={masteryDialogCourseKey===course.course_id} dark={dark}
        kicker="知到 · 后台学习任务"
        title={course.title+" · 全自动掌握度"}
        onClose={()=>setMasteryDialogCourseKey(null)}>
        {course.course_type==="ai"
          ?<MasteryAutoPanel key={"mastery-auto:"+course.course_id}
            courseKey={course.course_id} desktop={desktop}/>
          :<div role="note" className="sf-mastery-course-notice">
            <strong>当前课程不能启动 AI 掌握度自动练习</strong>
            <p>{course.course_type==="shared"
              ?"当前课程标记为共享课，平台没有这类 AI 掌握度练习。"
              :"尚未识别到这门课的 AI 课程类型。"}请先同步课程数据，
              确认在知到官方课程页面中存在掌握度习题。不会把共享课误当成 AI 课程提交。</p>
          </div>}
      </SettingsDialog>}
      <SettingsDialog open={courseLogsOpen} dark={dark} title={course.title+" · 日志与诊断"}
        onClose={()=>setCourseLogsOpen(false)}>
        <ZhidaoActivityPanel embedded events={courseEvents(activity,course.platform,course.course_id)}/>
        <button className="secondary" type="button" onClick={()=>{setCourseLogsOpen(false);setPage("logs");}}>
          查看平台与历史未归属记录
        </button>
      </SettingsDialog>
    </section>;
  };

  const activeSelectedCourse=selectedSessionCourse(courses,selectedCourse);
  const workspaceCourse=(page==="platform-zhidao"&&activeSelectedCourse?.platform==="zhidao"
    ||page==="platform-yuketang"&&activeSelectedCourse?.platform==="yuketang"
    ||page==="platform-xuexitong"&&activeSelectedCourse?.platform==="xuexitong"
    ||page==="platform-ucampus"&&activeSelectedCourse?.platform==="ucampus")
    ?activeSelectedCourse:null;
  const headerPlatform:Platform|null=page==="platform-zhidao"?"zhidao":page==="platform-yuketang"?"yuketang":page==="platform-xuexitong"?"xuexitong":page==="platform-ucampus"?"ucampus":null;
  const activeMetric=workspaceCourse?courseMetric(workspaceCourse,workspaceCourse.platform==="yuketang"?yuketangSummaries[workspaceCourse.course_id]:undefined):null;
  const activeCourseProgress=activeMetric?.percent??null;
  const platformOverview=headerPlatform?platformProgressOverview(platforms[headerPlatform].courses,yuketangSummaries):null;

  const renderCourses=(platform:Platform)=> <PlatformCourseList platform={platform} state={platforms[platform]}
    query={courseQueries[platform]} feedback={syncFeedback[platform]} yuketangSummaries={yuketangSummaries}
    onQueryChange={value=>setCourseQueries(previous=>({...previous,[platform]:value}))}
    inspectCourse={inspectCourse} onLogin={()=>{
      setPlatformLoginExpanded(previous=>({...previous,[platform]:true}));
      openPlatformSettings(platform,"account");
    }}/>;

  const renderTasks=()=> <RuntimeTaskList loading={runtime.loading} tasks={runtime.tasks} courses={courses} events={activity} desktop={desktop} onRefresh={runtime.refresh} onInspect={inspectCourse}
    onEvent={(action,result,detail,context)=>recordEvent(context?.runner==="yuketang"?"雨课堂":"知到",action,result,detail,context)}/>;
  const selectWorkspaceCourse=useCallback((item:RecordItem)=>{
    const course=platforms[item.platform].courses.find(candidate=>candidate.course_id===item.id&&!candidate.stale);
    if(!course)return;
    if(course.platform==="zhidao"){
      setAutoVerify(previous=>previous.courseId===course.course_id?previous:{
        ...previous,courseId:course.course_id,enabled:previous.preferences[course.course_id]??true
      });
    }
    setZhsCourseSettingsOpen(false);setPlatformSettingsOpen(null);setCourseLogsOpen(false);
    setSelectedCourse(course);setPage("platform-"+course.platform as Page);
    void loadWorkspaceCourse(item);
  },[platforms,loadWorkspaceCourse]);
  const renderWorkspaceEngine=(tab:WorkspaceEngineTab)=>{
    if(tab==="tasks")return <>
      <TaskRecoveryPanel desktop={desktop} consentAccepted={consentAccepted} visible
        tasks={runtime.tasks} loading={runtime.loading}
        connected={{zhidao:platforms.zhidao.status==="connected",yuketang:platforms.yuketang.status==="connected"}}
        courses={courses} onRefresh={runtime.refresh}/>
      {renderTasks()}
    </>;
    if(tab==="records")return <ExecutionRecordsView activity={activity} courses={courses}
      filter={recordFilter} onFilterChange={setRecordFilter} inspectCourse={inspectCourse}/>;
    return <OperationLogsView activity={activity} courses={courses}
      filter={logFilter} onFilterChange={setLogFilter} inspectCourse={inspectCourse}
      onClear={()=>setClearLogsOpen(true)}/>;
  };
  const renderWorkspaceCourseOperations=(item:RecordItem)=>{
    const course=platforms[item.platform].courses.find(candidate=>candidate.course_id===item.id&&!candidate.stale);
    if(!course)return null;
    return <details className="sf-2030-course-operations">
      <summary>展开原有课程功能（播放、进度核验、掌握度与课程日志）</summary>
      <div className="sf-2030-course-operations-body">{renderCourseWorkspace(course)}</div>
    </details>;
  };

  if(uiMode==="prototype2030"){
    const workspaceHeaderPlatform=(workspacePage==="zhidao"||workspacePage==="yuketang"||workspacePage==="xuexitong"||workspacePage==="ucampus")?workspacePage:null;
    return <>
      <Workspace desktop={desktop} snapshot={workspaceSnapshot} runtimeSlots={workspaceRuntimeSlots} page={workspacePage} onPageChange={handleWorkspacePageChange} selectedCourseId={selectedCourse?.course_id??""}
        engineTab={workspaceEngineTab} onEngineTabChange={setWorkspaceEngineTab}
        themeMode={mode} onThemeModeChange={setMode}
        onRefresh={()=>void refresh()} refreshing={busy==="status"} connectionNotice={notice}
        lastRefreshLabel={lastStatusCheckAt.current?"最近检查："+new Date(lastStatusCheckAt.current).toLocaleTimeString():""}
        onCourseSelected={selectWorkspaceCourse} onLessonSelected={loadWorkspaceLesson}
        onRefreshCourse={refreshWorkspaceCourse} lessonDetails={workspaceLessonDetails}
        lessonDetailStates={workspaceLessonDetailStates}
        renderConnectionPanel={platform=><PlatformConnections platform={platform} desktop={desktop&&consentAccepted}
          dark={dark} status={platforms[platform].status} onChanged={()=>{
            invalidatePlatform(platform);
            recordEvent(platformNames[platform],"更新账号连接","success","账号连接状态已更新");
            void refresh();
          }}/>}
        renderCourseOperations={renderWorkspaceCourseOperations}
        renderEngine={renderWorkspaceEngine}
        renderQuestionBank={()=> <QuestionBankSettingsPanel desktop={desktop&&consentAccepted} dark={dark}/>}
        onOpenSettings={()=>openGlobalSettings()}
        onOpenUpdates={()=>openGlobalSettings("updates")}
        onOpenPlatformSettings={platform=>openPlatformSettings(platform,"parameters")}/>
      {workspaceHeaderPlatform&&<SettingsDialog open={platformSettingsOpen===workspaceHeaderPlatform} dark={dark}
        navigation={renderSettingsNavigation(workspaceHeaderPlatform)} contentKey={platformSettingsSection}
        title={platformNames[workspaceHeaderPlatform]+" · 设置"} onClose={closePlatformSettings}
        footer={<div className="actions">
          <button className="secondary" type="button" disabled={settingsDraft.saving}
            onClick={()=>guardSettingsNavigation(()=>{setPlatformSettingsOpen(null);setPage("logs");})}>日志与诊断</button>
          <button className="secondary" type="button" disabled={settingsDraft.saving}
            onClick={closePlatformSettings}>关闭</button>
        </div>}>
        {platformSettingsOpen===workspaceHeaderPlatform&&renderPlatformSettings(workspaceHeaderPlatform)}
      </SettingsDialog>}
      <GlobalSettingsModal open={globalSettingsOpen} dark={dark}
        activeTab={globalSettingsTab} onTabChange={setGlobalSettingsTab} onClose={()=>setGlobalSettingsOpen(false)}>
        {globalSettingsTab==="questionbank"&&<QuestionBankSettingsPanel desktop={desktop&&consentAccepted} dark={dark}/>}
        {globalSettingsTab==="general"&&<AppearanceSettings mode={mode} onModeChange={setMode} compactCards={compactCards} onCompactChange={setCompactCards}/>}
        <UpdatePanel desktop={desktop&&consentAccepted} visible={globalSettingsOpen&&globalSettingsTab==="updates"} embedded
          onDownloaded={setNotice} onOpenChangelog={releaseChangelog.openHistory}/>
        {globalSettingsTab==="about"&&<AboutOpenSourcePanel desktop={desktop} onOpenDeveloper={()=>setGlobalSettingsTab("developer")}/>}
        {globalSettingsTab==="developer"&&<DeveloperSitePanel desktop={desktop}/>}
      </GlobalSettingsModal>
      <StudyFlowConsentGate desktop={desktop} dark={dark} onAccepted={()=>setConsentAccepted(true)} onResolved={onStartupReady}/>
      <ReleaseNotesDialog state={releaseChangelog.dialog} dark={dark} onClose={releaseChangelog.close}
        onRetry={releaseChangelog.retry} onOpenUpdates={()=>{releaseChangelog.close();openGlobalSettings("updates");}}/>
      {qrOpen&&<ZhidaoQrDialog dark={dark} onClose={()=>setQrOpen(false)}
        onVerified={()=>{setQrOpen(false);invalidatePlatform("zhidao");recordEvent("知到","扫码登录","success","知到服务端验证通过");void refresh().then(()=>setNotice(previous=>previous||"知到登录已通过服务端核验。"));}}/>}
      <ConfirmDialog open={discardSettingsOpen} dark={dark} danger
        title="放弃尚未保存的修改？" description="当前设置表单中的修改还没有保存。离开后将恢复为最近一次已确认的设置。"
        confirmLabel="放弃修改" cancelLabel="继续编辑"
        onConfirm={()=>resolveSettingsDiscard(true)} onCancel={()=>setDiscardSettingsOpen(false)}/>
      <ConfirmDialog open={clearLogsOpen} dark={dark} danger
        title="清空本机操作记录？" description="将删除学序保存在本机的操作与核验记录。"
        warning="不会删除平台课程、官方学习记录或账号凭据。清空后无法恢复这些本机记录。"
        confirmLabel="清空记录" cancelLabel="取消"
        onConfirm={()=>{setActivity([]);try{window.localStorage.removeItem(ACTIVITY_KEY);}catch{};setClearLogsOpen(false);}}
        onCancel={()=>setClearLogsOpen(false)}/>
      <ConfirmDialog open={clearDialogOpen} dark={dark} danger busy={busy==="clear"}
        title="清除学序保存的雨课堂凭据？"
        description="此操作将清除学序在 Windows 凭据管理器中保存的雨课堂登录会话。"
        warning="需要重新配置会话才能继续读取课程；不会删除原版雨课堂文件或课程记录。"
        confirmLabel="确认清除" cancelLabel="保留登录"
        onConfirm={()=>void clear()} onCancel={()=>setClearDialogOpen(false)}/>
    </>;
  }
  return <>
    <AppShell page={page} settingsOpen={globalSettingsOpen} onOpenSettings={()=>openGlobalSettings()} onNavigate={next=>{
      if(next==="platform-zhidao"){goPlatform("zhidao");return;}
      if(next==="platform-yuketang"){goPlatform("yuketang");return;}
      if(next==="platform-xuexitong"){goPlatform("xuexitong");return;}
      if(next==="platform-ucampus"){goPlatform("ucampus");return;}
      setPlatformSettingsOpen(null);
      setZhsCourseSettingsOpen(false);
      setSelectedCourse(null);
      setPage(next);
    }}
      dark={dark} onThemeToggle={toggleTheme} onRefresh={()=>void refresh()} refreshBusy={Boolean(busy)} refreshing={busy==="status"}
      desktop={desktop} notice={notice} onDismissNotice={()=>setNotice("")}
      compact={compactCards}
      headerTitle={workspaceCourse?"课程详情":undefined}
      currentPlatform={headerPlatform?platformNames[headerPlatform]:undefined}
      currentCourseTitle={workspaceCourse?.title} courseProgress={activeCourseProgress} platformOverview={platformOverview}
      metricLabel={activeMetric?.label}
      courseEvidence={workspaceCourse?.platform==="yuketang"&&activeMetric
        ?activeMetric.evidenceLabel+" · "+activeMetric.detail:activeMetric?.evidenceLabel}
      courseVerifiedAt={activeMetric?.verifiedAt}
      currentPlatformStatus={headerPlatform?platforms[headerPlatform].status:undefined}
      selectedCourseId={workspaceCourse?.course_id??""}
      courseOptions={headerPlatform?platforms[headerPlatform].courses.filter(course=>!course.stale).map(course=>({id:course.course_id,title:course.title})):[]}
      onCourseSelect={id=>{
        if(!id){setSelectedCourse(null);return;}
        const course=courses.find(course=>course.platform===headerPlatform&&course.course_id===id&&!course.stale);
        if(course)inspectCourse(course);
      }}>
      <TaskRecoveryPanel desktop={desktop} consentAccepted={consentAccepted}
        visible={page==="home"||page==="tasks"} tasks={runtime.tasks} loading={runtime.loading}
        connected={{zhidao:platforms.zhidao.status==="connected",yuketang:platforms.yuketang.status==="connected"}}
        courses={courses} onRefresh={runtime.refresh}/>
      {page==="home"&&<>{renderPlatforms()}<CourseMetrics courseCount={courses.length} learningCount={learningCount} completedCount={completedCount} unverifiedCount={courses.length-verifiedCourses.length}/><RecentCourses courses={courses} yuketangSummaries={yuketangSummaries} onOpenPlatforms={()=>setPage("platforms")} inspectCourse={inspectCourse}/></>}
      {page==="tasks"&&renderTasks()}
      {page==="platforms"&&renderPlatforms()}
      {page==="platform-zhidao"&&renderPlatformDetail("zhidao")}
      {page==="platform-yuketang"&&renderPlatformDetail("yuketang")}
      {page==="platform-xuexitong"&&renderPlatformDetail("xuexitong")}
      {page==="platform-ucampus"&&renderPlatformDetail("ucampus")}
      {page==="records"&&<ExecutionRecordsView activity={activity} courses={courses} filter={recordFilter} onFilterChange={setRecordFilter} inspectCourse={inspectCourse}/>}
      {page==="logs"&&<OperationLogsView activity={activity} courses={courses} filter={logFilter} onFilterChange={setLogFilter} inspectCourse={inspectCourse} onClear={()=>setClearLogsOpen(true)}/>}
    </AppShell>
    <GlobalSettingsModal open={globalSettingsOpen} dark={dark}
      activeTab={globalSettingsTab} onTabChange={setGlobalSettingsTab} onClose={()=>setGlobalSettingsOpen(false)}>
      {globalSettingsTab==="questionbank"&&<QuestionBankSettingsPanel desktop={desktop&&consentAccepted} dark={dark}/>}
      {globalSettingsTab==="general"&&<AppearanceSettings mode={mode} onModeChange={setMode} compactCards={compactCards} onCompactChange={setCompactCards}/>}
      <UpdatePanel desktop={desktop&&consentAccepted}
        visible={globalSettingsOpen&&globalSettingsTab==="updates"} embedded
        onDownloaded={setNotice} onOpenChangelog={releaseChangelog.openHistory}/>
      {globalSettingsTab==="about"&&<AboutOpenSourcePanel desktop={desktop} onOpenDeveloper={()=>setGlobalSettingsTab("developer")}/>}
      {globalSettingsTab==="developer"&&<DeveloperSitePanel desktop={desktop}/>} 
    </GlobalSettingsModal>
    <StudyFlowConsentGate desktop={desktop} dark={dark} onAccepted={()=>setConsentAccepted(true)} onResolved={onStartupReady}/>
    <ReleaseNotesDialog state={releaseChangelog.dialog} dark={dark} onClose={releaseChangelog.close}
      onRetry={releaseChangelog.retry}
      onOpenUpdates={()=>{releaseChangelog.close();openGlobalSettings("updates");}}/>
    {qrOpen&&<ZhidaoQrDialog dark={dark} onClose={()=>setQrOpen(false)}
      onVerified={()=>{setQrOpen(false);
        invalidatePlatform("zhidao");
        recordEvent("知到","扫码登录","success","知到服务端验证通过");
        void refresh().then(()=>setNotice(previous=>previous||"知到登录已通过服务端核验。"));}}/>}
    <ConfirmDialog open={discardSettingsOpen} dark={dark} danger
      title="放弃尚未保存的修改？"
      description="当前设置表单中的修改还没有保存。离开后将恢复为最近一次已确认的设置。"
      confirmLabel="放弃修改" cancelLabel="继续编辑"
      onConfirm={()=>resolveSettingsDiscard(true)} onCancel={()=>resolveSettingsDiscard(false)}/>
    <ConfirmDialog open={clearLogsOpen} dark={dark} danger
      title="清空本机操作记录？"
      description="将删除学序保存在本机的操作与核验记录。"
      warning="不会删除平台课程、官方学习记录或账号凭据。清空后无法恢复这些本机记录。"
      confirmLabel="清空记录" cancelLabel="取消"
      onConfirm={()=>{setActivity([]);try{window.localStorage.removeItem(ACTIVITY_KEY);}catch{};setClearLogsOpen(false);}}
      onCancel={()=>setClearLogsOpen(false)}/>
    <ConfirmDialog open={clearDialogOpen} dark={dark} danger busy={busy==="clear"}
      title="清除学序保存的雨课堂凭据？"
      description="此操作将清除学序在 Windows 凭据管理器中保存的雨课堂登录会话。"
      warning="需要重新配置会话才能继续读取课程；不会删除原版雨课堂文件或课程记录。"
      confirmLabel="确认清除" cancelLabel="保留登录"
      onConfirm={()=>void clear()} onCancel={()=>setClearDialogOpen(false)}/>
  </>;
}
