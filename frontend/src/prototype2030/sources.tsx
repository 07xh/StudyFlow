import {Database,ShieldCheck,Coins,Lock} from "lucide-react";

/** Visual translation of renderQbankView (HTML lines 2747–2824).
 * No provider/token operations, answer lookup, credentials or invented balances. */
export function SourcesView(){
 return <>
 <section className="sf-t1 overflow-hidden grid grid-cols-1 sm:grid-cols-3 gap-[1px] bg-[var(--sf-border)] mb-5 tabular-nums">
 {([{label:"来源数量",Icon:Database,sq:"sf-sq-blue"},{label:"可用来源",Icon:ShieldCheck,sq:"sf-sq-green"},{label:"已知剩余总量",Icon:Coins,sq:"sf-sq-indigo"}]).map(({label,Icon,sq})=><div className="bg-[var(--sf-surface-1)] px-5 py-4 flex items-center gap-3.5" key={label}><span className={"sf-icon-sq sf-icon-sq-lg "+sq}><Icon size={16}/></span><div><div className="sf-meta">{label}</div><div className="text-[22px] font-semibold sf-ink leading-tight mt-0.5">—</div></div></div>)}
 </section><div className="sf-section-label flex items-center justify-between"><span>已添加题库来源</span><span className="inline-flex items-center gap-1.5 font-normal sf-ink-3"><Lock size={14}/>未连接来源服务</span></div>
 <section className="sf-t1 p-5"><div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b sf-divider"><div><h2 className="sf-h2">来源与本机配置</h2><p className="sf-meta mt-0.5">仅显示原型结构，不读取本机凭据或外部题库。</p></div><span className="sf-status-pill" style={{background:"var(--sf-surface-2)",color:"var(--sf-ink-2)"}}>只读视觉验收</span></div><div className="sf-inset-list is-icon-indented mt-1"><div className="py-10 text-center sf-meta">来源目录尚未接入</div></div></section>
 </>;
}
