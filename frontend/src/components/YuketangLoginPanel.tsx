import {AuthSecretInput} from "../ui/AuthSecretInput";
import {useState,type FormEvent} from "react";
import {ShieldCheck,Trash2} from "lucide-react";
import type {Config} from "../bridge";
import {yuketangScopeIssues} from "../yuketangScopeValidation";

const fields=[
  {id:"session_id",label:"Session ID",secret:true,required:true},
  {id:"csrf_token",label:"CSRF Token",secret:true,required:true},
] as const;

type FieldId=keyof Config;
type Props={
  config:Config;
  desktop:boolean;
  busy:boolean;
  connected:boolean;
  onChange:(field:FieldId,value:string)=>void;
  onSubmit:()=>void;
  mode?:"auth"|"reauth"|"logout";
  onClear:()=>void;
};

export function YuketangLoginPanel({config,desktop,busy,connected,onChange,onSubmit,onClear,mode="auth"}:Props){
  const [attempted,setAttempted]=useState(false);
  const issues=yuketangScopeIssues(config);
  function submit(event:FormEvent<HTMLFormElement>){
    event.preventDefault();
    if(issues.length){
      setAttempted(true);
      return;
    }
    setAttempted(false);
    onSubmit();
  }
  if(mode==="logout")return <div className="sf-auth-actions">
    <p className="sf-auth-hint">清除学序保存在本机的雨课堂会话。</p>
    <button className="secondary" type="button" disabled={!desktop||busy} onClick={onClear}><Trash2 size={16}/>清除学序凭据</button>
  </div>;
  return <div className="sf-auth-form">
    <div className="sf-auth-method-bar single"><span>会话凭据与课堂配置</span><small>{connected?"已连接":"当前支持方式"}</small></div>
    <form className="sf-auth-content" onSubmit={submit}>
      <div className="sf-auth-fields">
        {fields.map(field=><label className="sf-auth-field" key={field.id}>
          <span>{field.label}</span>
          <AuthSecretInput type="password" required={field.required} disabled={!desktop||busy}
            autoComplete="off" spellCheck={false} value={config[field.id]}
            onChange={event=>onChange(field.id,event.target.value)}/>
        </label>)}
        <div className="sf-auth-field-row">
          <label className="sf-auth-field">课堂 ID
            <input type="text" inputMode="numeric" value={config.classroom_id} disabled={!desktop||busy}
              onChange={event=>onChange("classroom_id",event.target.value)}/>
          </label>
          <label className="sf-auth-field">学校 ID
            <input type="text" inputMode="numeric" value={config.university_id} disabled={!desktop||busy}
              onChange={event=>onChange("university_id",event.target.value)}/>
          </label>
        </div>
        <details className="sf-auth-extra">
          <summary>高级配置（可选签名）</summary>
          <label className="sf-auth-field">课堂 Sign 签名
            <AuthSecretInput type="password" autoComplete="off" spellCheck={false} value={config.sign}
              disabled={!desktop||busy} onChange={event=>onChange("sign",event.target.value)}/>
          </label>
        </details>
        <p className="sf-auth-hint">凭据保存到 Windows 凭据管理器。</p>
      </div>
      <div className="sf-auth-actions">
        {issues.length>0&&<div className="sf-auth-hint" role={attempted?"alert":"status"}>
          <strong>{attempted?"尚未保存：课堂信息不完整":"保存前需要补齐课堂信息"}</strong>
          <p>{issues.join("；")}。当前输入的 Session ID 和 CSRF Token 会保留。</p>
        </div>}
        <button className="primary sf-auth-main-action" type="submit" disabled={!desktop||busy}>
          <ShieldCheck size={16}/>保存会话与课堂配置
        </button>
        {mode==="reauth"&&<button className="secondary" type="button" disabled={!desktop||busy}
          onClick={onClear}><Trash2 size={16}/>清除学序凭据</button>}
      </div>
    </form>
  </div>;
}
