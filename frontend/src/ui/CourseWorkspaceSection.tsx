import type {ReactNode} from "react";

type Props={label:string;className?:string;children:ReactNode};

/** Semantic boundary for provider records inside the single 2.0.30 course workspace. */
export function CourseWorkspaceSection({label,className="",children}:Props){
  return <section className={"sf-course-workspace-section "+className}
    aria-label={label} data-chapter-queue>
    {children}
  </section>;
}
