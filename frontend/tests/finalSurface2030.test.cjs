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
 const css=read("ui/desktop-2.0.30.css");
 assert.match(css,/\.sf-desktop-2030 \.main > \.sf-page-surface\\{[^}]*width:100%[^}]*max-width:1320px[^}]*margin-inline:auto/);
});
test("confirmation keyboard handler does not intercept IME composition",()=>{
 assert.match(read("ui/ConfirmDialog.tsx"),/event\.nativeEvent\.isComposing\|\|event\.keyCode===229/);
});
