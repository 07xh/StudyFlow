import {useId} from "react";
import type {MouseEvent,ReactNode} from "react";
import {CourseWorkspaceSection} from "./CourseWorkspaceSection";
import {CheckCircle2,ChevronDown,ChevronRight,Search,X} from "lucide-react";

export type RecordFilterOption={id:string;label:string;count:number};

/** Match the prototype: active groups first, fully completed groups last. */
export function prioritizeIncompleteGroups<T>(
  groups:Array<[string,T[]]>,
  isComplete:(groupName:string)=>boolean
):Array<[string,T[]]>{
  return groups.map((group,index)=>({group,index,complete:isComplete(group[0])}))
    .sort((a,b)=>Number(a.complete)-Number(b.complete)||a.index-b.index)
    .map(item=>item.group);
}

/** Keep a course's only lesson expanded so its per-lesson progress ring stays visible. */
export function shouldExpandChapterGroup(filter:string,hasSearch:boolean,allDone:boolean,courseLessonCount=2):boolean{
  return courseLessonCount===1||!(filter==="all"&&!hasSearch&&allDone);
}

type RecordToolbarProps={
  filters:RecordFilterOption[];
  activeFilter:string;
  onFilter:(id:string)=>void;
  search:string;
  onSearch:(value:string)=>void;
  chapters:string[];
  chapter:string;
  onChapter:(value:string)=>void;
  onExpandAll:(open:boolean)=>void;
  showChapterSelect?:boolean;
  showExpandAll?:boolean;
  extraActions?:ReactNode;
};

/** Shared, platform-neutral course-record controls. No IO or inferred progress. */
export function CourseRecordToolbar({
  filters,activeFilter,onFilter,search,onSearch,chapters,chapter,onChapter,onExpandAll,
  showChapterSelect=true,showExpandAll=true,extraActions
}:RecordToolbarProps){
  const inputId=useId();
  return <div className="sf-record-toolbar" aria-label="章节学习记录筛选">
    <div className="sf-record-toolbar-main">
      <div className="sf-ykt-progress-filters sf-record-status-tabs" role="group" aria-label="筛选学习状态">
        {filters.map(option=><button key={option.id} type="button"
          className={"sf-text-tab"+(activeFilter===option.id?" active":"")}
          aria-label={`${option.label} ${option.count}`}
          title={`${option.label} · ${option.count}`}
          aria-pressed={activeFilter===option.id}
          onClick={()=>onFilter(option.id)}>
          {option.label}<span aria-hidden="true">{option.count}</span>
        </button>)}
      </div>
      {showExpandAll&&<div className="sf-ykt-expand-actions">
        <button type="button" className="secondary" onClick={()=>onExpandAll(true)}>展开全部</button>
        <button type="button" className="secondary" onClick={()=>onExpandAll(false)}>收起全部</button>
      </div>}
    </div>
    <div className="sf-record-toolbar-actions">
      {showChapterSelect&&<label className="sf-record-chapter-select">
        <span className="sf-visually-hidden">章节筛选</span>
        <select aria-label="章节筛选" value={chapter} onChange={event=>onChapter(event.target.value)}>
          <option value="">全部章节</option>
          {chapters.map(name=><option value={name} key={name}>{name}</option>)}
        </select>
      </label>}
      <div className="sf-record-search-field">
        <label className="sf-visually-hidden" htmlFor={inputId}>搜索章节与学习内容</label>
        <Search size={14} aria-hidden="true"/>
        <input id={inputId} type="search" data-chapter-search autoComplete="off"
          aria-label="筛选章节与学习内容" placeholder="筛选章节…" value={search}
          onChange={event=>onSearch(event.target.value)}
          onKeyDown={event=>{if(event.key==="Escape"){event.stopPropagation();onSearch("");}}}/>
        {search&&<button className="secondary" type="button" aria-label="清除搜索"
          onClick={()=>onSearch("")}><X size={15}/></button>}
      </div>
      {extraActions&&<div className="sf-record-toolbar-extra-actions">{extraActions}</div>}
    </div>
  </div>;
}

type ChapterGroupProps={
  title:string;subtitle?:string;meta?:ReactNode;metaClassName?:string;leading?:ReactNode;trailing?:ReactNode;toggleLabel?:string;
  expanded:boolean;onToggle:()=>void;disabled?:boolean;completedGroup?:boolean;runtimeState?:"running"|"paused";children:ReactNode;
};

