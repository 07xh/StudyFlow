import {cleanContext,courseEvents,storedActivity,type ActivityFilter,type ActivityEntry,type EventContext,type EventResult} from "./activity";
import {useRuntimeTasks,observeYuketangSlots,type ObservedSlots} from "./runtimeTasks";
import {TaskRecoveryPanel} from "./taskRecovery";
import {getYuketangLiveProgress} from "./legacyPlayback";
import {yuketangScopeIssues} from "./yuketangScopeValidation";
import {RuntimeTaskList} from "./components/RuntimeTaskList";
import {EngineOverview,ExecutionRecordsView,OperationLogsView} from "./ui/ActivityViews";
import {OverviewStats,RuntimeAttention,ActiveRuntimeOverview,RecentCourses,PlatformOverview} from "./ui/HomeViews";
import {YuketangContentPanel} from "./components/YuketangContentPanel";
import {XuexitongLoginPanel,XuexitongCourseDetailPanel,XuexitongSettingsPanel} from "./components/XuexitongPanels";
import {XuexitongHeartbeatPanel} from "./components/XuexitongHeartbeatPanel";
import {UCampusLoginPanel} from "./components/UCampusLoginPanel";
import {UCampusCourseDetailPanel} from "./components/UCampusCourseDetailPanel";
import {UCampusProgressVerifyPanel} from "./components/UCampusProgressVerifyPanel";
import {UCampusFabricatedPanel} from "./components/UCampusFabricatedPanel";
import {useCallback,useEffect,useMemo,useRef,useState,useSyncExternalStore} from "react";
import {ArrowLeft,SlidersHorizontal,Star} from "lucide-react";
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
import {AppShell,readSidebarCollapsed,type Page} from "./ui/AppShell";
import {CollapsibleSection} from "./ui/CollapsibleSection";
import {courseMetric,platformNames,selectedSessionCourse,platformProgressOverview,type YuketangVideoSummary} from "./presentation";
import {PlatformCourseList} from "./ui/PlatformCourseList";
import {PlatformCard} from "./ui/PlatformCard";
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

