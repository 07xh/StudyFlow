const test=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs");
const path=require("node:path");
const root=path.join(__dirname,"../src");
const read=relative=>fs.readFileSync(path.join(root,relative),"utf8");

test("the default Tauri release uses the isolated 2.0.30 production entry",()=>{
 const app=read("App.tsx"),entry=read("prototype2030/productionEntry.tsx"),main=read("main.tsx"),shell=read("ui/AppShell.tsx");
 const config=JSON.parse(fs.readFileSync(path.join(__dirname,"../../src-tauri/tauri.conf.json"),"utf8"));
 const build=fs.readFileSync(path.join(__dirname,"../vite.production-2030.config.mjs"),"utf8");
 assert.ok(app.includes('uiMode="legacy"'));
 assert.ok(entry.includes('<App uiMode="prototype2030" onStartupReady={notifyStartupReady}/>'));
 assert.ok(entry.includes("studyflowStartupReady"));
 assert.ok(main.includes('<App onStartupReady={notifyStartupReady}/>'));
 assert.ok(main.includes('import "./ui/foundation.css"'));
 assert.ok(!shell.includes('import "./foundation.css"'));
 assert.equal(config.app.windows[0].url,"production-2030.html");
 assert.equal(config.build.beforeBuildCommand,"npm --prefix frontend run build:production2030");
 assert.equal(config.build.frontendDist,"../frontend/dist");
 assert.ok(build.includes('outDir:"dist"'));
 assert.ok(build.includes('production-2030.html'));
});

test("the new workspace exposes existing runtime and course operations instead of replacing them",()=>{
 const app=read("App.tsx"),workspace=read("prototype2030/Workspace.tsx");
 for(const name of ["useRuntimeTasks","RuntimeTaskList","TaskRecoveryPanel","ExecutionRecordsView","OperationLogsView","QuestionBankSettingsPanel","renderCourseWorkspace","PlatformConnections"])assert.ok(app.includes(name),name);
 for(const prop of ["renderEngine","renderQuestionBank","renderCourseOperations","renderConnectionPanel","onOpenPlatformSettings","runtimeSlots"])assert.ok(workspace.includes(prop),prop);
 assert.ok(app.includes("loadCourseChapterDirectory(workspaceReadOnlySource,course)"));
 assert.ok(app.includes("loadLessonTaskDetails(workspaceReadOnlySource,course,lesson)"));
 assert.ok(app.includes("workspaceRuntimeSlots"));
});

test("the original AppShell remains available for rollback and the new entry is selected explicitly",()=>{
 const app=read("App.tsx"),workspace=read("prototype2030/Workspace.tsx"),entry=read("prototype2030/productionEntry.tsx");
 assert.ok(app.includes('<AppShell page={page}'));
 assert.ok(app.includes('if(uiMode==="prototype2030")'));
 assert.ok(entry.includes('uiMode="prototype2030"'));
 assert.ok(workspace.includes("runtimeSlots"));
});

test("the overview uses truthful runtime evidence, clickable metrics and direct platform controls",()=>{
 const overview=read("prototype2030/overview.tsx"),workspace=read("prototype2030/Workspace.tsx");
 assert.ok(overview.includes('aria-label={"正在运行 "+runningCourseCount+" 门课程"}'));
 assert.ok(overview.includes('onClick={()=>jump("overview-alerts")}'));
 assert.ok(overview.includes('onClick={()=>onOpenConnection(platform.id)}'));
 assert.ok(overview.includes('slot.evidence==="server_verified"'));
 assert.ok(overview.includes('目录状态不等于任务队列状态'));
 assert.ok(workspace.includes("handleCourseListKeyDown"));
 assert.ok(workspace.includes("runningFiltered.map"));
});

test("chapter drawers and command dialogs share the reference-counted focus lifecycle",()=>{
 const surfaces=read("prototype2030/surfaces.tsx"),overlays=read("prototype2030/overlays.tsx");
 for(const source of [surfaces,overlays]){assert.ok(source.includes("activateDialog"));assert.ok(source.includes("trapDialogTab"));}
});

test("visual fixtures remain confined to the standalone preview entry",()=>{
 const entry=read("prototype2030/productionEntry.tsx"),app=read("App.tsx"),preview=read("prototype2030/main.tsx");
 assert.ok(!entry.includes("fixtures"));assert.ok(!app.includes("fixtureRuntimeSlots"));assert.ok(preview.includes("fixtureRuntimeSlots"));
});
