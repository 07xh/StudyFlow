import type {ReactNode} from "react";
import {RefreshCw,ShieldCheck} from "lucide-react";
import type {PlatformState} from "../types";
import type {PlatformDefinition} from "./registry";
import {platformAuthPhase,type PlatformAuthPhase} from "./platformAuthState";
import "./platform-auth-2.0.30.css";

const labels:Record<PlatformAuthPhase,string>={
  unverified:"尚未验证",unconnected:"尚未登录",checking:"正在验证",expired:"会话已过期",failed:"连接失败"
};
const notes={
  xuexitong:"连接后同步课程与章节任务点状态。",
  zhidao:"连接后同步智慧课程、共享课程与学习记录。",
  yuketang:"连接后同步课程目录；请核对课堂与学校范围。",
  ucampus:"连接后只读同步课程与单元完成状态。"
} as const;

type Props={
  definition:PlatformDefinition;state:PlatformState;checking:boolean;checkFailed:boolean;
  desktop:boolean;onRetry:()=>void;children:ReactNode;
};

/** Shared presentation only; platform adapters retain their actual authentication callbacks. */
export function PlatformAuthView({definition,state,checking,checkFailed,desktop,onRetry,children}:Props){
  const phase=platformAuthPhase(state,checking,checkFailed);
  const message=phase==="checking"?"正在核验真实平台会话。":
    checkFailed?"平台状态检测失败，请重新检测。":
    phase==="unverified"?"登录状态尚未核实。":state.message;
  return <div className="sf-auth-stage">
    <section className="sf-t1 sf-auth-card" aria-labelledby="sf-auth-title" data-phase={phase}>
      <header className="sf-auth-heading">
        <span className={"platform-logo sf-provider-"+definition.color+" sf-brand-"+definition.id} aria-hidden="true">{definition.mark}</span>
        <div className="sf-auth-heading-copy">
          <div className="sf-auth-title-line">
            <h2 id="sf-auth-title">连接 {definition.name} 账号</h2>
            <span className="sf-auth-status" role="status" aria-live="polite">{labels[phase]}</span>
          </div>
          <p>{notes[definition.id]}</p>
        </div>
      </header>
      <div className="sf-auth-body">{children}</div>
      <div className="sf-auth-feedback">
        {message&&<p role="status">{message}</p>}
        <button type="button" className="secondary sf-auth-retry" disabled={!desktop||checking} onClick={onRetry}>
          <RefreshCw size={14}/>重新检测
        </button>
      </div>
      {!desktop&&<p className="sf-auth-preview-note">浏览器预览无法进行真实认证，请使用桌面应用。</p>}
      <footer className="sf-auth-footer"><ShieldCheck size={15}/><span>登录会话保存在本机；连接验证通过后即可管理课程。</span></footer>
    </section>
  </div>;
}
