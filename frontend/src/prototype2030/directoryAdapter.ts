import {providers,type Provider,type RecordItem} from "./model";

// Structural read-only boundary matching the existing Course and PlatformState shape.
// No bridge, IPC, account session, credentials, runner operations or write methods.
export type DirectoryCourse={
 platform:Provider;course_id:string;title:string;progress_percent:number|null;
 stale?:boolean;progress_evidence?:"server_verified"|null;verified_at?:string|null;
 progress_metric?:"official_ai_schedule"|"knowledge_point_full"|"completed_videos"|null;
};
export type DirectoryPlatform={platform:Provider;status:"not_connected"|"connecting"|"connected"|"error";courses:readonly DirectoryCourse[]};
export type DirectorySnapshot={courses:RecordItem[];platformStatus:Partial<Record<Provider,DirectoryPlatform["status"]>>};
const metricNames={official_ai_schedule:"平台课程进度",knowledge_point_full:"知识点进度",completed_videos:"视频完成比例"} as const;
export function adaptReadOnlyDirectory(states:readonly DirectoryPlatform[]):DirectorySnapshot{
 const courses:RecordItem[]=[];
 const platformStatus:DirectorySnapshot["platformStatus"]={};
 const seen=new Set<string>();
 for(const p of providers){
  // Ambiguous duplicate platform snapshots are withheld rather than mixed.
  const matches=states.filter(s=>s.platform===p.id);
  if(matches.length!==1)continue;
  const state=matches[0];platformStatus[p.id]=state.status;
  for(const course of state.courses){
   if(course.platform!==p.id||!course.course_id.trim()||!course.title.trim())continue;
   const key=p.id+":"+course.course_id;
   if(seen.has(key))continue;
   // Duplicate course rows can carry conflicting session/evidence; withhold both.
   if(state.courses.filter(c=>c.platform===p.id&&c.course_id===course.course_id).length!==1)continue;
   seen.add(key);
   const value=course.progress_percent;
   const verified=state.status==="connected"&&!course.stale&&course.progress_evidence==="server_verified"&&typeof course.verified_at==="string"&&Number.isFinite(Date.parse(course.verified_at))&&typeof value==="number"&&Number.isFinite(value)&&value>=0&&value<=100;
   courses.push({id:course.course_id,platform:p.id,title:course.title,percent:verified?value:null,evidence:verified?"server_verified":"unknown",metricLabel:course.progress_metric?metricNames[course.progress_metric]:"课程进度",verifiedAt:verified?course.verified_at!:undefined,lessons:[],lessonsAvailable:false});
  }
 }
 return {courses,platformStatus};
}
export function connectionLabel(status:DirectoryPlatform["status"]|undefined){
 return status==="connected"?"已连接":status==="connecting"?"连接中":status==="error"?"连接异常":status==="not_connected"?"未连接":"未检测";
}
