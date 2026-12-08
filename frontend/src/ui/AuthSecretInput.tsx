import {useEffect,useState,type ComponentPropsWithoutRef} from "react";
import {Eye,EyeOff} from "lucide-react";

/** Presentation only. Never persist or log the visibility flag or credential. */
export function AuthSecretInput(props:ComponentPropsWithoutRef<"input">){
  const [shown,setShown]=useState(false);
  const hasValue=Boolean(props.value);
  useEffect(()=>{if(props.disabled||!hasValue)setShown(false);},[props.disabled,hasValue]);
  const visible=shown&&!props.disabled&&hasValue;
  return <span className="sf-auth-secret" onBlur={event=>{
    if(!event.currentTarget.contains(event.relatedTarget))setShown(false);
  }}>
    <input {...props} type={visible?"text":"password"}/>
    <button type="button" className="sf-auth-secret-toggle"
      aria-label={visible?"隐藏凭据":"显示凭据"} aria-pressed={visible}
      disabled={props.disabled||!hasValue} onClick={()=>setShown(previous=>!previous)}>
      {visible?<EyeOff size={15}/>:<Eye size={15}/>}
    </button>
  </span>;
}
