import {useCallback,useEffect,useMemo,useRef,useState,type ReactNode} from "react";
import {RefreshCw,Save,SlidersHorizontal} from "lucide-react";
import {SettingsDialog} from "../ui/SettingsDialog";
import {friendlyBridgeError,request,type ZhidaoCourseDetail} from "../bridge";
import {originalZhsDefaults,validateZhsOptions,validateZhsStoredOptions,
  type OriginalZhsOptions,type ZhsStoredOptions} from "../legacyPlayback";
import type {TaskRecorder} from "../activity";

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
function InlineCourseSettings({open,title,onClose,navigation,children,footer}:{
  open:boolean;dark:boolean;title:string;onClose:()=>void;navigation?:ReactNode;contentKey?:string;children:ReactNode;footer?:ReactNode;
}){
  if(!open)return null;
  return <section className="sf-course-inline-params" aria-label="本课参数">
    <header className="sf-course-inline-params-heading"><strong>{title}</strong>
      <button type="button" className="sf-btn-ghost" onClick={onClose}>收起参数</button>
    </header>
    {navigation&&<div className="sf-course-inline-params-nav">{navigation}</div>}
    <div className="sf-course-inline-params-body">{children}</div>
    {footer&&<footer className="sf-course-inline-params-footer">{footer}</footer>}
  </section>;
}
export function ZhsTaskSettingsPanel({desktop,dark=true,courseId,courseType,onReady,onEvent,settingsOpen,onSettingsClose,hideTrigger=false}:{
  desktop:boolean;dark?:boolean;courseId:string;courseType?:"ai"|"shared"|null;
  onReady?:(options:OriginalZhsOptions|null)=>void;onEvent?:TaskRecorder;
  settingsOpen?:boolean;onSettingsClose?:()=>void;hideTrigger?:boolean;
}){
  const [options,setOptions]=useState<ZhsStoredOptions>({...originalZhsDefaults});
  const [saved,setSaved]=useState<ZhsStoredOptions|null>(null);
  const [loadedFor,setLoadedFor]=useState("");
  const [loadState,setLoadState]=useState<"loading"|"ready"|"failed">("loading");
  const [busy,setBusy]=useState(false);
  const [message,setMessage]=useState("");
  const [internalOpened,setInternalOpened]=useState(false);
  const opened=settingsOpen??internalOpened;
  const [section,setSection]=useState<"parameters"|"scope"|"advanced">("parameters");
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
    setSection("parameters");
    setInternalOpened(true);
    // A fresh backend and browser-storage read is required on every clean open.
    if(!dirty){loadScope();void load();}
  }
  // The course toolbar owns visibility in the unified course-settings route.
  // Retain this component mounted so the runner still has its validated onReady state.
  useEffect(()=>{
    if(settingsOpen&&!wasExternallyOpen.current){
      setSection("parameters");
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

  const SettingsSurface=hideTrigger?InlineCourseSettings:SettingsDialog;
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
      <span>上次选择的资源范围暂时无法在当前课程目录中核验；请从{hideTrigger?"页面顶部「参数设置」→「课程范围」":"课程参数设置"}调整，或刷新课程目录。</span>
      {!hideTrigger&&<button className="secondary" type="button" disabled={busy}
        onClick={()=>{updateScope("all",[]);setInternalOpened(true);}}>改为整门课程</button>}
    </div>}
    {loadState==="loading"&&<p className="sf-task-context" role="status">正在读取当前课程的本机参数…</p>}
    {loadState==="failed"&&<div className="sf-task-context" role="alert">
      <span>本课程参数读取失败。可重试；如本机设置损坏，可在下方手动恢复默认值，登录信息不会被清除。</span>
      <button className="secondary" type="button" disabled={busy||!desktop}
        onClick={()=>void load()}><RefreshCw size={14}/>重试读取</button>
    </div>}
    <SettingsSurface open={opened} dark={dark} title="本课参数"
      onClose={closeSettings}
      navigation={<nav className="sf-settings-menu" aria-label="课程参数分类">
        {([["parameters","运行参数"],["scope","课程范围"],["advanced","高级说明"]] as const).map(([id,label])=>
          <button type="button" key={id} aria-pressed={section===id}
            onClick={()=>setSection(id)}>{label}</button>)}
      </nav>}
      contentKey={section}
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
      <section className="legacy-playback-panel sf-yuketang-settings-panel">
      <div className="section-head"><div><h3>ZHS 0.1.5 任务参数</h3></div>
        <span className="legacy-run-state">{loadState==="ready"?"本机参数已加载":
          loadState==="loading"?"读取中":"读取失败"}</span></div>
      <div className="legacy-options">
        {section==="parameters"&&<>
        <h4 className="sf-settings-section-title">执行参数</h4>
        <div className="legacy-option-grid">
          <label><span>同课程最大并行数</span>
            <select value={options.concurrency??1} disabled={!desktop||busy}
              onChange={e=>update("concurrency",Number(e.target.value))}>
              <option value={1}>1 · 单路顺序执行</option>
              <option value={2}>2 · 双路并发（默认）</option>
              <option value={3}>3 · 三路并发</option>
            </select></label>
           <label><span>调度模式</span>
             <select value={options.parallel_mode??"chapters"} disabled={!desktop||busy}
               onChange={e=>update("parallel_mode",e.target.value as "chapters"|"resources")}>
               <option value="chapters">跨章节并行（原模式）</option>
               <option value="resources">单章节内多任务并行</option>
             </select></label>
          <label><span>请求倍速（1–2×）</span>
            <input type="number" min={1} max={2} step={0.25} value={options.speed}
              disabled={!desktop||busy} onChange={e=>update("speed",Number(e.target.value))}/></label>
          <label><span>实际倍速上限（1–2×）</span>
            <input type="number" min={1} max={2} step={0.25} value={options.speed_cap}
              disabled={!desktop||busy} onChange={e=>update("speed_cap",Number(e.target.value))}/></label>
          <label><span>本次最多安排视频数（0 不限制）</span>
            <input type="number" min={0} max={1000} step={1} value={options.max_videos}
              disabled={!desktop||busy} onChange={e=>update("max_videos",Number(e.target.value))}/></label>
          <label><span>单次任务时间限制（分钟；0 沿用原版）</span>
            <input type="number" min={0} max={1440} step={1} value={options.limit_minutes}
              disabled={!desktop||busy} onChange={e=>update("limit_minutes",Number(e.target.value))}/></label>
          <label><span>当前课程执行完成阈值</span>
            <select value={options.completion_threshold===null?"auto":"custom"}
              disabled={!desktop||busy}
              onChange={e=>update("completion_threshold",e.target.value==="auto"?null:100)}>
              <option value="auto">自动（沿用原版课程类型规则）</option>
              <option value="custom">手动设置（仅当前课程）</option>
            </select></label>
          {options.completion_threshold!==null&&<label><span>执行目标（1–100%）</span>
            <input type="number" min={1} max={100} step={1} value={options.completion_threshold}
              disabled={!desktop||busy}
              onChange={e=>update("completion_threshold",Number(e.target.value))}/></label>}
        </div>
        <details className="sf-ykt-advanced-options"><summary>并发运行说明</summary><p className="sf-ykt-advanced-note">{options.parallel_mode==="resources"
           ?"单章节内的多个视频、文章或 PPT 可以分别占用运行路数；全课程同时最多 1–3 项。优先分配到不同章节或知识点，降低重复资源和会话竞争风险。单项结束后自动补位，可单独停止，完成情况仍以服务器回读为准。"
           :"原模式：不同章节最多并行 1–3 路，同一章节内部按原顺序执行。只有一个可执行章节时实际运行一项。可切换为单章节内多任务并行；完成情况仍以服务器回读为准。"}</p></details>
        <div className="legacy-flags">
          <label title="ZHS 0.1.5 原版自动跳过已完成内容，暂不支持在学序中关闭此行为。">
            <input type="checkbox" checked readOnly disabled aria-label="跳过已完成（原版自动启用）"/>
            跳过已完成 <small className="sf-muted">（原版自动启用）</small>
          </label>
          <label><input type="checkbox" checked={options.stop_on_error} disabled={!desktop||busy}
            onChange={e=>update("stop_on_error",e.currentTarget.checked)}/>视频处理异常时停止任务</label>
        </div>
        <details className="sf-ykt-advanced-options"><summary>阈值与倍速说明</summary><p className="sf-ykt-advanced-note">本课程默认继承 ZHS 原版对不同课程类型的执行阈值。自定义百分比只控制本地执行目标，不代表平台已经确认完成；平台仍返回未完成时，界面不会标为完成。阈值随课程独立保存。“跳过已完成”由 ZHS 0.1.5 原版自动执行；共享课上游倍速含 ±0.15× 波动，学序会降低传入基准值以遵守上限。</p></details>
        </>}
        {section==="scope"&&<>
        <h4 className="sf-settings-section-title">执行范围</h4>
        <div className="legacy-option-grid">
          {courseType==="ai"&&<label><span>AI 任务类型</span>
            <select value={effectiveRequirementMode} disabled={!desktop||!courseId||busy}
              onChange={e=>updateRequirementMode(e.target.value as RequirementMode)}>
              <option value="required">仅必学</option>
              <option value="optional">仅选学</option>
              <option value="both">必学＋选学</option>
            </select></label>}
          <label><span>本次选择的资源类型</span>
            <select value={resourceMode} disabled={!desktop||!courseId||busy}
              onChange={e=>updateScope(scopeMode,selectedIds,e.target.value as ResourceMode)}>
              <option value="all">全部资源（原版处理顺序）</option>
              <option value="video">只选择视频 / 课程视频</option>
              {courseType==="ai"&&<option value="reading">只选择文章 / PPT（AI 课程）</option>}
            </select>
          </label>
          <label><span>本次执行范围</span>
            <select value={scopeMode} disabled={!desktop||!courseId}
              onChange={e=>updateScope(e.target.value as ScopeMode,selectedIds)}>
              <option value="all">整门课程</option>
              <option value="selected">指定章节 / 视频 / 知识点</option>
            </select>
          </label>
        </div>
        {courseType==="ai"?<p className="sf-ykt-advanced-note">仅必学不安排选学；仅选学不安排必学；必学＋选学按原版目录顺序安排未完成资源。未提供分类的资源在单独筛选时不会被猜测归类。切换后需保存参数。</p>:
          <p className="sf-ykt-advanced-note">普通共享课没有对应的必学/选学资源分类，继续沿用原版共享课视频范围。</p>}
        <details className="sf-ykt-advanced-options"><summary>范围与续播说明</summary><p className="sf-ykt-advanced-note">仅针对当前课程的真实资源选择类型，不更改 ZHS 原版的发送节奏。视频比例是单个片段位置，切换视频或知识点时可从 0 开始；课程总体进度以服务器核验为准。停止后再次启动会创建新的原版进程，不会续用已停止的进程。</p></details>
        {scopeMode==="selected"&&<div className="sf-ykt-advanced-options">
          <div className="actions"><button className="secondary" type="button" disabled={!desktop}
            onClick={()=>void fetchDetail()}><RefreshCw size={14}/>刷新已核验目录</button>
            <span>{selectedIds.length} / 256 已选择</span></div>
          {!detail?.verified||detail.stale?<p className="sf-validation-error">需要当前账号已核验的课程目录；请先同步服务器进度再选择。</p>:
            <div className="legacy-options">
              {groups.map(([group,children])=><details key={group} className="sf-ykt-advanced-options">
                <summary>{group} · {children.length} 项</summary>
                <div className="actions"><button className="secondary" type="button" disabled={!desktop||busy}
                  onClick={()=>{
                    const groupIds=children.filter(item=>!item.completed).map(item=>item.id);
                    const all=groupIds.every(id=>selectedIds.includes(id));
                    const next=all?selectedIds.filter(id=>!groupIds.includes(id)):
                      [...new Set([...selectedIds,...groupIds])];
                    if(next.length<=256)updateScope("selected",next);
                    else setMessage("选择数量不得超过 256 项。");
                  }}>切换本组未完成项目</button></div>
                <div className="legacy-flags">{children.map(item=><label key={item.id}>
                  <input type="checkbox" checked={selectedIds.includes(item.id)} disabled={!desktop||busy}
                    onChange={e=>{
                      const next=e.currentTarget.checked?[...selectedIds,item.id]:selectedIds.filter(id=>id!==item.id);
                      if(next.length<=256)updateScope("selected",next);
                    }}/>
                  {item.name}{item.completed?" · 已完成":""}
                </label>)}</div>
              </details>)}
              {groups.length===0&&<p>当前记录没有可识别的原始项目 ID，无法启动指定范围任务。</p>}
            </div>}
        </div>}
        </>}
        {!valid&&<p className="sf-validation-error" role="alert">参数不在 ZHS 0.1.5 支持范围内。</p>}
        {scopeMode==="selected"&&!ready&&<p className="sf-validation-error">指定范围须至少选择一项真实、当前可核验的项目。</p>}
        {dirty&&<p className="sf-validation-error">有未保存的参数，保存后再启动任务。</p>}
        {section==="advanced"&&<details className="sf-ykt-advanced-options" open><summary>心跳与进度说明</summary>
          <p className="sf-ykt-advanced-note">原版 ZHS 负责心跳实现；学序仅限制运行范围和次数。
          本地运行、任务退出、服务器已核验进度分别呈现，达到数量限制不代表课程完成。</p>
        </details>}
      </div>
      {message&&<p className="legacy-state-note" role="status">{message}</p>}
      </section>
    </SettingsSurface>
  </div>;
}
