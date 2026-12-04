import type {ZhidaoCourseDetail,YuketangCourseProgress,XuexitongTaskItem,UCampusUnit,UCampusTask} from "../bridge";
import type {Provider,Lesson} from "./model";
import type {XuexitongChapter} from "../xuexitongCatalog";

// Read-only projection of existing response TYPES. No runtime bridge import or IPC.
// Callers must scope the supplied data to the actual course and current session.
export type ChapterDirectory =
 |{platform:"zhidao";courseId:string;detail:ZhidaoCourseDetail}
 |{platform:"yuketang";courseId:string;pages:readonly YuketangCourseProgress[]}
 |{platform:"xuexitong";courseId:string;chapters?:readonly XuexitongChapter[];tasks?:readonly XuexitongTaskItem[]}
 |{platform:"ucampus";courseId:string;units:readonly UCampusUnit[];tasks?:readonly UCampusTask[]};
const validDate=(value:string|null|undefined)=>typeof value==="string"&&Number.isFinite(Date.parse(value));
const validPct=(value:number|null|undefined):number|null=>typeof value==="number"&&Number.isFinite(value)&&value>=0&&value<=100?value:null;
const duration=(seconds:number|null|undefined)=>typeof seconds==="number"&&Number.isFinite(seconds)&&seconds>=0?Math.floor(seconds/60)+":"+String(Math.floor(seconds%60)).padStart(2,"0"):"时长未知";
const flag=(value:unknown):boolean|null=>typeof value==="boolean"?value:null;
function lesson(id:string,title:string,group:string,kind:string,seconds:number|null|undefined,pct:number|null,completed:boolean|null,evidence:Lesson["evidence"],at?:string):Lesson{
 return {id,title,group,kind,duration:duration(seconds),status:evidence==="unknown"?"unknown":"read",percent:pct,evidence,serverCompleted:completed,verifiedAt:at};
}
export function adaptChapterDirectory(platform:Provider,courseId:string,entries:readonly ChapterDirectory[]):Lesson[]|null{
 const matches=entries.filter(e=>e.platform===platform&&e.courseId===courseId);
 if(matches.length!==1)return null;
 const entry=matches[0];
 let result:Lesson[];
 if(entry.platform==="zhidao"){
  const data=entry.detail;
  if(data.course_key!==courseId||data.stale)return null;
  const verified=data.verified&&validDate(data.verified_at);
  result=data.items.map((item,index)=>{
   const id=item.knowledge_id!=null?"knowledge:"+item.knowledge_id:item.video_id!=null?"video:"+item.video_id:"row:"+index;
   const pct=verified?validPct(item.progress_percent):null;
   const completed=verified?flag(data.course_type==="ai"?item.fully_progressed:item.server_completed):null;
   const evidence=verified&&(pct!==null||completed!==null)?"server_verified":"unknown";
   return lesson(id,item.name,item.chapter_name||item.theme||"课程目录",data.course_type==="ai"?"知识点":"学习资源",item.duration_seconds,pct,completed,evidence,verified?data.verified_at??undefined:undefined);
  });
 }else if(entry.platform==="yuketang"){
  const pages=[...entry.pages].sort((a,b)=>a.offset-b.offset);
  if(!pages.length||pages.some(p=>p.course_id!==courseId||!Number.isInteger(p.total)||p.total<0||p.total!==pages[0].total))return null;
  let offset=0;
  for(let i=0;i<pages.length;i++){
   const p=pages[i];if(p.offset!==offset)return null;
   offset+=p.items.length;
   if(i<pages.length-1?p.next_offset!==offset||p.items.length===0:p.next_offset!==null)return null;
  }
  if(offset!==pages[0].total)return null;
  result=pages.flatMap(p=>p.items).map(item=>{
   const verified=validDate(item.verified_at),pct=verified?validPct(item.progress_percent):null,completed=verified?flag(item.server_completed):null;
   return lesson(item.id,item.name,item.chapter||"课程目录","视频",item.duration_seconds,pct,completed,verified&&(pct!==null||completed!==null)?"server_verified":"unknown",verified?item.verified_at??undefined:undefined);
  });
 }else if(entry.platform==="xuexitong"){
  if(entry.chapters)result=entry.chapters.map(c=>lesson(c.id,c.title,"课程章节","章节",null,null,c.locked?null:c.completed,c.locked?"unknown":"platform_flag"));
  else if(entry.tasks)result=entry.tasks.map(t=>lesson(t.id,t.title,t.chapter_id?"章节 "+t.chapter_id:"课程目录",t.type||"学习资源",null,null,flag(t.completed),typeof t.completed==="boolean"?"platform_flag":"unknown"));
  else return null;
 }else{
  if(entry.tasks){
   const units=new Map(entry.units.map(u=>[u.id,u.title]));
   result=entry.tasks.map(t=>lesson(t.id,t.title,units.get(t.unit_id)||"课程目录",t.type||"学习资源",null,null,flag(t.completed),typeof t.completed==="boolean"?"platform_flag":"unknown"));
  }else result=entry.units.map(u=>lesson(u.id,u.title,"课程单元","单元",null,null,null,"unknown"));
 }
 // Reject ambiguous identities; don't accidentally display one record as another.
 if(result.some(l=>!l.id.trim()||!l.title.trim())||new Set(result.map(l=>l.id)).size!==result.length)return null;
 return result;
}
