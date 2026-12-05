import {useCallback,useEffect,useRef,useState} from "react";
import {KeyRound,ShieldCheck,ChevronDown,ChevronUp} from "lucide-react";
import {request,friendlyBridgeError,type Config,type Video,type YuketangScope} from "../bridge";
import type {Platform} from "../types";
import {platformNames} from "../presentation";
import {yuketangScopeIssues} from "../yuketangScopeValidation";
import {ZhidaoLoginPanel} from "../components/ZhidaoMigration";
import {ZhidaoAccountTools} from "../components/ZhidaoAccountTools";
import ZhidaoQrDialog from "../ZhidaoQrDialog";
import {YuketangLoginPanel} from "../components/YuketangLoginPanel";
import {YuketangContentPanel} from "../components/YuketangContentPanel";
import {XuexitongLoginPanel,XuexitongSettingsPanel} from "../components/XuexitongPanels";
import {UCampusLoginPanel} from "../components/UCampusLoginPanel";
import "../ui/foundation.css";
import "./connections.css";

const emptyConfig:Config={session_id:"",csrf_token:"",classroom_id:"",university_id:"",sign:""};
type Props={platform:Platform;desktop:boolean;dark:boolean;status?:string;onChanged:()=>void};
type BusyAction=""|"configure"|"scope"|"videos"|"clear";
const statusText=(status?:string)=>status==="connected"?"已连接":status==="connecting"?"连接中":status==="error"?"连接异常":status==="not_connected"?"未连接":"尚未检测";

