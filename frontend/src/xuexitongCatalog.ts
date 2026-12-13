/** Pure read-only selectors for the Xuexitong chapter workspace.
 *  A chapter label is not an official course percentage. The selectors never
 *  infer progress from the total number of discovered tasks.
 */
import type {XuexitongTaskItem} from "./bridge";

export type XuexitongCourseProgress={completed:number;total:number};

export function parseXuexitongCourseProgress(value:unknown):XuexitongCourseProgress|null {
  if(!value||typeof value!=="object"||!("completed" in value)||!("total" in value))return null;
  const {completed,total}=value;
  if(typeof completed!=="number"||typeof total!=="number"||
     !Number.isSafeInteger(completed)||!Number.isSafeInteger(total)||completed<0||total<=0||completed>total)return null;
  return {completed,total};
}

export type XuexitongChapter = {
  id: string;
  title: string;
  group?: string;
  completed: boolean;
  completion_status?: boolean|null;
  locked: boolean;
};
export type ChapterFilter = "all" | "pending" | "completed" | "unverified";
export type TaskFilter = "all" | "video" | "audio" | "document" |
  "workid" | "read" | "live" | "flash" | "other";
export type CompletionFilter = "all" | "pending" | "completed" | "unknown";

function includesSearch(value:string, query:string):boolean {
  return value.toLocaleLowerCase().includes(query.trim().toLocaleLowerCase());
}

type ChapterStatus=Exclude<ChapterFilter,"all">|"locked"|"active";
const noActiveChapters:ReadonlySet<string>=new Set();

export function chapterCompletion(chapter:XuexitongChapter):boolean|null {
  if(chapter.completion_status!==undefined)return chapter.completion_status;
  // Older snapshots mapped "no status" to false. Only a positive
  // completion marker is reliable in those snapshots.
  return chapter.completed===true?true:null;
}

export function chapterStatus(chapter:XuexitongChapter,active:ReadonlySet<string>=noActiveChapters):ChapterStatus {
  if(chapter.locked)return "locked";
  if(active.has(chapter.id))return "active";
  const completion=chapterCompletion(chapter);
  return completion===true?"completed":completion===false?"pending":"unverified";
}

export function chapterOverview(chapters:readonly XuexitongChapter[],active:ReadonlySet<string>=noActiveChapters){
  const counts={total:chapters.length,locked:0,completed:0,pending:0,unverified:0,active:0};
  for(const chapter of chapters)counts[chapterStatus(chapter,active)]++;
  return counts;
}

export function matchesChapterFilter(chapter:XuexitongChapter,filter:ChapterFilter,active:ReadonlySet<string>):boolean {
  const status=chapterStatus(chapter,active);
  return filter==="all"||filter===status||(filter==="pending"&&status==="active");
}

const chapterRank:Record<ChapterStatus,number>={active:0,pending:1,unverified:2,completed:3,locked:4};
export function matchesChapterSearch(chapter:XuexitongChapter,query:string):boolean {
  return [chapter.title,chapter.id,chapter.group??""].some(value=>includesSearch(value,query));
}

type ChapterGroup={key:string;title:string|null;items:XuexitongChapter[];allDone:boolean;hasActive:boolean;localComplete?:boolean};
export function groupXuexitongChapters(
  chapters:readonly XuexitongChapter[],
  active:ReadonlySet<string>,
  localComplete:ReadonlySet<string>=noActiveChapters
):ChapterGroup[]{
  const groups=new Map<string,ChapterGroup>();
  const localDoneItems:XuexitongChapter[]=[];
  for(const chapter of chapters){
    const status=chapterStatus(chapter,active);
    if(status!=="completed"&&status!=="active"&&status!=="locked"&&localComplete.has(chapter.id)){
      localDoneItems.push(chapter);
      continue;
    }
    const title=chapter.group?.trim()||null;
    const key=title===null?"ungrouped":"group:"+title;
    let group=groups.get(key);
    if(!group){group={key,title,items:[],allDone:true,hasActive:false};groups.set(key,group);}
    group.items.push(chapter);
    group.allDone&&=status==="completed";
    group.hasActive||=status==="active";
  }
  const tier=(group:ChapterGroup)=>group.hasActive?0:group.localComplete?2:group.allDone?3:1;
  const allGroups=[...groups.values()];
  if(localDoneItems.length>0){
    allGroups.push({
      key:"local-complete",
      title:"本机已达 100%（待平台核验）",
      items:localDoneItems,
      allDone:false,
      hasActive:false,
      localComplete:true,
    });
  }
  return allGroups.sort((a,b)=>tier(a)-tier(b)).map(group=>({
    ...group,items:group.items.sort((a,b)=>chapterRank[chapterStatus(a,active)]-chapterRank[chapterStatus(b,active)])
  }));
}

export function filterXuexitongChapters(
  chapters:readonly XuexitongChapter[],query:string,status:ChapterFilter,active:ReadonlySet<string>=noActiveChapters
):XuexitongChapter[] {
  return chapters.filter(chapter=>
    matchesChapterSearch(chapter,query)&&
    matchesChapterFilter(chapter,status,active))
    .sort((left,right)=>chapterRank[chapterStatus(left,active)]-chapterRank[chapterStatus(right,active)]);
}

export function filterXuexitongTasks(
  tasks:readonly XuexitongTaskItem[],query:string,kind:TaskFilter,
  completion:CompletionFilter
):XuexitongTaskItem[] {
  const known = new Set(["video","audio","document","workid","read","live","flash"]);
  return tasks.filter(task=>
    (includesSearch(task.title,query)||includesSearch(task.id,query)) &&
    (kind==="all" || (kind==="other"?!known.has(task.type):task.type===kind)) &&
    (completion==="all" ||
      (completion==="completed"&&task.completed===true) ||
      (completion==="pending"&&task.completed===false) ||
      (completion==="unknown"&&task.completed===null)));
}

export type XuexitongLiveChapter = {
  chapterId:string;
  jobId?:string;
  title:string;
  percent:number|null;
  basis?:"readback"|"prior-readback";
  state:"running"|"paused"|"recorded";
};

/** The runtime identity is course:chapter:object:job. Never guess from a title alone. */
export function xuexitongRuntimeJobId(taskId:string,courseId:string,chapterId:string):string|undefined{
  const prefix=courseId+":"+chapterId+":";
  if(!taskId.startsWith(prefix))return undefined;
  const parts=taskId.slice(prefix.length).split(":");
  return parts.length===2&&parts[0]&&parts[1]?parts[1]:undefined;
}
