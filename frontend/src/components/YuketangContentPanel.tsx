import {AuthSecretInput} from "../ui/AuthSecretInput";
import {yuketangScopeIssues} from "../yuketangScopeValidation";
import type {Config,Video} from '../bridge';
export function YuketangContentPanel({config,videos,desktop,busy,connected,dirty,hasSession,hasSign,onChange,onSave,onShowVideos}:{config:Config;videos:Video[];desktop:boolean;busy:boolean;connected:boolean;dirty:boolean;hasSession:boolean;hasSign:boolean;onChange:(field:keyof Config,value:string)=>void;onSave:()=>void;onShowVideos:()=>void}){
 const canSave=desktop&&!busy&&hasSession&&dirty&&yuketangScopeIssues(config).length===0;
 return <form className="sf-auth-content" aria-label="课堂范围与章节内容" onSubmit={event=>{
   event.preventDefault();
   if(canSave)onSave();
 }}>
  <div className="sf-auth-fields">
   <div className="sf-auth-field-row">
    <label className="sf-auth-field">课堂 ID<input type="text" inputMode="numeric" required value={config.classroom_id} onChange={event=>onChange('classroom_id',event.target.value)} disabled={!desktop||busy}/></label>
    <label className="sf-auth-field">学校 ID<input type="text" inputMode="numeric" required value={config.university_id} onChange={event=>onChange('university_id',event.target.value)} disabled={!desktop||busy}/></label>
   </div>
   <label className="sf-auth-field">章节 Sign（可选）<AuthSecretInput type="password" autoComplete="off" spellCheck={false} placeholder={hasSign?'已保存，修改后替换':'未设置'} value={config.sign} onChange={event=>onChange('sign',event.target.value)} disabled={!desktop||busy}/></label>
   <p className="sf-auth-hint">读取与批量任务使用已保存的课堂范围。</p>
  </div>
  <div className="sf-auth-actions">
   <button type="submit" className="primary sf-auth-main-action" disabled={!canSave}>保存课堂范围</button>
   <button type="button" className="secondary" disabled={!desktop||busy||!connected||dirty} onClick={onShowVideos}>读取已配置课堂的章节视频</button>
  </div>
  {videos.length>0?<div className="sf-ykt-videos"><div className="sf-ykt-videos-title"><strong>当前课堂章节与视频</strong><span>{videos.length} 条记录</span></div>{videos.map((video,index)=><div className="sf-ykt-video-row" key={video.id+':'+index}><span>{video.chapter}</span><strong>{video.name}</strong></div>)}</div>:<p className="sf-muted">尚未读取当前课堂的章节记录。</p>}
 </form>;
}
