import {useId,type ReactNode} from "react";
import {ArrowLeft} from "lucide-react";
import type {Platform} from "../types";
import {platformNames} from "../presentation";
import "./platformSettings.css";

export type PlatformSettingsTab="account"|"defaults"|"advanced";
const tabs:{id:PlatformSettingsTab;label:string}[]=[
  {id:"account",label:"账号与连接"},
  {id:"defaults",label:"平台默认参数"},
  {id:"advanced",label:"高级管理"}
];

export function PlatformSettingsView({platform,activeTab,onTabChange,onBack,onOpenLogs,children}:{
  platform:Platform;
  activeTab:PlatformSettingsTab;
  onTabChange:(tab:PlatformSettingsTab)=>void;
  onBack:()=>void;
  onOpenLogs:()=>void;
  children:ReactNode;
}){
  const titleId=useId();
  const name=platformNames[platform];
  const activeLabel=tabs.find(tab=>tab.id===activeTab)?.label??tabs[1].label;
  return <section className="sf-platform-settings-page" aria-label={name+"平台设置"}>
    <header className="sf-platform-settings-header">
      <div className="sf-platform-settings-heading-main">
        <button className="secondary sf-platform-settings-back" type="button" onClick={onBack}>
          <ArrowLeft size={15} aria-hidden="true"/>返回{name}
        </button>
        <div className="sf-platform-settings-title-copy">
          <div className="sf-platform-settings-breadcrumb">学习平台 / {name}</div>
          <h2>{name}设置</h2>
        </div>
      </div>
      <button className="secondary sf-platform-settings-logs" type="button" onClick={onOpenLogs}>日志与诊断</button>
    </header>
    <div className="sf-platform-settings-layout">
      <nav className="sf-platform-settings-nav" aria-label={name+"设置分类"}>
        {tabs.map(tab=><button key={tab.id} type="button"
          className={"sf-platform-settings-tab"+(activeTab===tab.id?" is-active":"")}
          aria-current={activeTab===tab.id?"page":undefined}
          onClick={()=>onTabChange(tab.id)}>{tab.label}</button>)}
      </nav>
      <section className="sf-platform-settings-main" aria-labelledby={titleId}>
        <h3 id={titleId}>{activeLabel}</h3>
        <div className="sf-platform-settings-content">{children}</div>
      </section>
    </div>
  </section>;
}