export default function App({onStartupReady}: {onStartupReady?:()=>void}={}){
  const [page,setPage]=useState<Page>("home");
  const [engineTab,setEngineTab]=useState<"overview"|"tasks"|"records"|"logs">("overview");
  const [zhidaoWorkspaceMode,setZhidaoWorkspaceMode]=useState<"video"|"mastery">("video");
  const [systemSettingsTab,setSystemSettingsTab]=useState<SystemSettingsTab>("appearance");
  function openSystemSettings(tab?:SystemSettingsTab){
    const open=()=>{
      if(tab)setSystemSettingsTab(tab);
      else if(page!=="settings")setSystemSettingsTab("appearance");
      setPlatformSettingsOpen(null);
      setZhsCourseSettingsOpen(false);
      setYuketangCourseSettingsOpen(false);
      setPage("settings");
    };
    if(platformSettingsOpen)guardSettingsNavigation(open);
    else open();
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
  const [yuketangCourseSettingsOpen,setYuketangCourseSettingsOpen]=useState(false);
  const [platformSettingsSection,setPlatformSettingsSection]=useState<PlatformSettingsSection>("parameters");
  const [yuketangScopeJumpRequest,setYuketangScopeJumpRequest]=useState(0);
  const [courseLogsOpen,setCourseLogsOpen]=useState(false);
  const [platformLoginExpanded,setPlatformLoginExpanded]=useState<Record<Platform,boolean>>(readPlatformLoginExpanded);
  useEffect(()=>{
    try{window.localStorage.setItem(PLATFORM_LOGIN_EXPANDED_KEY,JSON.stringify(platformLoginExpanded));}
    catch{/* Local visual preference only. */}
  },[platformLoginExpanded]);
  const initialized=useRef(false);
  const desktop=isDesktop();
  const [consentAccepted,setConsentAccepted]=useState(!desktop);
  const runtime=useRuntimeTasks(desktop&&consentAccepted);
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
  const [yuketangObservedSlots,setYuketangObservedSlots]=useState<{runId:string;slots:ObservedSlots}|null>(null);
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
        if(!live)return;
        const slots=observeYuketangSlots(snapshot);
        setYuketangObservedSlots(previous=>{
          if(!slots||yuketangRunState!=="running")return null;
          return previous?.runId===yuketangRunId&&JSON.stringify(previous.slots)===JSON.stringify(slots)?previous:{runId:yuketangRunId,slots};
        });
        if(!snapshot.available||!Array.isArray(snapshot.video_tasks))return;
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
  function toggleFavoriteCourse(course:Course){
    const key=favoriteCourseKey(course);
    setFavoriteCourseIds(previous=>previous.includes(key)
      ?previous.filter(item=>item!==key):[...previous,key]);
  }

  const courses=useMemo(()=>Object.values(platforms).flatMap(item=>item.courses),[platforms]);
  const favoriteCourses=useMemo(()=>courses.filter(course=>
    !course.stale&&favoriteCourseIds.includes(favoriteCourseKey(course))
  ),[courses,favoriteCourseIds]);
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
    setYuketangCourseSettingsOpen(false);
    setYuketangScopeJumpRequest(0);
    setCourseLogsOpen(false);
    setPlatformSettingsSection(section);
    setPlatformSettingsOpen(platform);
    setPage("platform-settings");
  }
  function openYuketangScopeFields(){
    // Preserve the in-memory session fields while navigating within the platform settings page.
    setPlatformSettingsOpen("yuketang");
    setPlatformSettingsSection("advanced");
    setYuketangScopeJumpRequest(previous=>previous+1);
    setPage("platform-settings");
  }
  function enterCourses(platform:Platform){
    setZhsCourseSettingsOpen(false);
    setYuketangCourseSettingsOpen(false);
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
    setYuketangCourseSettingsOpen(false);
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

  const renderPlatforms=(compact=false)=> <PlatformOverview compact={compact} platforms={platforms} desktop={desktop} busy={Boolean(busy)}
    syncing={{zhidao:syncFeedback.zhidao.phase==="syncing",yuketang:syncFeedback.yuketang.phase==="syncing",xuexitong:syncFeedback.xuexitong.phase==="syncing",ucampus:syncFeedback.ucampus.phase==="syncing"}}
    onRefresh={()=>void refresh()} onSync={platform=>void sync(platform,true)}
    onLogin={platform=>goPlatform(platform,true)} onEnterCourses={enterCourses}/>;

  function guardSettingsNavigation(action:()=>void){
    if(settingsDraft.saving)return;
    if(settingsDraft.dirty){pendingSettingsNavigation.current=action;setDiscardSettingsOpen(true);return;}
    action();
  }
  function closePlatformSettings(){
    const platform=platformSettingsOpen;
    guardSettingsNavigation(()=>{
      setPlatformSettingsOpen(null);
      if(platform)setPage("platform-"+platform as Page);
    });
  }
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
  const renderPlatformSettings=(platform:Platform)=> <section className="sf-platform-settings-view" aria-label={platformNames[platform]+"参数设置"}>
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
      {platformSettingsSection==="advanced"&&<>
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
      <button className="secondary" type="button" onClick={()=>{setPlatformSettingsOpen(null);openEngineTab("tasks");}}>
        打开学习任务
      </button>
    </div>}
  </section>;

  const renderPlatformSettingsPage=(platform:Platform)=> <section className="sf-system-settings-page sf-platform-settings-page" aria-label={platformNames[platform]+"设置"}>
    <header className="sf-platform-settings-page-header">
      <button type="button" className="secondary sf-platform-settings-back" onClick={closePlatformSettings}>
        <ArrowLeft size={15}/>返回{platformNames[platform]}
      </button>
      <div className="sf-platform-settings-page-title">
        <small>学习平台 / {platformNames[platform]}</small>
        <h2>{platformNames[platform]}设置</h2>
      </div>
      <div className="sf-platform-settings-page-actions">
        <button type="button" className="secondary" disabled={settingsDraft.saving}
          onClick={()=>guardSettingsNavigation(()=>{setPlatformSettingsOpen(null);openEngineTab("logs");})}>日志与诊断</button>
      </div>
    </header>
    <div className="sf-system-settings-layout">
      <div className="sf-master-pane sf-system-settings-nav sf-platform-settings-nav">
        {renderSettingsNavigation(platform)}
      </div>
      <section className="sf-system-settings-main" aria-label={platformNames[platform]+"设置内容"}>
        <h2 className="sf-system-settings-heading">{platformSettingsSection==="account"?"账号与连接":platformSettingsSection==="parameters"?(platform==="ucampus"?"只读接口说明":"平台默认参数"):"高级管理"}</h2>
        <div className="sf-system-settings-content sf-platform-settings-content">
          {renderPlatformSettings(platform)}
        </div>
      </section>
    </div>
  </section>;

  // Platform settings are a dedicated workspace route; course data is not replaced.
  const renderPlatformDetail=(platform:Platform)=>{
    if(!platformInfo(platform))return null;
    const selected=activeSelectedCourse?.platform===platform?activeSelectedCourse:null;
    const hasCourseData=platforms[platform].courses.length>0;
    return <div className={"sf-platform-workspace sf-platform-workspace-2030"+(!hasCourseData?" sf-platform-workspace-empty":"")}>
      {!selected&&<div className="sf-platform-toolbar actions" role="group" aria-label="平台操作">
        <button type="button" className={platforms[platform].status==="connected"?"secondary":"primary"} onClick={()=>{
          setPlatformLoginExpanded(previous=>({...previous,[platform]:true}));
          openPlatformSettings(platform,"account");
        }}>账号与连接</button>
        <button type="button" className="secondary sf-platform-settings-action"
          onClick={()=>openPlatformSettings(platform,"parameters")}>
          <SlidersHorizontal size={15}/>平台设置
        </button>
        {platforms[platform].status==="connected"&&<button type="button"
          className={hasCourseData?"secondary":"primary"}
          disabled={!desktop||Boolean(busy)||syncFeedback[platform].phase==="syncing"}
          onClick={()=>void sync(platform,true)}>{syncFeedback[platform].phase==="syncing"?"课程同步中…":"同步课程列表"}</button>}
      </div>}
      {hasCourseData
        ?<div className="sf-platform-split">
          {renderCourses(platform)}
          <div className="sf-platform-detail-stage">
            {selected?renderCourseWorkspace(selected):<div className="sf-t1 sf-platform-select-hint"><h2>选择课程</h2><p>从左侧课程列表选择课程，查看章节、学习记录及相关设置。</p></div>}
          </div>
        </div>
        :<div className="sf-platform-empty-layout">{renderCourses(platform)}</div>}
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
    const isFavorite=favoriteCourseIds.includes(favoriteCourseKey(course));
    const showMastery=course.platform==="zhidao";
    return <section className="sf-course-workspace" aria-label={course.title+" · 课程工作台"}>
      {showMastery&&<div className="sf-zhidao-mode-switch" role="tablist" aria-label="知到学习模式">
        <button type="button" role="tab" aria-selected={zhidaoWorkspaceMode==="video"} className={zhidaoWorkspaceMode==="video"?"is-active":""} onClick={()=>setZhidaoWorkspaceMode("video")}>视频学习</button>
        <button type="button" role="tab" aria-selected={zhidaoWorkspaceMode==="mastery"} className={zhidaoWorkspaceMode==="mastery"?"is-active":""} onClick={()=>setZhidaoWorkspaceMode("mastery")}>AI 掌握度</button>
      </div>}
      {showMastery&&zhidaoWorkspaceMode==="mastery"
        ?course.course_type==="ai"
          ?<div className="sf-mastery-workspace-layout" aria-label="AI 掌握度双栏工作台">
            <MasteryPanel key={"mastery:"+course.course_id} courseKey={course.course_id} courseTitle={course.title} desktop={desktop}/>
            <MasteryAutoPanel key={"mastery-auto:"+course.course_id} courseKey={course.course_id} desktop={desktop}/>
          </div>
          :<div className="sf-mastery-workspace-empty" role="status">
            <h3>当前课程没有 AI 掌握度练习</h3>
            <p>当前课程类型为共享课，未返回 AI 掌握度知识点目录。不会将共享课误判为 AI 课程或提交练习。</p>
            <button type="button" className="secondary" onClick={()=>setZhidaoWorkspaceMode("video")}>返回视频学习</button>
          </div>
        :<>
      <div className="sf-course-detail-topline">
        <div className="sf-course-context">
          <button className="secondary sf-course-back" type="button" onClick={()=>enterCourses(course.platform)}><ArrowLeft size={15}/>课程列表</button>
          <h2 title={course.title}>{course.title}</h2>
        </div>
        <div className="sf-course-top-actions">
          <button className="secondary sf-course-settings-action" type="button"
            aria-expanded={course.platform==="yuketang"?yuketangCourseSettingsOpen:zhsCourseSettingsOpen}
            onClick={()=>{
              setCourseLogsOpen(false);
              if(course.platform!=="yuketang"){
                setPlatformSettingsOpen(null);
                setYuketangCourseSettingsOpen(false);
                setZhsCourseSettingsOpen(true);
              }else{
                setPlatformSettingsOpen(null);
                setYuketangCourseSettingsOpen(true);
              }
            }}>
            <SlidersHorizontal size={15}/>{course.platform==="ucampus"?"本课监控":course.platform==="yuketang"?"参数设置":"本课参数"}
          </button>
          {course.platform!=="yuketang"&&<button className="secondary sf-course-platform-settings-action" type="button" onClick={()=>openPlatformSettings(course.platform,"parameters")}>平台设置</button>}
          <button className="secondary sf-course-favorite-action" type="button"
            aria-label={isFavorite?"取消收藏":"收藏课程"} aria-pressed={isFavorite}
            onClick={()=>toggleFavoriteCourse(course)}>
            <Star size={15} fill={isFavorite?"currentColor":"none"}/>{isFavorite?"已收藏":"收藏课程"}
          </button>
          <button className="secondary sf-course-logs-action" type="button"
            onClick={()=>{setPlatformSettingsOpen(null);setCourseLogsOpen(true);}}>日志与诊断</button>
          {!catalogOnly&&<button className="secondary" onClick={()=>{setCourseLogsOpen(false);openEngineTab("tasks");}}>运行任务</button>}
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
              onCourseVerified={updateVerifiedZhidaoCourse} desktop={desktop} connected={platforms.zhidao.status==="connected"} events={activity} onOpenTasks={()=>openEngineTab("tasks")}
              onEvent={(action,result,detail,context)=>recordEvent("知到",action,result,detail,context)}/>
        </>:course.platform==="ucampus"?<>
          <UCampusProgressVerifyPanel course={course} desktop={desktop}/>
          <UCampusFabricatedPanel course={course} desktop={desktop}/>
        </>:course.platform==="xuexitong"?<>
          <XuexitongHeartbeatPanel course={course} desktop={desktop} parametersOpen={zhsCourseSettingsOpen} onParametersClose={()=>setZhsCourseSettingsOpen(false)} dark={dark}/>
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
        <ZhidaoCourseDetailPanel key={"chapters:"+course.course_id} course={course} desktop={desktop} dark={dark}
            onCoursesUpdated={updateCourses}
            autoVerifyActive={autoVerify.enabled&&autoVerify.courseId===course.course_id&&
              platforms.zhidao.status==="connected"}/>
        <CollapsibleSection id={scope+"server"} title="服务器进度核验" defaultExpanded={false}>
          <ZhidaoProgressPanel key={"server:"+course.course_id} courses={platforms.zhidao.courses} desktop={desktop} connected={platforms.zhidao.status==="connected"} onCoursesUpdated={updateCourses} courseId={course.course_id} courseTitle={course.title} detailMode
            autoVerifyCourseId={autoVerify.courseId} autoVerifyEnabled={autoVerify.enabled} autoVerifyError={autoVerifyError}
            onAutoVerifyChange={configureAutoVerify}
            onEvent={(action,result,detail,context)=>recordEvent("知到",action,result,detail,context)}/>
        </CollapsibleSection>
      </>:course.platform==="ucampus"?<>
        <UCampusCourseDetailPanel key={"ucampus-catalog:"+course.course_id} course={course} desktop={desktop} dark={dark}/>
      </>:course.platform==="xuexitong"?<>
        <XuexitongCourseDetailPanel key={"xuexitong-catalog:"+course.course_id} course={course} desktop={desktop} dark={dark}/>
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
              <span className="sf-course-readonly-value">{!course.stale&&course.progress_evidence==="server_verified"&&typeof course.progress_percent==="number"&&Number.isFinite(course.progress_percent)?course.progress_percent+"%":"待核验"}</span>
            </div>
          </section>
          <p className="sf-course-settings-draft-note">详细单元状态及核验结果可在课程工作台查看。</p>
        </div>
      </SettingsDialog>}
      {course.platform==="yuketang"&&<SettingsDialog open={yuketangCourseSettingsOpen} dark={dark} drawer
        title="雨课堂参数设置" kicker={"雨课堂 · "+course.title}
        onClose={()=>setYuketangCourseSettingsOpen(false)}
        footer={<><span className="sf-course-settings-draft-note">播放参数为平台默认配置；课堂阈值按当前课堂保存</span>
          <button type="button" className="primary" onClick={()=>setYuketangCourseSettingsOpen(false)}>完成</button></>}>
        <YuketangTaskArea courses={platforms.yuketang.courses} view="settings" detailMode
          desktop={desktop} connected={platforms.yuketang.status==="connected"&&!scopeDirty}
          events={activity}
          onEvent={(action,result,detail,context)=>recordEvent("雨课堂",action,result,detail,context)}/>
      </SettingsDialog>}
      </>}
      <SettingsDialog open={courseLogsOpen} dark={dark} title={course.title+" · 日志与诊断"}
        onClose={()=>setCourseLogsOpen(false)}>
        <ZhidaoActivityPanel embedded events={courseEvents(activity,course.platform,course.course_id)}/>
        <button className="secondary" type="button" onClick={()=>{setCourseLogsOpen(false);openEngineTab("logs");}}>
          查看平台与历史未归属记录
        </button>
      </SettingsDialog>
    </section>;
  };

  const activeSelectedCourse=selectedSessionCourse(courses,selectedCourse);
  useEffect(()=>{setZhidaoWorkspaceMode("video");},[activeSelectedCourse?.platform,activeSelectedCourse?.course_id]);
  const workspaceCourse=(page==="platform-zhidao"&&activeSelectedCourse?.platform==="zhidao"
    ||page==="platform-yuketang"&&activeSelectedCourse?.platform==="yuketang"
    ||page==="platform-xuexitong"&&activeSelectedCourse?.platform==="xuexitong"
    ||page==="platform-ucampus"&&activeSelectedCourse?.platform==="ucampus")
    ?activeSelectedCourse:null;
  const headerPlatform:Platform|null=page==="platform-settings"?platformSettingsOpen:page==="platform-zhidao"?"zhidao":page==="platform-yuketang"?"yuketang":page==="platform-xuexitong"?"xuexitong":page==="platform-ucampus"?"ucampus":null;
  const activeMetric=workspaceCourse?courseMetric(workspaceCourse,workspaceCourse.platform==="yuketang"?yuketangSummaries[workspaceCourse.course_id]:undefined):null;
  const activeCourseProgress=activeMetric?.percent??null;
  const platformOverview=headerPlatform?platformProgressOverview(platforms[headerPlatform].courses,yuketangSummaries):null;

  const renderCourses=(platform:Platform)=> <PlatformCourseList platform={platform} state={platforms[platform]}
    query={courseQueries[platform]} feedback={syncFeedback[platform]} yuketangSummaries={yuketangSummaries}
    runtimeTasks={runtime.tasks} runtimeLoading={runtime.loading}
    selectedCourseId={activeSelectedCourse?.platform===platform?activeSelectedCourse.course_id:undefined}
    onQueryChange={value=>setCourseQueries(previous=>({...previous,[platform]:value}))}
    inspectCourse={inspectCourse}/>;

  const renderTasks=()=> <RuntimeTaskList loading={runtime.loading} tasks={runtime.tasks} courses={courses} events={activity} desktop={desktop} onRefresh={runtime.refresh} onInspect={inspectCourse}
    onEvent={(action,result,detail,context)=>recordEvent(context?.runner==="yuketang"?"雨课堂":"知到",action,result,detail,context)}/>;
  const openEngineTab=(tab:"tasks"|"records"|"logs")=>{
    setEngineTab(tab);setPlatformSettingsOpen(null);setZhsCourseSettingsOpen(false);setYuketangCourseSettingsOpen(false);
    setSelectedCourse(null);setPage("engine");
  };
  const runtimeSnapshotComplete=desktop&&consentAccepted&&!runtime.loading&&runtime.tasks.length===3&&runtime.tasks.every(task=>!task.unavailable);
  const activeRuntimeTasks=runtime.tasks.filter(task=>task.state==="running"&&!task.unavailable);
  const currentYuketangSlots=desktop&&consentAccepted&&platforms.yuketang.status==="connected"&&!scopeDirty&&yuketangRunState==="running"&&yuketangObservedSlots?.runId===yuketangRunId?yuketangObservedSlots.slots:undefined;
  const activeZhsTasks=activeRuntimeTasks.filter(task=>task.runner==="zhs");
  const unsupportedActiveTasks=activeRuntimeTasks.some(task=>task.runner!=="zhs"&&task.runner!=="yuketang");
  const yuketangSnapshotExpected=activeRuntimeTasks.some(task=>task.runner==="yuketang")||yuketangRunState==="running";
  const slotsFullyObserved=!unsupportedActiveTasks&&activeZhsTasks.every(task=>Boolean(task.slots))&&(!yuketangSnapshotExpected||Boolean(currentYuketangSlots));
  const slotSnapshots=[...activeZhsTasks.map(task=>task.slots),...(currentYuketangSlots?[currentYuketangSlots]:[])];
  const runningVideoCount=runtimeSnapshotComplete&&slotsFullyObserved
    ?slotSnapshots.reduce((count,slots)=>count+(slots?.items.filter(item=>item.kind==="video"&&item.state==="running").length??0),0)
    :null;

  return <>
    <AppShell sidebarState={sidebarState} page={page} onOpenSettings={()=>openSystemSettings()} onOpenUpdates={()=>openSystemSettings("updates")} onOpenQuestionBank={()=>guardSettingsNavigation(()=>{setPlatformSettingsOpen(null);setPage("questionbank");})}
      favoriteCourses={favoriteCourses.map(course=>({id:favoriteCourseKey(course),title:course.title}))}
      onFavoriteCourseSelect={id=>{const course=favoriteCourses.find(item=>favoriteCourseKey(item)===id);if(course)inspectCourse(course);}}
      engineStatus={!desktop?"desktop-only":!consentAccepted||runtime.loading||runtime.tasks.length!==3?"checking":runtime.tasks.some(task=>task.unavailable)?"unavailable":"ready"}
      engineDetail={!desktop?"浏览器预览不连接本地引擎":!consentAccepted?"等待首次授权":runtime.loading?"正在读取执行器状态":
        runtime.tasks.length!==3?"执行器状态尚未完整返回":runtime.tasks.some(task=>task.unavailable)?"部分执行器状态不可用":runtime.tasks.length+" 个执行器已核验"}
      runningVideoCount={runningVideoCount}
      platformStatuses={{zhidao:platforms.zhidao.status,yuketang:platforms.yuketang.status,xuexitong:platforms.xuexitong.status,ucampus:platforms.ucampus.status}}
      onNavigate={next=>guardSettingsNavigation(()=>{
      if(next==="tasks"||next==="records"||next==="logs"){openEngineTab(next);return;}
      if(next==="platform-zhidao"){goPlatform("zhidao");return;}
      if(next==="platform-yuketang"){goPlatform("yuketang");return;}
      if(next==="platform-xuexitong"){goPlatform("xuexitong");return;}
      if(next==="platform-ucampus"){goPlatform("ucampus");return;}
      setPlatformSettingsOpen(null);
      setZhsCourseSettingsOpen(false);
      setSelectedCourse(null);
      setPage(next);
    })}
      dark={dark} onThemeToggle={toggleTheme} onRefresh={()=>void refresh()} refreshBusy={Boolean(busy)} refreshing={busy==="status"}
      desktop={desktop} activity={activity} notice={notice} onDismissNotice={()=>setNotice("")}
      compact={compactCards}
      runningTaskCount={desktop&&consentAccepted&&!runtime.loading&&runtime.tasks.length===3&&runtime.tasks.every(task=>!task.unavailable)
        ?runtime.tasks.filter(task=>task.state==="running"&&!task.unavailable).length:null}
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
        visible={page==="home"||page==="tasks"||(page==="engine"&&engineTab==="tasks")} tasks={runtime.tasks} loading={runtime.loading}
        connected={{zhidao:platforms.zhidao.status==="connected",yuketang:platforms.yuketang.status==="connected"}}
        courses={courses} onRefresh={runtime.refresh}/>
      {page==="home"&&<>
        <OverviewStats tasks={runtime.tasks} courses={courses} verifiedCourseCount={verifiedCourses.length}
          desktop={desktop&&consentAccepted} loading={runtime.loading}
          onOpenTasks={()=>openEngineTab("tasks")} onOpenCourses={()=>setPage("platforms")}
          onOpenResting={()=>document.getElementById("sf-resting-courses")?.scrollIntoView({behavior:"smooth",block:"start"})}/>
        <RuntimeAttention tasks={runtime.tasks} courses={courses} desktop={desktop&&consentAccepted}
          loading={runtime.loading} inspectCourse={inspectCourse} onOpenTasks={()=>openEngineTab("tasks")}/>
        <ActiveRuntimeOverview tasks={runtime.tasks} courses={courses} yuketangSummaries={yuketangSummaries}
          yuketangSlots={desktop&&consentAccepted&&platforms.yuketang.status==="connected"&&!scopeDirty&&yuketangRunState==="running"&&yuketangObservedSlots?.runId===yuketangRunId?yuketangObservedSlots.slots:undefined}
          desktop={desktop&&consentAccepted} loading={runtime.loading}
          inspectCourse={inspectCourse} onOpenTasks={()=>openEngineTab("tasks")}/>
        {renderPlatforms(true)}
        <RecentCourses courses={courses} yuketangSummaries={yuketangSummaries}
          onOpenPlatforms={()=>setPage("platforms")} inspectCourse={inspectCourse}/>
      </>}
      {page==="engine"&&<section className="sf-engine-workspace" aria-label="运行与诊断工作区">
        <div className="sf-engine-tabs" role="tablist" aria-label="运行与诊断分类">
          <button type="button" role="tab" aria-selected={engineTab==="overview"} className={engineTab==="overview"?"is-active":""} onClick={()=>setEngineTab("overview")}>状态概览</button>
          <button type="button" role="tab" aria-selected={engineTab==="tasks"} className={engineTab==="tasks"?"is-active":""} onClick={()=>setEngineTab("tasks")}>运行任务</button>
          <button type="button" role="tab" aria-selected={engineTab==="records"} className={engineTab==="records"?"is-active":""} onClick={()=>setEngineTab("records")}>执行记录</button>
          <button type="button" role="tab" aria-selected={engineTab==="logs"} className={engineTab==="logs"?"is-active":""} onClick={()=>setEngineTab("logs")}>操作日志</button>
        </div>
        {engineTab==="overview"&&<EngineOverview tasks={runtime.tasks} platforms={platforms}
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
      {page==="platform-settings"&&platformSettingsOpen&&renderPlatformSettingsPage(platformSettingsOpen)}
      {page==="platform-zhidao"&&renderPlatformDetail("zhidao")}
      {page==="platform-yuketang"&&renderPlatformDetail("yuketang")}
      {page==="platform-xuexitong"&&renderPlatformDetail("xuexitong")}
      {page==="platform-ucampus"&&renderPlatformDetail("ucampus")}
      {page==="records"&&<ExecutionRecordsView activity={activity} courses={courses} filter={recordFilter} onFilterChange={setRecordFilter} inspectCourse={inspectCourse}/>}
      {page==="logs"&&<OperationLogsView activity={activity} courses={courses} filter={logFilter} onFilterChange={setLogFilter} inspectCourse={inspectCourse} onClear={()=>setClearLogsOpen(true)}/>}
      {page==="questionbank"&&<QuestionBankSettingsPanel desktop={desktop&&consentAccepted} dark={dark}/>}
      {page==="settings"&&<SystemSettingsView activeTab={systemSettingsTab} onTabChange={setSystemSettingsTab}>
        {systemSettingsTab==="appearance"&&<AppearanceSettings mode={mode} onModeChange={setMode} compactCards={compactCards} onCompactChange={setCompactCards} sidebarCollapsed={sidebarState[0]} onSidebarChange={sidebarState[1]}/>}
        {systemSettingsTab==="guardrails"&&<RuntimeGuardrailsSettings desktop={desktop} consentAccepted={consentAccepted}
          tasks={runtime.tasks} loading={runtime.loading} courses={courses} autoVerify={autoVerify}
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
