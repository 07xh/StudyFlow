import {AuthSecretInput} from "../ui/AuthSecretInput";
import {useEffect,useState,type MouseEvent} from "react";
import {PanelTop} from "lucide-react";
import {invoke} from "@tauri-apps/api/core";
import {friendlyBridgeError,request,type UCampusConfig,type UCampusSessionInfo} from "../bridge";
import type {Course} from "../types";

/** No credentials enter localStorage, diagnostics or course state. */
export function UCampusLoginPanel({desktop,onChanged,mode="auth"}:{desktop:boolean;onChanged:()=>void;mode?:"auth"|"reauth"|"logout"}){
  const [tab,setTab]=useState<"window"|"password"|"manual">("window");
  const [variant,setVariant]=useState<"ai"|"classic">("ai");
  const [username,setUsername]=useState("");
  const [password,setPassword]=useState("");
  const [url,setUrl]=useState("");
  const [cookie,setCookie]=useState("");
  const [authorization,setAuthorization]=useState("");
  const [annotator,setAnnotator]=useState("");
  const [schoolId,setSchoolId]=useState("");
  const [status,setStatus]=useState<UCampusSessionInfo|null>(null);
  const [busy,setBusy]=useState(false);
  const [embeddedMode,setEmbeddedMode]=useState<"ai"|"qr"|null>(null);
  const [embeddedBusy,setEmbeddedBusy]=useState(false);
  const [notice,setNotice]=useState("");
  const clearSensitiveInputs=()=>{
    setCookie("");setAuthorization("");setAnnotator("");setSchoolId("");
  };
  useEffect(()=>{
    if(!desktop)return;
    let active=true;
    void request<UCampusSessionInfo>({operation:"ucampus.session.info"})
      .then(value=>{if(active){setStatus(value);if(value.variant){setVariant(value.variant);if(value.variant==="classic")setTab("manual");}}})
      .catch(()=>{if(active)setStatus(null);});
    return ()=>{active=false;};
  },[desktop]);
  const refreshStoredExpiry=async()=>{
    try{
      const info=await request<UCampusSessionInfo>({operation:"ucampus.session.info"});
      setStatus(info);
    }catch{
      // The previous successful save remains configured; never manufacture
      // a "connected" state from a failed local status read.
    }
  };
  const verifyCatalog=async():Promise<string>=>{
    const courses=await request<Course[]>({operation:"courses.list",platform:"ucampus"});
    if(!Array.isArray(courses)||!courses.every(course=>
      course&&course.platform==="ucampus"&&typeof course.course_id==="string"&&
      course.course_id.length>0&&typeof course.title==="string"&&course.title.length>0
    ))throw Error("INVALID_IPC_RESPONSE");
    if(courses.length===0)
      return "课程接口返回空列表：请求成功，但尚不能确认该账号已有课程或已完成登录验收。";
    const catalogSummary=`课程接口已验证：实际读取到 ${courses.length} 门 U校园课程。`;
    // A catalog JWT is not enough to establish content-side permissions.
    // Always run a separate real, read-only unit GET and report it independently.
    try{
      const units=await request<{id:string}[]>({
        operation:"ucampus.units.list",course_id:courses[0].course_id
      });
      if(!Array.isArray(units)||!units.every(unit=>unit&&typeof unit.id==="string"))
        throw Error("INVALID_IPC_RESPONSE");
      return catalogSummary+(units.length>0
        ?`内容侧单元读取成功：${units.length} 个单元，任务状态尚需单独核验。`
        :"内容侧请求成功，但没有返回可识别单元。");
    }catch(error){
      return catalogSummary+"但内容侧单元核验失败："+friendlyBridgeError(error)+
        "。课程已登录不代表内容接口授权成功。";
    }
  };
  const completeSessionSave=async(
    method:"official"|"password"|"manual",savedVariant:"ai"|"classic",monitorReset?:boolean
  )=>{
    setStatus({configured:true,variant:savedVariant,jwt_lifetime:"unknown"});
    await refreshStoredExpiry();
    if(method==="official")setVariant("ai");
    onChanged();
    const feedback={
      official:{
        ok:"已连接 U校园。",
        fail:"会话已保存，但课程读取失败：",
        suffix:"",
        failSuffix:""
      },
      password:{
        ok:"已连接 U校园。",
        fail:"U校园 SSO 会话已保存，但课程读取失败：",
        suffix:"",
        failSuffix:""
      },
      manual:{
        ok:"已连接 U校园。",
        fail:"会话已保存，但课程读取失败：",
        suffix:"",
        failSuffix:"。保存成功不表示已登录或接口可用。"
      }
    }[method];
    const resetWarning=monitorReset===false?"旧自动核验记录未能清除，请检查本机存储权限。":"";
    try{
      const summary=await verifyCatalog();
      const concise=summary.startsWith("课程接口返回空列表")?"暂未读取到课程。":
        summary.includes("内容侧单元核验失败")?"课程目录已读取，内容侧核验未通过。":
        summary.includes("没有返回可识别单元")?"课程目录已读取，暂未返回可识别单元。":"课程目录已读取。";
      setNotice(feedback.ok+concise+resetWarning);
    }catch(error){
      setNotice(feedback.fail+friendlyBridgeError(error)+feedback.failSuffix+resetWarning);
    }
  };
  const openEmbeddedWindow=async(
    mode:"ai"|"qr",successMessage:string,failureMessage:string
  )=>{
    try{
      if(embeddedMode&&embeddedMode!==mode){
        await invoke("ucampus_login_window_close",{mode:embeddedMode});
        setEmbeddedMode(null);
      }
      await invoke("ucampus_login_window_start",{mode});
      setEmbeddedMode(mode);
      setTab("window");
      setNotice(successMessage);
    }catch{
      setNotice(failureMessage);
    }
  };
  const openOfficial=(event:MouseEvent<HTMLAnchorElement>,mode:"ai"|"classic"|"qr")=>{
    if(!desktop)return;
    event.preventDefault();
    void invoke("ucampus_open_official_site",{mode})
      .catch(()=>setNotice("未能打开系统浏览器，请复制上方官方网站链接在浏览器中访问。"));
  };
  const launchEmbedded=async(mode:"ai"|"qr")=>{
    if(!desktop||busy||embeddedBusy)return;
    setEmbeddedBusy(true);setNotice("");
    try{
      await openEmbeddedWindow(
        mode,
        mode==="qr"?"已打开官方扫码页。扫码完成后返回学序导入会话。":"已打开官方登录窗口。完成登录后返回学序导入会话。",
        "无法打开官方登录窗口，请使用系统浏览器备用入口。"
      );
    }finally{setEmbeddedBusy(false);}
  };
  const importEmbedded=async()=>{
    if(!desktop||busy||embeddedBusy||!embeddedMode)return;
    setBusy(true);setNotice("");
    try{
      const result=await invoke<{saved:boolean}>("ucampus_login_window_import",{mode:embeddedMode});
      if(result?.saved!==true)throw Error("UCAMPUS_LOGIN_SAVE_FAILED");
      setEmbeddedMode(null);
      await completeSessionSave("official","ai");
    }catch(error){
      if(error==="UCAMPUS_LOGIN_WINDOW_MISSING")setEmbeddedMode(null);
      const message=typeof error==="string"?error:"";
      setNotice(message==="UCAMPUS_LOGIN_COOKIE_EXPIRED"
        ?"官方会话已过期，请重新登录后导入。"
        :message==="UCAMPUS_LOGIN_COOKIE_MISSING"
          ?"尚未检测到有效会话，请完成官方登录后再导入。"
        :message==="UCAMPUS_LOGIN_WINDOW_MISSING"
          ?"官方登录窗口已关闭，请重新打开。"
          :"会话导入失败，请重新登录后再试。");
    }finally{setBusy(false);}
  };
  const closeEmbedded=async()=>{
    if(!desktop||busy||embeddedBusy)return;
    setEmbeddedBusy(true);
    try{
      await invoke("ucampus_login_window_close",{mode:embeddedMode});
      setEmbeddedMode(null);
      setNotice("已关闭官方登录窗口。");
    }catch{setNotice("关闭登录窗口失败，请直接关闭弹出的官方窗口。");}
    finally{setEmbeddedBusy(false);}
  };
  const login=async()=>{
    if(!desktop||busy||variant!=="ai"||!username.trim()||!password)return;
    setBusy(true);setNotice("");
    try{
      const saved=await request<{saved:boolean;variant:"ai";monitor_reset:boolean}>({
        operation:"ucampus.session.login",username:username.trim(),password
      });
      if(saved.saved!==true)throw Error("UCAMPUS_CREDENTIAL_STORAGE_FAILED");
      setUsername("");
      await completeSessionSave("password","ai",saved.monitor_reset);
    }catch(error){
      if(error instanceof Error&&error.message==="UCAMPUS_LOGIN_VERIFICATION_REQUIRED"){
        // The direct SSO request cannot show the provider's challenge.
        // Let the user enter image/numeric CAPTCHA on the actual provider page.
        await openEmbeddedWindow(
          "ai",
          "需要验证码，请在官方登录窗口完成验证后导入会话。",
          "需要验证码，但官方登录窗口未能打开，请使用系统浏览器完成验证后手动导入 Cookie。"
        );
      }else{
        setNotice(friendlyBridgeError(error));
      }
    }finally{
      setPassword("");setBusy(false);
    }
  };
  const save=async()=>{
    if(!desktop||busy||(variant==="classic"&&!url.trim())||!cookie.trim())return;
    setBusy(true);setNotice("");
    try{
      const configuration:UCampusConfig={variant,catalog_url:url.trim(),cookie:cookie.trim().replace(/^cookie\s*:\s*/i,""),
        authorization:authorization.trim(),annotator_token:annotator.trim(),school_id:schoolId.trim()};
      const saved=await request<{saved:boolean;monitor_reset:boolean}>({operation:"ucampus.session.configure",configuration});
      if(saved.saved!==true)throw Error("UCAMPUS_CREDENTIAL_STORAGE_FAILED");
      clearSensitiveInputs();
      await completeSessionSave("manual",variant,saved.monitor_reset);
    }catch(error){setNotice(friendlyBridgeError(error));}
    finally{setBusy(false);}
  };
  const verify=async()=>{
    if(!desktop||busy||!status?.configured)return;
    setBusy(true);setNotice("");
    try{
      setNotice(await verifyCatalog());
    }catch(error){setNotice(friendlyBridgeError(error));}
    finally{setBusy(false);}
  };
  const clear=async()=>{
    if(!desktop||busy)return;
    setBusy(true);setNotice("");
    try{
      const cleared=await request<{cleared:boolean;monitor_reset:boolean}>({operation:"ucampus.session.clear"});
      let windowWarning="";
      try{
        await invoke("ucampus_login_window_close");
        setEmbeddedMode(null);
      }catch{
        windowWarning="官方网页登录窗口未能自动清理，请手动关闭该窗口。";
      }
      clearSensitiveInputs();setUsername("");setPassword("");setUrl("");
      setStatus({configured:false,variant:null,jwt_lifetime:"unknown"});
      setNotice("已清除学序保存的 U校园会话。"+windowWarning+
        (cleared.monitor_reset===false?"旧自动核验记录未能清除，请检查本机存储权限。":""));
      onChanged();
    }catch(error){setNotice(friendlyBridgeError(error));}
    finally{setBusy(false);}
  };
  const locked=!desktop||busy||embeddedBusy;
  const chooseTab=(next:"window"|"password"|"manual")=>{
    if(busy||embeddedBusy)return;
    setTab(next);setPassword("");setNotice("");
    if(next!=="manual")setVariant("ai");
  };
  const chooseVariant=(next:"ai"|"classic")=>{
    if(busy||embeddedBusy||variant===next)return;
    setVariant(next);clearSensitiveInputs();setUrl("");setNotice("");
  };
  return <div className="sf-auth-form" aria-label="U校园账号与连接">
    {mode!=="logout"&&<>
      <div className="sf-auth-method-bar" role="group" aria-label="U校园登录方式">
        <button type="button" aria-pressed={tab==="window"} disabled={busy||embeddedBusy} onClick={()=>chooseTab("window")}>官方窗口</button>
        <button type="button" aria-pressed={tab==="password"} disabled={busy||embeddedBusy} onClick={()=>chooseTab("password")}>账号密码</button>
        <button type="button" aria-pressed={tab==="manual"} disabled={busy||embeddedBusy} onClick={()=>chooseTab("manual")}>手动导入</button>
      </div>
      {status?.configured&&status.jwt_lifetime==="expired"&&
        <p className="sf-ucampus-session-warning" role="status">会话已过期，请重新登录。</p>}
      {status?.configured&&status.jwt_lifetime==="expiring"&&
        <p className="sf-ucampus-session-warning" role="status">会话即将过期，建议重新登录。</p>}

      {tab==="window"?<div className="sf-auth-content">
        <div className="sf-auth-visual">
          <span className="sf-auth-glyph"><PanelTop size={28}/></span>
          <p className="sf-auth-hint">在内置官方窗口完成账号或扫码登录后，由本机底层直接提取 U校园 AI 版 JWT，前端不接触明文凭据。</p>
        </div>
        <div className="sf-auth-actions">
          {embeddedMode?<button type="button" className="primary sf-auth-main-action" disabled={locked}
            onClick={()=>void importEmbedded()}>完成验证，导入并验证会话</button>:
            <button type="button" className="primary sf-auth-main-action" disabled={locked} onClick={()=>void launchEmbedded("ai")}>打开 U校园官方登录窗口</button>}
          <a className="sf-auth-link" href="https://sso.unipus.cn/sso/login" target="_blank" rel="noopener noreferrer" onClick={event=>openOfficial(event,"qr")}>官方扫码页</a>
          {embeddedMode?<button type="button" className="sf-auth-link" disabled={locked} onClick={()=>void closeEmbedded()}>关闭官方登录窗口</button>:
            <a className="sf-auth-link" href="https://uai.unipus.cn/" target="_blank" rel="noopener noreferrer" onClick={event=>openOfficial(event,"ai")}>系统浏览器备用</a>}
        </div>
      </div>:tab==="password"?<form className="sf-auth-content" onSubmit={event=>{event.preventDefault();void login();}}>
        <div className="sf-auth-fields">
          <div className="sf-auth-field">
            <label htmlFor="ucampus-username">账号 / 手机号</label>
            <input id="ucampus-username" type="text" autoComplete="username" spellCheck={false}
              value={username} onChange={e=>setUsername(e.target.value)} disabled={!desktop||busy}
              maxLength={128} placeholder="输入 U校园 AI 版账号"/>
          </div>
          <div className="sf-auth-field">
            <label htmlFor="ucampus-password">登录密码 <small>不落盘明文密码</small></label>
            <AuthSecretInput id="ucampus-password" type="password" autoComplete="current-password"
              value={password} onChange={e=>setPassword(e.target.value)} disabled={!desktop||busy}
              maxLength={256} placeholder="仅向官方 SSO 换取 JWT 会话"/>
          </div>
          <p className="sf-auth-hint">如触发图片或数字验证码，学序会自动打开官方登录窗口供手动验证。</p>
        </div>
        <div className="sf-auth-actions">
          <button type="submit" className="primary sf-auth-main-action" disabled={locked||!username.trim()||!password}>账号密码登录</button>
        </div>
      </form>:<form className="sf-auth-content" onSubmit={event=>{event.preventDefault();void save();}}>
        <div className="sf-auth-fields">
          <div className="sf-auth-method-bar" role="group" aria-label="U校园会话版本">
            <button type="button" aria-pressed={variant==="ai"} disabled={busy||embeddedBusy} onClick={()=>chooseVariant("ai")}>AI 版</button>
            <button type="button" aria-pressed={variant==="classic"} disabled={busy||embeddedBusy} onClick={()=>chooseVariant("classic")}>普通版</button>
          </div>
          {variant==="classic"&&<div className="sf-auth-field">
            <label htmlFor="ucampus-catalog-url">普通版课程接口 URL</label>
            <input id="ucampus-catalog-url" type="url" autoComplete="off" spellCheck={false}
              placeholder="https://u.unipus.cn/..." value={url}
              onChange={e=>setUrl(e.target.value)} disabled={!desktop||busy}/>
          </div>}
          <div className="sf-auth-field">
            <label htmlFor="ucampus-cookie">{variant==="classic"?"普通版会话 Cookie":"U校园 AI 版会话 Cookie"}</label>
            <AuthSecretInput id="ucampus-cookie" type="password" autoComplete="off" spellCheck={false}
              placeholder="粘贴含 jwt=... 的 Cookie" value={cookie}
              onChange={e=>setCookie(e.target.value)} disabled={!desktop||busy}/>
          </div>
          <details className="sf-auth-extra">
            <summary>高级配置（可选令牌）</summary>
            <div className="sf-auth-fields">
              {variant==="ai"&&<div className="sf-auth-field">
                <label htmlFor="ucampus-catalog-url">课程接口 URL <small>留空用默认首页接口</small></label>
                <input id="ucampus-catalog-url" type="url" autoComplete="off" spellCheck={false}
                  placeholder="https://uai.unipus.cn/..." value={url}
                  onChange={e=>setUrl(e.target.value)} disabled={!desktop||busy}/>
              </div>}
              <div className="sf-auth-field">
                <label htmlFor="ucampus-auth">Authorization 头</label>
                <AuthSecretInput id="ucampus-auth" type="password" autoComplete="off" spellCheck={false}
                  placeholder="仅接口需要时填写" value={authorization}
                  onChange={e=>setAuthorization(e.target.value)} disabled={!desktop||busy}/>
              </div>
              {variant==="ai"&&<>
                <div className="sf-auth-field">
                  <label htmlFor="ucampus-annotator">内容授权令牌</label>
                  <AuthSecretInput id="ucampus-annotator" type="password" autoComplete="off" spellCheck={false}
                    placeholder="可选" value={annotator}
                    onChange={e=>setAnnotator(e.target.value)} disabled={!desktop||busy}/>
                </div>
                <div className="sf-auth-field">
                  <label htmlFor="ucampus-school">学校编号</label>
                  <input id="ucampus-school" type="text" autoComplete="off" inputMode="numeric"
                    placeholder="可选" value={schoolId}
                    onChange={e=>setSchoolId(e.target.value)} disabled={!desktop||busy}/>
                </div>
              </>}
            </div>
          </details>
        </div>
        <div className="sf-auth-actions">
          <button type="submit" className="primary sf-auth-main-action" disabled={locked||(variant==="classic"&&!url.trim())||!cookie.trim()}>保存并连接</button>
        </div>
      </form>}
    </>}
    {mode!=="auth"&&<div className="sf-auth-actions">
      {mode==="reauth"&&<button type="button" className="secondary" disabled={locked||!status?.configured} onClick={()=>void verify()}>验证课程读取</button>}
      <button type="button" className="secondary" disabled={locked||!status?.configured} onClick={()=>void clear()}>退出并清除</button>
    </div>}
    {notice&&<p className="sf-auth-hint" role="status">{notice}</p>}
  </div>;
}
