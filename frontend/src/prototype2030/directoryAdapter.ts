import {providers,type Provider,type RecordItem} from "./model";
import type {Course,PlatformState} from "../types";
import {courseMetric} from "../presentation";
import {adaptChapterDirectory,type ChapterDirectory} from "./chapterAdapter";

// Structural read-only boundary matching the existing Course and PlatformState shape.
// No bridge, IPC, account session, credentials, runner operations or write methods.
export type DirectoryCourse=Course;
export type DirectoryPlatform=Pick<PlatformState,"platform"|"status">&{courses:readonly DirectoryCourse[]};
export type DirectorySnapshot={courses:RecordItem[];platformStatus:Partial<Record<Provider,DirectoryPlatform["status"]>>};
export function adaptReadOnlyDirectory(states:readonly DirectoryPlatform[],chapters:readonly ChapterDirectory[]=[]):DirectorySnapshot{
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
   const metric=courseMetric(course);
   const verified=state.status==="connected"&&metric.percent!==null&&typeof metric.verifiedAt==="string"&&Number.isFinite(Date.parse(metric.verifiedAt));
   const lessons=state.status==="connected"&&!course.stale?adaptChapterDirectory(p.id,course.course_id,chapters):null;
   courses.push({id:course.course_id,platform:p.id,title:course.title,percent:verified?metric.percent:null,evidence:verified?"server_verified":"unknown",metricLabel:metric.label,verifiedAt:verified?metric.verifiedAt??undefined:undefined,lessons:lessons??[],lessonsAvailable:lessons!==null});
  }
 }
 return {courses,platformStatus};
}
export function connectionLabel(status:DirectoryPlatform["status"]|undefined){
 return status==="connected"?"已连接":status==="connecting"?"连接中":status==="error"?"连接异常":status==="not_connected"?"未连接":"未检测";
}
