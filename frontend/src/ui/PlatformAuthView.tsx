import type {ReactNode} from "react";
import {RefreshCw,ShieldCheck} from "lucide-react";
import type {PlatformState} from "../types";
import type {PlatformDefinition} from "./registry";
import {platformAuthPhase} from "./platformAuthState";
import "./platform-auth-2.0.30.css";

const subtitles={
  zhidao:"同步智慧课程、共享课程与学习记录",
  xuexitong:"同步课程目录与章节任务点进度",
  yuketang:"同步课堂目录与视频核验状态",
  ucampus:"只读同步课程与单元完成状态"
} as const;
const storageNotes={
  zhidao:"Cookie 保存在本机用户目录（.zhs）",
  xuexitong:"会话由本机 Windows DPAPI 加密存储",
  yuketang:"会话由本机 Windows DPAPI 加密存储",
  ucampus:"会话由本机 Windows DPAPI 加密存储"
} as const;

type Props={
  definition:PlatformDefinition;state:PlatformState;checking:boolean;checkFailed:boolean;
  desktop:boolean;onRetry:()=>void;children:ReactNode;
};

/** Shared 2.0.30 auth skeleton; provider adapters own real authentication. */
export function PlatformAuthView({definition,state,checking,checkFailed,desktop,onRetry,children}:Props){
  const phase=platformAuthPhase(state,checking,checkFailed);
  const feedback=phase==="checking"?"正在检测…":
    phase==="expired"?"会话已过期，请重新登录。":
    phase==="failed"?"连接失败，请重新检测。":"";
  return <div className="sf-auth-stage">
    <section className="sf-t1 sf-auth-card" aria-labelledby="sf-auth-title" data-phase={phase}>
      <header className="sf-auth-heading">
        <span className={"platform-logo sf-provider-"+definition.color+" sf-brand-"+definition.id} aria-hidden="true">{definition.mark}</span>
        <div className="sf-auth-heading-copy">
          <div className="sf-auth-title-line">
            <h2 id="sf-auth-title">连接 {definition.name} 账号</h2>
          </div>
          <p>{subtitles[definition.id]}</p>
        </div>
      </header>
      <div className="sf-auth-body">{children}</div>
      {!desktop&&<p className="sf-auth-preview-note" role="note">浏览器预览无法进行真实认证，请使用桌面应用。</p>}
      {feedback&&<p className={"sf-auth-feedback is-"+phase} role="status"
        title={phase==="failed"?state.message:undefined}>{feedback}</p>}
      <footer className="sf-auth-footer"><ShieldCheck size={15}/><span>{storageNotes[definition.id]}</span>
        <button type="button" className="sf-auth-retry" disabled={!desktop||checking} onClick={onRetry}><RefreshCw size={13}/>重新检测</button>
      </footer>
    </section>
  </div>;
}
