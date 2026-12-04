import type {Course,Platform,PlatformState} from "../types";
import type {ZhidaoCourseDetail,YuketangCourseProgress,UCampusUnit} from "../bridge";
import type {XuexitongChapter} from "../xuexitongCatalog";
import type {ChapterDirectory} from "./chapterAdapter";
import type {Lesson,TaskDetail} from "./model";
import type {XuexitongTaskItem,UCampusTask} from "../bridge";
import type {DirectoryPlatform} from "./directoryAdapter";

export type ReadOnlyRequest =
 |{operation:"zhidao.course.detail";course_key:string}
 |{operation:"yuketang.course.detail";course_id:string;offset:number;limit:number}
 |{operation:"xuexitong.chapters.list";course_id:string}
 |{operation:"ucampus.units.list";course_id:string}
 |{operation:"xuexitong.chapter.tasks";course_id:string;chapter_id:string}
 |{operation:"ucampus.unit.tasks";course_id:string;unit_id:string};
export type ReadOnlySource={
 fetchStatuses:()=>Promise<PlatformState[]>;
 fetchCourses:(platform:Platform)=>Promise<Course[]>;
 request:<T>(message:ReadOnlyRequest)=>Promise<T>;
};
export type PlatformDirectoryResult={platforms:DirectoryPlatform[];courseErrors:Partial<Record<Platform,string>>};
const platforms:Platform[]=["zhidao","yuketang","xuexitong","ucampus"];
function errorCode(error:unknown){return error instanceof Error?error.message:"PLATFORM_NOT_READY";}
function validChapter(value:unknown):value is XuexitongChapter{
 if(!value||typeof value!=="object")return false;
 const row=value as Record<string,unknown>;
 return typeof row.id==="string"&&row.id.length>0&&typeof row.title==="string"&&
  typeof row.completed==="boolean"&&typeof row.locked==="boolean";
}
function validUnit(value:unknown):value is UCampusUnit{
 if(!value||typeof value!=="object")return false;
 const row=value as Record<string,unknown>;
 return typeof row.id==="string"&&row.id.length>0&&typeof row.title==="string"&&
  (row.completed===null||typeof row.completed==="boolean");
}
function validYuketangPage(data:YuketangCourseProgress,courseId:string,offset:number){
 if(!data||data.course_id!==courseId||data.offset!==offset||
  !Number.isInteger(data.total)||data.total<0||data.total>5000||
  (data.next_offset!==null&&(!Number.isInteger(data.next_offset)||data.next_offset<=offset||data.next_offset>data.total))||
  !Array.isArray(data.items)||data.items.length>8||offset+data.items.length>data.total||
  (data.next_offset!==null&&data.next_offset!==offset+data.items.length)||
  (data.next_offset===null&&offset+data.items.length<data.total)||
  (data.next_offset!==null&&data.items.length===0))return false;
 return data.items.every(item=>item&&typeof item.id==="string"&&item.id.length>0&&
  typeof item.name==="string"&&typeof item.chapter==="string"&&
  (item.progress_percent===null||typeof item.progress_percent==="number"&&Number.isFinite(item.progress_percent)&&item.progress_percent>=0&&item.progress_percent<=100)&&
  (item.verified_at===null||typeof item.verified_at==="string")&&
  (item.server_completed===null||typeof item.server_completed==="boolean")&&
  (item.progress_percent===null?item.server_completed===null:typeof item.server_completed==="boolean"&&item.verified_at!==null));
}
export async function loadPlatformDirectory(source:ReadOnlySource):Promise<PlatformDirectoryResult>{
 const statuses=await source.fetchStatuses();
 if(!Array.isArray(statuses)||statuses.length!==4||new Set(statuses.map(s=>s.platform)).size!==4||
  platforms.some(p=>!statuses.some(s=>s.platform===p)))throw new Error("INVALID_IPC_RESPONSE");
 const courseErrors:PlatformDirectoryResult["courseErrors"]={};
 const results=await Promise.all(statuses.map(async status=>{
  const base:DirectoryPlatform={platform:status.platform,status:status.status,courses:[]};
  if(status.status!=="connected")return base;
  try{
   const courses=await source.fetchCourses(status.platform);
   if(!Array.isArray(courses)||courses.some(c=>c.platform!==status.platform))throw new Error("INVALID_IPC_RESPONSE");
   return {...base,courses};
  }catch(error){courseErrors[status.platform]=errorCode(error);return base;}
 }));
 return {platforms:results,courseErrors};
}
export async function loadCourseChapterDirectory(source:ReadOnlySource,course:Course):Promise<ChapterDirectory>{
 const courseId=course.course_id;
 if(course.platform==="zhidao"){
  const detail=await source.request<ZhidaoCourseDetail>({operation:"zhidao.course.detail",course_key:courseId});
  if(!detail||detail.course_key!==courseId||!Array.isArray(detail.items))throw new Error("INVALID_IPC_RESPONSE");
  return {platform:"zhidao",courseId,detail};
 }
 if(course.platform==="yuketang"){
  const pages:YuketangCourseProgress[]=[];
  let offset=0,total:number|null=null,complete=false;
  for(let count=0;count<626;count++){
   const page=await source.request<YuketangCourseProgress>({operation:"yuketang.course.detail",course_id:courseId,offset,limit:8});
   if(!validYuketangPage(page,courseId,offset)||(total!==null&&page.total!==total))throw new Error("INVALID_IPC_RESPONSE");
   total=page.total;pages.push(page);
   if(page.next_offset===null){complete=true;break;}
   offset=page.next_offset;
  }
  if(!complete)throw new Error("INVALID_IPC_RESPONSE");
  return {platform:"yuketang",courseId,pages};
 }
 if(course.platform==="xuexitong"){
  const chapters=await source.request<XuexitongChapter[]>({operation:"xuexitong.chapters.list",course_id:courseId});
  if(!Array.isArray(chapters)||!chapters.every(validChapter))throw new Error("INVALID_IPC_RESPONSE");
  return {platform:"xuexitong",courseId,chapters};
 }
 const units=await source.request<UCampusUnit[]>({operation:"ucampus.units.list",course_id:courseId});
 if(!Array.isArray(units)||!units.every(validUnit))throw new Error("INVALID_IPC_RESPONSE");
 return {platform:"ucampus",courseId,units};
}

