import {useEffect} from "react";
import {Info,X} from "lucide-react";
import "./interactions.css";

interface Props {message:string;onDismiss:()=>void;}

/** Floating Apple-style Toast notification with 4.5s countdown progress bar. */
export function NoticeBanner({message,onDismiss}:Props){
  useEffect(()=>{
    if(!message||typeof window==="undefined"||typeof window.setTimeout!=="function")return;
    const timer=window.setTimeout(()=>onDismiss(),4500);
    return ()=>window.clearTimeout(timer);
  },[message,onDismiss]);

  if(!message)return null;
  return <div className="sf-v2-toast-root" aria-live="polite">
    <div className="sf-v2-toast sf-notice-banner" role="status" key={message}>
      <Info size={16} aria-hidden="true" style={{color:"var(--accent-text)",flexShrink:0}}/>
      <span className="sf-v2-toast-msg">{message}</span>
      <button type="button" className="sf-v2-icon-btn" aria-label="关闭提示" onClick={onDismiss}>
        <X size={15}/>
      </button>
      <span className="sf-v2-toast-bar" aria-hidden="true"/>
    </div>
  </div>;
}
