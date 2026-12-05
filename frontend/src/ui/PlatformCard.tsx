import type {ReactNode} from "react";
import {BookOpen,ChevronRight,RefreshCw,Settings2} from "lucide-react";
import type {PlatformState} from "../types";
import type {PlatformDefinition} from "./registry";

interface Props {
  definition:PlatformDefinition;
  state:PlatformState;
  desktop:boolean;
  busy:boolean;
  expanded:boolean;
  onSync:()=>void;
  onToggleLogin:()=>void;
  onEnterCourses:()=>void;
  children:ReactNode;
  variant?:"overview"|"account";
}
export function PlatformCard({
  definition,state,desktop,busy,expanded,onSync,onToggleLogin,onEnterCourses,children,variant="overview"
}:Props){
  const connected=state.status==="connected";
  const statusLabel=connected?"已登录":state.status==="connecting"?"连接中":state.status==="error"?"连接异常":"未登录";
  const message=state.message&&state.message!=="等待检测真实登录状态"?state.message:"";
  if(variant==="overview")return <article className="sf-t1 sf-preview-platform-card">
    <div className="sf-preview-platform-heading">
      <span className="sf-preview-platform-mark" aria-hidden="true">{definition.mark}</span>
      <div className="sf-preview-platform-copy"><h3 className="sf-h2">{definition.name}</h3><span className={"sf-preview-status-tag"+(connected?" is-done":"")}>{statusLabel}</span></div>
      <button className="sf-btn-ghost sf-preview-button" type="button" title="同步课程" aria-label={definition.name+"同步课程"} disabled={!desktop||busy||!connected} onClick={onSync}><RefreshCw size={16}/></button>
    </div>
    {message&&<p className="sf-meta">{message}</p>}
    <div className="sf-preview-platform-actions">
      <button className="sf-btn-subtle sf-preview-button" type="button" onClick={onEnterCourses}><BookOpen size={15}/>进入课程<ChevronRight size={14}/></button>
      <button className="sf-btn-ghost sf-preview-button" type="button" disabled={busy} aria-expanded={expanded} onClick={onToggleLogin}><Settings2 size={15}/>{expanded?"收起账号设置":connected?"管理账号":"登录平台"}</button>
    </div>
    {expanded&&children}
  </article>;
  return <article className="platform-card sf-platform-card">
    <div className="sf-platform-card-head">
      <div className="sf-platform-identity">
        <div className={"platform-logo sf-provider-"+definition.color} aria-hidden="true">
          {definition.mark}
        </div>
        <div className="sf-platform-identity-copy">
          <div className="sf-platform-title-line">
            <h3>账号与连接</h3>
            <span className={connected?"sf-platform-status connected":"sf-platform-status"}>
              <span className="sf-status-dot"/>{statusLabel}
            </span>
          </div>
          {message&&<p>{message}</p>}
        </div>
      </div>
      <div className="sf-platform-actions">
        <button className={!connected&&!expanded?"primary":"secondary"} type="button" disabled={busy}
          aria-expanded={expanded} onClick={onToggleLogin}>
          <Settings2 size={15}/>{expanded?"收起账号设置":connected?"管理账号":"登录平台"}
        </button>
      </div>
    </div>
    {expanded&&<div className="sf-platform-expanded">
      {children}
    </div>}
  </article>;
}
