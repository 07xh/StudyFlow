import {useEffect,useRef,useState} from "react";
import {createPortal} from "react-dom";
import {ShieldCheck} from "lucide-react";
import type {Course} from "../types";
import {request,friendlyBridgeError,type UCampusUnit,type UCampusSocketDiagnostic,type UCampusVerifiedProgress,type UCampusMonitorStatus} from "../bridge";
import {PlaybackStatusBar} from "../ui/PlaybackStatusBar";
import "./XuexitongHeartbeatPanel.css";

const ucampusTaskTypeLabels:Record<string,string>={
  video:"视频任务",audio:"音频任务",reading:"阅读任务",exercise:"练习任务",
  quiz:"测验任务",test:"测试任务",writing:"写作任务",speaking:"口语任务",
  homework:"作业任务",document:"文档任务"
};
function taskDisplayTitle(task:UCampusVerifiedProgress["tasks"][number],index:number):string{
  const candidate=(task as {title?:string;name?:string}).title||(task as {title?:string;name?:string}).name;
  if(candidate&&candidate.trim())return candidate.trim();
  const key=task.type?.toLowerCase?.()??"";
  const typeLabel=ucampusTaskTypeLabels[key]||(task.type&&task.type!=="unknown"?task.type:"学习任务");
  return `${typeLabel} #${index+1}`;
}

type UCampusProgressCacheEntry={
  current:UCampusVerifiedProgress;
  previous:UCampusVerifiedProgress|null;
};
const ucampusProgressCache=new Map<string,UCampusProgressCacheEntry>();
function ucampusCacheKey(courseId:string,unitId:string){
  return courseId+"\0"+unitId;
}
/** Session-level in-memory snapshot cache; cleared on logout or account switch. */
export function resetUCampusVerificationCache(){
  ucampusProgressCache.clear();
}

