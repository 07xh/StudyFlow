import {LogIn} from "lucide-react";
import type {PlatformState} from "../types";

type Props={status:PlatformState["status"];onReauthenticate:()=>void;onLogout:()=>void;checking?:boolean;checkFailed?:boolean};

/** Shared 2.0.30 (7) presentation. Callbacks retain platform-owned authentication and logout. */
export function PlatformSessionFooter({status,onReauthenticate,onLogout,checking=false,checkFailed=false}:Props){
  const connected=status==="connected";
  const verification=checking?"checking":checkFailed?"failed":"idle";
  const label=connected?(checking||checkFailed?"上次已登录":"已登录"):status==="connecting"?"正在验证":status==="error"?"连接异常":"未登录";
  const detail=checking?"正在重新验证":checkFailed?"本次检测失败":connected?"会话已验证":"会话待验证";
  return <footer className="sf-session-footer" aria-label="平台账号会话">
    <div className="sf-session-status" data-status={status} data-verification={verification} role="status" aria-live="polite">
      <span><i aria-hidden="true"/>{label}</span>
      <span className="sf-session-meta">{detail}</span>
    </div>
    <div className="sf-session-actions">
      <button type="button" className="sf-session-primary" onClick={onReauthenticate}><LogIn aria-hidden="true"/><span>重新登录</span></button>
      <button type="button" className="sf-session-logout" title="打开当前平台退出登录操作" disabled={!connected} onClick={onLogout}>退出登录</button>
    </div>
  </footer>;
}