function validXuexitongTask(value:unknown):value is XuexitongTaskItem{
 if(!value||typeof value!=="object")return false;const row=value as Record<string,unknown>;
 return typeof row.id==="string"&&row.id.length>0&&typeof row.title==="string"&&
  typeof row.type==="string"&&typeof row.chapter_id==="string"&&
  (row.completed===null||typeof row.completed==="boolean");
}
function validUCampusTask(value:unknown):value is UCampusTask{
 if(!value||typeof value!=="object")return false;const row=value as Record<string,unknown>;
 return typeof row.id==="string"&&row.id.length>0&&typeof row.unit_id==="string"&&
  typeof row.title==="string"&&typeof row.type==="string"&&
  (row.required===null||typeof row.required==="boolean")&&
  (row.completed===null||typeof row.completed==="boolean");
}
export async function loadLessonTaskDetails(source:ReadOnlySource,course:Course,lesson:Lesson):Promise<TaskDetail[]>{
 if(course.platform==="xuexitong"){
  const tasks=await source.request<XuexitongTaskItem[]>({operation:"xuexitong.chapter.tasks",course_id:course.course_id,chapter_id:lesson.id});
  if(!Array.isArray(tasks)||!tasks.every(validXuexitongTask))throw new Error("INVALID_IPC_RESPONSE");
  return tasks.map(t=>({id:t.id,title:t.title,kind:t.type,completed:t.completed}));
 }
 if(course.platform==="ucampus"){
  const tasks=await source.request<UCampusTask[]>({operation:"ucampus.unit.tasks",course_id:course.course_id,unit_id:lesson.id});
  if(!Array.isArray(tasks)||!tasks.every(validUCampusTask))throw new Error("INVALID_IPC_RESPONSE");
  return tasks.map(t=>({id:t.id,title:t.title,kind:t.type,completed:t.completed,required:t.required}));
 }
 return [];
}
