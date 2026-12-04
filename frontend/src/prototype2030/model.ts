export const providers=[{id:"xuexitong",name:"学习通",glyph:"学",bg:"#007AFF"},{id:"zhidao",name:"知到",glyph:"知",bg:"#34C759"},{id:"yuketang",name:"雨课堂",glyph:"雨",bg:"#5856D6"},{id:"ucampus",name:"U校园",glyph:"U",bg:"#8E8E93"}] as const;
export type Provider=typeof providers[number]["id"];
export type Page="overview"|Provider|"qbank"|"engine"|"settings";
export type ThemeMode="light"|"dark"|"system";
export type Lesson={id:string;title:string;group:string;kind:string;duration:string;status:"read"|"unknown";percent:number|null};
export type RecordItem={id:string;platform:Provider;title:string;percent:number|null;lessons:Lesson[]};
export const titles:Record<Page,string>={overview:"总览与并发",xuexitong:"学习通",zhidao:"知到",yuketang:"雨课堂",ucampus:"U校园（只读）",qbank:"题库中心",engine:"运行与诊断",settings:"系统设置"};
export function percentLabel(pct:number|null){
 return pct!==null&&Number.isFinite(pct)&&pct>=0&&pct<=100?(pct===100?"100":(Math.floor(pct*10)/10).toFixed(1))+"%":"—";
}