export function PlatformConnections({platform,desktop,dark,status,onChanged}:Props){
 const [busy,setBusy]=useState<BusyAction>("");
 const [notice,setNotice]=useState("");
 const [qrOpen,setQrOpen]=useState(false);
 const [config,setConfig]=useState<Config>(emptyConfig);
 const [hasSession,setHasSession]=useState(false);
 const [hasSign,setHasSign]=useState(false);
 const [scopeDirty,setScopeDirty]=useState(false);
 const [signDirty,setSignDirty]=useState(false);
 const [scopeOpen,setScopeOpen]=useState(false);
 const [clearConfirm,setClearConfirm]=useState(false);
 const [videos,setVideos]=useState<Video[]>([]);
 const scopeRef=useRef<HTMLElement>(null);
 const connected=status==="connected";
 const busyNow=busy!=="";

 useEffect(()=>{
  if(platform!=="yuketang"||!desktop)return;
  let active=true;
  void request<YuketangScope>({operation:"yuketang.scope.get"}).then(scope=>{
   if(!active)return;
   setConfig(previous=>({...previous,classroom_id:scope.classroom_id,university_id:scope.university_id}));
   setHasSession(scope.has_session===true);setHasSign(scope.has_sign===true);
   if(!scope.classroom_id||!scope.university_id)setScopeOpen(true);
  }).catch(error=>{if(active)setNotice("读取雨课堂课堂范围失败："+friendlyBridgeError(error));});
  return()=>{active=false;};
 },[platform,desktop]);

 useEffect(()=>{
  if(!scopeOpen)return;
  const frame=window.requestAnimationFrame(()=>scopeRef.current?.scrollIntoView({behavior:"smooth",block:"nearest"}));
  return()=>window.cancelAnimationFrame(frame);
 },[scopeOpen]);

 const updateConfiguration=useCallback((field:keyof Config,value:string)=>{
  setConfig(previous=>({...previous,[field]:value}));
  if(field==="classroom_id"||field==="university_id")setScopeDirty(true);
  if(field==="sign"){setScopeDirty(true);setSignDirty(true);}
 },[]);

 const configureYuketang=async()=>{
  const issues=yuketangScopeIssues(config);
  if(issues.length){setNotice("雨课堂会话尚未保存："+issues.join("；")+"。请先补齐课堂范围。");setScopeOpen(true);return;}
  setBusy("configure");setNotice("");
  try{
   await request<{saved:boolean}>({operation:"yuketang.configure",configuration:config});
   setHasSession(true);setHasSign(Boolean(config.sign));setSignDirty(false);setScopeDirty(false);
   setConfig(previous=>({...previous,session_id:"",csrf_token:"",sign:""}));
   await onChanged();
   setNotice("雨课堂会话已保存；连接验证通过后会自动同步真实课程。");
  }catch(error){setNotice(friendlyBridgeError(error));}
  finally{setBusy("");}
 };

 const saveYuketangScope=async()=>{
  setBusy("scope");setNotice("");
  try{
   const saved=await request<YuketangScope>({operation:"yuketang.scope.save",scope:{
    classroom_id:config.classroom_id,university_id:config.university_id,...(signDirty?{sign:config.sign}:{})
   }});
   setConfig(previous=>({...previous,classroom_id:saved.classroom_id,university_id:saved.university_id,sign:""}));
   setHasSession(saved.has_session===true);setHasSign(saved.has_sign===true);setSignDirty(false);setScopeDirty(false);
   await onChanged();
   setNotice("课堂范围已保存；课程目录将重新读取。");
  }catch(error){setNotice(friendlyBridgeError(error));}
  finally{setBusy("");}
 };

 const showYuketangVideos=async()=>{
  setBusy("videos");setNotice("");
  try{
   const result=await request<Video[]>({operation:"videos.list",platform:"yuketang"});
   if(!Array.isArray(result))throw Error("INVALID_IPC_RESPONSE");
   setVideos(result);
   setNotice(result.length===0?"未读取到章节视频，请检查当前课堂配置。":"已读取 "+result.length+" 条章节视频信息");
  }catch(error){setNotice(friendlyBridgeError(error));}
  finally{setBusy("");}
 };

 const clearYuketang=async()=>{
  setBusy("clear");setNotice("");
  try{
   await request<{cleared:boolean}>({operation:"yuketang.clear"});
   setConfig(emptyConfig);setHasSession(false);setHasSign(false);setScopeDirty(false);setSignDirty(false);
   setVideos([]);setClearConfirm(false);
   await onChanged();
   setNotice("已清除学序保存的雨课堂凭据；原版客户端不受影响。");
  }catch(error){setNotice(friendlyBridgeError(error));}
  finally{setBusy("");}
 };

 const title=platformNames[platform]||platform;
 return <div role="region" aria-label={title+"账号与连接"} className={"app sf-shell sf-connections-shell"+(dark?" dark":"")} data-platform={platform}>
  <section className="sf-connection-summary" aria-label={title+"连接状态"}>
   <div className="sf-connection-brand"><span className="sf-connection-symbol"><KeyRound size={17}/></span><div><h3>{title} · 账号与连接</h3><p>复用 StudyFlow 原有登录组件与本机凭据管理，不在新版界面另造认证协议。</p></div></div>
   <span className={"sf-platform-status"+(connected?" connected":"")}><span className="sf-status-dot"/>{statusText(status)}</span>
  </section>
  {!desktop&&<p className="sf-connection-browser-note" role="status">账号连接仅在 Windows 桌面版启用。当前浏览器预览不会读取、保存或模拟账号数据。</p>}
  {platform==="zhidao"&&<>
   <ZhidaoLoginPanel desktop={desktop} busy={busyNow} onOpenNative={()=>setQrOpen(true)} onImported={()=>{setNotice("知到 Cookie 已导入，正在重新检测连接状态。");onChanged();}}/>
   <ZhidaoAccountTools desktop={desktop} dark={dark} view="account" onDataChanged={()=>{setNotice("知到本机账号数据已更新。");onChanged();}}/>
   {qrOpen&&<ZhidaoQrDialog dark={dark} onClose={()=>setQrOpen(false)} onVerified={()=>{setQrOpen(false);setNotice("知到扫码登录已通过服务端验证，正在刷新课程目录。");onChanged();}}/>}
  </>}
  {platform==="yuketang"&&<>
   <fieldset className="sf-connection-disabled" disabled={!desktop}><YuketangLoginPanel config={config} desktop={desktop} busy={busyNow} connected={connected}
    onChange={updateConfiguration} onSubmit={()=>void configureYuketang()}
    onOpenScope={()=>setScopeOpen(true)} onClear={()=>setClearConfirm(true)}/></fieldset>
   <section className="sf-connection-scope" ref={scopeRef}>
    <button type="button" className="sf-connection-scope-toggle" aria-expanded={scopeOpen}
     onClick={()=>setScopeOpen(value=>!value)}>
     <span><ShieldCheck size={15}/>课堂范围与章节内容</span>{scopeOpen?<ChevronUp size={15}/>:<ChevronDown size={15}/>}
    </button>
    {scopeOpen&&<YuketangContentPanel config={config} videos={videos} desktop={desktop}
     busy={busyNow} connected={connected&&!scopeDirty} dirty={scopeDirty}
     hasSession={hasSession} hasSign={hasSign} onChange={updateConfiguration}
     onSave={()=>void saveYuketangScope()} onShowVideos={()=>void showYuketangVideos()}/>}
   </section>
   {clearConfirm&&<section className="sf-connection-confirm" role="alertdialog" aria-label="清除雨课堂凭据确认">
    <strong>清除学序保存的雨课堂凭据？</strong>
    <p>需要重新配置会话才能继续读取课程；不会删除原版雨课堂文件或课程记录。</p>
    <div className="actions"><button type="button" className="secondary" disabled={busyNow} onClick={()=>setClearConfirm(false)}>保留登录</button>
     <button type="button" className="primary" disabled={busyNow} onClick={()=>void clearYuketang()}>{busy==="clear"?"清除中…":"确认清除"}</button></div>
   </section>}
  </>}
  {platform==="xuexitong"&&<>
   <XuexitongLoginPanel desktop={desktop} onConnected={()=>{setNotice("学习通会话状态已更新，正在重新检测课程。");onChanged();}}/>
   <details className="sf-connection-advanced"><summary>学习通本机参数预设</summary><XuexitongSettingsPanel desktop={desktop}/></details>
  </>}
  {platform==="ucampus"&&<UCampusLoginPanel desktop={desktop} onChanged={()=>{setNotice("U校园会话状态已更新，正在重新核验课程目录。");onChanged();}}/>}
  {notice&&<p className="sf-connection-notice" role="status">{notice}</p>}
 </div>;
}
