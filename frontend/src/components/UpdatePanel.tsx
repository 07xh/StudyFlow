import {useEffect,useRef,useState} from "react";
import {getVersion} from "@tauri-apps/api/app";
import {invoke} from "@tauri-apps/api/core";
import {Download,ExternalLink,FolderOpen,GitBranch,Globe,History,RefreshCw,ShieldCheck} from "lucide-react";
import {friendlyUpdateError,request,type AvailableUpdate,type UpdateDownloadProgress,type UpdateSettings} from "../bridge";
import {OFFICIAL_RELEASES_URL,openOfficialReleases,openLatestRelease} from "../releaseNavigation";
import {Switch} from "../ui/Switch";

function formatMegabytes(bytes:number):string{
  return (bytes/(1024*1024)).toFixed(1)+" MB";
}

function sourceDisplayName(source:string):string{
  if(source==="github")return "GitHub 官方源";
  if(source==="cache")return "已缓存的校验通过安装包";
  return source||"国内加速源";
}

export function UpdatePanel({desktop,visible,onDownloaded,onOpenChangelog,embedded=false}:{
  desktop:boolean;visible:boolean;onDownloaded:(message:string)=>void;onOpenChangelog:()=>void;embedded?:boolean;
}){
  const [settings,setSettings]=useState<UpdateSettings>({channel:"beta",mode:"download",source:"auto",fallback:true});
  const [current,setCurrent]=useState("");
  const [sources,setSources]=useState<{github:boolean;proxy:boolean}>({github:true,proxy:true});
  const [release,setRelease]=useState<AvailableUpdate|null>(null);
  const [busy,setBusy]=useState(false);
  const [downloading,setDownloading]=useState(false);
  const [progress,setProgress]=useState<UpdateDownloadProgress|null>(null);
  const [loaded,setLoaded]=useState(false);
  const [downloaded,setDownloaded]=useState("");
  const [stopTasksBeforeInstall,setStopTasksBeforeInstall]=useState(false);
  const [message,setMessage]=useState("");
  const notify=useRef(onDownloaded);
  notify.current=onDownloaded;

  async function download(version:string,update:AvailableUpdate){
    setDownloading(true);
    setProgress({phase:"downloading",version:update.version,source:"",downloaded_bytes:0,total_bytes:null,percent:null});
    try{
      const result=await request<{filename:string;sha256:string;source:string}>({operation:"updates.download",
        current_version:version,release_version:update.version});
      setDownloaded(result.filename);
      setProgress(previous=>({
        phase:"done",version:update.version,source:result.source,
        downloaded_bytes:previous?.total_bytes??previous?.downloaded_bytes??0,
        total_bytes:previous?.total_bytes??null,percent:100
      }));
      const used=sourceDisplayName(result.source);
      const text="新版本已下载并通过 SHA-256 校验（"+used+"），可在设置中打开更新目录安装。";
      setMessage(text);notify.current(text);
    }catch(error){
      setProgress(previous=>previous?{...previous,phase:"error"}:null);
      throw error;
    }finally{
      setDownloading(false);
    }
  }

  async function check(version:string,preference:UpdateSettings){
    setRelease(null);setMessage("正在检查更新…");
    const result=await request<{release:AvailableUpdate|null}>({operation:"updates.check",current_version:version});
    setRelease(result.release);
    if(!result.release){
      setMessage(preference.channel==="stable"
        ?"稳定版通道暂无更新，RC 预发布请切至 Beta 通道。"
        :"当前已是最新 Beta 版本。");
      return;
    }
    setMessage(result.release.downloadable?"发现新版本。":"新版本尚未提供可校验的 Windows x64 安装包。");
    if(preference.mode==="download"&&result.release.downloadable){
      setMessage("正在下载并校验更新…");
      await download(version,result.release);
    }
  }

  useEffect(()=>{
    if(!desktop)return;
    let active=true;
    setBusy(true);
    void Promise.all([getVersion(),request<UpdateSettings>({operation:"updates.settings.get"}),request<{github:boolean;proxy:boolean}>({operation:"updates.sources"})])
      .then(async([version,preference,available])=>{
        if(!active)return;
        setCurrent(version);setSettings(preference);setSources(available);setLoaded(true);
        await check(version,preference);
      }).catch(error=>{if(active)setMessage(friendlyUpdateError(error));})
      .finally(()=>{if(active)setBusy(false);});
    return ()=>{active=false;};
  },[desktop]);

  useEffect(()=>{
    if(!desktop||!downloading)return;
    let active=true;
    const poll=()=>{
      void request<UpdateDownloadProgress>({operation:"updates.download.progress"})
        .then(snapshot=>{if(active&&snapshot.phase!=="idle")setProgress(snapshot);})
        .catch(()=>{/* transient read errors never break active download */});
    };
    poll();
    const timer=window.setInterval(poll,450);
    return ()=>{active=false;window.clearInterval(timer);};
  },[desktop,downloading]);

  async function save(next:UpdateSettings){
    setBusy(true);
    try{
      setSettings(await request<UpdateSettings>({operation:"updates.settings.save",settings:next}));
      setRelease(null);setDownloaded("");setProgress(null);setMessage("更新偏好已保存，点击检查更新以应用。");
    }catch{setMessage("无法保存更新偏好，请重试。");}
    finally{setBusy(false);}
  }

  async function perform(action:()=>Promise<void>){
    setBusy(true);
    try{await action();}
    catch(error){setMessage(friendlyUpdateError(error));}
    finally{setBusy(false);}
  }

  const controlsDisabled=!desktop||busy||!loaded;
  const showProgressBar=Boolean(progress&&(progress.phase==="downloading"||progress.phase==="verifying"||(progress.phase==="done"&&downloaded)));
  const barPercent=progress?.phase==="done"?100:typeof progress?.percent==="number"?Math.max(0,Math.min(100,progress.percent)):null;

  return <section className="sf-t1 sf-system-card-2030 sf-update-2030" hidden={!visible}>
    <div className="sf-update-header">
      <div className="sf-update-heading">
        {!embedded&&<h3>版本与更新</h3>}
        <span className="sf-update-platform-label">Windows 桌面版</span>
        <span className="sf-update-version-pill">{current?"v"+current:"读取中"}</span>
      </div>
      <div className="sf-update-primary-actions">
        <button className="secondary" type="button" disabled={!desktop||busy} onClick={()=>void perform(async()=>{
          const version=current||await getVersion();setCurrent(version);
          const preference=await request<UpdateSettings>({operation:"updates.settings.get"});
          setSettings(preference);setLoaded(true);await check(version,preference);
        })}><RefreshCw size={14}/>{busy?"处理中…":"检查更新"}</button>
        {release?.downloadable&&!downloaded&&<button className="primary" type="button" disabled={busy}
          onClick={()=>void perform(()=>download(current,release))}><Download size={14}/>下载 {release.version}</button>}
        {downloaded&&<button className="secondary" type="button" disabled={busy}
          onClick={()=>void perform(async()=>{
            if(stopTasksBeforeInstall&&!window.confirm("继续后将停止学序自己启动的课程任务、播放器和后台桥接进程，并退出学序。不会结束其他软件。确定继续吗？"))return;
            await invoke("updates_open_folder");
            if(stopTasksBeforeInstall)await invoke("studyflow_exit");
          })}>
          <FolderOpen size={14}/>{stopTasksBeforeInstall?"打开目录并退出学序":"打开更新目录"}</button>}
      </div>
    </div>
    <div className="sf-settings-line">
      <div className="sf-setting-identity">
        <span className="sf-setting-icon is-blue"><GitBranch size={16} aria-hidden="true"/></span>
        <div><label htmlFor="update-channel">更新通道</label><p className="sf-muted">稳定版或 Beta 预发布</p></div>
      </div>
      <div id="update-channel" className="sf-update-segment" role="group" aria-label="更新通道">
        {([["stable","稳定版"],["beta","Beta / RC"]] as const).map(([value,label])=>
          <button key={value} type="button" aria-pressed={settings.channel===value} disabled={controlsDisabled}
            onClick={()=>void save({...settings,channel:value})}>{label}</button>)}
      </div>
    </div>
    <div className="sf-settings-line">
      <div className="sf-setting-identity">
        <span className="sf-setting-icon is-indigo"><Download size={16} aria-hidden="true"/></span>
        <div><label htmlFor="update-mode">下载方式</label><p className="sf-muted">新版本自动下载或仅提示</p></div>
      </div>
      <div id="update-mode" className="sf-update-segment" role="group" aria-label="下载方式">
        {([["notify","仅提示"],["download","后台下载并校验"]] as const).map(([value,label])=>
          <button key={value} type="button" aria-pressed={settings.mode===value} disabled={controlsDisabled}
            onClick={()=>void save({...settings,mode:value})}>{label}</button>)}
      </div>
    </div>
    <div className="sf-settings-line sf-update-source-row">
      <div className="sf-setting-identity">
        <span className="sf-setting-icon is-teal"><Globe size={16} aria-hidden="true"/></span>
        <div><label htmlFor="update-source">安装包下载源</label><p className="sf-muted">多节点国内加速与 GitHub 官方源</p></div>
      </div>
      <div id="update-source" className="sf-update-segment" role="group" aria-label="安装包下载源">
        <button type="button" aria-pressed={settings.source==="auto"} disabled={controlsDisabled}
          onClick={()=>void save({...settings,source:"auto"})}>自动（代理优先）</button>
        <button type="button" aria-pressed={settings.source==="proxy"} disabled={controlsDisabled||!sources.proxy}
          onClick={()=>void save({...settings,source:"proxy"})}>国内公共 GitHub 代理</button>
        <button type="button" aria-pressed={settings.source==="gh-proxy.org"} disabled={controlsDisabled||!sources.proxy}
          onClick={()=>void save({...settings,source:"gh-proxy.org"})}>gh-proxy.org</button>
        <button type="button" aria-pressed={settings.source==="ghfast.top"} disabled={controlsDisabled||!sources.proxy}
          onClick={()=>void save({...settings,source:"ghfast.top"})}>ghfast.top</button>
        <button type="button" aria-pressed={settings.source==="github"} disabled={controlsDisabled}
          onClick={()=>void save({...settings,source:"github"})}>GitHub 官方源</button>
      </div>
    </div>
    <div className="sf-settings-line sf-update-final-row">
      <div className="sf-setting-identity">
        <span className="sf-setting-icon is-blue"><ShieldCheck size={16} aria-hidden="true"/></span>
        <div><label htmlFor="update-fallback">故障切换</label><p className="sf-muted">下载失败自动回退备用节点</p></div>
      </div>
      <Switch id="update-fallback" checked={settings.fallback} disabled={controlsDisabled}
        aria-label="故障切换"
        onChange={checked=>void save({...settings,fallback:checked})}/>
    </div>
    {showProgressBar&&progress&&<div className="sf-update-progress-box" role="status" aria-live="polite">
      <div className="sf-update-progress-head">
        <strong className={progress.phase==="done"?"is-done":""}>
          {progress.phase==="done"?"SHA-256 校验通过，请手动运行安装包生效":
            progress.phase==="verifying"?"正在进行 SHA-256 完整性校验…":
            "后台下载安装包中…"}
        </strong>
        <span>
          {progress.source&&<>{sourceDisplayName(progress.source)} · </>}
          {progress.total_bytes
            ?`${formatMegabytes(progress.downloaded_bytes)} / ${formatMegabytes(progress.total_bytes)}`
            :progress.downloaded_bytes>0?formatMegabytes(progress.downloaded_bytes):""}
          {barPercent!==null&&<> · {Math.round(barPercent)}%</>}
        </span>
      </div>
      <div className={"sf-track"+(barPercent===null?" is-indeterminate":"")} role="progressbar"
        aria-label="安装包下载进度" aria-valuemin={0} aria-valuemax={100} aria-valuenow={barPercent??undefined}>
        <span className={"sf-track-confirmed"+(progress.phase==="done"?" is-done":"")}
          style={{width:(barPercent??35)+"%"}}/>
      </div>
    </div>}
    {message&&<p className="sf-update-status" role="status">{message}</p>}
    {release&&<div className="sf-update-release-note"><strong>{release.version}</strong><p style={{whiteSpace:"pre-wrap"}}>{release.notes}</p></div>}
    {downloaded&&<>
      <div className="sf-settings-line sf-update-final-row">
        <div className="sf-setting-identity">
          <span className="sf-setting-icon is-blue"><ShieldCheck size={16} aria-hidden="true"/></span>
          <div>
            <label htmlFor="update-stop-owned-tasks">安装前结束学序运行任务</label>
            <p className="sf-muted">停止学序启动的课程任务、播放器和后台桥接进程；不影响其他软件。</p>
          </div>
        </div>
        <Switch id="update-stop-owned-tasks" checked={stopTasksBeforeInstall} disabled={busy}
          aria-label="安装前结束学序运行任务"
          onChange={setStopTasksBeforeInstall}/>
      </div>
      <p className="sf-update-status">{downloaded} · 关闭学序后运行安装包</p>
    </>}
    <div className="sf-update-footer">
      <p className="sf-muted sf-update-footnote">更新包不会自动安装，手动安装后生效。</p>
      <div className="sf-update-footer-links">
        <button className="secondary" type="button" disabled={!desktop||!current} onClick={onOpenChangelog}>
          <History size={14}/>历史更新日志
        </button>
        <a className="sf-update-link" href={OFFICIAL_RELEASES_URL} target="_blank" rel="noopener noreferrer" onClick={event=>void openLatestRelease(event,setMessage)}>
          <span>GitHub 最新版</span><ExternalLink size={12} aria-hidden="true"/>
        </a>
        <a className="sf-update-link" href={OFFICIAL_RELEASES_URL} target="_blank" rel="noopener noreferrer" onClick={event=>void openOfficialReleases(event,setMessage)}>
          <span>全部历史版本</span><ExternalLink size={12} aria-hidden="true"/>
        </a>
      </div>
    </div>
  </section>;
}
