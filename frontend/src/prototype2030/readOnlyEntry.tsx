import React,{useState,useRef} from "react";
import {createRoot} from "react-dom/client";
import {FileJson} from "lucide-react";
import {Workspace} from "./Workspace";
import {parseSnapshotFile} from "./snapshotFile";
import type {DirectorySnapshot} from "./directoryAdapter";

function DirectoryAcceptance(){
 const [snapshot,setSnapshot]=useState<DirectorySnapshot|null>(null),[error,setError]=useState(""),[loading,setLoading]=useState(false);
 const request=useRef(0);
 async function load(file:File|undefined){
  if(!file)return;
  const seq=++request.current;
  setError("");setLoading(true);
  try{
   if(file.size>2_000_000)throw Error("文件超过 2 MB");
   const result=parseSnapshotFile(await file.text());
   if(seq===request.current)setSnapshot(result);
  }catch(e){if(seq===request.current)setError(e instanceof Error?e.message:"无法读取目录文件");}
  finally{if(seq===request.current)setLoading(false);}
 }
 if(snapshot)return <Workspace snapshot={snapshot} localSnapshot/>;
 return <main className="min-h-screen flex items-center justify-center px-4 py-5">
  <section className="sf-t1-stage p-5 w-full max-w-[460px] space-y-4">
   <div className="flex items-center gap-3.5"><span className="sf-icon-sq sf-icon-sq-lg sf-sq-blue"><FileJson size={20}/></span><div><h1 className="sf-h2">学序 · 只读目录联调</h1><p className="sf-meta">独立原型验收入口</p></div></div>
   <div className="sf-t2 p-3.5 space-y-2"><p className="sf-meta">选择仅包含课程与章节展示字段的 JSON 文件。文件在浏览器内存中处理，不上传、不保存，不连接学习平台。</p><p className="sf-meta">请勿导入账号、Cookie、Token 或其他凭据。刷新页面即可清除当前快照。</p></div>
   <label className="block text-[14px] font-medium sf-ink" htmlFor="directory-json">选择只读目录 JSON</label>
   <input id="directory-json" type="file" accept=".json,application/json" className="sf-input w-full" disabled={loading} onChange={e=>{const f=e.currentTarget.files?.[0];e.currentTarget.value="";void load(f);}}/>
   {loading&&<p className="sf-meta" role="status">正在解析本地文件…</p>}
   {error&&<p role="alert" className="text-[13px]" style={{color:"var(--sf-danger)"}}>{error}</p>}
  </section>
 </main>;
}
createRoot(document.getElementById("root")!).render(<React.StrictMode><DirectoryAcceptance/></React.StrictMode>);
