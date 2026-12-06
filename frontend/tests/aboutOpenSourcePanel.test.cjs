const test=require("node:test");
const assert=require("node:assert/strict");
const React=require("react");
const {act,create}=require("react-test-renderer");
const load=require("./helpers/load.cjs");

const textOf=node=>typeof node==="string"?node:(node.children??[]).map(textOf).join("");
function button(view,label){
 const node=view.root.findAllByType("button").find(b=>textOf(b).includes(label));
 assert.ok(node,"missing button: "+label);
 return node;
}
function setup({desktop=true,documentResult,versionError=false}={}){
 const calls=[],visited=[];
 const invoke=async (name,args={})=>{
  calls.push({name,args});
  if(name==="studyflow_read_document")
   return documentResult||{id:args.documentId,title:"许可证原文",content:"这里是完整的文档正文"};
  return null;
 };
 const Panel=load("ui/AboutOpenSourcePanel.tsx",{
  "@tauri-apps/api/app":{getVersion:async()=>{if(versionError)throw Error("VERSION_FAILED");return "0.1.1-rc.65";}},
  "@tauri-apps/api/core":{invoke},
  "../bridge":{friendlyBridgeError:()=>"文档读取失败"},
 }).AboutOpenSourcePanel;
 return {Panel,calls,visited,desktop};
}

test("About is a dedicated product workspace with live version and developer navigation",async()=>{
 const {Panel,calls}=setup();
 let view,developerCount=0;
 await act(async()=>{view=create(React.createElement(Panel,{
  desktop:true,onOpenDeveloper:()=>{developerCount++;}
 }));});
 assert.match(textOf(view.root),/学序 StudyFlow/);
 assert.match(textOf(view.root),/v0.1.1-rc.65/);
 assert.match(textOf(view.root),/Windows 桌面应用/);
 assert.match(textOf(view.root),/独立第三方项目/);
 assert.equal(view.root.findAllByProps({role:"tab"}).length,2);
 assert.equal(view.root.findAllByProps({role:"dialog"}).length,0);
 const source=view.root.findAllByType("a").find(a=>textOf(a).includes("项目源码"));
 assert.equal(source.props.href,"https://github.com/07xh/StudyFlow");
 let prevented=false;
 await act(async()=>source.props.onClick({preventDefault(){prevented=true;}}));
 assert.ok(prevented);
 assert.deepEqual(calls.at(-1),{name:"studyflow_open_source_site",args:{kind:"repository"}});
 const release=view.root.findAllByType("a").find(a=>textOf(a).includes("发行版本"));
 await act(async()=>release.props.onClick({preventDefault(){}}));
 assert.deepEqual(calls.at(-1),{name:"studyflow_open_releases",args:{}});
 await act(async()=>button(view,"开发者网站").props.onClick());
 assert.equal(developerCount,1);
});

