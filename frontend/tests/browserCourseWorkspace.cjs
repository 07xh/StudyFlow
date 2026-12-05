// Test-only Tauri IPC fixture for course workspace visual regression.
// Fixture records are explicitly unverified; no production demo data is introduced.
const {chromium}=require('playwright');
const http=require('node:http'),fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'../dist'),output=path.resolve(__dirname,'../test-artifacts');
const types={'.html':'text/html','.js':'text/javascript','.css':'text/css','.svg':'image/svg+xml'};
const server=http.createServer((req,res)=>{
 const name=path.resolve(root,'.'+new URL(req.url,'http://localhost').pathname);
 const file=name.startsWith(root+path.sep)&&fs.existsSync(name)&&fs.statSync(name).isFile()?name:path.join(root,'index.html');
 res.setHeader('Content-Type',types[path.extname(file)]??'application/octet-stream');fs.createReadStream(file).pipe(res);
});

const courseId='a'.repeat(64);
const courseTitle='E2E 测试数据 · 课程工作区';
const now=new Date().toISOString();
const course={
 platform:'zhidao',course_id:courseId,title:courseTitle,progress_percent:null,
 course_type:'ai',stale:false,progress_evidence:null,verified_at:null,
 session_marker:null,progress_metric:null
};
const detail={
 course_key:courseId,title:courseTitle,course_type:'ai',verified:false,stale:false,
 verified_at:null,done:0,total:3,percent:null,
 items:[
  {name:'测试知识点 01',theme:'基础概念',chapter_name:'第一章 · 入门',fully_progressed:false},
  {name:'测试知识点 02',theme:'基本原理',chapter_name:'第一章 · 入门',fully_progressed:false},
  {name:'测试知识点 03',theme:'应用理解',chapter_name:'第一章 · 入门',fully_progressed:false}
 ]
};
const verifiedCourse={
 ...course,progress_evidence:'server_verified',verified_at:now,progress_percent:null
};

async function installFixture(context){
 await context.addInitScript(({course,detail,verifiedCourse,now})=>{
  const ok=(request,data)=>({id:request.id,ok:true,data});
  window.__studyflowTestCalls=[];
  window.__TAURI_INTERNALS__={
   invoke:async(command,args={})=>{
    window.__studyflowTestCalls.push(command==='bridge_request'?args.request?.operation:command);
    if(command==='plugin:app|version')return '0.1.1-rc.68';
    if(command==='studyflow_consent_status')return {accepted:true};
    if(command==='zhidao_player_status')return {state:'idle',courseKey:null,runId:null,exitCode:null};
    if(command==='legacy_status')return {state:'idle',course_id:null,run_id:null,exit_code:null,zhs_queue:null};
    if(command!=='bridge_request')return {};
    const request=args.request;
    let data={};
    switch(request.operation){
     case 'platform.status':
      data=[
       {platform:'zhidao',connected:true,message:'E2E 视觉验收连接'},
       {platform:'yuketang',connected:false,message:'未连接'},
       {platform:'xuexitong',connected:false,message:'未连接'},
       {platform:'ucampus',connected:false,message:'未连接'}
      ];break;
     case 'courses.list':
      data=request.platform==='zhidao'?[course]:[];break;
     case 'zhidao.zhs.settings.get':
      data={speed:1.5,speed_cap:2,limit_minutes:0,learn_optional:false,
       max_videos:0,stop_on_error:false,concurrency:2,parallel_mode:'chapters',
       completion_threshold:null};break;
     case 'zhidao.course.detail':
      data=detail;break;
     case 'zhidao.progress.verify':
      data={courses:[verifiedCourse],incomplete:true,fetched_at:now};break;
     case 'yuketang.scope.get':
      data={classroom_id:'',university_id:'',has_session:false,has_sign:false};break;
     case 'updates.changelog':
      data={entries:[]};break;
     case 'updates.check':
      data={release:null};break;
     case 'ucampus.monitor.tick':
      data={enabled:false};break;
     default:
      data={};
    }
    return ok(request,data);
   }
  };
 },{course,detail,verifiedCourse,now});
}