/** Same chapter accordion across providers, retaining provider-specific lesson rows. */
export function CourseChapterGroup({title,subtitle,meta,metaClassName,leading,trailing,toggleLabel,expanded,onToggle,disabled=false,completedGroup=false,runtimeState,children}:ChapterGroupProps){
  const detailId=useId();
  return <section data-runtime-state={runtimeState} className={"sf-ykt-chapter-group sf-record-chapter"+(completedGroup?" is-completed-group":"")}>
    <button type="button" className="sf-ykt-chapter-toggle" aria-label={toggleLabel??title} disabled={disabled}
      aria-expanded={expanded} aria-controls={detailId} onClick={onToggle}>
      <span className="sf-ykt-chapter-name">
        {leading??(completedGroup?<CheckCircle2 size={16}/>:expanded?<ChevronDown size={16}/>:<ChevronRight size={16}/>)}
        <span className="sf-record-chapter-copy"><strong>{title}</strong>{subtitle&&<small className="sf-record-chapter-subtitle">{subtitle}</small>}</span>
      </span>
      {meta&&<span className={metaClassName??(completedGroup?"sf-record-completed-pill":"sf-ykt-chapter-stats")}>{meta}</span>}
      {trailing&&<span className="sf-record-chapter-trailing">{trailing}</span>}
      {(completedGroup||trailing)&&(expanded?<ChevronDown size={16} aria-hidden="true"/>:<ChevronRight size={16} aria-hidden="true"/>)}
    </button>
    {expanded&&<div className="sf-zd-detail-list sf-zd-detail-list-expanded sf-record-chapter-rows"
      id={detailId}>{children}</div>}
  </section>;
}


type CourseRecordWorkspaceProps={
  label:string;
  className?:string;
  summary?:ReactNode;
  status?:ReactNode;
  toolbar:ReactNode;
  footer?:ReactNode;
  drawer?:ReactNode;
  children:ReactNode;
};

/** Canonical 2.0.30 course-record composition shared by every provider. */
export function CourseRecordWorkspace({
  label,className="",summary,status,toolbar,footer,drawer,children
}:CourseRecordWorkspaceProps){
  return <CourseWorkspaceSection label={label}
    className={"sf-course-record-workspace "+className}>
    <div className="sf-course-record-workspace-inner" data-record-workspace="true">
      {summary&&<div className="sf-course-record-summary" data-record-slot="summary">{summary}</div>}
      {status&&<div className="sf-course-record-status" data-record-slot="status">{status}</div>}
      <div className="sf-course-record-toolbar" data-record-slot="toolbar">{toolbar}</div>
      <div className="sf-course-record-groups" data-record-slot="groups">{children}</div>
      {footer&&<div className="sf-course-record-footer" data-record-slot="footer">{footer}</div>}
      {drawer&&<div className="sf-course-record-drawer" data-record-slot="drawer">{drawer}</div>}
    </div>
  </CourseWorkspaceSection>;
}

type CourseRecordRowProps={
  as?:"article"|"li";
  rowClassName?:string;
  leading?:ReactNode;
  title:string;
  titleLabel?:string;
  onOpen:()=>void;
  status?:ReactNode;
  meta?:ReactNode;
  actions?:ReactNode;
};

/** Shared accessible row for video, knowledge-point, and lazy-loaded task records. */
export function CourseRecordRow({
  as="article",rowClassName="",leading,title,titleLabel,onOpen,status,meta,actions
}:CourseRecordRowProps){
  const Element=as;
  const titleAction=<button type="button" className="sf-chapter-detail-link"
    data-open-drawer aria-keyshortcuts="ArrowUp ArrowDown Enter"
    aria-label={titleLabel??title} title={titleLabel??title} onClick={onOpen}>{title}</button>;
  const handleRowClick=(event:MouseEvent<HTMLElement>)=>{
    const target=event.target as HTMLElement|null;
    if(target?.closest("button,a,input,select,summary,[role='button']"))return;
    onOpen();
  };
  return <Element className={rowClassName} data-record-row="true" onClick={handleRowClick}>
    <div className="sf-zd-detail-item-head sf-record-row-main">
      {leading}
      <div className="sf-record-row-copy">
        {titleAction}
        {meta}
      </div>
      {status}
    </div>
    {actions}
  </Element>;
}
