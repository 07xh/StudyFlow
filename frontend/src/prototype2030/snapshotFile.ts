import {adaptReadOnlyDirectory,type DirectoryPlatform,type DirectorySnapshot} from "./directoryAdapter";
import type {ChapterDirectory} from "./chapterAdapter";

// Only explicitly listed presentation fields are accepted. No raw account or
// credential exports, no persistence, no requests, and no external transport.
type Rule=(value:unknown)=>boolean;
type Obj=Record<string,unknown>;
const hasOwn=(obj:object,key:string)=>Object.prototype.hasOwnProperty.call(obj,key);
const object=(v:unknown):v is Obj=>v!==null&&typeof v==="object"&&!Array.isArray(v);
const text:Rule=v=>typeof v==="string"&&v.length<=4096;
const id:Rule=v=>text(v)&&(v as string).trim().length>0;
const num:Rule=v=>typeof v==="number"&&Number.isFinite(v);
const bool:Rule=v=>typeof v==="boolean";
const nullable=(r:Rule):Rule=>v=>v===null||r(v);
const oneOf=(...values:unknown[]):Rule=>v=>values.includes(v);
const list=(r:Rule):Rule=>v=>Array.isArray(v)&&v.length<=5000&&v.every(r);
function fields(required:Record<string,Rule>,optional:Record<string,Rule>={}):Rule{
 return v=>object(v)&&Object.keys(v).every(k=>hasOwn(required,k)||hasOwn(optional,k))&&
  Object.entries(required).every(([k,r])=>hasOwn(v,k)&&r(v[k]))&&
  Object.entries(optional).every(([k,r])=>!hasOwn(v,k)||r(v[k]));
}
const platform=oneOf("zhidao","xuexitong","yuketang","ucampus");
const course=fields({platform,course_id:id,title:id,progress_percent:nullable(num)},{
 course_type:nullable(oneOf("ai","shared")),stale:bool,progress_evidence:nullable(oneOf("server_verified")),
 verified_at:nullable(text),progress_metric:nullable(oneOf("official_ai_schedule","knowledge_point_full","completed_videos"))
});
const directory=fields({platform,status:oneOf("connected","not_connected","connecting","error"),courses:list(course)});
const knowledge=fields({name:id},{theme:text,knowledge_id:nullable(num),video_id:nullable(num),chapter_id:nullable(num),chapter_name:text,progress_percent:num,fully_progressed:bool,duration_seconds:num,studied_seconds:num,server_completed:bool});
const detail=fields({course_key:id,title:id,course_type:oneOf("ai","shared"),verified:bool,stale:bool,verified_at:nullable(text),done:num,total:num,percent:nullable(num),items:list(knowledge)});
const video=fields({id,name:id,chapter:text,progress_percent:nullable(num),server_completed:nullable(bool),last_point_seconds:nullable(num),duration_seconds:nullable(num),verified_at:nullable(text)});
const page=fields({course_id:id,offset:num,total:num,next_offset:nullable(num),items:list(video)});
const task=fields({id,type:text,title:id,chapter_id:text,completed:nullable(bool)});
const unit=fields({id,title:id,completed:nullable(bool)});
const xchapter=fields({id,title:id,completed:bool,locked:bool});
const utask=fields({id,unit_id:text,title:id,type:text,required:nullable(bool),completed:nullable(bool)});
const chapter:Rule=v=>object(v)&&(
 v.platform==="zhidao"?fields({platform:oneOf("zhidao"),courseId:id,detail})(v):
 v.platform==="yuketang"?fields({platform:oneOf("yuketang"),courseId:id,pages:list(page)})(v):
 v.platform==="xuexitong"?fields({platform:oneOf("xuexitong"),courseId:id},{chapters:list(xchapter),tasks:list(task)})(v)&&(Array.isArray(v.chapters)||Array.isArray(v.tasks)):
 v.platform==="ucampus"?fields({platform:oneOf("ucampus"),courseId:id,units:list(unit)},{tasks:list(utask)})(v):false
);
const envelope=fields({schema:oneOf(1),platforms:list(directory)},{chapters:list(chapter)});
export function parseSnapshotFile(source:string):DirectorySnapshot{
 if(source.length>2_000_000)throw Error("文件超过大小限制");
 let data:unknown;
 try{data=JSON.parse(source);}catch{throw Error("文件不是有效的 JSON");}
 if(!envelope(data))throw Error("文件结构不符合只读目录格式，或包含未允许的字段");
 const safe=data as {schema:1;platforms:DirectoryPlatform[];chapters?:ChapterDirectory[]};
 return adaptReadOnlyDirectory(safe.platforms,safe.chapters??[]);
}
