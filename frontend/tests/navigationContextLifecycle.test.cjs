const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const ts=require('typescript');
const React=require('react');
const {create,act}=require('react-test-renderer');
const compile=file=>ts.transpileModule(fs.readFileSync(path.join(__dirname,'../src',file),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX,target:ts.ScriptTarget.ES2020}}).outputText;
function evaluate(code,resolve){const mod={exports:{}};new Function('module','exports','require',code)(mod,mod.exports,resolve);return mod.exports;}

test('navigation preserves valid selection without leaking its heading to another platform, and invalidation clears it',async()=>{
 const oldWindow=global.window;
 const store=new Map();
 let width=1280;
 global.window={matchMedia:query=>({matches:query==="(min-width: 1024px)"&&width>=1024}),localStorage:{getItem:k=>store.get(k)??null,setItem:(k,v)=>store.set(k,v),removeItem:k=>store.delete(k)}};
 const course={platform:'zhidao',course_id:'test-course',title:'test course',progress_percent:25,progress_evidence:'server_verified',verified_at:'2026-11-14T12:00:00Z',course_type:'shared'};
 const yuketangCourse={platform:'yuketang',course_id:'running-course',title:'other platform course',progress_percent:null};
 const runningCourse={platform:'zhidao',course_id:'running-course',title:'running course',progress_percent:72,progress_evidence:'server_verified',verified_at:'2026-11-14T12:00:00Z'};
 let shell,detail,view;
 const workspaceTitles=()=>view.root.findAllByType('h2').map(node=>node.props.title).filter(Boolean);
 const sentEvidence=()=>view.root.findAllByProps({'data-course-evidence':true}).map(node=>node.props['data-sent-pct']);
 const courseEvidence=()=>view.root.findAllByProps({'data-course-evidence':true}).map(node=>node.props['data-confirmed-pct']);
 const Null=()=>null;
 const presentation=evaluate(compile('presentation.ts'),require);
 const App=evaluate(compile('App.tsx'),name=>{
  if(name==='./platforms')return {initialPlatforms:{zhidao:{platform:'zhidao',status:'connected',courses:[course,runningCourse]},yuketang:{platform:'yuketang',status:'connected',courses:[yuketangCourse]},xuexitong:{platform:'xuexitong',status:'not_connected',courses:[]},ucampus:{platform:'ucampus',status:'not_connected',courses:[]}}};
  if(name==='./presentation')return presentation;
  if(name==='./progressMerge')return evaluate(compile('progressMerge.ts'),require);
  if(name==='./activity')return require('./helpers/load.cjs')('activity.ts');
  if(name==='./runtimeTasks')return {
   useRuntimeTasks:()=>({tasks:[{runner:'zhs',platform:'zhidao',state:'running',courseId:'running-course',runId:'run-1',exitCode:null,localVideoPct:34}],loading:false,refresh:()=>{}}),
   observeYuketangSlots:()=>undefined
  };
  if(name==='./bridge')return {isDesktop:()=>false,friendlyBridgeError:String,request:async()=>({})};
  if(name==='./ui/registry')return {platformRegistry:[{id:'zhidao',name:'知到'},{id:'yuketang',name:'雨课堂'},{id:'xuexitong',name:'学习通'},{id:'ucampus',name:'U校园'}],platformInfo:id=>({id,name:id==='zhidao'?'知到':id==='yuketang'?'雨课堂':'学习通'})};
  if(name==='./ui/useAppearance')return {useAppearance:()=>({dark:false,mode:'light',setMode:()=>{},toggleTheme:()=>{}})};
  if(name==='./useReleaseChangelog')return {useReleaseChangelog:()=>({dialog:null,close:()=>{},openHistory:()=>{}})};
  if(name==='./ui/AppShell')return {AppShell:props=>{shell=props;return props.children;}};
  if(name==='./ui/DualTrackProgressBar')return {DualTrackProgressBar:props=>React.createElement('div',{'data-course-evidence':true,'data-confirmed-pct':props.confirmedPct,'data-sent-pct':props.sentPct})};
  if(name==='./ui/PlatformCourseList')return evaluate(compile('ui/PlatformCourseList.tsx'),dependency=>{
   if(dependency.endsWith('.css'))return {};
   if(dependency==='../presentation')return presentation;
   if(dependency==='./CourseCard')return {CourseCard:props=>React.createElement('button',{'data-select-course':true,'data-course-id':props.course.course_id,onClick:()=>props.onInspect(props.course)})};
   if(dependency==='./EmptyState')return {EmptyState:Null};
   if(dependency==='./PlatformSessionFooter')return {PlatformSessionFooter:Null};
   if(dependency==='lucide-react')return new Proxy({},{get:()=>Null});
   return require(dependency);
  });
  if(name==='./components/YuketangCourseDetailPanel')return {
    YuketangCourseDetailPanel:Null,
    resetYuketangVerification:()=>{},
    verifyYuketangPlayedVideo:async()=>false,
    verifyYuketangCourse:async()=>{},
    getYuketangVideoSummary:()=>null,
    subscribeYuketangVerification:()=>()=>{},
    getYuketangVerificationRevision:()=>0
  };
  if(name==='./ui/PlatformCourseWorkspace')return {PlatformCourseWorkspace:props=>React.createElement('section',props,props.children)};
  if(name==='./ui/CollapsibleSection')return {CollapsibleSection:props=>props.children};
  if(name==='./components/ZhidaoCourseDetailPanel')return {ZhidaoCourseDetailPanel:props=>{detail=props;return null;}};
  if(name==='lucide-react')return new Proxy({},{get:()=>Null});
  if(name.startsWith('./'))return new Proxy({default:Null},{get:(target,key)=>target[key]??Null});
  return require(name);
 }).default;
 try{
  await act(async()=>{view=create(React.createElement(App));});
  act(()=>shell.onNavigate('platform-zhidao'));
  assert.deepEqual(workspaceTitles(),['running course'],'entering a platform auto-selects the confirmed running course');
  assert.deepEqual(courseEvidence(),[72]);
  assert.deepEqual(sentEvidence(),[34]);
  assert.ok(shell.courseOptions.some(item=>item.id==='zhidao:running-course'));
  assert.ok(shell.courseOptions.some(item=>item.id==='yuketang:running-course'));
  act(()=>shell.onCourseSelect('yuketang:running-course'));
  assert.deepEqual(workspaceTitles(),['other platform course']);
  assert.deepEqual(sentEvidence(),[null],'the same ID on another platform cannot inherit a local sample');
  act(()=>shell.onCourseSelect('zhidao:running-course'));
  act(()=>view.root.findAllByProps({'data-select-course':true}).find(node=>node.props['data-course-id']==='running-course').props.onClick());
  assert.deepEqual(workspaceTitles(),['running course']);
  assert.deepEqual(courseEvidence(),[72]);
  assert.equal(shell.currentCourseTitle,undefined);
  assert.equal(shell.courseProgress,undefined);
  act(()=>shell.onOpenSettings());
  assert.equal(shell.page,'settings','System settings is a dedicated route');
  assert.equal(shell.currentCourseTitle,undefined,'The settings page does not display a stale course heading');
  assert.equal(shell.courseProgress,undefined,'The settings page does not display a course progress header');
  assert.deepEqual(workspaceTitles(),[]);
  assert.deepEqual(courseEvidence(),[]);
  act(()=>shell.onNavigate('platform-yuketang'));
  assert.equal(shell.currentPlatform,'雨课堂');
  assert.equal(shell.currentCourseTitle,undefined);
  assert.deepEqual(workspaceTitles(),['other platform course'],'platforms without an observed active task select their first available course');
  act(()=>shell.onNavigate('platform-xuexitong'));
  assert.equal(shell.currentPlatform,'学习通');
  assert.equal(shell.currentCourseTitle,undefined);
  assert.deepEqual(workspaceTitles(),[]);
  act(()=>shell.onNavigate('platform-zhidao'));
  assert.equal(shell.currentCourseTitle,undefined);
  assert.deepEqual(workspaceTitles(),['running course'],'returning selects the confirmed running course');
  width=1023;
  act(()=>shell.onNavigate('platform-yuketang'));
  assert.deepEqual(workspaceTitles(),[],'narrow entry stays on the course list');
  act(()=>view.root.findAllByProps({'data-select-course':true}).find(node=>node.props['data-course-id']==='running-course').props.onClick());
  assert.deepEqual(workspaceTitles(),['other platform course'],'a manual selection still opens the detail at a narrow width');
  width=1280;
  act(()=>shell.onNavigate('platform-zhidao'));
  act(()=>detail.onCoursesUpdated([course]));
  assert.deepEqual(workspaceTitles(),['test course'],'refresh replaces a removed selection with the first available course');
  act(()=>detail.onCoursesUpdated([]));
  assert.deepEqual(workspaceTitles(),[]);
  assert.deepEqual(courseEvidence(),[]);
  assert.equal(shell.currentCourseTitle,undefined);
  assert.equal(shell.courseProgress,undefined);
 }finally{
  if(view)act(()=>view.unmount());
  if(oldWindow===undefined)delete global.window;else global.window=oldWindow;
 }
});
