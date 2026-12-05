import React from "react";
import {createRoot} from "react-dom/client";
import {Workspace} from "./Workspace";
import {fixtures,fixtureRuntimeSlots} from "./fixtures";

// The independent preview is the sole consumer of the visual fixture module.
createRoot(document.getElementById("root")!).render(<React.StrictMode><Workspace previewCourses={fixtures} runtimeSlots={fixtureRuntimeSlots as unknown as import("./model").RuntimeSlot[]}/></React.StrictMode>);
