import {useCallback,useEffect,useId,useMemo,useRef,useState,type ReactNode} from "react";
import {RefreshCw,Save,SlidersHorizontal} from "lucide-react";
import {CourseParameterPresets} from "../ui/CourseParameterPresets";
import {SettingsDialog} from "../ui/SettingsDialog";
import {friendlyBridgeError,request,type ZhidaoCourseDetail} from "../bridge";
import {originalZhsDefaults,validateZhsOptions,validateZhsStoredOptions,
  type OriginalZhsOptions,type ZhsStoredOptions} from "../legacyPlayback";
import type {TaskRecorder} from "../activity";

const zhsPresets=[
  {id:"safe",label:"保守稳妥",description:"1× 倍速、单路执行",values:{speed:1,speed_cap:1,concurrency:1,parallel_mode:"chapters"}},
  {id:"balanced",label:"平衡效率",description:"默认倍速和跨章节并发",values:{
    speed:originalZhsDefaults.speed,speed_cap:originalZhsDefaults.speed_cap,
    concurrency:originalZhsDefaults.concurrency,parallel_mode:originalZhsDefaults.parallel_mode
  }}
] as const;

type ScopeMode="all"|"selected";
type ResourceMode="all"|"video"|"reading";
type RequirementMode="required"|"optional"|"both";
type Item={id:number;name:string;group:string;completed:boolean};
function itemId(detail:ZhidaoCourseDetail,item:ZhidaoCourseDetail["items"][number]){
  return detail.course_type==="ai"?item.knowledge_id:item.video_id;
}
function safeItems(detail:ZhidaoCourseDetail|null,courseId:string):Item[]{
  if(!detail?.verified||detail.stale||detail.course_key!==courseId)return [];
  return detail.items.flatMap(item=>{
    const id=itemId(detail,item);
    if(typeof id!=="number"||!Number.isSafeInteger(id)||id<=0)return [];
    return [{id,name:item.name,group:detail.course_type==="ai"?(item.theme||"其他知识点"):
      (item.chapter_name||"未分组章节"),completed:detail.course_type==="ai"?Boolean(item.fully_progressed):Boolean(item.server_completed)}];
  });
}
export function ZhsTaskSettingsPanel({desktop,dark=true,courseId,courseTitle,courseType,onReady,onEvent,settingsOpen,onSettingsClose,hideTrigger=false,serverVerifySection}:{
  desktop:boolean;dark?:boolean;courseId:string;courseTitle?:string;courseType?:"ai"|"shared"|null;
  onReady?:(options:OriginalZhsOptions|null)=>void;onEvent?:TaskRecorder;
  settingsOpen?:boolean;onSettingsClose?:()=>void;hideTrigger?:boolean;serverVerifySection?:ReactNode;
}){
  const idPrefix=useId().replace(/:/g,"");
  const fieldId=(name:string)=>idPrefix+"-"+name;
  const [options,setOptions]=useState<ZhsStoredOptions>({...originalZhsDefaults});
  const [saved,setSaved]=useState<ZhsStoredOptions|null>(null);
  const [loadedFor,setLoadedFor]=useState("");
  const [loadState,setLoadState]=useState<"loading"|"ready"|"failed">("loading");
  const [busy,setBusy]=useState(false);
  const [message,setMessage]=useState("");
  const [internalOpened,setInternalOpened]=useState(false);
  const opened=settingsOpen??internalOpened;
  const wasExternallyOpen=useRef(false);
  const [detail,setDetail]=useState<ZhidaoCourseDetail|null>(null);
  const [scopeMode,setScopeMode]=useState<ScopeMode>("all");
  const [resourceMode,setResourceMode]=useState<ResourceMode>("all");
  // null inherits the historical persisted learn_optional preference.
  const [requirementMode,setRequirementMode]=useState<RequirementMode|null>(null);
  const [selectedIds,setSelectedIds]=useState<number[]>([]);
  const [savedScope,setSavedScope]=useState<{
    mode:ScopeMode;ids:number[];resourceMode:ResourceMode;requirementMode:RequirementMode|null
  }>({
    mode:"all",ids:[],resourceMode:"all",requirementMode:null
  });
  const revision=useRef(0);
  const detailRevision=useRef(0);
  const readyRef=useRef(onReady);
  readyRef.current=onReady;
  const scopeKey="studyflow.zhs.task.scope."+courseId;
  const items=useMemo(()=>safeItems(detail,courseId),[detail,courseId]);
  const idsAvailable=useMemo(()=>new Set(items.map(item=>item.id)),[items]);
  const scopeDraft={mode:scopeMode,ids:selectedIds,resourceMode,requirementMode};
  const effectiveRequirementMode:RequirementMode=requirementMode??
    (options.learn_optional?"both":"required");
  const scopeDirty=JSON.stringify(scopeDraft)!==JSON.stringify(savedScope);
  const dirty=saved!==null&&(JSON.stringify(options)!==JSON.stringify(saved)||scopeDirty);
  const valid=validateZhsStoredOptions(options);
  const activePreset=zhsPresets.find(({values})=>options.speed===values.speed&&
    options.speed_cap===values.speed_cap&&(options.concurrency??2)===values.concurrency&&
    (options.parallel_mode??"chapters")===values.parallel_mode);
  const selectedScopeUnavailable=loadState==="ready"&&scopeMode==="selected"&&
    (!items.length||!selectedIds.length||!selectedIds.every(id=>idsAvailable.has(id)));

  const ready=useMemo<OriginalZhsOptions|null>(()=>{
    if(!saved||busy||dirty||!valid||!courseId||loadedFor!==courseId)return null;
    if(scopeMode==="selected" && (!items.length||!selectedIds.every(id=>idsAvailable.has(id))))return null;
    if(courseType!=="ai" && resourceMode==="reading")return null;
    const result:OriginalZhsOptions={...saved,scope_mode:scopeMode,resource_mode:resourceMode,
      // Do not silently convert an old course's optional checkbox into a new
      // explicit filter until the user actually chooses a class mode.
      requirement_mode:courseType==="ai"?(requirementMode??undefined):undefined,
      selected_ids:scopeMode==="selected"?selectedIds:[]};
    return validateZhsOptions(result)?result:null;
  },[saved,busy,dirty,valid,courseId,loadedFor,courseType,scopeMode,resourceMode,requirementMode,selectedIds,items,idsAvailable]);
  useEffect(()=>{readyRef.current?.(ready);},[ready]);

  const load=useCallback(async()=>{
    if(!desktop)return;
    const current=++revision.current;
    // Never keep the prior course's values visible or ready during a new read.
    setBusy(true);setMessage("");setLoadedFor("");setSaved(null);
    setOptions({...originalZhsDefaults});setLoadState("loading");
    try{
      const value=await request<ZhsStoredOptions>({operation:"zhidao.zhs.settings.get",course_key:courseId||undefined});
      if(!validateZhsStoredOptions(value))throw new Error("INVALID_ZHS_SETTINGS");
      if(current===revision.current){
        setOptions(value);setSaved(value);setLoadedFor(courseId);setLoadState("ready");
      }
    }catch(error){
      if(current===revision.current){
        setSaved(null);setLoadedFor("");setLoadState("failed");
        setMessage(friendlyBridgeError(error));
      }
    }finally{if(current===revision.current)setBusy(false);}
  },[desktop,courseId]);
  useEffect(()=>{void load();return ()=>{revision.current++;};},[load]);
  const loadScope=useCallback(()=>{
    let scope:{mode:ScopeMode;ids:number[];resourceMode:ResourceMode;requirementMode:RequirementMode|null}={
      mode:"all",ids:[],resourceMode:"all",requirementMode:null
    };
    if(courseId){
      try{
        const stored=JSON.parse(window.localStorage.getItem(scopeKey)||"null");
        if(stored && (stored.mode==="all"||stored.mode==="selected")&&Array.isArray(stored.ids)&&
           stored.ids.length<=256 && stored.ids.every((id:unknown)=>
             typeof id==="number"&&Number.isSafeInteger(id)&&id>0)){
          const ids=[...new Set<number>(stored.ids)];
          const kind:ResourceMode=(stored.resourceMode==="video"||
             (stored.resourceMode==="reading"&&courseType==="ai"))?stored.resourceMode:"all";
          const classification:RequirementMode|null=
            (stored.requirementMode==="required"||stored.requirementMode==="optional"||
             stored.requirementMode==="both")?stored.requirementMode:null;
          scope={mode:stored.mode,ids,resourceMode:kind,requirementMode:classification};
        }
      }catch{/* Invalid saved selection never becomes an execution option. */}
    }
    setScopeMode(scope.mode);setSelectedIds(scope.ids);setResourceMode(scope.resourceMode);
    setRequirementMode(scope.requirementMode);setSavedScope(scope);
  },[scopeKey,courseId,courseType]);
  useEffect(()=>{setDetail(null);loadScope();},[loadScope]);
  const fetchDetail=useCallback(async()=>{
    if(!desktop||!courseId)return;
    const key=courseId,seq=++detailRevision.current;
    try{
      const value=await request<ZhidaoCourseDetail>({operation:"zhidao.course.detail",course_key:key});
      if(seq===detailRevision.current&&value.course_key===key)setDetail(value);
    }catch(error){
      if(seq===detailRevision.current)setMessage(friendlyBridgeError(error));
    }
  },[desktop,courseId]);
  useEffect(()=>{void fetchDetail();return ()=>{detailRevision.current++;};},[fetchDetail]);

  function updateScope(mode:ScopeMode,ids:number[],kind:ResourceMode=resourceMode){
    // Scope selection is a draft just like the numeric fields; Save owns persistence.
    setScopeMode(mode);setSelectedIds(ids);setResourceMode(kind);
  }
  function closeSettings(){
    if(busy)return;
    if(dirty){
      if(!window.confirm("当前课程有未保存的参数或资源范围修改。放弃这些修改并关闭吗？"))return;
      if(saved)setOptions(saved);
      setScopeMode(savedScope.mode);setSelectedIds(savedScope.ids);
      setResourceMode(savedScope.resourceMode);
      setRequirementMode(savedScope.requirementMode);
    }
    if(settingsOpen!==undefined)onSettingsClose?.();
    else setInternalOpened(false);
  }
  function openSettings(){
    setInternalOpened(true);
    // A fresh backend and browser-storage read is required on every clean open.
    if(!dirty){loadScope();void load();}
  }
  // The course toolbar owns visibility in the unified course-settings route.
  // Retain this component mounted so the runner still has its validated onReady state.
  useEffect(()=>{
    if(settingsOpen&&!wasExternallyOpen.current){
        if(!dirty){loadScope();void load();}
    }
    wasExternallyOpen.current=Boolean(settingsOpen);
  },[settingsOpen,loadScope,load]);
  function update<K extends keyof ZhsStoredOptions>(key:K,value:ZhsStoredOptions[K]){
    setOptions(previous=>({...previous,[key]:value}));
  }
  function updateRequirementMode(mode:RequirementMode){
    setRequirementMode(mode);
    // Keep the original ZHS optional flag consistent with the selected class.
    setOptions(previous=>({...previous,learn_optional:mode!=="required"}));
  }
  async function save(){
    if(!desktop||busy||!valid||!dirty)return;
    setBusy(true);setMessage("");
    try{
      const result=await request<ZhsStoredOptions>({operation:"zhidao.zhs.settings.save",course_key:courseId||undefined,settings:options});
      if(!validateZhsStoredOptions(result))throw new Error("INVALID_ZHS_SETTINGS");
      const confirmed=await request<ZhsStoredOptions>({operation:"zhidao.zhs.settings.get",course_key:courseId||undefined});
      if(!validateZhsStoredOptions(confirmed)||JSON.stringify(confirmed)!==JSON.stringify(result))
        throw new Error("ZHS_SETTINGS_VERIFY_FAILED");
      const scopeToSave=JSON.stringify(scopeDraft);
      try{
        window.localStorage.setItem(scopeKey,scopeToSave);
        if(window.localStorage.getItem(scopeKey)!==scopeToSave)
          throw new Error("ZHS_SCOPE_VERIFY_FAILED");
      }catch{throw new Error("ZHS_SCOPE_VERIFY_FAILED");}
      setSavedScope(scopeDraft);
      setOptions(confirmed);setSaved(confirmed);setLoadedFor(courseId);
      setMessage("当前课程参数和资源范围已保存，下次启动任务时生效。");
      onEvent?.("保存 ZHS 参数","success","学序本机设置已保存");
    }catch(error){setMessage(friendlyBridgeError(error));onEvent?.("保存 ZHS 参数","warning","保存失败");}
    finally{setBusy(false);}
  }
  async function restoreDefaults(){
    if(!desktop||busy||loadState!=="failed"||!courseId)return;
    if(!window.confirm("本课程参数读取失败。要用默认值覆盖本课程原有参数吗？不会删除知到登录信息。"))return;
    const current=++revision.current;
    setBusy(true);setMessage("");
    try{
      const defaults={...originalZhsDefaults};
      const result=await request<ZhsStoredOptions>({
        operation:"zhidao.zhs.settings.save",course_key:courseId,settings:defaults
      });
      if(!validateZhsStoredOptions(result))throw new Error("INVALID_ZHS_SETTINGS");
      if(current===revision.current){
        setOptions(result);setSaved(result);setLoadedFor(courseId);
        setLoadState("ready");setMessage("本课程参数已恢复为默认值，知到登录信息未更改。");
        onEvent?.("恢复 ZHS 参数","success","本课程本机参数已重新保存");
      }
    }catch(error){
      if(current===revision.current){
        setLoadState("failed");setMessage(friendlyBridgeError(error));
      }
    }finally{if(current===revision.current)setBusy(false);}
  }
  const groups=useMemo(()=>{
    const map=new Map<string,Item[]>();
    for(const item of items)map.set(item.group,[...(map.get(item.group)||[]),item]);
    return [...map.entries()];
  },[items]);

  const hasInlineContent=!hideTrigger||(loadState==="ready"&&dirty)||selectedScopeUnavailable||loadState==="loading"||loadState==="failed";
  const dialog=<SettingsDialog open={opened} dark={dark} title="本课设置" drawer
      kicker={courseTitle?"知到 · "+courseTitle:"知到 · 当前课程"}
      onClose={closeSettings}
      footer={<div className="actions">
        <button className="secondary" type="button" disabled={!desktop||busy}
          onClick={()=>void load()}><RefreshCw size={15}/>重新读取</button>
        {loadState==="failed"&&<button className="secondary sf-course-recovery-action" type="button"
          disabled={!desktop||busy||!courseId} onClick={()=>void restoreDefaults()}>
          恢复本课程默认参数（覆盖）
        </button>}
        <button className="primary" type="button" disabled={!desktop||busy||!valid||!dirty}
          onClick={()=>void save()}><Save size={15}/>保存参数</button>
      </div>}>
      {(() => {
        const settingRow=(name:string,label:string,description:string,control:ReactNode,stacked=false,field=true)=>
          <div className={"sf-course-setting-row"+(stacked?" is-stacked":"")} key={name}>
            <div className="sf-course-setting-copy">
              {field?<label htmlFor={fieldId(name)}>{label}</label>:<strong>{label}</strong>}
              <small>{description}</small>
            </div>
            <div className="sf-course-setting-control">{control}</div>
          </div>;
        const toggleRow=(name:string,label:string,description:string,checked:boolean,onChange:(value:boolean)=>void)=>
          <div className="sf-course-setting-row" key={name}>
            <div className="sf-course-setting-copy"><strong>{label}</strong><small>{description}</small></div>
            <label className="sf-course-setting-toggle">
              <input type="checkbox" checked={checked} disabled={!desktop||busy}
                onChange={event=>onChange(event.currentTarget.checked)}/>
              <span>{checked?"开启":"关闭"}</span>
            </label>
          </div>;
        return <section className="sf-course-prototype-form sf-course-parameter-form sf-zhs-settings-panel" aria-label="知到 ZHS 本课参数">
          <div className="sf-course-setting-heading">
            <div className="sf-course-setting-copy">
              <strong>ZHS 0.1.5 任务参数</strong>
              <small>仅影响当前课程的本机执行配置；完成状态仍以平台服务器核验为准。</small>
            </div>
            <span className={"sf-course-readonly-status"+(loadState==="failed"?" is-warn":"")}>
              {loadState==="ready"?"本机参数已加载":loadState==="loading"?"正在读取":"读取失败"}
            </span>
          </div>

          <CourseParameterPresets
            presets={[...zhsPresets,{id:"custom",label:"自定义",description:"当前执行参数与预设不同",disabled:true}]}
            activeId={activePreset?.id??"custom"}
            disabled={!desktop||busy||loadState!=="ready"||loadedFor!==courseId}
            description="套用倍速与并发参数，保存后生效。"
            onSelect={id=>{
              const preset=zhsPresets.find(item=>item.id===id);
              if(preset)setOptions(previous=>({...previous,...preset.values}));
            }}/>

          <>
            <div>
              <h4 className="sf-course-setting-section-title">执行参数</h4>
              <div className="sf-course-setting-group">
                <div className="sf-course-setting-row is-stacked">
                  <div className="sf-course-setting-copy">
                    <strong>同课最大并行</strong>
                    <small>ZHS 队列并发槽位上限（1–3 路）</small>
                  </div>
                  <div className="sf-course-setting-segment" role="group" aria-label="同课最大并行">
                    {[1,2,3].map(value=><button key={value} type="button"
                      aria-pressed={(options.concurrency??2)===value} disabled={!desktop||busy||loadState!=="ready"}
                      onClick={()=>update("concurrency",value)}>{value} 路</button>)}
                  </div>
                </div>
                <div className="sf-course-setting-row is-stacked">
                  <div className="sf-course-setting-copy">
                    <strong>并发调度模式</strong>
                    <small>{options.parallel_mode==="resources"
                      ?"同一章节内多个独立资源可同时占用空闲槽位"
                      :"不同章节各自占用运行路数，不足章节时不强行凑满"}</small>
                  </div>
                  <div className="sf-course-setting-segment" role="group" aria-label="并发调度模式">
                    <button type="button" aria-pressed={(options.parallel_mode??"chapters")==="chapters"}
                      disabled={!desktop||busy||loadState!=="ready"}
                      onClick={()=>update("parallel_mode","chapters")}>跨章节并行</button>
                    <button type="button" aria-pressed={options.parallel_mode==="resources"}
                      disabled={!desktop||busy||loadState!=="ready"}
                      onClick={()=>update("parallel_mode","resources")}>单章内并行</button>
                  </div>
                </div>
                <div className="sf-course-setting-row">
                  <div className="sf-course-setting-copy">
                    <label htmlFor={fieldId("speed")}>请求倍速</label>
                    <small>播放器默认请求的加速倍率（1–2×）</small>
                  </div>
                  <div className="sf-course-range-control">
                    <input id={fieldId("speed")} className="sf-course-range" type="range" min={1} max={2} step={0.25}
                      value={options.speed} disabled={!desktop||busy||loadState!=="ready"}
                      onChange={event=>update("speed",Number(event.target.value))}/>
                    <output htmlFor={fieldId("speed")}>{options.speed}×</output>
                  </div>
                </div>
              </div>
            </div>
            <details className="sf-course-setting-advanced">
              <summary>并发运行说明</summary>
              <p className="sf-course-setting-note">{options.parallel_mode==="resources"
                ?"单章节内的多个视频、文章或 PPT 可以分别占用运行路数；全课程同时最多 1–3 项。优先分配到不同章节或知识点，降低重复资源和会话竞争风险。单项结束后自动补位，可单独停止，完成情况仍以服务器回读为准。"
                :"原模式：不同章节最多并行 1–3 路，同一章节内部按原顺序执行。只有一个可执行章节时实际运行一项。可切换为单章节内多任务并行；完成情况仍以服务器回读为准。"}</p>
            </details>
            <div>
              <h4 className="sf-course-setting-section-title">执行保护</h4>
              <div className="sf-course-setting-group">
                <div className="sf-course-setting-row">
                  <div className="sf-course-setting-copy">
                    <strong>跳过已完成</strong>
                    <small>ZHS 0.1.5 原版自动启用，学序不会覆盖此行为。</small>
                  </div>
                  <label className="sf-course-setting-toggle">
                    <input type="checkbox" checked readOnly disabled aria-label="跳过已完成（原版自动启用）"/>
                    <span>原版自动启用</span>
                  </label>
                </div>
                {toggleRow("stop-on-error","视频处理异常时停止任务","遇到视频处理异常时结束当前任务。",options.stop_on_error,value=>update("stop_on_error",value))}
              </div>
            </div>
            <details className="sf-course-setting-advanced">
              <summary>阈值与倍速说明</summary>
              <p className="sf-course-setting-note">本课程默认继承 ZHS 原版对不同课程类型的执行阈值。自定义百分比只控制本地执行目标，不代表平台已经确认完成；平台仍返回未完成时，界面不会标为完成。阈值随课程独立保存。“跳过已完成”由 ZHS 0.1.5 原版自动执行；共享课上游倍速含 ±0.15× 波动，学序会降低传入基准值以遵守上限。</p>
            </details>
            {serverVerifySection}
          </>

          <details className="sf-course-setting-advanced">
            <summary>课程范围与资源选择</summary>
            <div className="sf-course-setting-advanced-content">
            <div>
              <h4 className="sf-course-setting-section-title">执行范围</h4>
              <div className="sf-course-setting-group">
                {courseType==="ai"&&settingRow("requirement-mode","AI 任务类型","仅选择必学、选学或两类资源。",
                  <select id={fieldId("requirement-mode")} value={effectiveRequirementMode} disabled={!desktop||!courseId||busy}
                    onChange={event=>updateRequirementMode(event.target.value as RequirementMode)}>
                    <option value="required">仅必学</option>
                    <option value="optional">仅选学</option>
                    <option value="both">必学＋选学</option>
                  </select>)}
                {settingRow("resource-mode","本次选择的资源类型","选择本次任务处理的资源种类。",
                  <select id={fieldId("resource-mode")} value={resourceMode} disabled={!desktop||!courseId||busy}
                    onChange={event=>updateScope(scopeMode,selectedIds,event.target.value as ResourceMode)}>
                    <option value="all">全部资源（原版处理顺序）</option>
                    <option value="video">只选择视频 / 课程视频</option>
                    {courseType==="ai"&&<option value="reading">只选择文章 / PPT（AI 课程）</option>}
                  </select>)}
                {settingRow("scope-mode","本次执行范围","选择整门课程或指定章节、视频和知识点。",
                  <select id={fieldId("scope-mode")} value={scopeMode} disabled={!desktop||!courseId}
                    onChange={event=>updateScope(event.target.value as ScopeMode,selectedIds)}>
                    <option value="all">整门课程</option>
                    <option value="selected">指定章节 / 视频 / 知识点</option>
                  </select>)}
              </div>
            </div>
            <p className="sf-course-setting-note">{courseType==="ai"
              ?"仅必学不安排选学；仅选学不安排必学；必学＋选学按原版目录顺序安排未完成资源。未提供分类的资源在单独筛选时不会被猜测归类。切换后需保存参数。"
              :"普通共享课没有对应的必学/选学资源分类，继续沿用原版共享课视频范围。"}</p>
            <details className="sf-course-setting-advanced">
              <summary>范围与续播说明</summary>
              <p className="sf-course-setting-note">仅针对当前课程的真实资源选择类型，不更改 ZHS 原版的发送节奏。视频比例是单个片段位置，切换视频或知识点时可从 0 开始；课程总体进度以服务器核验为准。停止后再次启动会创建新的原版进程，不会续用已停止的进程。</p>
            </details>
            {scopeMode==="selected"&&<div className="sf-course-setting-group">
              <div className="sf-course-setting-row is-stacked">
                <div className="sf-course-setting-copy">
                  <strong>指定资源范围</strong>
                  <small>仅允许选择当前账号已核验的真实目录项目，最多 256 项。</small>
                </div>
                <div className="sf-course-setting-actions">
                  <button className="secondary" type="button" disabled={!desktop}
                    onClick={()=>void fetchDetail()}><RefreshCw size={14}/>刷新已核验目录</button>
                  <span className="sf-course-readonly-status">{selectedIds.length} / 256 已选择</span>
                </div>
              </div>
              {!detail?.verified||detail.stale?<p className="sf-course-setting-feedback is-warning">需要当前账号已核验的课程目录；请先同步服务器进度再选择。</p>:
                <div className="sf-course-setting-checklist">
                  {groups.map(([group,children])=><details key={group} className="sf-course-setting-advanced">
                    <summary>{group} · {children.length} 项</summary>
                    <div className="sf-course-setting-actions">
                      <button className="secondary" type="button" disabled={!desktop||busy}
                        onClick={()=>{
                          const groupIds=children.filter(item=>!item.completed).map(item=>item.id);
                          const all=groupIds.every(id=>selectedIds.includes(id));
                          const next=all?selectedIds.filter(id=>!groupIds.includes(id)):
                            [...new Set([...selectedIds,...groupIds])];
                          if(next.length<=256)updateScope("selected",next);
                          else setMessage("选择数量不得超过 256 项。");
                        }}>切换本组未完成项目</button>
                    </div>
                    <div className="sf-course-setting-checklist">
                      {children.map(item=><label className="sf-course-setting-check" key={item.id}>
                        <input type="checkbox" checked={selectedIds.includes(item.id)} disabled={!desktop||busy}
                          onChange={event=>{
                            const next=event.currentTarget.checked?[...selectedIds,item.id]:selectedIds.filter(id=>id!==item.id);
                            if(next.length<=256)updateScope("selected",next);
                          }}/>
                        <span>{item.name}{item.completed?" · 已完成":""}</span>
                      </label>)}
                    </div>
                  </details>)}
                  {groups.length===0&&<p className="sf-course-setting-feedback">当前记录没有可识别的原始项目 ID，无法启动指定范围任务。</p>}
                </div>}
            </div>}
            </div>
          </details>

          <details className="sf-course-setting-advanced">
            <summary>高级参数与播放器设置</summary>
            <div className="sf-course-setting-advanced-content">
            <details className="sf-course-setting-advanced">
              <summary>高级运行限制</summary>
              <div>
                <h4 className="sf-course-setting-section-title">运行限制</h4>
                <div className="sf-course-setting-group">
                  {settingRow("speed-cap","实际倍速上限（1–2×）","限制传入原版播放器的最大倍速。",
                    <input id={fieldId("speed-cap")} type="number" min={1} max={2} step={0.25} value={options.speed_cap}
                      disabled={!desktop||busy} onChange={event=>update("speed_cap",Number(event.target.value))}/>)}
                  {settingRow("max-videos","本次最多安排视频数","填写 0 表示不限制单轮排队数量。",
                    <input id={fieldId("max-videos")} type="number" min={0} max={1000} step={1} value={options.max_videos}
                      disabled={!desktop||busy} onChange={event=>update("max_videos",Number(event.target.value))}/>)}
                  {settingRow("limit-minutes","单次任务时间限制（分钟）","填写 0 表示沿用原版时间限制。",
                    <input id={fieldId("limit-minutes")} type="number" min={0} max={1440} step={1} value={options.limit_minutes}
                      disabled={!desktop||busy} onChange={event=>update("limit_minutes",Number(event.target.value))}/>)}
                  {settingRow("completion-threshold","当前课程执行完成阈值","自动继承原版不同课程类型的执行规则。",
                    <select id={fieldId("completion-threshold")} value={options.completion_threshold===null?"auto":"custom"}
                      disabled={!desktop||busy}
                      onChange={event=>update("completion_threshold",event.target.value==="auto"?null:100)}>
                      <option value="auto">自动（沿用原版课程类型规则）</option>
                      <option value="custom">手动设置（仅当前课程）</option>
                    </select>)}
                  {options.completion_threshold!==null&&settingRow("completion-target","执行目标（1–100%）","仅控制当前课程的本地执行目标。",
                    <input id={fieldId("completion-target")} type="number" min={1} max={100} step={1}
                      value={options.completion_threshold} disabled={!desktop||busy}
                      onChange={event=>update("completion_threshold",Number(event.target.value))}/>)}
                </div>
              </div>
            </details>
            <details className="sf-course-setting-advanced">
              <summary>阈值与倍速说明</summary>
              <p className="sf-course-setting-note">本课程默认继承 ZHS 原版对不同课程类型的执行阈值。自定义百分比只控制本地执行目标，不代表平台已经确认完成；平台仍返回未完成时，界面不会标为完成。阈值随课程独立保存。“跳过已完成”由 ZHS 0.1.5 原版自动执行；共享课上游倍速含 ±0.15× 波动，学序会降低传入基准值以遵守上限。</p>
            </details>
            <details className="sf-course-setting-advanced">
              <summary>心跳与进度说明</summary>
              <p className="sf-course-setting-note">原版 ZHS 负责心跳实现；学序仅限制运行范围和次数。本地运行、任务退出、服务器已核验进度分别呈现，达到数量限制不代表课程完成。</p>
            </details>
            </div>
          </details>

          {!valid&&<p className="sf-course-setting-feedback is-warning" role="alert">参数不在 ZHS 0.1.5 支持范围内。</p>}
          {scopeMode==="selected"&&!ready&&<p className="sf-course-setting-feedback is-warning">指定范围须至少选择一项真实、当前可核验的项目。</p>}
          {dirty&&<p className="sf-course-setting-feedback is-warning">有未保存的参数，保存后再启动任务。</p>}
          {message&&<p className="sf-course-setting-feedback" role="status">{message}</p>}
        </section>;
      })()}
    </SettingsDialog>;

  if(!hasInlineContent)return dialog;
  return <div className="sf-inline-settings">
    {!hideTrigger&&<button type="button" className="sf-inline-settings__toggle" aria-expanded={opened}
      onClick={openSettings}>
      <SlidersHorizontal size={16}/><strong>ZHS 原版 · 观看控制</strong>
      <span className="sf-muted">点击设置</span>
    </button>}
    {loadState==="ready"&&dirty&&<p className="sf-task-context" role="status">
      当前课程参数已修改但尚未保存，请在设置中保存后启动。
    </p>}
    {selectedScopeUnavailable&&<div className="sf-task-context" role="status">
      <span>上次选择的资源范围暂时无法在当前课程目录中核验；请从本课设置 → 课程范围与资源选择调整，或刷新课程目录。</span>
      {!hideTrigger&&<button className="secondary" type="button" disabled={busy}
        onClick={()=>{updateScope("all",[]);setInternalOpened(true);}}>改为整门课程</button>}
    </div>}
    {loadState==="loading"&&<p className="sf-task-context" role="status">正在读取当前课程的本机参数…</p>}
    {loadState==="failed"&&<div className="sf-task-context" role="alert">
      <span>本课程参数读取失败。可重试；如本机设置损坏，可在下方手动恢复默认值，登录信息不会被清除。</span>
      <button className="secondary" type="button" disabled={busy||!desktop}
        onClick={()=>void load()}><RefreshCw size={14}/>重试读取</button>
    </div>}
    {dialog}
  </div>;
}
