import {Palette,PanelLeft,LayoutGrid} from "lucide-react";
import {ThemeModeSelector} from "./ThemeModeSelector";
import {Switch} from "./Switch";
import type {ThemeMode} from "./useAppearance";

type Props={
  mode:ThemeMode;
  onModeChange:(mode:ThemeMode)=>void;
  compactCards:boolean;
  onCompactChange:(checked:boolean)=>void;
  sidebarCollapsed?:boolean;
  onSidebarChange?:(checked:boolean)=>void;
};

/** Shared appearance settings; preferences are owned by the app shell. */
export function AppearanceSettings({mode,onModeChange,compactCards,onCompactChange,sidebarCollapsed=false,onSidebarChange}:Props){
  return <section className="sf-t1 sf-system-card-2030 sf-appearance-2030">
        <h3>外观</h3>
        <p className="sf-muted">外观偏好即时生效，无需另行保存。</p>
        <div className="sf-settings-line">
          <div className="sf-setting-identity"><span className="sf-setting-icon is-blue"><Palette size={16} aria-hidden="true"/></span><div><strong>界面主题</strong><p className="sf-muted">选择浅色、深色或自动跟随系统</p></div></div>
          <ThemeModeSelector mode={mode} onChange={onModeChange}/>
        </div>
        {onSidebarChange&&<div className="sf-settings-line">
          <div className="sf-setting-identity"><span className="sf-setting-icon is-teal"><PanelLeft size={16} aria-hidden="true"/></span><div><strong>紧凑侧边栏</strong><p className="sf-muted">收起为图标栏（快捷键 [）</p></div></div>
          <Switch checked={sidebarCollapsed} aria-label="紧凑侧边栏" onChange={onSidebarChange}/>
        </div>}
        <div className="sf-settings-line">
          <div className="sf-setting-identity"><span className="sf-setting-icon is-indigo"><LayoutGrid size={16} aria-hidden="true"/></span><div><strong>紧凑卡片</strong><p className="sf-muted">减少课程列表与卡片间距</p></div></div>
          <Switch checked={compactCards} aria-label="紧凑卡片" onChange={onCompactChange}/>
        </div>
      </section>;
}
