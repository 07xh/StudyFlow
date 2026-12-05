const test=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs");
const path=require("node:path");
const root=path.join(__dirname,"../src");
const read=relative=>fs.readFileSync(path.join(root,relative),"utf8");

test("the integrated profile is opt-in and the standard app entry stays unchanged",()=>{
 const app=read("App.tsx");
 const entry=fs.readFileSync(path.join(__dirname,"../src/prototype2030/productionEntry.tsx"),"utf8");
 const main=fs.readFileSync(path.join(__dirname,"../src/main.tsx"),"utf8");
 const config=JSON.parse(fs.readFileSync(path.join(__dirname,"../../src-tauri/tauri.prototype-2030.conf.json"),"utf8"));
 assert.ok(app.includes('uiMode="legacy"'));
 assert.ok(entry.includes('<App uiMode="prototype2030" onStartupReady={notifyStartupReady}/>'));
 assert.ok(entry.includes("studyflowStartupReady"));
 assert.ok(main.includes('<App onStartupReady={notifyStartupReady}/>'));
 assert.equal(config.app.windows[0].url,"production-2030.html");
});

test("the new workspace exposes existing runtime and course operations instead of replacing them",()=>{
 const app=read("App.tsx");
 const workspace=read("prototype2030/Workspace.tsx");
 for(const name of ["useRuntimeTasks","RuntimeTaskList","TaskRecoveryPanel","ExecutionRecordsView","OperationLogsView","QuestionBankSettingsPanel","renderCourseWorkspace","PlatformConnections"])assert.ok(app.includes(name),name);
 for(const prop of ["renderEngine","renderQuestionBank","renderCourseOperations","renderConnectionPanel","onOpenPlatformSettings"])assert.ok(workspace.includes(prop),prop);
 assert.ok(app.includes("loadCourseChapterDirectory(workspaceReadOnlySource,course)"));
 assert.ok(app.includes("loadLessonTaskDetails(workspaceReadOnlySource,course,lesson)"));
});

test("the default AppShell remains present for the legacy mode and is not deleted",()=>{
 const app=read("App.tsx");
 assert.ok(app.includes('<AppShell page={page}'));
 assert.ok(app.includes('if(uiMode==="prototype2030")'));
});

test("integrated workspace retains native window controls and uses the desktop-only guard",()=>{
 const workspace=read("prototype2030/Workspace.tsx");
 assert.ok(workspace.includes("getCurrentWindow().minimize()"));
 assert.ok(workspace.includes("getCurrentWindow().toggleMaximize()"));
 assert.ok(workspace.includes("getCurrentWindow().close()"));
 assert.ok(workspace.includes("{desktop&&<div className=\"sf-window-titlebar\""));
});
