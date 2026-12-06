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
  onChange:(field:FieldId,value:string)=>void;
  onSubmit:()=>void;
  mode?:"auth"|"reauth"|"logout";
  onClear:()=>void;
};

export function YuketangLoginPanel({config,desktop,busy,onChange,onSubmit,onClear,mode="auth"}:Props){
  const issues=yuketangScopeIssues(config);
  function submit(event:FormEvent<HTMLFormElement>){
    event.preventDefault();
    if(issues.length)return;
    onSubmit();
  }
  if(mode==="logout")return <div className="sf-auth-actions">
    <button className="secondary" type="button" disabled={!desktop||busy} onClick={onClear}><Trash2 size={16}/>清除学序凭据</button>
  </div>;
  return <div className="sf-auth-form">
    <div className="sf-auth-method-bar single"><span>会话凭据与课堂配置</span><small>当前支持方式</small></div>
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
            <input type="text" inputMode="numeric" placeholder="纯数字 ID" value={config.classroom_id} disabled={!desktop||busy}
              onChange={event=>onChange("classroom_id",event.target.value)}/>
          </label>
          <label className="sf-auth-field">学校 ID
            <input type="text" inputMode="numeric" placeholder="纯数字 ID" value={config.university_id} disabled={!desktop||busy}
              onChange={event=>onChange("university_id",event.target.value)}/>
          </label>
        </div>
        <details className="sf-auth-extra">
          <summary>高级配置（可选签名）</summary>
          <label className="sf-auth-field">课堂 Sign 签名 <small>仅特定课堂需要</small>
            <AuthSecretInput type="password" autoComplete="off" spellCheck={false} value={config.sign}
              disabled={!desktop||busy} onChange={event=>onChange("sign",event.target.value)}/>
          </label>
        </details>
      </div>
      <div className="sf-auth-actions">
        <button className="primary sf-auth-main-action" type="submit" disabled={!desktop||busy||issues.length>0}>
          <ShieldCheck size={16}/>保存并连接
        </button>
        {mode==="reauth"&&<button className="secondary" type="button" disabled={!desktop||busy}
          onClick={onClear}><Trash2 size={16}/>清除学序凭据</button>}
      </div>
    </form>
  </div>;
}
