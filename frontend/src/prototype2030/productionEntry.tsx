import React from "react";
import {createRoot} from "react-dom/client";
import App from "../App";
import "./consent.css";
import "./integration.css";

const notifyStartupReady=()=>{
 (window as Window & {studyflowStartupReady?:()=>void}).studyflowStartupReady?.();
};
createRoot(document.getElementById("root")!).render(
 <React.StrictMode><App uiMode="prototype2030" onStartupReady={notifyStartupReady}/></React.StrictMode>
);
