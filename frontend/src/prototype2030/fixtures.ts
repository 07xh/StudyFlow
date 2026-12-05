// Visual fixtures only. Never import into the production entry or IPC.
import type {RecordItem,Lesson} from "./model";
const chapter=(id:string,title:string,group:string,percent:number|null):Lesson=>({id,title,group,kind:"学习资料",duration:"未知",status:percent===null?"unknown":"read",percent});
export const fixtures:RecordItem[]=[
 {id:"sample-1",platform:"xuexitong",evidence:"sample",title:"工程制图（视觉测试）",percent:42,lessons:[
  chapter("1","制图基本知识","第一章 制图基础",42),chapter("2","投影方法","第二章 投影基础",null),chapter("3","点与直线的投影","第二章 投影基础",null)]},
 {id:"sample-2",platform:"zhidao",evidence:"sample",title:"大学计算机基础（视觉测试）",percent:75,lessons:[chapter("1","计算机系统","第一章 计算机系统",75)]},
 {id:"sample-3",platform:"yuketang",evidence:"sample",title:"高等数学（视觉测试）",percent:null,lessons:[chapter("1","函数与极限","第一章 函数",null)]},
 {id:"sample-4",platform:"ucampus",evidence:"sample",title:"大学英语（视觉测试）",percent:null,lessons:[chapter("1","Unit 1 · Reading","Unit 1",null)]}
];

export const fixtureRuntimeSlots=[
 {id:"zhs",runner:"知到 ZHS 原版",platform:"zhidao",courseId:"sample-2",courseTitle:"大学计算机基础（视觉测试）",state:"running",percent:75,evidence:"sample"},
 {id:"yuketang",runner:"雨课堂批量任务",platform:"yuketang",courseId:"sample-3",courseTitle:"高等数学（视觉测试）",state:"idle",percent:null,evidence:"unknown"}
] as const;
