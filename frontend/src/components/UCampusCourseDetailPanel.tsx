import {useEffect,useRef,useState} from "react";
import type {Course} from "../types";
import {friendlyBridgeError,request,type UCampusTask,type UCampusUnit} from "../bridge";
import "./XuexitongPanels.css";
import {ChapterDetailDrawer,type ChapterDrawerItem} from "../ui/ChapterDetailDrawer";
import {ActivityRing} from "../ui/ActivityRing";
import {CourseChapterGroup,CourseRecordToolbar,CourseRecordWorkspace,CourseRecordRow} from "../ui/CourseRecordViews";

/** Read-only U校园 task directory in the shared StudyFlow course workspace.
 * Uses only a server response; it never synthesizes completion or a progress bar.
 */
const typeLabels:Record<string,string>={
  video:"视频",audio:"音频",text:"阅读",task:"练习",document:"资料",unknown:"其他"
};
function labelType(type:string){return typeLabels[type]??type;}
export function UCampusCourseDetailPanel({course,desktop,dark=false}:{course:Course;desktop:boolean;dark?:boolean}){
  const [drawer,setDrawer]=useState<ChapterDrawerItem|null>(null);
  const [units,setUnits]=useState<UCampusUnit[]>([]);
  const [busy,setBusy]=useState(desktop);
  const [error,setError]=useState("");
  const [revision,setRevision]=useState(0);
  const [expanded,setExpanded]=useState<string|null>(null);
  const [tasks,setTasks]=useState<UCampusTask[]>([]);
  const [taskBusy,setTaskBusy]=useState(false);
  const [taskError,setTaskError]=useState("");
  const [recheckingTask,setRecheckingTask]=useState<string|null>(null);
  const recheckRevision=useRef(0);
  const [filter,setFilter]=useState<"all"|"pending"|"completed"|"unknown">("all");
  const [search,setSearch]=useState("");
  const [unitSearch,setUnitSearch]=useState("");
  const [unitFilter,setUnitFilter]=useState<"all"|"pending"|"completed"|"unknown">("all");

  useEffect(()=>{
    recheckRevision.current++;
    setRecheckingTask(null);
    let active=true;
    setUnits([]);setExpanded(null);setTasks([]);setError("");setDrawer(null);setUnitSearch("");setUnitFilter("all");
    if(!desktop){setBusy(false);return()=>{active=false;};}
    setBusy(true);
    void request<UCampusUnit[]>({operation:"ucampus.units.list",course_id:course.course_id})
      .then(list=>{if(!active)return;if(!Array.isArray(list))throw Error("INVALID_IPC_RESPONSE");setUnits(list);})
      .catch(err=>{if(active)setError(friendlyBridgeError(err));})
      .finally(()=>{if(active)setBusy(false);});
    return()=>{active=false;};
  },[course.course_id,desktop,revision]);

  useEffect(()=>{
    let active=true;
    setTasks([]);setTaskError("");
    if(!desktop||!expanded){setTaskBusy(false);return()=>{active=false;};}
    setTaskBusy(true);
    void request<UCampusTask[]>({operation:"ucampus.unit.tasks",course_id:course.course_id,unit_id:expanded})
      .then(list=>{if(!active)return;if(!Array.isArray(list))throw Error("INVALID_IPC_RESPONSE");setTasks(list);})
      .catch(err=>{if(active)setTaskError(friendlyBridgeError(err));})
      .finally(()=>{if(active)setTaskBusy(false);});
    return()=>{active=false;};
  },[course.course_id,desktop,expanded,revision]);

  useEffect(()=>{recheckRevision.current++;setRecheckingTask(null);},[expanded]);
  useEffect(()=>()=>{recheckRevision.current++;},[]);
  const recheckTask=async(id:string)=>{
    if(!desktop||!expanded||recheckingTask!==null)return;
    const courseId=course.course_id,unitId=expanded,token=++recheckRevision.current;
    setTaskError("");setRecheckingTask(id);
    try{
      const fresh=await request<UCampusTask[]>({
        operation:"ucampus.unit.tasks",course_id:courseId,unit_id:unitId
      });
      if(token!==recheckRevision.current)return;
      if(!Array.isArray(fresh))throw Error("INVALID_IPC_RESPONSE");
      setTasks(fresh);
      const latest=fresh.find(item=>item.id===id);
      if(!latest){
        setDrawer(null);setTaskError("最新单元目录中已没有该任务，已关闭过期详情。");
        return;
      }
      setDrawer(previous=>previous?.id===id?{
        ...previous,
        status:latest.completed===true?"done":latest.completed===false?"queued":"unknown",
        verified:typeof latest.completed==="boolean",
        verificationLabel:typeof latest.completed==="boolean"?"服务器状态已返回":"待核验",
        evidenceLabel:latest.completed===true?"服务器标记已通过":
          latest.completed===false?"服务器标记未通过":"服务器未返回完成标记"
      }:previous);
    }catch(error){
      if(token===recheckRevision.current)setTaskError(friendlyBridgeError(error));
    }finally{
      if(token===recheckRevision.current)setRecheckingTask(null);
    }
  };

  const unitQuery=unitSearch.trim().toLowerCase();
  const visibleUnits=units.map((unit,index)=>({unit,title:unit.title||"单元 "+(index+1)}))
    .filter(({unit,title})=>(unitFilter==="all"||
      (unitFilter==="pending"&&unit.completed===false)||
      (unitFilter==="completed"&&unit.completed===true)||
      (unitFilter==="unknown"&&unit.completed===null))&&
      (title.toLowerCase().includes(unitQuery)||unit.id.toLowerCase().includes(unitQuery)));
  const unitFilters=[
    {id:"pending",label:"未通过",count:units.filter(unit=>unit.completed===false).length},
    {id:"all",label:"全部",count:units.length},
    {id:"completed",label:"已通过",count:units.filter(unit=>unit.completed===true).length},
    {id:"unknown",label:"待核验",count:units.filter(unit=>unit.completed===null).length}
  ];
  const normalizedSearch=search.trim().toLowerCase();
  const visible=tasks.filter(t=>(filter==="all"||
    (filter==="completed"&&t.completed===true)||
    (filter==="pending"&&t.completed===false)||
    (filter==="unknown"&&t.completed===null))&&
    (t.id.toLowerCase().includes(normalizedSearch)||
     (t.title||"").toLowerCase().includes(normalizedSearch)||
     labelType(t.type).toLowerCase().includes(normalizedSearch)));

  return <CourseRecordWorkspace label="U校园真实单元与任务"
    className="sf-xxt-catalog sf-unified-records"
    summary={<p className="sf-record-verification-meta" role="status">
      {busy?"正在读取单元…":error?"单元读取失败":!desktop?"请在 Windows 桌面版读取":`显示 ${visibleUnits.length} / ${units.length} 个单元`}
    </p>}
    status={Boolean(error||(desktop&&!busy&&!error&&units.length===0)||(!busy&&!error&&units.length>0&&visibleUnits.length===0))&&<>
      {error&&<p role="alert">{error}</p>}
    {desktop&&!busy&&!error&&units.length===0&&<p role="status" className="sf-muted">服务器未返回可识别的课程单元。</p>}
    {!busy&&!error&&units.length>0&&visibleUnits.length===0&&<p role="status" className="sf-muted">没有符合搜索条件的单元。</p>}
    </>}
    toolbar={<CourseRecordToolbar filters={unitFilters} activeFilter={unitFilter}
      onFilter={value=>setUnitFilter(value as typeof unitFilter)}
      search={unitSearch} onSearch={setUnitSearch}
      chapters={[]} chapter="" onChapter={()=>{}} onExpandAll={()=>{}}
      showChapterSelect={false} showExpandAll={false}
      extraActions={<button type="button" className="secondary sf-record-refresh" disabled={!desktop||busy}
        onClick={()=>{setBusy(true);setExpanded(null);setTasks([]);setError("");setRevision(v=>v+1);}}>
        {busy?"读取中…":"刷新单元"}
      </button>}
    />}
    footer={<details className="sf-technical-note"><summary>数据口径</summary><p className="sf-muted sf-xxt-evidence-note">当前仅提供课程与任务状态的只读展示。任务“已通过”来自服务器 pass 标记，不代表整门课程完成。</p></details>}
    drawer={<ChapterDetailDrawer item={drawer} dark={dark} onClose={()=>setDrawer(null)}
      onRecheck={id=>void recheckTask(id)} recheckBusy={recheckingTask===drawer?.id}/>}>


    <div className="sf-xxt-chapters">
      {visibleUnits.map(({unit,title})=><CourseChapterGroup key={unit.id} title={title}
        toggleLabel={title+"："+(expanded===unit.id?"收起任务":"查看任务")}
        leading={<span role="img" aria-label={unit.completed===true?title+"已通过":unit.completed===false?title+"未通过":"U 校园未返回单元完成状态"}>
          <ActivityRing pct={null} completed={unit.completed===true} state={unit.completed===false?"incomplete":"unknown"} size={32}/>
        </span>}
        meta={unit.completed===true?"已通过":unit.completed===false?"未通过":"单元状态待核验"}
        metaClassName={"sf-xxt-state "+(unit.completed===true?"completed":unit.completed===false?"pending":"unknown")}
        trailing={expanded===unit.id?"收起":"查看任务"}
        expanded={expanded===unit.id} disabled={!desktop||busy}
        onToggle={()=>{const next=expanded===unit.id?null:unit.id;setTasks([]);setTaskError("");setTaskBusy(next!==null);setFilter("all");setSearch("");setExpanded(next);}}>
        <div className="sf-xxt-task-panel" data-chapter-queue>
          <div className="sf-xxt-filters sf-xxt-task-filters">
            <label className="sf-xxt-search"><span className="sf-visually-hidden">搜索任务</span>
              <input type="search" data-chapter-search value={search} onChange={e=>setSearch(e.target.value)} placeholder="搜索名称、ID 或类型…"/>
            </label>
            <label className="sf-xxt-select"><span className="sf-visually-hidden">服务器状态</span>
              <select aria-label="服务器状态" value={filter} onChange={e=>setFilter(e.target.value as typeof filter)}>
                <option value="all">全部状态</option>
                <option value="pending">未通过</option>
                <option value="completed">已通过</option>
                <option value="unknown">待核验</option>
              </select>
            </label>
          </div>
          {!taskBusy&&!taskError&&tasks.length>0&&<p className="sf-xxt-task-summary">显示 {visible.length} / {tasks.length} 项任务</p>}
          {taskBusy&&<p role="status">正在读取本单元任务…</p>}
          {taskError&&<p role="alert">{taskError}</p>}
          {!taskBusy&&!taskError&&tasks.length===0&&<p className="sf-muted" role="status">本单元未返回任务。</p>}
          <ul className="sf-xxt-task-list">
            {!taskBusy&&!taskError&&visible.map(t=><CourseRecordRow as="li" key={t.id} rowClassName="sf-xxt-task-item"
              leading={<span className="sf-xxt-task-type">{labelType(t.type)}</span>}
              title={t.title||t.id}
              status={<span className={"sf-xxt-state "+(t.completed===true?"completed":t.completed===false?"pending":"unknown")}>
                {t.completed===true?"已通过":t.completed===false?"未通过":"待核验"}
              </span>}
              meta={<small>{t.required===true?"必修":t.required===false?"非必修":"必修状态未知"}</small>}
              onOpen={()=>setDrawer({
                id:t.id,courseTitle:course.title,platformLabel:"U校园",group:title,title:t.title||t.id,
                kind:labelType(t.type),duration:"未知",scopeLabel:"只读目录 · 当前单元任务",pct:null,confirmedPct:null,
                status:t.completed===true?"done":t.completed===false?"queued":"unknown",
                verified:typeof t.completed==="boolean",
                verificationLabel:typeof t.completed==="boolean"?"服务器状态已返回":"待核验",
                recheckLabel:"重新读取本单元",
                evidenceLabel:t.completed===true?"服务器标记已通过":t.completed===false?"服务器标记未通过":"服务器未返回完成标记"
              })}
            />)}
          </ul>
          {!taskBusy&&!taskError&&tasks.length>0&&visible.length===0&&
            <p className="sf-muted" role="status">没有符合筛选条件的任务。</p>}
        </div>
      </CourseChapterGroup>)}
    </div>


  </CourseRecordWorkspace>;
}
