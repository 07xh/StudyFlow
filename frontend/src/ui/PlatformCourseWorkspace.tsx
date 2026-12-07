import type {ReactNode} from "react";
import type {Course} from "../types";
import "./platform-course-workspace.css";

type Props={course:Course;children:ReactNode};

/**
 * Canonical 2.0.30 course workspace surface.
 * Provider components supply real provider-specific runtime/catalog content;
 * this component owns the shared page boundary and presentation contract.
 */
export function PlatformCourseWorkspace({course,children}:Props){
  return <section
    className="sf-course-workspace sf-platform-course-workspace"
    data-platform={course.platform}
    aria-label={course.title+" · 课程工作台"}
  >
    {children}
  </section>;
}