async function openCourse(page){
 await page.goto('http://127.0.0.1:'+server.address().port,{waitUntil:'networkidle'});
 assert.equal(await page.locator('.sf-consent-overlay').count(),0,'The accepted test consent must not block the workspace');
 const fixtureState=await page.evaluate(()=>({desktop:!!window.__TAURI_INTERNALS__,invoke:typeof window.__TAURI_INTERNALS__?.invoke,calls:window.__studyflowTestCalls??[]}));
 assert.equal(fixtureState.desktop,true,'The Tauri test fixture must enable the desktop bridge');
 assert.equal(fixtureState.invoke,'function','The test fixture must expose Tauri invoke');
 assert.equal(await page.getByRole('dialog').count(),0,'The E2E launch version must suppress first-run release notes');
 if((page.viewportSize()?.width??1280)<1024)await page.getByRole('button',{name:'打开菜单',exact:true}).click();
 await page.locator('#sidebar').getByRole('button',{name:'知到',exact:true}).click();
 await page.waitForTimeout(1200);
 const rowCount=await page.locator('.sf-course-master-list .sf-row').count();
 if(rowCount===0){
  const diagnostics=await page.evaluate(()=>({calls:window.__studyflowTestCalls??[]}));
  const sidebar=await page.locator('.sf-course-master-pane').innerText().catch(()=> '');
  throw new Error('No course row after IPC fixture sync. '+JSON.stringify({diagnostics,sidebar}));
 }
 await page.locator('.sf-master-course-row').first().waitFor({timeout:10000});
 await page.locator('.sf-master-course-row').first().click();
 await page.locator('.sf-course-workspace > .sf-t1').waitFor({timeout:10000});
 await page.locator('.sf-zhidao-course-detail').waitFor({timeout:10000});
 await page.locator('.sf-record-chapter .sf-ykt-chapter-toggle').first().click();
 await page.locator('.sf-zd-detail-item').first().waitFor({timeout:5000});
 assert.equal(await page.locator('.sf-zd-detail-item').count(),3,'The test fixture shows three explicitly unverified knowledge records');
 const progressBars=await page.getByRole('progressbar').evaluateAll(nodes=>nodes.map(node=>({
  className:String(node.className||''),label:node.getAttribute('aria-label'),value:node.getAttribute('aria-valuenow')
 })));
 console.log('Course workspace progressbar semantics:',JSON.stringify(progressBars));
 assert.equal(progressBars.filter(item=>item.className.includes('sf-zd-detail-track')||
  /知识点进度|章节进度/.test(item.label||'')).length,0,'Unverified chapter records must not display fabricated progress percentages');
 assert.equal(await page.locator('.sf-record-status.is-unverified').count(),3,'Every fixture chapter row remains explicitly unverified');
}

(async()=>{
 fs.mkdirSync(output,{recursive:true});await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 const browser=await chromium.launch({headless:true});const failures=[];
 try{
  for(const width of [1280,960,720]){
   const context=await browser.newContext({viewport:{width,height:900},deviceScaleFactor:1.25,colorScheme:'light',reducedMotion:'reduce'});
   await context.addInitScript(()=>{
    localStorage.setItem('studyflow.appearance.v2','light');
    localStorage.setItem('studyflow.version.last-seen.v1','0.1.1-rc.68');
   });
   await installFixture(context);
   const page=await context.newPage();page.on('pageerror',error=>failures.push(error.message));
   await openCourse(page);
   assert.equal(await page.getByRole('heading',{name:courseTitle,exact:true}).count(),1,'The selected course title appears once in the prototype detail header');
   assert.equal(await page.locator('.sf-course-workspace > .sf-t1').count(),2,'Course overview and chapter records use the original prototype inset surfaces');
   assert.equal(await page.locator('.sf-course-workspace > .sf-t1[aria-label$="课程概览"]').count(),1,'The original course overview header remains distinct');
   assert.equal(await page.locator('.sf-course-workspace > .sf-t1[aria-label="课程章节与资源"]').count(),1,'Real chapter records sit in the original inset chapter surface');
   assert.equal(await page.getByText('暂无可确认的服务器进度',{exact:true}).count(),1,'Unverified fixture data does not fabricate a course progress value');
   assert.equal(await page.locator('.sf-course-workspace .sf-course-hero-card').count(),0,'The former custom course hero is removed');
   assert.equal(await page.locator('.sf-platform-master-detail.has-selection').count(),1);
   if(width<=720){
    assert.equal(await page.locator('.sf-course-master-pane').isVisible(),false,'The mobile master pane hides after selecting a course');
    assert.equal(await page.getByRole('button',{name:/课程列表/}).isVisible(),true,'Mobile detail keeps an explicit return-to-list action');
   }else{
    assert.equal(await page.locator('.sf-course-master-pane').isVisible(),true,'Desktop keeps the course list beside the detail workspace');
    assert.equal(await page.locator('.sf-course-back').isVisible(),false,'Desktop does not duplicate the persistent course list with a back button');
   }
   await page.locator('main').evaluate(element=>{element.scrollTop=0;});
   await page.screenshot({path:path.join(output,'course-detail-light-'+width+'.png'),fullPage:false});
   if(width===1280){
    await page.getByRole('button',{name:/课程列表/}).count().then(count=>assert.equal(count,0));
   }
   assert.deepEqual(failures,[],'The course workspace must not emit browser runtime errors');
   await context.close();
  }
  const darkContext=await browser.newContext({viewport:{width:1280,height:900},deviceScaleFactor:1.25,colorScheme:'dark',reducedMotion:'reduce'});
  await darkContext.addInitScript(()=>{
   localStorage.setItem('studyflow.appearance.v2','dark');
   localStorage.setItem('studyflow.version.last-seen.v1','0.1.1-rc.68');
  });
  await installFixture(darkContext);
  const darkPage=await darkContext.newPage();darkPage.on('pageerror',error=>failures.push(error.message));
  await openCourse(darkPage);
  await darkPage.locator('main').evaluate(element=>{element.scrollTop=0;});
  await darkPage.screenshot({path:path.join(output,'course-detail-dark-1280.png'),fullPage:false});
  assert.deepEqual(failures,[],'Light and dark course workspaces must not emit browser runtime errors');
  await darkContext.close();
 }finally{await browser.close();server.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
