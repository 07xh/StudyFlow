import React,{useCallback,useEffect,useMemo,useRef,useState} from "react";
import {createRoot} from "react-dom/client";
import {StudyFlowConsentGate} from "../components/StudyFlowConsentGate";
import "./consent.css";
import {fetchStatuses,fetchCoursesFromDesktop,friendlyBridgeError,isDesktop,request} from "../bridge";
import type {Platform} from "../types";
import {platformNames} from "../presentation";
import {Workspace} from "./Workspace";
import {PlatformConnections} from "./PlatformConnections";
import {adaptReadOnlyDirectory,type DirectoryPlatform,type DirectorySnapshot} from "./directoryAdapter";
import type {ChapterDirectory} from "./chapterAdapter";
import {loadCourseChapterDirectory,loadPlatformDirectory,loadLessonTaskDetails,type ReadOnlyRequest,type ReadOnlySource} from "./readOnlySource";
import {courseIdentity,type RecordItem,type TaskDetail,type Lesson} from "./model";

const source:ReadOnlySource={
 fetchStatuses,
 fetchCourses:fetchCoursesFromDesktop,
 request:<T,>(message:ReadOnlyRequest)=>request<T>(message)
};
function LiveReadOnlyWorkspace(){
 const desktop=isDesktop();
 const [consentAccepted,setConsentAccepted]=useState(!desktop);
 const [platforms,setPlatforms]=useState<DirectoryPlatform[]>([]);
 const [chapters,setChapters]=useState<ChapterDirectory[]>([]);
 const [courseErrors,setCourseErrors]=useState<Partial<Record<Platform,string>>>({});
 const [chapterStates,setChapterStates]=useState<NonNullable<DirectorySnapshot["chapterStates"]>>({});
 const [lessonDetails,setLessonDetails]=useState<Record<string,TaskDetail[]>>({});
 const [lessonDetailStates,setLessonDetailStates]=useState<Record<string,{status:"loading"|"error"|"ready";message?:string}>>({});
 const [notice,setNotice]=useState("");
 const [refreshing,setRefreshing]=useState(false);
 const [lastRefresh,setLastRefresh]=useState<number|null>(null);
 const [dataRevision,setDataRevision]=useState(0);
 const generation=useRef(0),loaded=useRef(new Set<string>()),loading=useRef(new Set<string>()),taskLoaded=useRef(new Set<string>()),taskLoading=useRef(new Set<string>()),started=useRef(false);
 const refresh=useCallback(async()=>{
  if(!desktop){setNotice("真实课程数据接入仅支持 Windows 桌面版；浏览器页面不读取或模拟账号数据。");return;}
  if(!consentAccepted)return;
  const seq=++generation.current;
  setRefreshing(true);setNotice("");
  try{
   const result=await loadPlatformDirectory(source);
   if(seq!==generation.current)return;
   setPlatforms(result.platforms);setCourseErrors(result.courseErrors);
   setChapters([]);setChapterStates({});setLessonDetails({});setLessonDetailStates({});loaded.current.clear();loading.current.clear();taskLoaded.current.clear();taskLoading.current.clear();
   setLastRefresh(Date.now());setDataRevision(v=>v+1);
   const failed=Object.entries(result.courseErrors).map(([p,error])=>(platformNames[p as Platform]||p)+"："+friendlyBridgeError(new Error(error)));
   if(failed.length)setNotice("部分平台课程目录读取失败："+failed.join("；"));
  }catch(error){if(seq===generation.current)setNotice(friendlyBridgeError(error));}
  finally{if(seq===generation.current)setRefreshing(false);}
 },[desktop,consentAccepted]);
 useEffect(()=>{if(!desktop){setNotice("真实课程数据接入仅支持 Windows 桌面版；浏览器页面不读取或模拟账号数据。");return;}if(!consentAccepted||started.current)return;started.current=true;void refresh();},[desktop,consentAccepted,refresh]);
 const loadSelectedCourse=useCallback(async(item:RecordItem)=>{
  if(!desktop||!consentAccepted)return;
  const key=courseIdentity(item);
  if(loaded.current.has(key)||loading.current.has(key))return;
  const platform=platforms.find(p=>p.platform===item.platform);
  const course=platform?.courses.find(c=>c.course_id===item.id);
  if(!course||platform?.status!=="connected")return;
  const seq=generation.current;
  loading.current.add(key);setChapterStates(prev=>({...prev,[key]:{status:"loading"}}));
  try{
   const entry=await loadCourseChapterDirectory(source,course);
   if(seq!==generation.current)return;
   setChapters(prev=>[...prev.filter(e=>!(e.platform===entry.platform&&e.courseId===entry.courseId)),entry]);
   loaded.current.add(key);
   setChapterStates(prev=>{const next={...prev};delete next[key];return next;});
  }catch(error){
   if(seq===generation.current)setChapterStates(prev=>({...prev,[key]:{status:"error",message:friendlyBridgeError(error)}}));
  }finally{loading.current.delete(key);}
 },[desktop,consentAccepted,platforms,dataRevision]);
 const loadSelectedLesson=useCallback(async(item:RecordItem,lesson:Lesson)=>{
  if(!desktop||!consentAccepted||(item.platform!=="xuexitong"&&item.platform!=="ucampus"))return;
  const key=courseIdentity(item)+"|"+lesson.id;
  if(taskLoaded.current.has(key)||taskLoading.current.has(key))return;
  const platform=platforms.find(p=>p.platform===item.platform);
  const course=platform?.courses.find(c=>c.course_id===item.id);
  if(!course||platform?.status!=="connected")return;
  const seq=generation.current;taskLoading.current.add(key);
  setLessonDetailStates(prev=>({...prev,[key]:{status:"loading"}}));
  try{
   const tasks=await loadLessonTaskDetails(source,course,lesson);
   if(seq!==generation.current)return;
   setLessonDetails(prev=>({...prev,[key]:tasks}));
   setLessonDetailStates(prev=>({...prev,[key]:{status:"ready"}}));
   taskLoaded.current.add(key);
  }catch(error){if(seq===generation.current)setLessonDetailStates(prev=>({...prev,[key]:{status:"error",message:friendlyBridgeError(error)}}));}
  finally{taskLoading.current.delete(key);}
 },[desktop,consentAccepted,platforms,dataRevision]);
 const refreshSelectedCourse=useCallback((item:RecordItem)=>{
  if(!desktop||!consentAccepted)return;
  const key=courseIdentity(item),prefix=key+"|";if(loading.current.has(key))return;
  loaded.current.delete(key);setChapters(prev=>prev.filter(e=>!(e.platform===item.platform&&e.courseId===item.id)));
  setLessonDetails(prev=>{const next={...prev};for(const k of Object.keys(next))if(k.startsWith(prefix))delete next[k];return next;});
  setLessonDetailStates(prev=>{const next={...prev};for(const k of Object.keys(next))if(k.startsWith(prefix))delete next[k];return next;});
  for(const k of [...taskLoaded.current])if(k.startsWith(prefix))taskLoaded.current.delete(k);
  void loadSelectedCourse(item);
 },[desktop,consentAccepted,loadSelectedCourse]);
 const snapshot=useMemo(()=>({...adaptReadOnlyDirectory(platforms,chapters),courseErrors,chapterStates}),[platforms,chapters,courseErrors,chapterStates]);
 return <><Workspace snapshot={snapshot} onRefresh={desktop&&consentAccepted?refresh:undefined} refreshing={refreshing} connectionNotice={notice} lastRefreshLabel={lastRefresh?"最近读取："+new Date(lastRefresh).toLocaleTimeString():""} onCourseSelected={loadSelectedCourse} lessonDetails={lessonDetails} lessonDetailStates={lessonDetailStates} onLessonSelected={loadSelectedLesson} onRefreshCourse={refreshSelectedCourse} renderConnectionPanel={platform=><PlatformConnections platform={platform} desktop={desktop&&consentAccepted} dark={document.documentElement.dataset.theme==="dark"} status={snapshot.platformStatus[platform]} onChanged={()=>{void refresh();}}/>}/><StudyFlowConsentGate desktop={desktop} dark={false} onAccepted={()=>setConsentAccepted(true)}/></>;
}
createRoot(document.getElementById("root")!).render(<React.StrictMode><LiveReadOnlyWorkspace/></React.StrictMode>);
