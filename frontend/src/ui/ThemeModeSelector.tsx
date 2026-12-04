import type {ThemeMode} from "./useAppearance";
import "./system-surfaces-2.0.30.css";

type Props={mode:ThemeMode;onChange:(next:ThemeMode)=>void};
const options:{id:ThemeMode;label:string}[]=[{id:"light",label:"浅色"},{id:"dark",label:"深色"},{id:"system",label:"跟随系统"}];

/** Preview geometry and colors adapted from the 2.0.30 HTML prototype. */
export function ThemeModeSelector({mode,onChange}:Props){
  return <div role="group" aria-label="主题模式" className="sf-theme-options sf-theme-previews">
    {options.map(({id,label})=><button key={id} type="button"
      className={"sf-theme-card"+(mode===id?" is-active":"")}
      aria-pressed={mode===id} title={label} onClick={()=>onChange(id)}>
      {id==="system"?<div aria-hidden="true" className="sf-theme-preview system"><div className="light"/><div className="dark-preview"/></div>:
      <div aria-hidden="true" className={"sf-theme-preview sf-preview-"+id}>
        <i className="sf-preview-side"/><i className="sf-preview-accent"/><i className="sf-preview-card"/>
      </div>}
      <span>{label}</span>
    </button>)}
  </div>;
}
