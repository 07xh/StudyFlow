const test=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs");
const path=require("node:path");
const read=name=>fs.readFileSync(path.join(__dirname,"../src",name),"utf8");
const css=read("ui/foundation.css");
test("both themes inherit one semantic alias source and retain explicit color schemes",()=>{
 const common=css.match(/\.app\.sf-shell,\.app\.sf-shell\.dark\{([^}]+)\}/)?.[1];
 const light=css.match(/\.app\.sf-shell:not\(\.dark\)\{([^}]+)\}/)?.[1];
 assert.ok(common&&light);
 for(const key of ["bg","panel","panel-raised","text","muted","line","side","accent","accent-strong","accent-text","soft-accent","subtle","success","success-bg","warning","warning-bg","soft-shadow"]){
  assert.ok(common.includes("--"+key+":"));
  assert.ok(!light.includes("--"+key+":"),"light mode inherits the common alias "+key);
 }
 assert.match(css,/\.app\.sf-shell\.dark\{color-scheme:dark\}/);
 assert.match(light,/color-scheme:light/);
 const tokens=read("ui/tokens-2.0.30.css");
 assert.match(tokens,/--sf-surface-2:\s*rgba\(233,\s*240,\s*251/);
 assert.match(tokens,/--sf-surface-2:\s*rgba\(30,\s*38,\s*54/);
});
test("common control and focus dimensions are shared by settings and catalog surfaces",()=>{
 for(const [key,value] of [["icon-control-size","32px"],["control-height","35px"],["control-radius","10px"],["filter-height","34px"],["filter-radius","9px"],["focus-width","2px"],["focus-offset","2px"]]){
  assert.ok(css.includes("--sf-"+key+":"+value+";"));
 }
 for(const name of ["ui/settingsDialog.css","ui/systemSettings.css","components/XuexitongPanels.css"]){
  const source=read(name);
  assert.match(source,/var\(--sf-focus-width\)/);
  assert.match(source,/var\(--sf-focus-offset\)/);
 }
 assert.match(css,/min-height:var\(--sf-control-height\)/);
});

test("global styles and 2.0.30 tokens load before component-scoped styles",()=>{
 const entry=fs.readFileSync(path.join(__dirname,"../src/main.tsx"),"utf8");
 const base=entry.indexOf('import "./style.css";');
 const tokens=entry.indexOf('import "./ui/tokens-2.0.30.css";');
 const app=entry.indexOf('import App from "./App";');
 assert.ok(base>=0&&tokens>base&&app>tokens,
   "Legacy globals must load first, semantic tokens second, and App component CSS last");
});

test("light-theme text status tokens meet WCAG AA on white surfaces",()=>{
 const tokens=read("ui/tokens-2.0.30.css");
 const appearance=read("ui/useAppearance.ts");
 const expected={"--sf-ink-3":"#5B6779","--sf-ok":"#157F41","--sf-warn":"#A35700"};
 const luminance=color=>{
  const channels=color.match(/[0-9a-f]{2}/gi).map(value=>parseInt(value,16)/255)
   .map(value=>value<=0.04045?value/12.92:((value+0.055)/1.055)**2.4);
  return channels[0]*0.2126+channels[1]*0.7152+channels[2]*0.0722;
 };
 for(const [name,color] of Object.entries(expected)){
  assert.ok(tokens.includes(name+": "+color+";"),name+" must use the approved 2.0.30 light token");
  const ratio=1.05/(luminance(color)+0.05);
  assert.ok(ratio>=4.5,name+" must meet 4.5:1 on white; got "+ratio.toFixed(2));
 }
 assert.match(appearance,/toggleTheme:\(\)=>setMode\(dark\?"light":"dark"\)/,
  "theme toggle must invert the effective appearance, including system mode");
});