test("Open Source links are attributed, and legal documents replace content rather than open nested modal",async()=>{
 const {Panel,calls}=setup();
 let view;
 await act(async()=>{view=create(React.createElement(Panel,{desktop:true,onOpenDeveloper:()=>{}}));});
 await act(async()=>button(view,"开源与许可").props.onClick());
 assert.match(textOf(view.root),/ZHS/);
 assert.match(textOf(view.root),/雨课堂原版项目/);
 assert.match(textOf(view.root),/Samueli924\/chaoxing/);
 assert.match(textOf(view.root),/GNU GPL v3 开源许可/);
 assert.equal(view.root.findAllByProps({role:"dialog"}).length,0);
 const link=view.root.findAllByType("a").find(a=>textOf(a).includes("ZHS"));
 assert.equal(link.props.href,"https://github.com/pjm314159/zhs");
 await act(async()=>link.props.onClick({preventDefault(){}}));
 assert.deepEqual(calls.at(-1),{name:"studyflow_open_source_site",args:{kind:"zhs"}});
 const rain=view.root.findAllByType("a").find(a=>textOf(a).includes("雨课堂原版项目"));
 assert.equal(rain.props.href,"https://github.com/07xh/yuketang-heartbeat");
 await act(async()=>rain.props.onClick({preventDefault(){}}));
 assert.deepEqual(calls.at(-1),{name:"studyflow_open_source_site",args:{kind:"yuketang"}});
 await act(async()=>button(view,"GNU GPL v3 开源许可").props.onClick({
  currentTarget:{focus(){}}
 }));
 assert.deepEqual(calls.at(-1),{name:"studyflow_read_document",args:{documentId:"license"}});
 assert.match(textOf(view.root),/许可证原文/);
 assert.match(textOf(view.root),/这里是完整的文档正文/);
 assert.equal(view.root.findAllByProps({role:"dialog"}).length,0);
 await act(async()=>button(view,"返回开源与许可").props.onClick());
 assert.match(textOf(view.root),/使用条款与第三方声明/);
 assert.doesNotMatch(textOf(view.root),/这里是完整的文档正文/);
 await act(async()=>button(view,"隐私政策与数据说明").props.onClick());
 const reader=view.root.findAllByType("section").find(node=>node.props.className?.split(/\s+/).includes("sf-about-reader"));\n assert.ok(reader,"legal document reader keeps its semantic surface class");
 let prevented=false,stopped=false;
 await act(async()=>reader.props.onKeyDown({key:"Escape",preventDefault(){prevented=true;},stopPropagation(){stopped=true;}}));
 assert.ok(prevented&&stopped,"Escape must not propagate to outer settings dialog");
 assert.match(textOf(view.root),/GNU GPL v3 开源许可/);
 assert.doesNotMatch(textOf(view.root),/这里是完整的文档正文/);
});

test("invalid legal document payload cannot render a mismatched document",async()=>{
 const {Panel}=setup({documentResult:{id:"terms",title:"错误文档",content:"不应显示"}});
 let view;
 await act(async()=>{view=create(React.createElement(Panel,{desktop:true,onOpenDeveloper:()=>{}}));});
 await act(async()=>button(view,"开源与许可").props.onClick());
 await act(async()=>button(view,"GNU GPL v3 开源许可").props.onClick({
  currentTarget:{focus(){}}
 }));
 assert.match(textOf(view.root),/文档读取失败/);
 assert.doesNotMatch(textOf(view.root),/不应显示/);
});

test("web preview does not access Windows native document commands",async()=>{
 const {Panel,calls}=setup({desktop:false});
 let view;
 await act(async()=>{view=create(React.createElement(Panel,{desktop:false,onOpenDeveloper:()=>{}}));});
 await act(async()=>button(view,"开源与许可").props.onClick());
 assert.match(textOf(view.root),/需要在 Windows 桌面版中读取/);
 for(const item of view.root.findAllByType("button").filter(b=>textOf(b).includes("开源许可")||textOf(b).includes("隐私政策")))
  assert.equal(item.props.disabled,true);
 assert.equal(calls.length,0);
});

test("offline About documents include current cross-platform source provenance",()=>{
 const fs=require("node:fs"),path=require("node:path");
 const root=path.resolve(__dirname,"../..");
 const tauri=JSON.parse(fs.readFileSync(path.join(root,"src-tauri/tauri.conf.json"),"utf8"));
 const resources=Object.values(tauri.bundle.resources);
 for(const destination of [
  "legal/SOURCE.md","legal/STUDYFLOW_SOURCE_PROVENANCE.md",
  "legal/THIRD_PARTY_LICENSES.md","legal/THIRD_PARTY_LICENSES_ADDENDUM.md",
 ]) assert.ok(resources.includes(destination),"missing bundled provenance: "+destination);
 const rust=fs.readFileSync(path.join(root,"src-tauri/src/lib.rs"),"utf8");
 assert.match(rust,/if document_id == "source"/);
 assert.match(rust,/STUDYFLOW_SOURCE_PROVENANCE\.md/);
 assert.match(rust,/THIRD_PARTY_LICENSES_ADDENDUM\.md/);
 assert.match(rust,/"yuketang" => Ok\("https:\/\/github\.com\/07xh\/yuketang-heartbeat"\)/);
});

