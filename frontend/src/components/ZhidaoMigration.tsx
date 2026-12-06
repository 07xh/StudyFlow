import {AuthSecretInput} from "../ui/AuthSecretInput";
import ZhidaoQrDialog from "../ZhidaoQrDialog";
import {useRef,useState} from "react";
import {FileJson2,ScanLine} from "lucide-react";
import {friendlyBridgeError,request} from "../bridge";

export function ZhidaoLoginPanel({desktop,busy,dark,onQrVerified,onImported}:{
  desktop:boolean;busy:boolean;dark:boolean;onQrVerified:()=>void;onImported:()=>void
}){
  const [cookieMode,setCookieMode]=useState(false);
  const [cookie,setCookie]=useState("");
  const [importing,setImporting]=useState(false);
  const [message,setMessage]=useState("");
  const fileInput=useRef<HTMLInputElement>(null);
  const locked=!desktop||busy||importing;

  async function importCookie(content:string,mode:"text"|"file"){
    if(locked||!content.trim())return;
    setImporting(true);setMessage("");
    try{
      const response=await request<{imported:boolean;message:string}>({
        operation:"zhidao.cookie.import",content,mode
      });
      setMessage(response.message);
      if(response.imported){onImported();setCookie("");setCookieMode(false);}
    }catch(error){setMessage(friendlyBridgeError(error));}
    finally{setImporting(false);setCookie("");}
  }

  return <div className="sf-auth-form">
    <div className="sf-auth-method-bar" role="group" aria-label="知到登录方式">
      <button type="button" aria-pressed={!cookieMode} disabled={busy||importing} onClick={()=>setCookieMode(false)}>扫码登录</button>
      <button type="button" aria-pressed={cookieMode} disabled={busy||importing} onClick={()=>setCookieMode(true)}>Cookie 导入</button>
    </div>
    <div className="sf-auth-content">
      {cookieMode?<div className="sf-auth-fields">
        <label className="sf-auth-field">知到 Cookie 请求头
          <small>保存前内存核验</small>
          <AuthSecretInput type="password" spellCheck={false} autoComplete="off"
            aria-label="本人的知到 Cookie 请求头" placeholder="粘贴本人有效的 Cookie 请求头"
            value={cookie} disabled={locked} onChange={event=>setCookie(event.target.value)}/>
        </label>
        <p className="sf-auth-hint">导入前会通过知到 CAS 接口验证会话有效性；失败不会覆盖本机原有登录。</p>
      </div>:<div className="sf-auth-visual">
        {desktop&&!busy?<ZhidaoQrDialog inline dark={dark} onClose={()=>{}} onVerified={onQrVerified}/>:
          <div className="sf-auth-qr-inline">
            <div className="sf-auth-qr-image-area"><div className="sf-auth-qr-placeholder"><ScanLine size={38}/></div></div>
            <button className="primary sf-auth-main-action" type="button" disabled><ScanLine size={15}/>开始扫码登录</button>
          </div>}
        <p className="sf-auth-hint">使用知到 App 扫一扫，扫码后临时图片自动清除</p>
      </div>}
      {cookieMode&&<div className="sf-auth-actions">
        {message&&<p role="status" className="sf-auth-hint">{message}</p>}
        <button className="primary sf-auth-main-action" type="button" disabled={locked||!cookie.trim()}
          onClick={()=>void importCookie(cookie,"text")}>{importing?"核验中":"验证并连接"}</button>
        <button className="sf-auth-link" type="button" disabled={locked}
          onClick={()=>fileInput.current?.click()}><FileJson2 size={15}/>或导入本机 Cookie JSON 文件</button>
      </div>}
    </div>
        <input ref={fileInput} type="file" accept=".json,application/json"
          aria-label="选择本机 ZHS Cookie JSON 文件"
          style={{position:"absolute",width:1,height:1,opacity:0,pointerEvents:"none"}}
          disabled={locked}
          onChange={event=>{
            const input=event.currentTarget,file=input.files?.[0];
            input.value="";
            if(!file)return;
            if(file.size>262144){setMessage("文件超过原版支持的 256 KiB 上限。");return;}
            void file.text().then(value=>importCookie(value,"file"))
              .catch(()=>setMessage("无法读取选择的文件。"));
          }}/>
  </div>;
}
