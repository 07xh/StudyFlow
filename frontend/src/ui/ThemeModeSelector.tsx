import type {ThemeMode} from "./useAppearance";

type Props={mode:ThemeMode;onChange:(next:ThemeMode)=>void};

/** StudyFlow 2.0.30 three-state visual theme selector (Apple Sequoia preview cards). */
export function ThemeModeSelector({mode,onChange}:Props){
  return <div role="group" aria-label="主题模式" className="sf-theme-options sf-v2-theme-cards">
    <button type="button" className={mode==="light"?"sf-theme-choice sf-v2-theme-card active":"sf-theme-choice sf-v2-theme-card"}
      aria-pressed={mode==="light"} title="浅色" onClick={()=>onChange("light")}>
      <span className="sf-v2-theme-preview sf-v2-theme-preview-light" aria-hidden="true">
        <span className="sf-v2-tp-side"/>
        <span className="sf-v2-tp-bar"/>
        <span className="sf-v2-tp-card"/>
      </span>
      <span>浅色</span>
    </button>
    <button type="button" className={mode==="dark"?"sf-theme-choice sf-v2-theme-card active":"sf-theme-choice sf-v2-theme-card"}
      aria-pressed={mode==="dark"} title="深色" onClick={()=>onChange("dark")}>
      <span className="sf-v2-theme-preview sf-v2-theme-preview-dark" aria-hidden="true">
        <span className="sf-v2-tp-side"/>
        <span className="sf-v2-tp-bar"/>
        <span className="sf-v2-tp-card"/>
      </span>
      <span>深色</span>
    </button>
    <button type="button" className={mode==="system"?"sf-theme-choice sf-v2-theme-card active":"sf-theme-choice sf-v2-theme-card"}
      aria-pressed={mode==="system"} title="跟随系统" onClick={()=>onChange("system")}>
      <span className="sf-v2-theme-preview sf-v2-theme-preview-system" aria-hidden="true">
        <span className="sf-v2-tp-half-light"><span className="sf-v2-tp-mini-bar"/></span>
        <span className="sf-v2-tp-half-dark"><span className="sf-v2-tp-mini-bar"/></span>
      </span>
      <span>跟随系统</span>
    </button>
  </div>;
}