/** Read-only U校园 server progress. No local heartbeat runner or event upload. */
export function UCampusProgressVerifyPanel({course,desktop,headerActionSlot=null,diagnosticsSlot=null,onOpenDiagnostics}:{
  course:Course;desktop:boolean;headerActionSlot?:HTMLElement|null;diagnosticsSlot?:HTMLElement|null;onOpenDiagnostics?:()=>void;
}){
  const courseId=course.course_id;
  const [units,setUnits]=useState<UCampusUnit[]>([]);
  const [unitId,setUnitId]=useState("");
  const [unitsError,setUnitsError]=useState("");
  const [unitsBusy,setUnitsBusy]=useState(false);
  const [serverBusy,setServerBusy]=useState(false);
  const [serverProgress,setServerProgress]=useState<UCampusVerifiedProgress|null>(null);
  const [previousProgress,setPreviousProgress]=useState<UCampusVerifiedProgress|null>(null);
  const [serverError,setServerError]=useState("");
  const [socketBusy,setSocketBusy]=useState(false);
  const [socketDiagnostic,setSocketDiagnostic]=useState<UCampusSocketDiagnostic|null>(null);
  const [socketError,setSocketError]=useState("");
  const verificationToken=useRef(0);
  const monitorToken=useRef(0);
  const monitorStatusInFlight=useRef(false);
  const monitorScope=useRef("");
  monitorScope.current=JSON.stringify([courseId,unitId]);
  const [monitor,setMonitor]=useState<UCampusMonitorStatus|null>(null);
  const [monitorBusy,setMonitorBusy]=useState(false);
  const [monitorError,setMonitorError]=useState("");

  useEffect(()=>{
    let active=true;
    verificationToken.current++;
    const initialMonitorToken=++monitorToken.current;
    setUnits([]);setUnitId("");setUnitsError("");setUnitsBusy(false);
    setServerBusy(false);setServerProgress(null);setPreviousProgress(null);setServerError("");
    setSocketDiagnostic(null);setSocketError("");setSocketBusy(false);
    setMonitor(null);setMonitorBusy(false);setMonitorError("");
    if(!desktop)return()=>{active=false;verificationToken.current++;};
    void request<UCampusMonitorStatus>({operation:"ucampus.monitor.status"})
      .then(value=>{if(active&&initialMonitorToken===monitorToken.current)setMonitor(value);})
      .catch(error=>{if(active&&initialMonitorToken===monitorToken.current)
        setMonitorError(friendlyBridgeError(error));});
    setUnitsBusy(true);
    void request<UCampusUnit[]>({operation:"ucampus.units.list",course_id:courseId})
      .then(value=>{
        if(!active)return;
        if(!Array.isArray(value))throw Error("INVALID_IPC_RESPONSE");
        setUnits(value);
        const firstUnitId=value[0]?.id??"";
        setUnitId(firstUnitId);
        const cached=firstUnitId?ucampusProgressCache.get(ucampusCacheKey(courseId,firstUnitId)):undefined;
        if(cached){
          setServerProgress(cached.current);
          setPreviousProgress(cached.previous);
        }
      })
      .catch(error=>{if(active)setUnitsError(friendlyBridgeError(error));})
      .finally(()=>{if(active)setUnitsBusy(false);});
    return()=>{active=false;verificationToken.current++;monitorToken.current++;};
  },[courseId,desktop]);

  const newlyPassed=previousProgress&&serverProgress
    ? serverProgress.tasks.filter(task=>task.completed===true
        && previousProgress.tasks.some(previous=>previous.id===task.id&&previous.completed===false))
    : [];

  async function verifyServer(){
    if(!desktop||serverBusy||!unitId)return;
    const token=++verificationToken.current;
    const baseline=serverProgress?.unit_id===unitId?serverProgress:null;
    setServerBusy(true);setServerError("");
    try{
      const result=await request<UCampusVerifiedProgress>({
        operation:"ucampus.progress.verify",course_id:courseId,unit_id:unitId
      });
      if(token!==verificationToken.current)return;
      if(result.course_id!==courseId||result.unit_id!==unitId||!Array.isArray(result.tasks))
        throw Error("INVALID_IPC_RESPONSE");
      ucampusProgressCache.set(ucampusCacheKey(courseId,unitId),{current:result,previous:baseline});
      setPreviousProgress(baseline);
      setServerProgress(result);
    }catch(error){
      if(token===verificationToken.current)setServerError(friendlyBridgeError(error));
    }finally{
      if(token===verificationToken.current)setServerBusy(false);
    }
  }

  async function toggleMonitor(){
    if(!desktop||monitorBusy||!unitId)return;
    const enabled=!(monitor?.enabled&&monitor.course_id===courseId&&monitor.unit_id===unitId);
    const token=++monitorToken.current;
    const scope=monitorScope.current;
    const stillCurrent=()=>token===monitorToken.current&&scope===monitorScope.current;
    setMonitorBusy(true);setMonitorError("");
    try{
      const value=await request<UCampusMonitorStatus>({
        operation:"ucampus.monitor.configure",enabled,
        ...(enabled?{course_id:courseId,unit_id:unitId}:{})
      });
      if(!stillCurrent())return;
      setMonitor(value);
      if(enabled){
        // A first server read is opt-in. Subsequent GETs are restored on launch.
        const first=await request<UCampusMonitorStatus>({operation:"ucampus.monitor.tick"});
        if(!stillCurrent())return;
        setMonitor(first);
      }
    }catch(error){if(stillCurrent())setMonitorError(friendlyBridgeError(error));}
    finally{if(stillCurrent())setMonitorBusy(false);}
  }

  function refreshMonitorStatus(){
    if(monitorStatusInFlight.current)return;
    monitorStatusInFlight.current=true;
    const token=++monitorToken.current;
    const scope=monitorScope.current;
    setMonitorError("");
    void request<UCampusMonitorStatus>({operation:"ucampus.monitor.status"})
      .then(value=>{
        if(token===monitorToken.current&&scope===monitorScope.current)setMonitor(value);
      })
      .catch(error=>{
        if(token===monitorToken.current&&scope===monitorScope.current)
          setMonitorError(friendlyBridgeError(error));
      })
      .finally(()=>{monitorStatusInFlight.current=false;});
  }

  const monitorAuthStopped=Boolean(monitor&&[
    "UCAMPUS_CONTENT_AUTH_REJECTED",
    "UCAMPUS_CONTENT_ACCESS_DENIED",
    "UCAMPUS_SESSION_EXPIRED",
    "UCAMPUS_SESSION_MISSING",
    "account_changed",
  ].includes(monitor.state));

  useEffect(()=>{
    if(!desktop||!monitor?.enabled||monitorAuthStopped||typeof window==="undefined")return;
    let active=true;
    let inFlight=false;
    const timer=window.setInterval(()=>{
      if(!active||inFlight||monitorBusy||monitorStatusInFlight.current)return;
      if(typeof document!=="undefined"&&document.hidden)return;
      inFlight=true;
      monitorStatusInFlight.current=true;
      const token=++monitorToken.current;
      const scope=monitorScope.current;
      void request<UCampusMonitorStatus>({operation:"ucampus.monitor.status"})
        .then(value=>{
          if(active&&token===monitorToken.current&&scope===monitorScope.current)setMonitor(value);
        })
        .catch(error=>{
          if(active&&token===monitorToken.current&&scope===monitorScope.current)
            setMonitorError(friendlyBridgeError(error));
        })
        .finally(()=>{inFlight=false;monitorStatusInFlight.current=false;});
    },15_000);
    return()=>{
      active=false;
      window.clearInterval(timer);
      monitorToken.current++;
    };
  },[desktop,courseId,unitId,monitor?.enabled,monitorAuthStopped,monitorBusy]);

  async function diagnoseSocket(){
    if(!desktop||socketBusy)return;
    setSocketBusy(true);setSocketDiagnostic(null);setSocketError("");
    try{
      const data=await request<UCampusSocketDiagnostic>({operation:"ucampus.socket.diagnose"});
      setSocketDiagnostic(data);
    }catch(error){setSocketError(friendlyBridgeError(error));}
    finally{setSocketBusy(false);}
  }

  const selectedUnit=units.find(unit=>unit.id===unitId);
  const verifiedPct=serverProgress&&serverProgress.total>0
    ?Math.round((serverProgress.passed/serverProgress.total)*100)
    :null;
  const headerCta=headerActionSlot?createPortal(
    <button type="button" className="primary sf-header-run-btn"
      disabled={!desktop||unitsBusy||serverBusy||!unitId}
      onClick={()=>void verifyServer()}>
      <ShieldCheck size={14} aria-hidden="true"/>
      {serverBusy?"核验中…":"核验服务器进度"}
    </button>,
    headerActionSlot
  ):null;
  const moreDiagnosticsBody=<div className="sf-ucampus-more-body">
    <div className="sf-ucampus-monitor-block">
      <div className="sf-ucampus-subrow">
        <strong>重启后续核验（只读）</strong>
        <div className="sf-execution-actions">
          <button type="button" className="sf-btn-ghost sf-execution-button"
            disabled={!desktop||monitorBusy||!unitId}
            onClick={()=>void toggleMonitor()}>
            {monitorBusy?"更新中…":monitor?.enabled&&monitor.course_id===courseId&&monitor.unit_id===unitId?"停止自动核验":monitor?.enabled?"切换到当前单元":"启用重启后自动核验"}
          </button>
          <button type="button" className="sf-btn-ghost sf-execution-button" disabled={!desktop||monitorBusy}
            onClick={refreshMonitorStatus}>
            刷新状态
          </button>
        </div>
      </div>
      <p className="sf-muted">重启后仅自动复查服务器进度，不会恢复或补发本地模拟心跳。</p>
      {monitorError&&<p role="alert">{monitorError}</p>}
      {monitor?.state==="account_changed"&&<p role="status">账号变更，已停止自动查询。</p>}
      {monitor?.enabled&&<p role="status">
        自动核验：{monitor.state==="verified"?"已读取":monitor.state==="pending"?"待读取":"读取失败"} ·
        {monitor.course_id===courseId?"本课":"他课"} · 单元 {units.find(u=>u.id===monitor.unit_id)?.title||monitor.unit_id} · 通过 {monitor.passed}/{monitor.total}
        {monitor.checked_at?" · "+monitor.checked_at:""}
      </p>}
    </div>
    <div className="sf-ucampus-subrow">
      <strong>旧版连接诊断（不提交事件）</strong>
      <button type="button" className="sf-btn-ghost sf-execution-button" disabled={!desktop||socketBusy}
        onClick={()=>void diagnoseSocket()}>
        {socketBusy?"检测中…":"检测旧版连接"}
      </button>
    </div>
    <p className="sf-muted">只检测旧版 Socket.IO 认证与连接，不提交学习事件。</p>
    {socketDiagnostic&&<p role="status">
      旧版命名空间已连接 · 已发送 {socketDiagnostic.learning_events_sent} 次 · AI5.0 未验证
    </p>}
    {socketError&&<p role="alert">{socketError}</p>}
  </div>;

  return <>
    {headerCta}
    {diagnosticsSlot&&createPortal(
      <section className="sf-course-runtime-control sf-ucampus-diagnostics-drawer" aria-label="U校园核验与诊断">
        {moreDiagnosticsBody}
      </section>,
      diagnosticsSlot
    )}
    <section className="sf-platform-settings-view sf-xxt-runtime sf-execution-panel sf-ucampus-runtime-compact" data-ported={headerActionSlot?"true":undefined} aria-label="U校园服务器只读核验">
    <p className="sf-visually-hidden">只读读取服务器进度，不发送学习事件</p>
    <PlaybackStatusBar
      className="sf-ucampus-verify-bar"
      status={serverError||unitsError?"error":"readonly"}
      statusLabel="只读模式"
      title={selectedUnit?.title||(unitsBusy?"正在读取课程单元…":"选择单元后核验服务器进度")}
      badge={monitor?.enabled?"自动核验中":undefined}
      confirmedPct={verifiedPct}
      showTrack={verifiedPct!==null}
      metricText={serverProgress?`已通过 ${serverProgress.passed}/${serverProgress.total}`:undefined}
      onOpenDetails={onOpenDiagnostics}
      ariaLabel="U校园单元核验状态"
      leadingControl={<label className="sf-ucampus-unit-select"><span className="sf-visually-hidden">课程单元</span>
        <select aria-label="课程单元" value={unitId} disabled={!desktop||unitsBusy}
          onChange={e=>{
            verificationToken.current++;monitorToken.current++;
            const nextUnitId=e.target.value;
            const cached=nextUnitId?ucampusProgressCache.get(ucampusCacheKey(courseId,nextUnitId)):undefined;
            setUnitId(nextUnitId);
            setServerProgress(cached?.current??null);
            setPreviousProgress(cached?.previous??null);
            setServerError("");setServerBusy(false);setMonitorBusy(false);setMonitorError("");
          }}>
          <option value="">选择单元</option>
          {units.map(unit=><option key={unit.id} value={unit.id}>{unit.title||unit.id}</option>)}
        </select>
      </label>}
      actions={!headerActionSlot?<button type="button" className="sf-btn-ghost sf-execution-button"
        disabled={!desktop||unitsBusy||serverBusy||!unitId}
        onClick={()=>void verifyServer()}>
        {serverBusy?"核验中…":"核验服务器进度"}
      </button>:undefined}
    />
    {!diagnosticsSlot&&!onOpenDiagnostics&&<details className="sf-xxt-evidence-note sf-ucampus-more" open={Boolean(monitor?.enabled)||undefined}>
      <summary><span>更多核验与诊断</span><small>{monitor?.enabled?"已开启重启自动核验":"重启核验 · 旧版连接"}</small></summary>
      {moreDiagnosticsBody}
    </details>}
    {unitsBusy&&<p role="status">正在读取真实课程单元…</p>}
    {unitsError&&<p role="alert">{unitsError}</p>}
    {!unitsBusy&&!unitsError&&units.length===0&&<p className="sf-muted">暂无可核验的课程单元。</p>}
    {serverError&&<p role="alert">{serverError}</p>}
    {serverProgress&&<div role="status" className="sf-xxt-evidence-note">
      <strong>服务器实际记录</strong>：
      已通过 {serverProgress.passed}/{serverProgress.total} 项，
      必修通过 {serverProgress.required_passed}/{serverProgress.required_total} 项；
      {serverProgress.unknown} 项状态未知。
      <p className="sf-muted">{serverProgress.verified_at} 核验 · 只读服务器快照</p>
      {previousProgress?<p className="sf-muted">
        相较上一次服务器核验：{newlyPassed.length} 项从未通过变为已通过。
        {newlyPassed.length>0&&<> 资源：{newlyPassed.map((item,idx)=>taskDisplayTitle(item,idx)).join("、")}</>}
        此变化仅代表服务器状态差异，不能推断由某次本地事件引起。
      </p>:<p className="sf-muted">已记录本次服务器状态为基准，下一次核验将显示差异。</p>}
      <div className="sf-xxt-section-heading">资源通过状态 <span>{serverProgress.tasks.length} 项</span></div>
      <ul className="sf-xxt-task-list">
        {serverProgress.tasks.map((task,index)=>{
          const label=taskDisplayTitle(task,index);
          return <li className="sf-xxt-task-item" key={task.id} title={task.id}>
            <strong title={label}>{label}</strong>
            <span className={"sf-xxt-state "+(task.completed===true?"completed":task.completed===false?"pending":"unknown")}>
              {task.completed===true?"已通过":task.completed===false?"未通过":"待核验"}
            </span>
            <small>{task.required===true?"必修":task.required===false?"非必修":"必修状态未知"}</small>
          </li>;
        })}
      </ul>
    </div>}
  </section>
  </>;
}
