import {useEffect,useRef,useState} from "react";
import {QrCode,RefreshCw} from "lucide-react";
import {request} from "../bridge";

type Stage="idle"|"requesting"|"ready"|"scanned"|"checking"|"approved"|"verified"|
  "expired"|"cancelled"|"rejected"|"unavailable"|"extra-verification"|"unverified"|"save-error";
type Snapshot={stage:Stage;image:string|null;reason?:string};
const initial:Snapshot={stage:"idle",image:null};
const labels:Record<Stage,string>={
  idle:"生成二维码后，用学习通 App 扫一扫。",
  requesting:"正在获取学习通二维码…",ready:"打开学习通 App 扫码",
  scanned:"已扫码，请在手机上确认。",checking:"正在只读检查课程访问…",
  approved:"扫码已通过。确认后在这台电脑上使用该账号。",
  verified:"学习通登录已核验。",
  expired:"二维码已过期，请重新生成。",cancelled:"本次扫码已取消。",
  rejected:"学习通未接受本次登录，请重新扫码。",
  unavailable:"暂时无法连接学习通扫码服务，请重试。",
  "extra-verification":"此账号需要额外验证。请在学习通官方网页完成后，通过 Cookie 会话登录。",
  unverified:"扫码已确认，但学序未验证到课程访问权限。原登录未更改。",
  "save-error":"本机未能保存登录。原登录未更改。"
};
const ongoing=new Set<Stage>(["requesting","ready","scanned","checking","approved"]);
export function XuexitongQrPanel({desktop,onVerified}:{desktop:boolean;onVerified:()=>void}){
  const [snapshot,setSnapshot]=useState<Snapshot>(initial);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  const alive=useRef(false), started=useRef(false), inFlight=useRef(false);
  const callback=useRef(onVerified);
  callback.current=onVerified;
  useEffect(()=>{
    alive.current=true;
    return ()=>{
      alive.current=false;
      if(started.current)void request({operation:"xuexitong.qr.cancel"}).catch(()=>{});
    };
  },[]);
  useEffect(()=>{
    if(!ongoing.has(snapshot.stage))return;
    const timer=window.setInterval(async()=>{
      if(inFlight.current||!alive.current)return;
      inFlight.current=true;
      try{
        const next=await request<Snapshot>({operation:"xuexitong.qr.status"});
        if(alive.current)setSnapshot(previous=>previous.stage===next.stage&&previous.reason===next.reason?previous:next);
      }catch{if(alive.current)setError("暂时无法读取扫码状态，可取消后重试。");}
      finally{inFlight.current=false;}
    },1000);
    return ()=>window.clearInterval(timer);
  },[snapshot.stage]);
  async function act(action:"start"|"cancel"|"accept"){
    if(!desktop||inFlight.current)return;
    inFlight.current=true;setBusy(true);setError("");
    if(action==="start")started.current=true;
    try{
      if(action==="start"&&snapshot.stage==="ready")await request({operation:"xuexitong.qr.cancel"});
      const next=await request<Snapshot>({operation:`xuexitong.qr.${action}`});
      if(!alive.current)return;
      setSnapshot(next);
      if(next.stage==="verified"){started.current=false;callback.current();}
      if(next.stage==="cancelled")started.current=false;
    }catch{
      if(alive.current)setError("操作未完成，请重试。");
    }finally{inFlight.current=false;if(alive.current)setBusy(false);}
  }
  const image=snapshot.stage==="ready"&&snapshot.image&&
    /^data:image\/(?:png|jpeg);base64,[A-Za-z0-9+/=]+$/.test(snapshot.image)?snapshot.image:null;
  const canStart=snapshot.stage==="ready"||!ongoing.has(snapshot.stage)&&snapshot.stage!=="verified";
  return <div className="sf-auth-qr-inline" aria-label="学习通扫码登录">
    <div className="sf-auth-qr-image-area">
      {image?<img className="sf-auth-qr-image" src={image} alt="本次学习通登录二维码" draggable={false}/>
        :<div className="sf-auth-qr-placeholder"><QrCode aria-hidden="true" size={38}/></div>}
    </div>
    <p className="sf-auth-qr-stage" role="status">{desktop?labels[snapshot.stage]:"请在 Windows 桌面版使用扫码登录。"}</p>
    {(error||snapshot.reason==="ACCOUNT_BUSY")&&<p className="sf-auth-qr-error" role="alert">{error||"旧账号任务还未退出，请停止后重试。"}</p>}
    {snapshot.stage==="approved"?<button type="button" className="primary sf-auth-main-action" disabled={busy}
      onClick={()=>void act("accept")}>使用此账号</button>:
      canStart&&<button type="button" className="primary sf-auth-main-action" disabled={!desktop||busy}
      onClick={()=>void act("start")}><RefreshCw size={15}/>{snapshot.stage==="ready"?"刷新二维码":"生成二维码"}</button>}
    {ongoing.has(snapshot.stage)&&<button type="button" className="secondary" disabled={busy} onClick={()=>void act("cancel")}>取消扫码</button>}
  </div>;
}
