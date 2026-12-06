import {useId,type ReactNode} from "react";
import {DownloadCloud,Info,Palette,ShieldCheck} from "lucide-react";
import "./systemSettings.css";
export type SystemSettingsTab="appearance"|"guardrails"|"updates"|"about"|"developer";
const categories=[
  {id:"appearance" as const,label:"外观与桌面",icon:Palette,tone:"blue"},
  {id:"guardrails" as const,label:"心跳与护栏",icon:ShieldCheck,tone:"teal"},
  {id:"updates" as const,label:"版本与更新",icon:DownloadCloud,tone:"indigo"},
  {id:"about" as const,label:"校序与关于",icon:Info,tone:"gray"}
];
export function SystemSettingsView({activeTab,onTabChange,children}:{
  activeTab:SystemSettingsTab;onTabChange:(tab:SystemSettingsTab)=>void;children:ReactNode;
}){
  const headingId=useId();
  const activeCategory=activeTab==="developer"?"about":activeTab;
  const category=categories.find(item=>item.id===activeCategory)??categories[0];
  const heading=activeTab==="developer"?"开发者网站":({appearance:"外观与桌面体验",guardrails:"心跳与风控护栏",updates:"版本与更新",about:"校序同步与关于"} as const)[activeCategory];
  return <section className="sf-system-settings-page" aria-label="系统设置">
    <div className="sf-system-settings-layout">
      <nav className="sf-master-pane sf-system-settings-nav" aria-label="系统设置分类">
        {categories.map(item=>{
          const Icon=item.icon,active=item.id===activeCategory;
          return <button key={item.id} type="button"
            className={"sf-settings-category"+(active?" is-active":"")}
            aria-current={active?"page":undefined} onClick={()=>onTabChange(item.id)}>
            <span className={"sf-setting-icon is-"+item.tone} aria-hidden="true"><Icon size={15}/></span>
            <span>{item.label}</span>
          </button>;
        })}
      </nav>
      <section className="sf-system-settings-main" aria-labelledby={headingId}>
        <h2 id={headingId} className="sf-system-settings-heading">{heading}</h2>
        <div className="sf-system-settings-content">{children}</div>
      </section>
    </div>
  </section>;
}
