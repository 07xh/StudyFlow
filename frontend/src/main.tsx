import React from "react";
import {createRoot} from "react-dom/client";
// Load global primitives and 2.0.30 tokens before component-scoped styles.
import "./style.css";
import "./ui/tokens-2.0.30.css";
import App from "./App";

const notifyStartupReady = () => {
  (window as Window & {studyflowStartupReady?: () => void}).studyflowStartupReady?.();
};

createRoot(document.getElementById("root")!).render(
  <React.StrictMode><App onStartupReady={notifyStartupReady}/></React.StrictMode>
);
