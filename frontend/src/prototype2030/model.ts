export const providers=[{id:"xuexitong",name:"学习通",glyph:"学",bg:"#007AFF"},{id:"zhidao",name:"知到",glyph:"知",bg:"#34C759"},{id:"yuketang",name:"雨课堂",glyph:"雨",bg:"#5856D6"},{id:"ucampus",name:"U校园",glyph:"U",bg:"#8E8E93"}] as const;
export type Provider=typeof providers[number]["id"];
export type Page="overview"|Provider|"qbank"|"engine"|"settings";
export type ThemeMode="light"|"dark"|"system";
export type Lesson={id:string;title:string;group:string;kind:string;duration:string;status:"read"|"unknown";percent:number|null;evidence?:"sample"|"server_verified"|"platform_flag"|"unknown";serverCompleted?:boolean|null;verifiedAt?:string};
export type RecordItem={id:string;platform:Provider;title:string;percent:number|null;lessons:Lesson[];evidence?:"sample"|"server_verified"|"unknown";metricLabel?:string;metricDetail?:string;lessonsAvailable?:boolean;verifiedAt?:string};
export type RuntimeSlot={id:string;runner:string;platform:Provider;courseId:string|null;courseTitle?:string;state:string;percent:number|null;evidence?:RecordItem["evidence"]};
export const titles:Record<Page,string>={overview:"总览与并发",xuexitong:"学习通",zhidao:"知到",yuketang:"雨课堂",ucampus:"U校园（只读）",qbank:"题库中心",engine:"运行与诊断",settings:"系统设置"};
export function percentLabel(pct:number|null){
 return pct!==null&&Number.isFinite(pct)&&pct>=0&&pct<=100?(pct===100?"100":(Math.floor(pct*10)/10).toFixed(1))+"%":"—";
}

export function evidenceLabel(course:RecordItem){
 return course.evidence==="server_verified"?"服务端已核验":course.evidence==="unknown"||course.percent===null?"待核验":"视觉样例";
}
export function recordProgressLabel(course:RecordItem){
 return course.metricLabel??(course.evidence==="sample"||course.evidence===undefined?"样例进度":"课程进度");
}

export function lessonEvidenceLabel(lesson:Lesson){
 if(lesson.evidence==="server_verified")return lesson.serverCompleted===true?"平台确认完成":lesson.serverCompleted===false?"平台确认未完成":"服务端已核验";
 if(lesson.evidence==="platform_flag")return lesson.serverCompleted===true?"平台标记已完成":lesson.serverCompleted===false?"平台标记未完成":"待核验";
 if(lesson.evidence==="unknown"||lesson.status==="unknown")return "待核验";
 return "视觉样例";
}
export function courseIdentity(course:Pick<RecordItem,"platform"|"id">){return course.platform+":"+course.id;}

export type TaskDetail={id:string;title:string;kind:string;completed:boolean|null;required?:boolean|null};
