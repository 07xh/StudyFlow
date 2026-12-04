import type {ThemeMode} from "./model";
// Preview-local presentation preferences. Never share storage with production.
export type PreviewPrefs={theme:ThemeMode;collapsed:boolean;layout:"cards"|"list"};
const key="studyflow.prototype2030.visual-prefs";
export function readPreferences():PreviewPrefs{
 try{
  const p=JSON.parse(localStorage.getItem(key)||"{}");
  return {theme:p.theme==="dark"||p.theme==="system"?"dark"===p.theme?"dark":"system":"light",collapsed:p.collapsed===true,layout:p.layout==="list"?"list":"cards"};
 }catch{return {theme:"light",collapsed:false,layout:"cards"};}
}
export function savePreferences(p:PreviewPrefs){try{localStorage.setItem(key,JSON.stringify(p));}catch{/* presentation remains available without storage */}}
