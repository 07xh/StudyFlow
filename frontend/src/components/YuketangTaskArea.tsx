import type {ActivityEntry,TaskRecorder} from "../activity";
import {useCallback,useEffect,useId,useRef,useState} from "react";
import {RefreshCw,Save} from "lucide-react";
import {friendlyBridgeError,request,type YuketangScope} from "../bridge";
import type {Course} from "../types";
import {LegacyPlaybackPanel} from "./LegacyPlaybackPanel";
import {CourseParameterPresets} from "../ui/CourseParameterPresets";
import {
  originalYktDefaults,validateOriginalOptions,readYuketangCourseThreshold,saveYuketangCourseThreshold,type OriginalYktOptions
} from "../legacyPlayback";

type Props={
  courses:Course[];
  desktop:boolean;
  connected:boolean;
  onEvent?:TaskRecorder;
  detailMode?:boolean;
  events?:ActivityEntry[];
  view?:"player"|"settings";
  headerActionSlot?:HTMLElement|null;
  diagnosticsSlot?:HTMLElement|null;
  onOpenDiagnostics?:()=>void;
};
export function YuketangTaskArea({courses,desktop,connected,onEvent,detailMode=false,events=[],view="player",headerActionSlot=null,diagnosticsSlot=null,onOpenDiagnostics}:Props){
  const [options,setOptions]=useState<OriginalYktOptions>({...originalYktDefaults});
  const [loaded,setLoaded]=useState(false);
  const [busy,setBusy]=useState<"load"|"save"|null>(null);
  const [message,setMessage]=useState("");
  const [scope,setScope]=useState<YuketangScope|null>(null);
  const [thresholdOverride,setThresholdOverride]=useState<number|null>(null);
  const idPrefix=useId().replace(/:/g,"");
  const fieldId=(name:string)=>idPrefix+"-"+name;
  const onEventRef=useRef(onEvent);
  useEffect(()=>{onEventRef.current=onEvent;},[onEvent]);

  const load=useCallback(async()=>{
    if(!desktop)return;
    setBusy("load");setMessage("");
    try{
      const saved=await request<OriginalYktOptions>({operation:"yuketang.settings.get"});
      if(!validateOriginalOptions(saved))throw new Error("INVALID_YUKETANG_SETTINGS");
      // Old global values never propagate between independently configured classrooms.
      setOptions({...saved,completion_threshold:100});setLoaded(true);
      if(saved.completion_threshold!==100)
        setMessage("旧版全局阈值已设为保守默认 100%；可以在下方为当前课堂独立指定。");
    }catch(error){
      setLoaded(false);setMessage(friendlyBridgeError(error));
    }finally{setBusy(null);}
  },[desktop]);

  useEffect(()=>{void load();},[load]);
  const loadScope=useCallback(async()=>{
    if(!desktop)return;
    try {
      const current=await request<YuketangScope>({operation:"yuketang.scope.get"});
      if(!current.has_session||!/^[0-9]{1,24}$/.test(current.classroom_id)||
        !/^[0-9]{1,24}$/.test(current.university_id)){
        setScope(null);setThresholdOverride(null);return;
      }
      setScope(current);
      setThresholdOverride(readYuketangCourseThreshold(current.classroom_id,current.university_id));
    }catch{setScope(null);setThresholdOverride(null);}
  },[desktop]);
  const courseScopeSignature=courses.map(c=>c.course_id).join("|");
  useEffect(()=>{void loadScope();},[loadScope,courseScopeSignature]);
  // Settings are edited in the selected-course parameter drawer while the course player stays mounted.
  // Re-read persisted options after a successful save so the next launch cannot use stale values.
  const latestSettingsSave=events.find(entry=>entry.platform==="雨课堂"&&
    entry.action==="保存原版参数"&&entry.result==="success")?.id;
  useEffect(()=>{if(latestSettingsSave){void load();void loadScope();}},[latestSettingsSave,load,loadScope]);

  function update<K extends keyof OriginalYktOptions>(key:K,value:OriginalYktOptions[K]){
    setOptions(previous=>({...previous,[key]:value}));
  }

  async function save(){
    if(!desktop||!validateOriginalOptions(options)||!(thresholdOverride===null||
      (Number.isInteger(thresholdOverride)&&thresholdOverride>=1&&thresholdOverride<=100)))return;
    setBusy("save");setMessage("");
    try{
      // A user may change classrooms while this settings dialog is open.
      // Never persist a per-classroom threshold under a stale classroom ID.
      const current=await request<YuketangScope>({operation:"yuketang.scope.get"});
      if(scope && (!current.has_session||current.classroom_id!==scope.classroom_id||
        current.university_id!==scope.university_id))
        throw new Error("YUKETANG_SCOPE_CHANGED");
      if(thresholdOverride!==null&&!scope)throw new Error("YUKETANG_SCOPE_UNAVAILABLE");
      const saved=await request<OriginalYktOptions>({
        operation:"yuketang.settings.save",settings:{...options,completion_threshold:100}
      });
      if(!validateOriginalOptions(saved))throw new Error("INVALID_YUKETANG_SETTINGS");
      const confirmed=await request<OriginalYktOptions>({operation:"yuketang.settings.get"});
      if(!validateOriginalOptions(confirmed)||JSON.stringify(confirmed)!==JSON.stringify(saved))
        throw new Error("YUKETANG_SETTINGS_VERIFY_FAILED");
      if(scope)saveYuketangCourseThreshold(scope.classroom_id,scope.university_id,thresholdOverride);
      setOptions({...saved,completion_threshold:100});setLoaded(true);
      setMessage("参数已保存；当前课堂执行阈值与平台确认完成状态分别判断。");
      onEventRef.current?.("保存原版参数","success","参数已保存至学序本机配置");
    }catch(error){
      const detail=friendlyBridgeError(error);setMessage(detail);
      onEventRef.current?.("保存原版参数","warning",detail);
    }finally{setBusy(null);}
  }

  // The selected-course workspace owns execution and its parameter drawer owns configuration.
  if(view==="player")return <LegacyPlaybackPanel platform="yuketang" courses={courses} desktop={desktop}
    connected={connected} yuketangOptions={options} settingsReady={loaded}
    detailMode={detailMode} headerActionSlot={headerActionSlot}
    diagnosticsSlot={diagnosticsSlot} onOpenDiagnostics={onOpenDiagnostics}
    onEvent={onEvent} events={events}/>;
  const numberRow=(id:string,label:string,description:string,min:number,max:number,step:number,value:number,onChange:(value:number)=>void)=>
    <div className="sf-course-setting-row" key={id}>
      <div className="sf-course-setting-copy">
        <label htmlFor={fieldId(id)}>{label}</label>
        <small>{description}</small>
      </div>
      <div className="sf-course-setting-control">
        <input id={fieldId(id)} type="number" min={min} max={max} step={step}
          value={value} disabled={!desktop||busy!==null}
          onChange={event=>onChange(Number(event.target.value))}/>
      </div>
    </div>;
  const flagRow=(id:"skip_completed"|"use_concurrent"|"auto_richtext"|"test_mode"|"debug",label:string,description:string,checked:boolean)=>
    <div className="sf-course-setting-row" key={id}>
      <div className="sf-course-setting-copy">
        <strong>{label}</strong>
        <small>{description}</small>
      </div>
      <label className="sf-course-setting-toggle">
        <input type="checkbox" checked={checked} disabled={!desktop||busy!==null}
          onChange={event=>update(id,event.currentTarget.checked)}/>
        <span>{checked?"开启":"关闭"}</span>
      </label>
    </div>;

  const quickPresetId=options.video_speed===1.5&&options.max_concurrent_videos===2&&
    options.heartbeat_interval===5&&thresholdOverride===null?"safe":
    options.video_speed===2&&options.max_concurrent_videos===3&&
    options.heartbeat_interval===5&&thresholdOverride===null?"balanced":"custom";

  return <section className="sf-course-prototype-form sf-course-parameter-form sf-yuketang-settings-panel" aria-label="雨课堂参数设置">
    <div className="sf-course-setting-heading">
      <div className="sf-course-setting-copy">
        <strong>雨课堂场景参数</strong>
        <small>平台参数保存在本机配置中；课堂执行阈值按当前课堂单独保存。</small>
      </div>
      <span className="sf-course-readonly-status">{loaded?"已读取本机配置":busy==="load"?"正在读取":"等待读取配置"}</span>
    </div>

    <CourseParameterPresets
      presets={[
        {id:"safe",label:"保守稳妥",description:"1.5× 倍速、2 路并发、5 秒心跳"},
        {id:"balanced",label:"平衡效率",description:"2.0× 倍速、3 路并发、5 秒心跳"},
        {id:"custom",label:"自定义",description:"当前参数与预设组合不完全一致",disabled:true}
      ]}
      activeId={quickPresetId}
      onSelect={id=>{
        const preset=id==="safe"
          ?{video_speed:1.5,max_concurrent_videos:2,heartbeat_interval:5,completion_threshold:100}
          :{video_speed:2,max_concurrent_videos:3,heartbeat_interval:5,completion_threshold:100};
        setOptions(previous=>({...previous,...preset}));
        setThresholdOverride(null);
      }}
      disabled={!desktop||busy!==null||!loaded}
      description="一键套用常用组合；修改任意参数后自动切换为自定义。"/>

    <div>
      <h4 className="sf-course-setting-section-title">常用播放参数</h4>
      <div className="sf-course-setting-group">
        <div className="sf-course-setting-row is-stacked">
          <div className="sf-course-setting-copy">
            <strong>视频倍速</strong>
            <small>原版心跳倍速范围 0.1–4.0×</small>
          </div>
          <div className="sf-course-setting-segment" role="group" aria-label="视频倍速快捷值">
            {[1,1.5,2].map(value=><button key={value} type="button" aria-pressed={options.video_speed===value}
              disabled={!desktop||busy!==null||!loaded} onClick={()=>update("video_speed",value)}>{value}×</button>)}
            <input className="sf-course-setting-number" id={fieldId("video_speed")}
              type="number" min={0.1} max={4} step={0.1} value={options.video_speed}
              disabled={!desktop||busy!==null||!loaded}
              onChange={event=>update("video_speed",Number(event.target.value))}/>
          </div>
        </div>
        <div className="sf-course-setting-row is-stacked">
          <div className="sf-course-setting-copy">
            <strong>并发数量</strong>
            <small>同时推进的视频路数（1–32 路）</small>
          </div>
          <div className="sf-course-setting-segment" role="group" aria-label="并发数量快捷值">
            {[1,2,3,4].map(value=><button key={value} type="button"
              aria-pressed={options.max_concurrent_videos===value} disabled={!desktop||busy!==null||!loaded}
              onClick={()=>update("max_concurrent_videos",value)}>{value}</button>)}
            <input className="sf-course-setting-number" id={fieldId("max_concurrent_videos")}
              type="number" min={1} max={32} step={1} value={options.max_concurrent_videos}
              disabled={!desktop||busy!==null||!loaded}
              onChange={event=>update("max_concurrent_videos",Number(event.target.value))}/>
            <span className="sf-course-setting-unit">路</span>
          </div>
        </div>
      </div>
    </div>

    <div>
      <h4 className="sf-course-setting-section-title">完成规则</h4>
      <div className="sf-course-setting-group">
        <div className="sf-course-setting-row is-stacked">
          <div className="sf-course-setting-copy">
            <strong>当前课堂执行阈值</strong>
            <small>控制本机执行达标线，与平台终态分别判断</small>
          </div>
          <div className="sf-course-setting-segment" role="group" aria-label="当前课堂执行阈值">
            <button type="button" aria-pressed={thresholdOverride===null} disabled={!desktop||busy!==null||!scope}
              onClick={()=>setThresholdOverride(null)}>自动 · 100%</button>
            <button type="button" aria-pressed={thresholdOverride!==null} disabled={!desktop||busy!==null||!scope}
              onClick={()=>setThresholdOverride(100)}>自定义</button>
          </div>
        </div>
        {thresholdOverride!==null&&numberRow("threshold-value","执行目标","当前课堂本机执行目标（1–100%）。",1,100,1,thresholdOverride,value=>setThresholdOverride(value))}
        {!scope&&<p className="sf-course-setting-feedback is-warning">请先连接课堂，再设置当前课堂的执行阈值。</p>}
      </div>
      <details className="sf-course-setting-advanced">
        <summary>阈值说明{scope?" · 当前课堂 "+scope.classroom_id:""}</summary>
        <p className="sf-course-setting-note">不同课堂可能要求不同进度。自动模式采用保守的 100% 本地执行目标；知道本课堂规则时可自定义。该数值只控制本地执行与跳过，不能替代平台实际完成状态；最终以服务器只读核验标志为准。</p>
      </details>
    </div>

    <div>
      <h4 className="sf-course-setting-section-title">执行选项</h4>
      <div className="sf-course-setting-group">
        {flagRow("skip_completed","跳过已完成","启动时跳过已完成内容。",options.skip_completed)}
        {flagRow("use_concurrent","原版并发模式","沿用原版执行器支持的并发方式。",options.use_concurrent)}
        {flagRow("auto_richtext","保留原版图文处理","按原版配置处理图文内容。",options.auto_richtext)}
      </div>
    </div>

    <details className="sf-course-setting-advanced">
      <summary>进阶与诊断参数</summary>
      <div className="sf-course-setting-group">
        {numberRow("heartbeat-interval","心跳间隔（秒）","原版心跳配置，范围 1–120 秒。",1,120,1,options.heartbeat_interval,value=>update("heartbeat_interval",value))}
        {numberRow("test-video-count","测试视频数量","测试模式使用的视频数量上限。",1,10000,1,options.test_video_count,value=>update("test_video_count",value))}
        {numberRow("richtext-stay-seconds","每篇图文停留（秒）","原版图文停留时间。",0,3600,1,options.richtext_stay_seconds,value=>update("richtext_stay_seconds",value))}
        {numberRow("richtext-skip-delay","图文间隔（秒）","原版图文处理间隔。",0,3600,0.1,options.richtext_skip_delay,value=>update("richtext_skip_delay",value))}
        {flagRow("test_mode","仅运行测试视频数量","启用后按上方测试视频数量限制本轮执行。",options.test_mode)}
        {flagRow("debug","调试输出","调试信息仅写入本机日志。",options.debug)}
      </div>
      <p className="sf-course-setting-note">沿用原版 DEBUG、RICHTEXT_STAY_SECONDS、RICHTEXT_SKIP_DELAY 配置；调试日志可能包含课程和视频标识，分享前请检查日志内容。</p>
    </details>

    {!validateOriginalOptions(options)&&<p className="sf-course-setting-feedback is-warning" role="alert">
      参数不在原版支持范围内，修正后才允许启动任务。
    </p>}
    <div className="sf-course-setting-actions actions">
      <button className="secondary" type="button" disabled={!desktop||busy!==null}
        onClick={()=>{void load();void loadScope();}}><RefreshCw size={15}/>{busy==="load"?"读取中…":"重新读取"}</button>
      <button className="primary" type="button" disabled={!desktop||!loaded||busy!==null||!validateOriginalOptions(options)||!(thresholdOverride===null||
          (Number.isInteger(thresholdOverride)&&thresholdOverride>=1&&thresholdOverride<=100))}
        onClick={()=>void save()}><Save size={15}/>{busy==="save"?"保存中…":"保存参数与课堂阈值"}</button>
    </div>
    {message&&<p className="sf-course-setting-feedback" role="status">{message}</p>}
    <details className="sf-course-setting-advanced">
      <summary>参数作用范围</summary>
      <p className="sf-course-setting-note">设置单独保存在雨课堂平台配置中；启动任务时由学序透传给原版执行器，不修改原版心跳逻辑。</p>
    </details>
  </section>;
}
