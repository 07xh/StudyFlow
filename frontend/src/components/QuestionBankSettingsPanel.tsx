import {useEffect,useMemo,useRef,useState,type MouseEvent} from "react";
import {invoke} from "@tauri-apps/api/core";
import {BookOpen,ChevronRight,Coins,Database,ExternalLink,Plus,RefreshCw,ShieldCheck} from "lucide-react";
import {
  friendlyBridgeError,questionBankCheckToken,questionBankImportTokens,questionBankList,
  questionBankRemoveToken,questionBankSelectToken,questionBankSetRotation,
  type QuestionBankState,type QuestionBankToken,
} from "../bridge";
import {SettingsDialog} from "../ui/SettingsDialog";
import {announceQuestionBankConfigChanged,QUESTION_BANK_CONFIG_CHANGED} from "../questionBankChangeSignal";
import {ConfirmDialog} from "../ui/ConfirmDialog";
import "./QuestionBank.css";

type Job={done:number;total:number;failed:number;quota:boolean};
type ProviderStats={tokens:number;valid:number;invalid:number;unknown:number;known:number;remaining:number};
function summarize(tokens:QuestionBankToken[]):ProviderStats{
  const usable=tokens.filter(t=>t.validity!=="invalid");
  return {
    tokens:tokens.length,
    valid:tokens.filter(t=>t.validity==="valid").length,
    invalid:tokens.filter(t=>t.validity==="invalid").length,
    unknown:tokens.filter(t=>t.validity!=="valid"&&t.validity!=="invalid").length,
    known:usable.filter(t=>typeof t.remaining==="number"&&t.remaining>=0).length,
    remaining:usable.reduce((total,t)=>total+(typeof t.remaining==="number"&&t.remaining>=0?t.remaining:0),0),
  };
}
function quotaLabel(stats:ProviderStats,unit="次"){
  return stats.known===0?"未知":stats.remaining.toLocaleString()+" "+unit;
}
function statusLabel(token:QuestionBankToken){
  if(token.validity==="valid")return "已识别可用";
  if(token.validity==="invalid")return "服务拒绝";
  if(token.validity==="unknown")return "无法确认";
  return "未检测";
}
function dateLabel(value?:string|null){
  if(!value)return "";
  const parsed=new Date(value);
  return Number.isNaN(parsed.getTime())?value:parsed.toLocaleString();
}

