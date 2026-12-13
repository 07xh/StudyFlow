import {useState} from "react";
import {invoke} from "@tauri-apps/api/core";
import {ArrowLeft,ArrowUpRight,ExternalLink,Globe2} from "lucide-react";
import "./developerSite.css";

const AUTHOR_SITE_URL="https://0701000.xyz/projects/studyflow/";

/** In-app introduction and a single external entry, not an embedded website. */
export function DeveloperSitePanel({desktop,onBack}:{desktop:boolean;onBack?:()=>void}){
  const [error,setError]=useState("");
  return <section className="sf-developer-site" aria-label="官方网站介绍">
    {onBack&&<button type="button" className="sf-developer-site-back" onClick={onBack}><ArrowLeft size={15}/>返回校序与关于</button>}
    <div className="sf-developer-site-hero">
      <div className="sf-developer-site-icon" aria-hidden="true"><Globe2 size={25}/></div>
      <span className="sf-developer-site-overline">STUDYFLOW · 官方网站</span>
      <p>访问学序 StudyFlow 官方网站，查看产品功能介绍、使用说明与最新版本动态。</p>
    </div>
    <div className="sf-developer-site-card">
      <div className="sf-developer-site-card-copy">
        <strong>访问学序官方网站</strong>
        <p>将在系统默认浏览器中打开，不影响你在各学习平台的登录状态和学习进度。</p>
      </div>
      <a className="sf-developer-site-link" href={AUTHOR_SITE_URL}
        target="_blank" rel="noopener noreferrer"
        onClick={event=>{
          if(!desktop)return;
          event.preventDefault();
          setError("");
          void invoke("studyflow_open_author_site").catch(()=>{
            setError("暂时无法打开官方网站。请检查系统默认浏览器后重试。");
          });
        }}>
        <ExternalLink size={16}/>访问官方网站<ArrowUpRight size={15}/>
      </a>
    </div>
    {error&&<p className="sf-developer-site-error" role="status">{error}</p>}
  </section>;
}