test("legal document search navigates highlighted literal matches and resets on return",async()=>{
 const {Panel}=setup({documentResult:{
  id:"license",title:"GNU GPL v3",content:"GPL License\nGPL license\n第三方 GPL (v3) end.",
 }});
 let view;
 await act(async()=>{view=create(React.createElement(Panel,{desktop:true,onOpenDeveloper:()=>{}}));});
 await act(async()=>button(view,"开源与许可").props.onClick());
 await act(async()=>button(view,"GNU GPL v3 开源许可").props.onClick());
 const search=view.root.findAllByType("input").find(x=>x.props.type==="search");
 assert.ok(search,"long legal documents need a searchable input");
 await act(async()=>search.props.onChange({currentTarget:{value:"gpl"}}));
 assert.match(textOf(view.root),/第 1 \/ 3 处/);
 const marks=view.root.findAllByType("mark");
 assert.equal(marks.length,3);
 assert.equal(marks[0].props.className,"sf-about-match-active");
 const next=view.root.findAllByType("button").find(x=>x.props["aria-label"]==="下一处匹配");
 const prev=view.root.findAllByType("button").find(x=>x.props["aria-label"]==="上一处匹配");
 await act(async()=>next.props.onClick());
 assert.equal(view.root.findAllByType("mark")[1].props.className,"sf-about-match-active");
 assert.match(textOf(view.root),/第 2 \/ 3 处/);
 await act(async()=>prev.props.onClick());
 assert.match(textOf(view.root),/第 1 \/ 3 处/);
 await act(async()=>search.props.onChange({currentTarget:{value:"(v3)"}}));
 assert.match(textOf(view.root),/第 1 \/ 1 处/);
 await act(async()=>search.props.onChange({currentTarget:{value:"not-here"}}));
 assert.match(textOf(view.root),/没有匹配/);
 assert.equal(view.root.findAllByType("mark").length,0);
 assert.equal(view.root.findAllByType("button")
   .find(x=>x.props["aria-label"]==="下一处匹配").props.disabled,true);
 await act(async()=>button(view,"返回开源与许可").props.onClick());
 assert.equal(view.root.findAllByType("input").filter(x=>x.props.type==="search").length,0);
});

test("About keyboard tabs use Arrow, Home and End without closing settings",async()=>{
 const {Panel}=setup();
 let view;
 await act(async()=>{view=create(React.createElement(Panel,{desktop:true,onOpenDeveloper:()=>{}}));});
 let tabs=view.root.findAllByProps({role:"tab"});
 assert.equal(tabs[0].props.tabIndex,0);
 let prevented=false;
 await act(async()=>tabs[0].props.onKeyDown({key:"ArrowRight",preventDefault(){prevented=true;}}));
 assert.ok(prevented);
 tabs=view.root.findAllByProps({role:"tab"});
 assert.equal(tabs[1].props["aria-selected"],true);
 assert.equal(tabs[1].props.tabIndex,0);
 assert.equal(tabs[0].props.tabIndex,-1);
 await act(async()=>tabs[1].props.onKeyDown({key:"Home",preventDefault(){}}));
 assert.equal(view.root.findAllByProps({role:"tab"})[0].props["aria-selected"],true);
 await act(async()=>tabs[0].props.onKeyDown({key:"End",preventDefault(){}}));
 assert.equal(view.root.findAllByProps({role:"tab"})[1].props["aria-selected"],true);
});

test("failed native version discovery displays a terminal fallback, not permanent loading",async()=>{
 const {Panel}=setup({versionError:true});
 let view;
 await act(async()=>{view=create(React.createElement(Panel,{desktop:true,onOpenDeveloper:()=>{}}));});
 assert.match(textOf(view.root),/版本暂不可用/);
 assert.doesNotMatch(textOf(view.root),/读取版本中/);
});
