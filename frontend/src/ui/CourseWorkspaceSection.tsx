import type {ReactNode} from "react";

type Props={
  label:string;className?:string;eyebrow?:ReactNode;title:ReactNode;
  description?:ReactNode;meta?:ReactNode;action?:ReactNode;children:ReactNode;
};

/** Canonical 2.0.30 section frame shared by all provider course workspaces. */
export function CourseWorkspaceSection({label,className="",eyebrow,title,description,meta,action,children}:Props){
  return <section className={"sf-course-workspace-section "+className}
    aria-label={label} data-chapter-queue>
    <header className="sf-course-workspace-section-header">
      <div className="sf-course-workspace-section-heading">
        {eyebrow&&<span className="sf-course-workspace-eyebrow">{eyebrow}</span>}
        <h3>{title}</h3>
        {description&&<p>{description}</p>}
        {meta&&<small>{meta}</small>}
      </div>
      {action&&<div className="sf-course-workspace-section-actions">{action}</div>}
    </header>
    {children}
  </section>;
}