/** Compact cross-platform question-bank control center. Querying remains in course features. */
export function QuestionBankSettingsPanel({desktop,dark=false}:{desktop:boolean;dark?:boolean}){
  const [state,setState]=useState<QuestionBankState>({providers:[],tokens:[]});
  const [selectedId,setSelectedId]=useState<string|null>(null);
  const [dialogMode,setDialogMode]=useState<"manage"|"add">("manage");
  const [tokenLines,setTokenLines]=useState("");
  const [loading,setLoading]=useState(true);
  const [refreshing,setRefreshing]=useState(false);
  const [busy,setBusy]=useState(false);
  const [checkingId,setCheckingId]=useState("");
  const [job,setJob]=useState<Job|null>(null);
  const [quotaConfirm,setQuotaConfirm]=useState(false);
  const [error,setError]=useState("");
  const [notice,setNotice]=useState("");
  const [externalReadRevision,setExternalReadRevision]=useState(0);
  const mounted=useRef(true);
  const listReadId=useRef(0);
  const pendingExternalRead=useRef(false);
  const locallyAnnouncing=useRef(false);

  function announceLocalChange(){
    // Settings has already applied the mutation result; do not read the same
    // state again in response to this panel's own synchronous notification.
    locallyAnnouncing.current=true;
    try{announceQuestionBankConfigChanged();}
    finally{locallyAnnouncing.current=false;}
  }

  useEffect(()=>{
    mounted.current=true;
    return ()=>{mounted.current=false;};
  },[]);
  useEffect(()=>{
    if(!desktop)return;
    const readId=++listReadId.current;
    setLoading(true);
    void questionBankList().then(data=>{
      if(mounted.current&&readId===listReadId.current)setState(data);
    }).catch(cause=>{
      if(mounted.current&&readId===listReadId.current)
        setError(friendlyBridgeError(cause));
    }).finally(()=>{
      if(mounted.current&&readId===listReadId.current)setLoading(false);
    });
    return ()=>{listReadId.current++;};
  },[desktop]);

  useEffect(()=>{
    if(!desktop||typeof window==="undefined"||typeof window.addEventListener!=="function")return;
    const onVaultChange=()=>{
      if(locallyAnnouncing.current)return;
      pendingExternalRead.current=true;
      setExternalReadRevision(value=>value+1);
    };
    window.addEventListener(QUESTION_BANK_CONFIG_CHANGED,onVaultChange);
    return ()=>window.removeEventListener(QUESTION_BANK_CONFIG_CHANGED,onVaultChange);
  },[desktop]);

  useEffect(()=>{
    // A lookup or another UI can change the vault while settings is open.
    // Coalesce external invalidations; wait until local mutations are finished.
    if(!desktop||loading||refreshing||busy||!pendingExternalRead.current)return;
    pendingExternalRead.current=false;
    const readId=++listReadId.current;
    void questionBankList().then(data=>{
      if(mounted.current&&readId===listReadId.current){
        setState(data);setError("");
      }
    }).catch(cause=>{
      if(mounted.current&&readId===listReadId.current)
        setError(friendlyBridgeError(cause));
    });
  },[desktop,loading,refreshing,busy,externalReadRevision]);

  async function refreshList(){
    if(!desktop||busy||refreshing)return;
    // A newer manual read supersedes a hanging initial request. Its late
    // response cannot overwrite the displayed providers or token counts.
    const readId=++listReadId.current;
    setRefreshing(true);setError("");setNotice("");
    try{
      const next=await questionBankList();
      if(!mounted.current||readId!==listReadId.current)return;
      setState(next);
      // A manual read may discover changes made in another feature.
      announceLocalChange();
      setNotice("已重新载入本机题库和 Token 配置。");
    }catch(cause){
      if(mounted.current&&readId===listReadId.current)
        setError(friendlyBridgeError(cause));
    }finally{
      if(mounted.current&&readId===listReadId.current){
        setLoading(false);setRefreshing(false);
      }
    }
  }

  const selected=state.providers.find(p=>p.id===selectedId);
  const selectedTokens=state.tokens.filter(t=>t.provider_id===selectedId);
  const selectedStats=summarize(selectedTokens);
  const allStats=useMemo(()=>summarize(state.tokens),[state.tokens]);
  const units=state.providers.filter(p=>state.tokens.some(t=>t.provider_id===p.id&&t.validity!=="invalid"
    &&typeof t.remaining==="number"&&t.remaining>=0)).map(p=>p.quota_unit||"次");
  const globalQuota=allStats.known===0?"未知":new Set(units).size>1
    ?"按题库分别统计":quotaLabel(allStats,units[0]||"次");
  const eligible=state.tokens.filter(t=>state.providers.some(p=>p.id===t.provider_id&&p.supports_check!==false));
  const rotation=selected?state.rotation_modes?.[selected.id]||"fixed":"fixed";

  function beginMutation(){
    // An earlier external list read can resolve after this mutation completes.
    // Its snapshot (or error) must never replace the mutation's authoritative result.
    listReadId.current+=1;
    setBusy(true);
  }

  async function runAll(quota:boolean){
    if(busy||loading||refreshing||eligible.length===0)return;
    setQuotaConfirm(false);beginMutation();setError("");setNotice("");
    let done=0,failed=0,updated=false;
    setJob({done,total:eligible.length,failed,quota});
    for(const token of eligible){
      if(!mounted.current)break;
      setCheckingId(token.id);
      try{
        const next=await questionBankCheckToken(token.id,quota);
        if(!mounted.current)break;
        setState(next);
        updated=true;
      }catch{
        failed++;
      }
      done++;
      if(mounted.current)setJob({done,total:eligible.length,failed,quota});
    }
    if(!mounted.current)return;
    setCheckingId("");setJob(null);setBusy(false);
    // Bulk checks may touch many tokens; issue exactly one refresh at the end.
    if(updated)announceLocalChange();
    setNotice("检测完成："+done+" 条，失败 "+failed+" 条。余量以题库实际返回的数据为准。");
  }
  async function checkOne(id:string,quota=false){
    if(busy||loading||refreshing)return;
    beginMutation();setCheckingId(id);setError("");setNotice("");
    try{
      setState(await questionBankCheckToken(id,quota));
      announceLocalChange();
      setNotice(quota?"已更新该 Token 可取得的余量信息。":"已完成单条状态检测。");
    }catch(cause){setError(friendlyBridgeError(cause));}
    finally{setBusy(false);setCheckingId("");}
  }
  async function importBatch(){
    if(busy||loading||refreshing||!selected||!tokenLines.trim())return;
    beginMutation();setError("");setNotice("");
    try{
      const next=await questionBankImportTokens(selected.id,tokenLines);
      setState(next);setTokenLines("");
      if((next.added??0)>0)announceLocalChange();
      setNotice("已导入 "+(next.added??0)+" 条，跳过重复 "+(next.skipped??0)+" 条。");
      if(dialogMode==="add"){setSelectedId(null);setDialogMode("manage");}
    }catch(cause){setError(friendlyBridgeError(cause));}
    finally{setBusy(false);}
  }
  async function setRotation(mode:"fixed"|"round_robin"){
    if(busy||loading||refreshing||!selected)return;
    beginMutation();setError("");setNotice("");
    try{
      setState(await questionBankSetRotation(selected.id,mode));
      announceLocalChange();
    }
    catch(cause){setError(friendlyBridgeError(cause));}
    finally{setBusy(false);}
  }
  async function selectToken(id:string){
    if(busy||loading||refreshing)return;
    beginMutation();setError("");setNotice("");
    try{
      setState(await questionBankSelectToken(id));
      announceLocalChange();
    }
    catch(cause){setError(friendlyBridgeError(cause));}
    finally{setBusy(false);}
  }
  async function removeToken(id:string){
    if(busy||loading||refreshing)return;
    beginMutation();setError("");setNotice("");
    try{
      setState(await questionBankRemoveToken(id));
      announceLocalChange();
      setNotice("Token 已从本机加密保险库中删除。");
    }catch(cause){setError(friendlyBridgeError(cause));}
    finally{setBusy(false);}
  }
  function openHomepage(event:MouseEvent<HTMLAnchorElement>,url:string){
    event.preventDefault();setError("");
    void invoke("studyflow_open_question_bank_site",{url}).catch(()=>{
      if(mounted.current)setError("暂时无法打开题库官网，请检查系统默认浏览器。");
    });
  }
  function openProvider(id:string){
    setDialogMode("manage");setSelectedId(id);setTokenLines("");setError("");setNotice("");
  }
  function openAddToken(){
    const first=state.providers[0];
    if(!first)return;
    setDialogMode("add");setSelectedId(first.id);setTokenLines("");setError("");setNotice("");
  }

  if(!desktop)return <section className="sf-qb-hub sf-qb-unavailable" aria-label="题库中心">
    <div className="sf-qb-hub-top">
      <div className="sf-qb-hub-title">
        <div><strong>题库来源与本机 Token</strong><p>统一管理多个来源，供知到及已接入平台调用；凭据仅在本机加密保存。</p></div>
        <span className="sf-qb-security"><ShieldCheck size={14}/>Windows DPAPI 本机加密</span>
      </div>
    </div>
    <div className="sf-qb-unavailable-card" role="status">
      <span className="sf-qb-unavailable-icon"><BookOpen size={22} aria-hidden="true"/></span>
      <div className="sf-qb-unavailable-copy">
        <strong>题库中心仅在 Windows EXE 中可用。</strong>
        <p>浏览器预览无法读取本机加密凭据与 Token 余额。请在 Windows 桌面版中打开题库中心。</p>
      </div>
    </div>
  </section>;
  return <section className="sf-qb-hub" aria-label="题库中心">
    <div className="sf-qb-overview" aria-label="全部题库汇总">
      <div className="sf-qb-stat-cell">
        <span className="sf-qb-stat-ico is-blue" aria-hidden="true"><Database size={16}/></span>
        <div className="sf-qb-stat-copy"><span>已保存 Token</span><strong>{allStats.tokens}</strong></div>
      </div>
      <div className="sf-qb-stat-cell">
        <span className="sf-qb-stat-ico is-green" aria-hidden="true"><ShieldCheck size={16}/></span>
        <div className="sf-qb-stat-copy"><span>已识别可用</span><strong className="is-ok">{allStats.valid}<small> / {allStats.tokens}</small></strong></div>
      </div>
      <div className="sf-qb-stat-cell">
        <span className="sf-qb-stat-ico is-indigo" aria-hidden="true"><Coins size={16}/></span>
        <div className="sf-qb-stat-copy"><span>已知剩余总量</span><strong>{globalQuota}</strong>
          <small>{allStats.known} / {allStats.tokens} 条有余量记录</small></div>
      </div>
    </div>
    <div className="sf-qb-provider-heading">
      <strong>已添加题库来源（{state.providers.length}）</strong>
      <span className="sf-qb-security"><ShieldCheck size={13}/>Windows DPAPI 本机加密</span>
    </div>
    <div className="sf-t1 sf-qb-main-card">
      <div className="sf-qb-hub-top">
        <div className="sf-qb-hub-title">
          <div><strong>题库来源与本机 Token</strong><p>本机加密管理{allStats.invalid>0?` · 异常 ${allStats.invalid} 条`:""}</p></div>
        </div>
        <div className="sf-qb-hub-actions">
          <button type="button" className="secondary" disabled={busy||refreshing}
            onClick={()=>void refreshList()} title="刷新列表" aria-label="刷新列表"><RefreshCw size={14}/>{refreshing?"刷新中…":"刷新列表"}</button>
          <button type="button" className="secondary" disabled={busy||loading||refreshing||eligible.length===0}
            onClick={()=>void runAll(false)}>检测全部</button>
          <button type="button" className="secondary" disabled={busy||loading||refreshing||eligible.length===0}
            onClick={()=>setQuotaConfirm(true)}>检测并更新余量</button>
          <button type="button" className="primary" disabled={busy||loading||refreshing||state.providers.length===0}
            onClick={openAddToken}><Plus size={14}/>添加题库 Token</button>
        </div>
      </div>
      {job&&<div role="status" className="sf-qb-job">
        <span>{job.quota?"检测状态与余量":"检测可用性"}：{job.done} / {job.total}，请求失败 {job.failed}</span>
        <progress max={job.total} value={job.done}/>
      </div>}
      {loading&&<p className="sf-qb-hub-note">正在读取本机题库配置…</p>}
      <div className="sf-qb-provider-list" aria-label="已接入题库">
      {state.providers.map((provider,index)=>{
        const providerTokens=state.tokens.filter(t=>t.provider_id===provider.id);
        const stats=summarize(providerTokens);
        const avatarTone=index===0?"is-blue":stats.valid>0?"is-teal":"is-indigo";
        return <article className="sf-qb-provider" key={provider.id}>
          <div className="sf-qb-provider-identity">
            <span className={"sf-qb-provider-avatar "+avatarTone} aria-hidden="true">{(provider.name||"题").slice(0,1)}</span>
            <div className="sf-qb-provider-main">
              <div className="sf-qb-provider-name"><strong>{provider.name}</strong>
                {provider.homepage&&<a href={provider.homepage} target="_blank"
                  rel="noopener noreferrer" aria-label={provider.name+" 官网"}
                  onClick={event=>openHomepage(event,provider.homepage||"")}><ExternalLink size={13}/>官网</a>}
              </div>
              <div className="sf-qb-provider-meta">
                <span>Token {stats.tokens}</span><span>可用 {stats.valid}</span>
                <span>剩余 {quotaLabel(stats,provider.quota_unit||"次")}</span>
              </div>
            </div>
          </div>
          <button className="secondary sf-qb-manage" type="button" disabled={busy||loading||refreshing}
            onClick={()=>openProvider(provider.id)}>管理 <ChevronRight size={15}/></button>
          <div className="sf-qb-provider-token-list">
            {providerTokens.map(token=><div className="sf-qb-inline-token-row" key={token.id}>
              <div className="sf-qb-inline-token-info">
                <div className="sf-qb-inline-token-title">
                  <strong>{token.label}</strong>
                  <span className={"sf-qb-token-role"+(token.active?" is-active":"")}>{token.active?"默认":"备用"}</span>
                </div>
                <span title={token.balance_at?"余量更新："+dateLabel(token.balance_at):"尚未更新余量"}>
                  最近检测 {dateLabel(token.checked_at)||"尚未检测"}
                  {token.balance_at?" · 余量 "+dateLabel(token.balance_at):""}
                </span>
              </div>
              <div className="sf-qb-inline-token-side">
                <span className={"sf-qb-token-status"+(token.validity==="valid"?" is-valid":token.validity==="invalid"?" is-invalid":"")}>
                  {statusLabel(token)}
                </span>
                <strong>剩余 {typeof token.remaining==="number"&&token.validity!=="invalid"
                  ?token.remaining+" "+(provider.quota_unit||"次"):"未知"}</strong>
                <div className="sf-qb-token-actions">
                  {provider.supports_check!==false&&<button className="secondary" type="button" disabled={busy||loading||refreshing}
                    onClick={()=>void checkOne(token.id)}>{checkingId===token.id?"检测中…":"检测"}</button>}
                  {!token.active&&<button className="secondary" type="button" disabled={busy||loading||refreshing}
                    onClick={()=>void selectToken(token.id)}>设默认</button>}
                  <button className="secondary" type="button" disabled={busy||loading||refreshing}
                    aria-label={"删除 Token "+(token.label||token.id)} onClick={()=>void removeToken(token.id)}>删除</button>
                </div>
              </div>
            </div>)}
            {providerTokens.length===0&&<p className="sf-qb-empty-token">暂无 Token。使用上方「添加题库 Token」添加。</p>}
          </div>
        </article>;
      })}
      </div>
      {state.providers.length===0&&!loading&&<p className="sf-qb-hub-note">当前没有可用的题库来源适配器。</p>}
    </div>
    {error&&<p className="sf-qb-error" role="alert">{error}</p>}
    {notice&&<p className="sf-qb-hub-note" role="status">{notice}</p>}
    <p className="sf-qb-hub-note">“检测全部”只验证状态；“检测并更新余量”可能因题库规则消耗查询额度，不会定时自动执行。</p>

    <SettingsDialog open={Boolean(selected)} dark={dark}
      kicker={dialogMode==="add"?"题库中心 · 新增凭据":"题库中心 · 来源管理"}
      title={dialogMode==="add"?"添加题库 Token":selected?.name||"题库管理"}
      onClose={()=>{setSelectedId(null);setTokenLines("");setDialogMode("manage");}}>
      {selected&&<div className="sf-qb-details">
        {dialogMode==="add"&&state.providers.length>1&&<label className="sf-qb-add-provider">题库来源
          <select value={selectedId??""} disabled={busy||loading||refreshing}
            onChange={event=>setSelectedId(event.target.value)}>
            {state.providers.map(provider=><option key={provider.id} value={provider.id}>{provider.name}</option>)}
          </select>
        </label>}
        <div className="sf-qb-detail-summary">
          <span>Token {selectedStats.tokens}</span><span>已识别可用 {selectedStats.valid}</span>
          <span>已知余额 {quotaLabel(selectedStats,selected.quota_unit||"次")}</span>
          {selected.homepage&&<a href={selected.homepage} target="_blank" rel="noopener noreferrer"
            onClick={event=>openHomepage(event,selected.homepage||"")}><ExternalLink size={13}/>访问题库官网</a>}
        </div>
        {error&&<p role="alert" className="sf-qb-error">{error}</p>}
        {dialogMode==="manage"&&<div className="sf-qb-detail-toolbar">
          <label>Token 使用策略
            <select value={rotation} disabled={busy||loading||refreshing}
              onChange={event=>void setRotation(event.target.value as "fixed"|"round_robin")}>
              <option value="round_robin">自动轮流</option>
              <option value="fixed">固定默认</option>
            </select>
          </label>
        </div>}
        {dialogMode==="manage"&&<div className="sf-qb-token-rows">
          {selectedTokens.length===0&&<p className="sf-qb-hub-note">尚无 Token。可在下方一次粘贴多条。</p>}
          {selectedTokens.map(token=><div className="sf-qb-token-row" key={token.id}>
            <div className="sf-qb-token-info">
              <strong>{token.label}{token.active?" · 默认":""}</strong>
              <span>{statusLabel(token)} · 剩余 {typeof token.remaining==="number"&&token.validity!=="invalid"
                ?token.remaining+" "+(selected.quota_unit||"次"):"未知"}</span>
              {token.checked_at&&<small>检测：{dateLabel(token.checked_at)}</small>}
              {token.balance_at&&<small>余量更新：{dateLabel(token.balance_at)}</small>}
            </div>
            <div className="sf-qb-token-actions">
              {selected.supports_check!==false&&<button className="secondary" type="button" disabled={busy||loading||refreshing}
                onClick={()=>void checkOne(token.id)}>{checkingId===token.id?"检测中…":"检测"}</button>}
              <button className="secondary" type="button" disabled={busy||loading||refreshing||token.active}
                onClick={()=>void selectToken(token.id)}>{token.active?"默认":"设默认"}</button>
              <button className="secondary" type="button" disabled={busy||loading||refreshing}
                aria-label={"删除 Token "+token.label} onClick={()=>void removeToken(token.id)}>删除</button>
            </div>
          </div>)}
        </div>}
        <div className="sf-qb-import">
          <div><strong><Plus size={14}/>{dialogMode==="add"?"添加题库 Token":"批量导入 Token"}</strong>
            <p>一行一条，自动去重并加密保存；不会显示原文。</p></div>
          <textarea rows={4} maxLength={65000} autoComplete="off" spellCheck={false}
            className="sf-qb-secret-lines" value={tokenLines} disabled={busy||loading||refreshing}
            placeholder={"第 1 条 Token\n第 2 条 Token\n第 3 条 Token"}
            onChange={event=>setTokenLines(event.target.value)}/>
          <button type="button" className="primary" disabled={busy||loading||refreshing||!tokenLines.trim()} onClick={()=>void importBatch()}>
            {dialogMode==="add"?"添加并加密保存":"批量导入并加密保存"}
          </button>
        </div>
      </div>}
    </SettingsDialog>
    <ConfirmDialog open={quotaConfirm} dark={dark} title="检测全部 Token 并更新余量"
      description={"将检查 "+eligible.length+" 条 Token 的有效性，并尝试读取实际剩余额度。"}
      warning="部分题库的余量检测可能消耗查询次数；无法获取的余量仍显示未知。"
      confirmLabel="继续检测" onConfirm={()=>void runAll(true)} onCancel={()=>setQuotaConfirm(false)}/>
  </section>;
}
