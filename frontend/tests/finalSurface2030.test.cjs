const test=require("node:test");
const assert=require("node:assert/strict");
const React=require("react");
const {create,act}=require("react-test-renderer");
const load=require("./helpers/load.cjs");
const fs=require("node:fs");
const path=require("node:path");
const read=file=>fs.readFileSync(path.join(__dirname,"../src",file),"utf8");
test("appearance thumbnails cannot activate a nested application theme",()=>{
 const {ThemeModeSelector}=load("ui/ThemeModeSelector.tsx");
 let view,selected;
 try{
  act(()=>{view=create(React.createElement(ThemeModeSelector,{mode:"light",onChange:v=>selected=v}));});
  assert.equal(view.root.findAllByProps({className:"sf-theme-preview dark"}).length,0);
  assert.equal(view.root.findAllByProps({className:"sf-theme-preview sf-preview-dark"}).length,1);
  const buttons=view.root.findAllByType("button");
  assert.equal(buttons.length,3);
  act(()=>buttons[1].props.onClick());
  assert.equal(selected,"dark");
 }finally{if(view)act(()=>view.unmount());}
});
test("source settings use shared theme surfaces without adding behavior",()=>{
 const css=read("components/QuestionBank.css");
 assert.match(css,/\.sf-qb-overview\{[^}]*gap:1px[^}]*var\(--sf-shadow-card\)/);
 assert.match(css,/\.sf-qb-provider-list\{[^}]*var\(--sf-surface-1\)/);
 assert.match(css,/\.sf-qb-error\{[^}]*var\(--sf-danger\)/);
});
test("desktop page content keeps the prototype's centered 1320px reading width",()=>{
 const css=read("ui/shell-2.0.30.css");
 assert.match(css,/\.sf-v2-shell \.main > \.sf-page-surface\{[^}]*width:100%[^}]*max-width:1320px[^}]*margin-inline:auto/);
});
test("confirmation keyboard handler does not intercept IME composition",()=>{
 assert.match(read("ui/ConfirmDialog.tsx"),/event\.nativeEvent\.isComposing\|\|event\.keyCode===229/);
});

test("Sequoia shell keeps the canvas visible through a transparent, edge-aligned workspace",()=>{
 const shell=read("ui/shell-2.0.30.css");
 assert.match(shell,/grid-template-columns:216px minmax\(0,1fr\);grid-template-rows:52px minmax\(0,1fr\)/);
 assert.match(shell,/background:var\(--sf-canvas-grad\)/);
 assert.match(shell,/gap:0;width:100%;height:100vh[^}]*padding:0/);
 assert.match(shell,/\.sf-v2-shell \.sf-floating-nav\{[^}]*border-right:1px solid var\(--sf-border\);border-radius:0/);
 assert.match(shell,/\.sf-v2-shell \.sf-workspace-header\{[^}]*border-bottom:1px solid var\(--sf-border\);border-radius:0/);
 assert.match(shell,/\.sf-v2-shell \.main\{[^}]*background:transparent!important/);
});
test("primary actions and expanded workspace surfaces use the 2.0.30 ceramic geometry",()=>{
 const css=read("ui/foundation.css");
 const primary=css.match(/\.sf-shell \.primary\{([^}]+)\}/)?.[1];
 const fold=css.match(/\.sf-shell :is\(\.main,\.sf-settings-modal-body\) \.sf-fold\{([^}]+)\}/)?.[1];
 const logs=css.match(/\.sf-shell \.sf-log-list\{([^}]+)\}/)?.[1];
 assert.ok(primary&&fold&&logs);
 assert.match(primary,/border-radius:999px/);
 assert.match(primary,/inset 0 1px 0/);
 assert.match(fold,/border-radius:16px/);
 assert.match(fold,/background:var\(--sf-surface-1\)/);
 assert.match(fold,/box-shadow:var\(--sf-shadow-card\)/);
 assert.match(logs,/border-radius:16px/);
 assert.match(logs,/box-shadow:var\(--sf-shadow-card\)/);
});
test("workspace typography uses the prototype's 14/13/12px reading scale",()=>{
 const css=read("ui/foundation.css");
 assert.match(css,/\.sf-shell :is\(\.main,\.sf-settings-modal-body\)\{\s*font-size:14px/);
 assert.match(css,/:where\(\.sf-shell :is\(\.main,\.sf-settings-modal-body\) p\)\{font-size:13px/);
 assert.match(css,/:where\(\.sf-shell :is\(\.main,\.sf-settings-modal-body\) small\)\{font-size:12px/);
});
test("platform navigation and platform cards share the approved Apple system badge palette",()=>{
 const app=read("ui/AppShell.tsx");
 const shell=read("ui/shell-2.0.30.css");
 const tokens=read("ui/tokens-2.0.30.css");
 const foundation=read("ui/foundation.css");
 for(const [name,color] of [["xuexitong","#007AFF"],["zhidao","#34C759"],["yuketang","#5856D6"],["ucampus","#8E8E93"]]){
  assert.match(tokens,new RegExp("--sf-brand-"+name+":"+color));
 }
 assert.match(app,/sf-v2-nav-app-badge sf-brand-/);
 assert.match(shell,/\.sf-v2-shell \.sf-v2-nav-app-badge\{[^}]*background:var\(--sf-provider-color,var\(--sf-accent\)\)/);
 assert.match(foundation,/\.sf-shell \.sf-platform-card \.sf-platform-logo\{[\s\S]*?var\(--sf-provider-color,var\(--sf-accent\)\)/);
});
