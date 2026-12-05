import {Monitor, Moon, Palette, PanelLeft, Sun} from "lucide-react";
import {Switch} from "./Switch";
import type {ThemeMode} from "./useAppearance";

type Props={
  mode:ThemeMode;
  onModeChange:(mode:ThemeMode)=>void;
  compactCards:boolean;
  onCompactChange:(checked:boolean)=>void;
};

const themeOptions:{id:ThemeMode;label:string;icon:typeof Sun;description:string}[]=[
  {id:"light",label:"浅色",icon:Sun,description:"明亮、清晰的工作区"},
  {id:"dark",label:"深色",icon:Moon,description:"低亮度深色表面"},
  {id:"system",label:"自动",icon:Monitor,description:"跟随 Windows 系统外观"}
];

function ThemePreview({mode}:{mode:ThemeMode}){
  return <div className={"sf-theme-preview sf-theme-preview-"+mode} aria-hidden="true">
    {mode==="system"
      ?<div className="sf-theme-preview-split">
        <div className="sf-theme-preview-half is-light">
          <span className="sf-theme-preview-sidebar"/>
          <span className="sf-theme-preview-bar"/>
          <span className="sf-theme-preview-surface"/>
        </div>
        <div className="sf-theme-preview-half is-dark">
          <span className="sf-theme-preview-sidebar"/>
          <span className="sf-theme-preview-bar"/>
          <span className="sf-theme-preview-surface"/>
        </div>
      </div>
      :<>
        <span className="sf-theme-preview-sidebar"/>
        <span className="sf-theme-preview-bar"/>
        <span className="sf-theme-preview-surface"/>
        <span className="sf-theme-preview-surface sf-theme-preview-surface-small"/>
      </>}
  </div>;
}

/** Visual theme choices preview the real light/dark tokens; preferences apply immediately. */
export function AppearanceSettings({mode,onModeChange,compactCards,onCompactChange}:Props){
  return <section className="sf-appearance-settings" aria-label="外观与桌面体验">
    <header className="sf-settings-page-heading">
      <span>外观与桌面体验</span>
      <h3>个性化</h3>
      <p>调整 StudyFlow 的主题与信息密度。设置即时生效，无需另行保存。</p>
    </header>

    <section className="sf-settings-group">
      <div className="sf-settings-group-heading">
        <span className="sf-settings-group-icon sf-sq-blue"><Palette size={17}/></span>
        <div>
          <strong>主题外观</strong>
          <p>选择浅色、深色或自动跟随 Windows 系统</p>
        </div>
      </div>
      <div className="sf-theme-preview-grid" role="group" aria-label="选择界面主题">
        {themeOptions.map(option=>{
          const Icon=option.icon;
          const active=mode===option.id;
          return <button key={option.id} type="button"
            className={"sf-theme-preview-card"+(active?" is-active":"")}
            aria-label={option.label} aria-pressed={active} onClick={()=>onModeChange(option.id)}>
            <ThemePreview mode={option.id}/>
            <span className="sf-theme-preview-card-label">
              <strong>{option.label}</strong>
              <small>{option.description}</small>
            </span>
            <span className="sf-theme-preview-card-icon" aria-hidden="true"><Icon size={15}/></span>
          </button>;
        })}
      </div>
    </section>

    <section className="sf-settings-group">
      <div className="sf-settings-group-heading">
        <span className="sf-settings-group-icon sf-sq-teal"><PanelLeft size={17}/></span>
        <div>
          <strong>界面密度</strong>
          <p>控制总览与课程列表中的卡片间距</p>
        </div>
      </div>
      <div className="sf-settings-option-row">
        <div className="sf-settings-option-copy">
          <strong>紧凑卡片</strong>
          <span>减少卡片内边距，让同一屏幕容纳更多课程信息</span>
        </div>
        <Switch checked={compactCards} aria-label="紧凑卡片" onChange={onCompactChange}/>
      </div>
    </section>
  </section>;
}
