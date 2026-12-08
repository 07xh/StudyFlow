const test=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs");
const path=require("node:path");
const vm=require("node:vm");
const ts=require("typescript");
const read=name=>fs.readFileSync(path.join(__dirname,"../src",name),"utf8");
function loadModal(){
 const document={body:{style:{overflow:"auto"}},activeElement:null};
 class HTMLElement { constructor(disabled=false){this.disabled=disabled;this.isConnected=true;this.focused=0;} matches(selector){return selector===":disabled"&&this.disabled;} focus(){this.focused++;document.activeElement=this;} }
 let frame=null;
 const window={requestAnimationFrame(callback){frame=callback;return 1;},cancelAnimationFrame(){frame=null;}};
 const source=ts.transpileModule(read("ui/modalInteraction.ts"),{compilerOptions:{module:ts.ModuleKind.CommonJS}}).outputText;
 const context={document,window,HTMLElement,exports:{}};
 vm.runInNewContext(source,context);
 return {document,HTMLElement,flushFrame:()=>{const callback=frame;frame=null;callback?.();},...context.exports};
}
test("nested modal scroll locks restore the original value only after the last release",()=>{
 const {document,acquireModalScrollLock}=loadModal();
 const a=acquireModalScrollLock(),b=acquireModalScrollLock();
 assert.equal(document.body.style.overflow,"hidden");
 assert.equal(a(),false);
 assert.equal(document.body.style.overflow,"hidden");
 assert.equal(b(),true);
 assert.equal(document.body.style.overflow,"auto");
 assert.equal(b(),false);
});
test("nested confirmation can close without unlocking the parent settings",()=>{
 const {document,acquireModalScrollLock}=loadModal();
 const a=acquireModalScrollLock(),b=acquireModalScrollLock();
 assert.equal(b(),true);
 assert.equal(document.body.style.overflow,"hidden");
 assert.equal(a(),true);
 assert.equal(document.body.style.overflow,"auto");
});
test("confirmation and system settings keep their own navigation while platform settings route is retired",()=>{
 for(const name of ["SettingsDialog","ConfirmDialog"]){
  const source=read("ui/"+name+".tsx");
  assert.match(source,/activateDialog\(\(\)=>/);
  assert.match(source,/trapDialogTab\(event,/);
  assert.match(source,/tabIndex=\{-1\}/);
 }
 assert.doesNotMatch(read("ui/SettingsDialog.tsx"),/onMouseDown=\{handleBackdrop\}/);
 const systemSettings=read("ui/SystemSettingsView.tsx");
 assert.match(systemSettings,/aria-label="系统设置分类"/);
 assert.doesNotMatch(systemSettings,/aria-modal|createPortal|activateDialog|trapDialogTab/);
 const app=read("App.tsx"),shell=read("ui/AppShell.tsx");
 assert.doesNotMatch(app,/platform-settings|renderPlatformSettings|sf-platform-settings-page/);
 assert.doesNotMatch(shell,/platform-settings/);
 assert.match(app,/page==="settings"&&<SystemSettingsView/);
 assert.doesNotMatch(app,/GlobalSettingsModal/);
 assert.equal(fs.existsSync(path.join(__dirname,"../src/ui/GlobalSettingsModal.tsx")),false);
 assert.equal(fs.existsSync(path.join(__dirname,"../src/ui/globalSettings.css")),false);
});
test("course parameter drawers own edits without a global platform-settings navigation guard",()=>{
 const app=read("App.tsx");
 const zhs=read("components/ZhsTaskSettingsPanel.tsx");
 const xxt=read("components/XuexitongHeartbeatPanel.tsx");
 const ykt=read("components/YuketangTaskArea.tsx");
 assert.doesNotMatch(app,/settingsDraft|guardSettingsNavigation|discardSettingsOpen/);
 assert.match(app,/className="secondary sf-course-settings-action"/);
 assert.match(app,/<SettingsDialog open=\{yuketangCourseSettingsOpen\}/);
 assert.match(zhs,/<SettingsDialog open=\{opened\} dark=\{dark\} title="本课参数设置" drawer/);
 assert.match(xxt,/<SettingsDialog open=\{parametersOpen\} dark=\{dark\} drawer/);
 assert.match(ykt,/return <section className="sf-course-prototype-form sf-course-parameter-form sf-yuketang-settings-panel"/);
});
test("shared dialog focus falls back to the panel and restores the opener",()=>{
 const {document,HTMLElement,activateDialog,flushFrame}=loadModal();
 const opener=new HTMLElement(),disabled=new HTMLElement(true),panel=new HTMLElement();
 opener.focus();
 const close=activateDialog(()=>disabled,()=>panel);
 flushFrame();
 assert.equal(document.activeElement,panel);
 close();
 assert.equal(document.activeElement,opener);
 assert.equal(document.body.style.overflow,"auto");
});

test("second-level settings modal uses 2.0.30 surfaces without changing focus lifecycle",()=>{
 const css=read("ui/settingsDialog.css");
 assert.match(css,/background:var\(--sf-backdrop\)!important/);
 assert.match(css,/backdrop-filter:none/);
 assert.match(css,/backdrop-filter:blur\(14px\) saturate\(150%\)/);
 assert.match(css,/var\(--sf-segment-bg\)/);
 assert.match(css,/var\(--sf-border-strong\)/);
});
