// Isolated Playwright fixture for real course-scoped parameter drawers.
// All course/task records below are synthetic test data, progress percentages stay null,
// and the mock native bridge never contacts or mutates a real learning platform.
const {chromium}=require('playwright');
const http=require('node:http'),fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'../dist'),output=path.resolve(__dirname,'../test-artifacts');
const server=http.createServer((req,res)=>{
 const name=path.resolve(root,'.'+new URL(req.url,'http://localhost').pathname);
 const file=name.startsWith(root+path.sep)&&fs.existsSync(name)&&fs.statSync(name).isFile()?name:path.join(root,'index.html');
 res.setHeader('Content-Type',({'.html':'text/html','.js':'text/javascript','.css':'text/css','.svg':'image/svg+xml'})[path.extname(file)]??'application/octet-stream');
 fs.createReadStream(file).pipe(res);
});
const platforms=[
 {key:'zhidao',label:'知到',courseId:'a'.repeat(64),title:'视觉验收样例 · 知到'},
 {key:'yuketang',label:'雨课堂',courseId:'yk-visual-001',title:'视觉验收样例 · 雨课堂'},
 {key:'xuexitong',label:'学习通',courseId:'xxt-visual-001',title:'视觉验收样例 · 学习通'},
 {key:'ucampus',label:'U校园',courseId:'uc-visual-001',title:'视觉验收样例 · U校园'}
];
function course(platform){
 return {platform:platform.key,course_id:platform.courseId,title:platform.title,
   progress_percent:null,course_type:platform.key==='zhidao'?'shared':null,
   stale:false,progress_evidence:null,verified_at:null};
}
const zhsSettings={speed:1.5,speed_cap:2,limit_minutes:0,learn_optional:false,
 max_videos:0,stop_on_error:false,concurrency:2,parallel_mode:'chapters',completion_threshold:null};
const yktSettings={video_speed:1.5,heartbeat_interval:5,max_concurrent_videos:3,
 completion_threshold:90,skip_completed:true,use_concurrent:true,test_mode:false,
 test_video_count:5,auto_richtext:false,debug:false,richtext_stay_seconds:3,richtext_skip_delay:1};
const xxtSettings={playback_speed:1,concurrency:2,skip_completed:true,verify_after_run:true};
const ucampusMonitor={enabled:false,course_id:'',unit_id:'',state:'idle',checked_at:'',total:0,passed:0,unknown:0};
function response(req){
 const p=platforms.find(item=>item.key===req.platform);
 switch(req.operation){
  case 'platform.status':return platforms.map(item=>({platform:item.key,connected:true,message:'自动化视觉验收连接'}));
  case 'courses.list':return p?[course(p)]:[];
  case 'ping':return {ok:true};
  case 'updates.check':return {release:null};
  case 'updates.changelog':return {entries:[]};
  case 'updates.settings.get':return {channel:'stable',mode:'notify',source:'auto',fallback:true};
  case 'updates.settings.save':return req.settings;
  case 'ucampus.monitor.tick':
  case 'ucampus.monitor.status':return {...ucampusMonitor};
  case 'ucampus.units.list':return [{id:'unit-1',title:'第一单元 · 基础知识',completed:null}];
  case 'ucampus.unit.tasks':return [{id:'task-1',unit_id:'unit-1',title:'单元任务 · 只读样例',type:'task',required:true,completed:null}];
  case 'ucampus.progress.verify':return {course_id:req.course_id,unit_id:req.unit_id,verified_at:'2026-12-06T00:00:00.000Z',
    total:1,passed:0,not_passed:0,unknown:1,required_total:1,required_passed:0,
    tasks:[{id:'task-1',type:'task',required:true,completed:null}]};
  case 'ucampus.session.info':return {configured:true,variant:'classic',jwt_lifetime:'not_expired'};
  case 'ucampus.fabricated.capabilities':return {ok:true,local_generation:false,socket_transport_available:false,
    session_configured:true,official_player_required:true,activity_heartbeat:'read-only',completion_packet:'not-used',
    server_readback:'GET only',message:'visual test fixture'};
  case 'ucampus.monitor.configure':return {...ucampusMonitor,enabled:req.enabled,
    course_id:req.enabled?req.course_id:'',unit_id:req.enabled?req.unit_id:''};
  case 'ucampus.socket.diagnose':return {transport:'legacy_socketio_v3',handshake:'namespace_joined',
    learning_events_sent:0,progress_verified:false,ai5_compatible:null};
  case 'zhidao.zhs.settings.get':return {...zhsSettings};
  case 'zhidao.zhs.settings.save':return {...req.settings};
  case 'zhidao.course.detail':{
    const item=platforms.find(x=>x.key==='zhidao');
    return {course_key:req.course_key,title:item.title,course_type:'shared',verified:false,stale:false,
      verified_at:null,done:0,total:0,percent:null,items:[]};
  }
  case 'zhidao.progress.verify':return {courses:[course(platforms[0])],incomplete:false,fetched_at:null};
  case 'yuketang.scope.get':return {classroom_id:'123456',university_id:'789',has_session:true,has_sign:true};
  case 'yuketang.settings.get':return {...yktSettings};
  case 'yuketang.settings.save':return {...req.settings};
  case 'yuketang.session.marker':return {marker:'b'.repeat(64)};
  case 'yuketang.course.detail':return {course_id:req.course_id,offset:req.offset,total:0,next_offset:null,items:[]};
  case 'videos.list':return [];
  case 'xuexitong.settings.get':return {...xxtSettings};
  case 'xuexitong.settings.save':return {...req.settings};
  case 'xuexitong.heartbeat.status':return {ok:true,running:false,paused:false,run_id:'',
    course_key:req.course_id||'',config:{speed:1,jobs:2,instant_complete:false,randomize_interval:false},
    task_count:0,tasks:[],heartbeats:{sent:0,server_confirmed:0},
    queue_controls:{pause:false,resume:false,stop:false}};
  case 'xuexitong.heartbeat.logs':return [];
  case 'xuexitong.chapters.list':return [{id:'chapter-1',title:'第一章 · 基础内容',completed:false,locked:false}];
  case 'xuexitong.chapter.tasks':return [{id:'video:job-1',type:'video',title:'章节导学视频',chapter_id:'chapter-1',completed:false}];
  default:return {};
 }
}
function legacyStatus(platform){
 return {platform,state:'idle',exit_code:null,run_id:null,course_id:null,zhs_progress:null,zhs_stale:false};
}
(async()=>{
 fs.mkdirSync(output,{recursive:true});
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 const browser=await chromium.launch({headless:true,...(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH}:{})});
 const errors=[];
 try{
  for(const width of [1280,720]){
   const height=width===1280?720:900;
   const context=await browser.newContext({viewport:{width,height},deviceScaleFactor:1.5,
     colorScheme:'light',reducedMotion:'reduce'});
   await context.addInitScript(()=>{
     const testPlatforms=[
       {key:'zhidao',courseId:'a'.repeat(64),title:'视觉验收样例 · 知到'},
       {key:'yuketang',courseId:'yk-visual-001',title:'视觉验收样例 · 雨课堂'},
       {key:'xuexitong',courseId:'xxt-visual-001',title:'视觉验收样例 · 学习通'},
       {key:'ucampus',courseId:'uc-visual-001',title:'视觉验收样例 · U校园'}
     ];
     const syntheticCourse=platform=>({platform:platform.key,course_id:platform.courseId,title:platform.title,
       progress_percent:null,course_type:platform.key==='zhidao'?'shared':null,
       stale:false,progress_evidence:null,verified_at:null});
     const zhs={speed:1.5,speed_cap:2,limit_minutes:0,learn_optional:false,max_videos:0,
       stop_on_error:false,concurrency:2,parallel_mode:'chapters',completion_threshold:null};
     const ykt={video_speed:1.5,heartbeat_interval:5,max_concurrent_videos:3,completion_threshold:90,
       skip_completed:true,use_concurrent:true,test_mode:false,test_video_count:5,auto_richtext:false,
       debug:false,richtext_stay_seconds:3,richtext_skip_delay:1};
     const xxt={playback_speed:1,concurrency:2,skip_completed:true,verify_after_run:true};
     const monitor={enabled:false,course_id:'',unit_id:'',state:'idle',checked_at:'',total:0,passed:0,unknown:0};
     let xxtRun="idle", xxtPlatformSeconds=null, xxtCourseProgress={completed:34,total:96};
     window.showXxtCourseProgress=show=>{xxtCourseProgress=show?{completed:34,total:96}:null;};
     window.setXxtPlatformSeconds=seconds=>{xxtPlatformSeconds=seconds;};
     window.advanceXxtFixture=(withDuration=true)=>{xxtRun=withDuration?"running":"running-no-duration";};
     function data(req){
       const platform=testPlatforms.find(item=>item.key===req.platform);
       switch(req.operation){
         case 'platform.status':return testPlatforms.map(item=>({platform:item.key,connected:true,message:'视觉验收样例'}));
         case 'courses.list':{
           if(!platform)return [];
           const first=syntheticCourse(platform);
           return platform.key==='ucampus'?[first,...Array.from({length:20},(_,i)=>({
             ...first,course_id:'uc-visual-extra-'+i,title:'长课程目录验收样例 '+i
           }))]:[first];
         }
         case 'ping':return {ok:true};
         case 'updates.check':return {release:null};
         case 'updates.changelog':return {entries:[]};
         case 'updates.settings.get':return {channel:'stable',mode:'notify',source:'auto',fallback:true};
         case 'updates.settings.save':return req.settings;
         case 'ucampus.monitor.tick':case 'ucampus.monitor.status':return {...monitor};
         case 'ucampus.units.list':return [{id:'unit-1',title:'第一单元 · 基础知识',completed:null}];
         case 'ucampus.unit.tasks':return [{id:'task-1',unit_id:'unit-1',title:'单元任务 · 只读样例',type:'task',required:true,completed:null}];
         case 'ucampus.progress.verify':return {course_id:req.course_id,unit_id:req.unit_id,
           verified_at:'2026-12-06T00:00:00.000Z',total:1,passed:0,not_passed:0,unknown:1,
           required_total:1,required_passed:0,tasks:[{id:'task-1',type:'task',required:true,completed:null}]};
         case 'ucampus.session.info':return {configured:true,variant:'classic',jwt_lifetime:'not_expired'};
         case 'ucampus.fabricated.capabilities':return {ok:true,local_generation:false,socket_transport_available:false,
           session_configured:true,official_player_required:true,activity_heartbeat:'read-only',
           completion_packet:'not-used',server_readback:'GET only',message:'visual fixture'};
         case 'ucampus.monitor.configure':return {...monitor,enabled:req.enabled,
           course_id:req.enabled?req.course_id:'',unit_id:req.enabled?req.unit_id:''};
         case 'ucampus.socket.diagnose':return {transport:'legacy_socketio_v3',handshake:'namespace_joined',
           learning_events_sent:0,progress_verified:false,ai5_compatible:null};
         case 'zhidao.zhs.settings.get':return {...zhs};
         case 'zhidao.zhs.settings.save':return {...req.settings};
         case 'zhidao.course.detail':return {course_key:req.course_key,title:'视觉验收样例 · 知到',
           course_type:'shared',verified:false,stale:false,verified_at:null,done:0,total:1,percent:null,
           items:[{name:'第一节 · 导学',theme:'基础概念',knowledge_id:1001,chapter_id:1,
             chapter_name:'第一章 · 导论',duration_seconds:600,studied_seconds:120,server_completed:false}]};
         case 'zhidao.progress.verify':return {courses:[syntheticCourse(testPlatforms[0])],incomplete:false,fetched_at:null};
         case 'yuketang.scope.get':return {classroom_id:'123456',university_id:'789',has_session:true,has_sign:true};
         case 'yuketang.settings.get':return {...ykt};
         case 'yuketang.settings.save':return {...req.settings};
         case 'yuketang.session.marker':return {marker:'b'.repeat(64)};
         case 'yuketang.course.detail':return {course_id:req.course_id,offset:req.offset,total:1,next_offset:null,
           items:[{id:'video-1',name:'导学视频',chapter:'第一章 · 导论',progress_percent:null,
             server_completed:null,last_point_seconds:null,duration_seconds:600,verified_at:null}]};
         case 'videos.list':return [];
         case 'xuexitong.settings.get':return {...xxt};
         case 'xuexitong.settings.save':return {...req.settings};
         case 'xuexitong.heartbeat.start':xxtRun="preparing";return {ok:true,run_id:"layout-fixture"};
         case 'xuexitong.heartbeat.pause':xxtRun="paused";return {ok:true};
         case 'xuexitong.heartbeat.resume':xxtRun="resumed";return {ok:true};
         case 'xuexitong.heartbeat.stop':xxtRun="stopped";return {ok:true};
         case 'xuexitong.heartbeat.status':{
           const course_key=req.course_id||"";
           const stopped=xxtRun==="stopped", running=xxtRun!=="idle"&&!stopped,
             preparing=xxtRun==="preparing", paused=xxtRun==="paused",
             active=["running","running-no-duration","paused","resumed"].includes(xxtRun);
           const run_id=running||stopped?"layout-fixture":"";
           return {ok:true,running,preparing,paused,run_id,course_key,
             config:{speed:1,jobs:2,instant_complete:false,randomize_interval:false},
             task_count:active||stopped?1:0,tasks:active||stopped?[{task_id:course_key+":chapter-1:object-1:job-1",chapter_id:"chapter-1",
               title:"章节导学视频",chapter:"第一章 · 基础内容",course_key,run_id,server_play_time:xxtPlatformSeconds,state:stopped?"stopped":paused?"paused":"running",playing_time:stopped?336:paused?120:xxtRun==="resumed"?90:240,duration:stopped?800:xxtRun==="running-no-duration"?0:600,sent_count:stopped?0:1}]:[],
             heartbeats:{sent:active?1:0,server_confirmed:0},queue_controls:{pause:active&&!paused,resume:paused,stop:running}};
         }
         case 'xuexitong.heartbeat.logs':return [];
         case 'xuexitong.chapters.list':if(!req.include_progress)throw Error('course progress flag absent');return {progress:xxtCourseProgress,chapters:[
           {id:'chapter-1',title:'第一章 · 基础内容',group:'制图标准与规范',completed:false,locked:false,completion_status:false},
           {id:'chapter-2',title:'第二章 · 完成样例',group:'已学示例单元',completed:true,locked:false},
           {id:'chapter-3',title:'第三章 · 未解锁样例',completed:false,locked:true},
           {id:'chapter-4',title:'第四章 · 待核验样例',group:'投影基础知识',completed:false,locked:false,completion_status:null}]};
         case 'xuexitong.chapter.tasks':return [{id:'video:job-1',type:'video',title:'章节导学视频',chapter_id:'chapter-1',completed:false}];
         default:return {};
       }
     }
     window.__TAURI_INTERNALS__={
       invoke:async(command,args={})=>{
         if(command==='studyflow_consent_status')return {accepted:true};
         if(command==='studyflow_consent_accept')return {accepted:true};
         if(command==='plugin:app|version')return '0.1.1-rc.68';
         if(command==='zhidao_player_status')return {state:'idle',courseKey:null,runId:null,exitCode:null};
         if(command==='legacy_status')return legacy(args.platform);
         if(command==='legacy_start'||command==='legacy_stop')return legacy(args.platform);
         if(command==='bridge_request'){
           const request=args.request||{};
           return {id:request.id,ok:true,data:data(request)};
         }
         return null;
       }
     };
     function legacy(platform){return {platform,state:'idle',exit_code:null,run_id:null,
       course_id:null,zhs_progress:null,zhs_stale:false};}
     localStorage.setItem('studyflow.appearance.v2','light');
     localStorage.setItem('studyflow.version.last-seen.v1','0.1.1-rc.68');
   });
   const page=await context.newPage();
   page.on('pageerror',error=>errors.push(error.message));
   await page.goto('http://127.0.0.1:'+server.address().port,{waitUntil:'networkidle'});
   await page.waitForSelector('.sf-workspace-header');
   await page.waitForFunction(()=>document.querySelector('.sf-platform-nav')!==null);
   await page.keyboard.press('Control+k');
   const palette=page.getByRole('dialog',{name:'快捷指令面板'});
   await palette.getByRole('combobox').fill('全平台连接检测');
   await palette.getByRole('option',{name:/全平台连接检测/}).click();
   await palette.waitFor({state:'detached'});
   await page.keyboard.press('Control+k');
   await palette.getByRole('combobox').fill('视觉验收样例 · U校园');
   await palette.getByRole('option',{name:/视觉验收样例 · U校园/}).click();
   await page.locator('.sf-course-workspace').getByRole('heading',{name:'视觉验收样例 · U校园',exact:true}).waitFor();
   await page.getByRole('button',{name:'总览与并发',exact:true}).click();
   for(const provider of platforms){
     const nav=page.locator('.sf-platform-nav').getByRole('button',{name:provider.label,exact:true});
     await nav.click();
     await page.locator('.sf-platform-workspace-2030').waitFor({state:'visible'});
     const footer=page.locator('.sf-session-footer');
     await footer.waitFor({state:'visible'});
     assert.equal(await footer.getByText('已登录',{exact:true}).count(),1);
     assert.equal(await footer.getByText('会话已验证',{exact:true}).count(),1);
     const layout=await footer.evaluate(e=>{
       const status=e.querySelector('.sf-session-status'),actions=e.querySelector('.sf-session-actions');
       const buttons=[...actions.querySelectorAll('button')],pane=e.closest('.sf-master-pane');
       const paneStyle=getComputedStyle(pane),paneBounds=pane.getBoundingClientRect(),footerBounds=e.getBoundingClientRect();
       return {paneWidth:paneBounds.width,paneHeight:paneBounds.height,
         footerBottomGap:paneBounds.bottom-footerBounds.bottom,
         expectedBottomGap:parseFloat(paneStyle.paddingBottom)+parseFloat(paneStyle.borderBottomWidth),
         vertical:getComputedStyle(e).flexDirection,
         statusBottom:status.getBoundingClientRect().bottom,actionTop:actions.getBoundingClientRect().top,
         fits:e.scrollWidth<=e.clientWidth+1&&actions.scrollWidth<=actions.clientWidth+1,
         nowrap:buttons.every(b=>getComputedStyle(b).whiteSpace==='nowrap'),
         sameRow:Math.abs(buttons[0].getBoundingClientRect().top-buttons[1].getBoundingClientRect().top)<1};
     });
     assert.equal(layout.vertical,'column');
     assert.ok(layout.actionTop>=layout.statusBottom+7&&layout.fits&&layout.nowrap&&layout.sameRow,
       provider.label+' session footer fits on two rows without button wrapping');
     if(width>=1024){
       assert.ok(layout.paneWidth>=224&&layout.paneWidth<=298,'Desktop master pane stays bounded on desktop');
       assert.ok(layout.paneHeight>0&&layout.paneHeight<=height-80,'Desktop master pane stays within available viewport height');
       assert.ok(Math.abs(layout.footerBottomGap-layout.expectedBottomGap)<2,
         'Account footer stays pinned to the bottom padding of the master pane');
       const buttonBounds=await footer.getByRole('button',{name:'退出登录'}).boundingBox();
       assert.ok(buttonBounds.y>=0&&buttonBounds.y+buttonBounds.height<=height,'Account actions remain visible at 720px height');
       await page.locator('.sf-course-workspace').getByRole('heading',{name:provider.title,exact:true}).waitFor();
       if(provider.key==='ucampus'){
         const list=page.locator('.sf-master-course-groups');
         assert.equal(await list.evaluate(e=>e.scrollHeight>e.clientHeight&&getComputedStyle(e).overflowY==='auto'),true);
         await list.evaluate(e=>{e.scrollTop=e.scrollHeight;});
         assert.ok(await list.evaluate(e=>e.scrollTop>0),'The long course list scrolls independently');
         assert.deepEqual(await footer.getByRole('button',{name:'退出登录'}).boundingBox(),buttonBounds);
         await list.evaluate(e=>{e.scrollTop=0;});
       }
     }else{
       assert.equal(await page.locator('.sf-course-workspace').count(),0,'Narrow platform entry keeps the course list visible');
     }
     await page.screenshot({animations:'disabled',path:path.join(output,'provider-session-'+provider.key+'-'+width+'.png')});
     const courseButton=page.getByRole('button',{name:'打开课程 '+provider.title,exact:true});
     await courseButton.waitFor({state:'visible',timeout:10000});
     await courseButton.click();
     await page.locator('.sf-course-workspace').waitFor({state:'visible'});
     const settingsButton=page.getByRole('button',{name:provider.key==='ucampus'?'本课监控':'本课设置',exact:true});
     await settingsButton.click();
     const drawer=page.locator('.sf-course-settings-drawer');
     await drawer.waitFor({state:'visible',timeout:10000});
     assert.equal(await drawer.getByRole('heading',{name:provider.key==='ucampus'?'本课监控':'本课设置'}).count(),1,
       provider.label+' opens its course-scoped 2.0.30 drawer');
     if(provider.key==='zhidao'){
       for(const label of ['1 路','2 路','3 路','跨章节并行','单章内并行'])
         assert.equal(await drawer.getByRole('button',{name:label,exact:true}).count(),1,
           'ZHS prototype control: '+label);
       assert.equal(await drawer.locator('input[type="range"]').count(),1,'ZHS request speed uses a range slider');
       const presets=drawer.getByRole('group',{name:'参数快捷预设'});
       await presets.getByRole('button',{name:'平衡效率',exact:true}).waitFor();
       assert.equal(await presets.getByRole('button',{name:'平衡效率',exact:true}).getAttribute('aria-pressed'),'true');
       await page.screenshot({animations:'disabled',
         path:path.join(output,'course-parameters-zhidao-main-'+width+'.png')});
       assert.equal(await drawer.locator('.sf-settings-modal-navigation').count(),0,'ZHS settings use one continuous prototype drawer');
       assert.equal(await drawer.locator('summary').filter({hasText:'课程范围与资源选择'}).count(),1);
       assert.equal(await drawer.locator('summary').filter({hasText:'高级参数与播放器设置'}).count(),1);
       await drawer.locator('summary').filter({hasText:'课程范围与资源选择'}).click();
       assert.equal(await drawer.getByText('本次选择的资源类型',{exact:true}).count(),1,'course scope remains available inside the same drawer');
       await drawer.locator('summary').filter({hasText:'高级参数与播放器设置'}).click();
       assert.equal(await drawer.getByText('高级运行限制',{exact:true}).count(),1,'advanced controls remain collapsed until requested');
       assert.equal(await drawer.locator('summary').filter({hasText:'高级运行限制'}).evaluate(element=>element.parentElement.open),false,
         'the advanced limits accordion stays folded until explicitly expanded');
     }else if(provider.key==='yuketang'){
       const scenePresets=drawer.locator('.sf-course-quick-presets');
       for(const label of ['保守稳妥','平衡效率','自定义'])
         assert.equal(await scenePresets.getByRole('button',{name:label,exact:true}).count(),1,
           'Yuketang scene preset: '+label);
       for(const label of ['1×','1.5×','2×'])
         assert.equal(await drawer.getByRole('button',{name:label,exact:true}).count(),1,
           'Yuketang speed shortcut: '+label);
       assert.equal(await drawer.getByRole('group',{name:'当前课堂执行阈值'}).count(),1);
       const numberInputs=drawer.locator('.sf-course-setting-number');
       assert.equal(await numberInputs.count(),2,'Yuketang numeric overrides use the shared prototype control style');
       assert.equal(await numberInputs.first().evaluate(element=>getComputedStyle(element).borderRadius),'7px');
     }else if(provider.key==='xuexitong'){
       assert.equal(await drawer.locator('input[type="range"]').count(),1,'Xuexitong playback speed uses a range slider');
       for(const label of ['1 路','2 路','3 路','4 路','仅视频','仅音频'])
         assert.equal(await drawer.getByRole('button',{name:label,exact:true}).count(),1,
           'Xuexitong prototype control: '+label);
       assert.equal(await drawer.getByText('跳过服务器确认已完成的任务',{exact:true}).count(),1);
       assert.equal(await drawer.getByText('任务结束后自动核验',{exact:true}).count(),1);
     }else{
       assert.equal(await drawer.getByText('只读监控模式',{exact:true}).count(),1);
       assert.equal(await drawer.getByText('服务器确认进度',{exact:true}).count(),1);
       assert.equal(await drawer.locator('input,select,textarea').count(),0,
         'UCampus monitoring stays read-only; no fabricated editable parameters');
     }
     await page.mouse.move(0,0);
     await page.screenshot({animations:'disabled',
       path:path.join(output,'course-parameters-'+provider.key+'-'+width+'.png')});
     await page.keyboard.press('Escape');
     await drawer.waitFor({state:'detached',timeout:5000});
     assert.equal(await page.locator('[aria-modal="true"]').count(),0,'Closing the course drawer releases the modal lock');

     const chapterTitles={zhidao:'第一节 · 导学',yuketang:'导学视频',
       xuexitong:'章节导学视频',ucampus:'单元任务 · 只读样例'};
     if(provider.key==='xuexitong'){
       const catalog=page.locator('.sf-xxt-catalog');
       const filters=catalog.getByRole('group',{name:'筛选学习状态'});
       const search=catalog.getByRole('searchbox',{name:'筛选章节与学习内容'});
       const all=filters.getByRole('button',{name:'全部 4',exact:true});
       await all.waitFor();
       const refreshCatalog=catalog.getByRole('button',{name:'刷新章节',exact:true});
       await page.evaluate(()=>window.showXxtCourseProgress(false));
       await refreshCatalog.click();
       await all.waitFor();
       assert.equal(await page.locator('.sf-course-progress-evidence').count(),0,
         'No official header means no horizontal bar; known chapter data is still usable');
       await page.evaluate(()=>window.showXxtCourseProgress(true));
       await refreshCatalog.click();
       await page.getByText('34/96 任务点',{exact:true}).waitFor();
       assert.equal(await all.locator('span').isVisible(),false,'Prototype tabs keep the counts accessible without visible badges');
       for(const [label,count,title] of [['未完成',1,'第一章'],['已完成',1,'第二章'],['未核验',1,'第四章']]){
         await filters.getByRole('button',{name:label+' '+count,exact:true}).click();
         const rows=catalog.locator('.sf-record-chapter');
         assert.equal(await rows.count(),1);
         assert.match(await rows.first().innerText(),new RegExp(title));
       }
       await search.fill('完成样例');
       assert.equal(await filters.getByRole('button',{name:'全部 1',exact:true}).count(),1,
         'Counts reflect the chapter search across all filters');
       await search.fill('');
       await catalog.getByRole('button',{name:'第一章 · 基础内容：查看任务点',exact:true}).count().then(n=>assert.equal(n,0));
       await filters.getByRole('button',{name:'未完成 1',exact:true}).click();
       await page.locator('.sf-course-header-run-slot').getByRole('button',{name:'启动本课',exact:true}).click();
       await page.getByText('正在读取任务',{exact:true}).waitFor();
       assert.equal(await page.locator('.sf-xxt-runtime details[open]').count(),0);
       assert.equal(await page.locator('.sf-xxt-catalog [role="progressbar"]').count(),0);
       await all.click();
       await page.evaluate(()=>window.advanceXxtFixture(false));
       const spinner=page.locator('.sf-xxt-catalog .sf-activity-ring-spinner');
       await spinner.waitFor({timeout:8000});
       assert.equal(await page.locator('.sf-xxt-catalog [data-runtime-state] [role=progressbar][aria-valuenow]').count(),0);
       assert.equal(await spinner.evaluate(el=>getComputedStyle(el).animationName),'none',
         'Reduced motion shows the indeterminate ring without animation');
       await page.emulateMedia({reducedMotion:'no-preference'});
       assert.equal(await spinner.evaluate(el=>getComputedStyle(el).animationName),'sf-activity-ring-spin');
       await page.emulateMedia({reducedMotion:'reduce'});
       await page.evaluate(()=>window.advanceXxtFixture());
       const ring=page.locator('.sf-xxt-catalog [role=progressbar][aria-label="章节导学视频 · 本机任务进度"]');
       await ring.waitFor({timeout:8000});
       assert.equal(await page.getByRole('button',{name:/本机任务进度40%/}).count(),1);
       assert.equal(await ring.getAttribute('aria-valuenow'),'40');
       const chapterToggle=page.locator('.sf-xxt-catalog').getByRole('button',{name:/第一章 · 基础内容：查看任务点/});
       const chapterRow=page.locator('.sf-xxt-catalog .sf-record-chapter').filter({hasText:'第一章 · 基础内容'});
       assert.equal(await chapterRow.getAttribute('data-runtime-state'),'running');
       assert.notEqual(await chapterRow.locator(':scope > button').evaluate(node=>getComputedStyle(node).backgroundColor),'rgba(0, 0, 0, 0)');
       await page.locator('.sf-course-context-meta').getByText('1 路运行中',{exact:true}).waitFor({timeout:2000});
       assert.match(await catalog.locator('.sf-record-chapter').first().innerText(),/正在运行/);
       await filters.getByRole('button',{name:'未完成 1',exact:true}).click();
       assert.equal(await catalog.locator('.sf-record-chapter').count(),1);
       assert.equal(await ring.getAttribute('aria-valuenow'),'40','Running ring stays in the 未完成 tab');
       await filters.getByRole('button',{name:'未核验 1',exact:true}).click();
       assert.match(await catalog.locator('.sf-record-chapter').first().innerText(),/第四章/);
       await catalog.getByRole('button',{name:'查看运行章节',exact:true}).click();
       assert.equal(await ring.getAttribute('aria-valuenow'),'40');
       const courseTrack=page.locator('.sf-course-progress-evidence .sf-track');
       assert.equal(await page.locator('.sf-course-workspace .sf-track').count(),1,'Only the course-level horizontal track is drawn');
       assert.match(await courseTrack.getAttribute('aria-label'),/平台任务点进度 35/);
       assert.equal(await page.getByText('34/96 任务点',{exact:true}).count(),1);
       assert.equal(await page.getByText('平台已读取',{exact:true}).count(),1);
       await chapterToggle.click();
       await chapterRow.locator(':scope > button').focus();
       await chapterRow.locator(':scope > button').evaluate(node=>{window.originalXxtToggle=node;});
       await page.evaluate(()=>window.setXxtPlatformSeconds(180));
       await page.waitForTimeout(2300);
       assert.match(await courseTrack.getAttribute('aria-label'),/平台任务点进度 35/,
          'Reading single-task progress does not change the course-level progress track');
       assert.equal(await page.evaluate(()=>document.activeElement===window.originalXxtToggle),true,
         'A new progress snapshot must not steal chapter focus');
       assert.equal(await page.evaluate(()=>window.originalXxtToggle.getAttribute('aria-expanded')),'true',
         'A new progress snapshot must preserve the expanded chapter');
       await page.locator('.sf-xxt-catalog').getByRole('button',{name:/第一章 · 基础内容：收起任务点/}).click();
       await page.evaluate(()=>window.setXxtPlatformSeconds(null));
       assert.equal(await page.locator('.sf-xxt-runtime .sf-course-runtime-row').count(),0);
       assert.equal(await page.getByText('运行详情与任务记录',{exact:false}).count(),0);
       await page.getByRole('button',{name:'日志与诊断',exact:true}).click();
       const diagnostics=page.getByRole('region',{name:'学习通运行诊断'});
       await diagnostics.getByRole('button',{name:'刷新运行状态',exact:true}).waitFor();
       await diagnostics.getByRole('table',{name:'心跳任务状态',exact:true}).waitFor();
       await page.keyboard.press('Escape');
       await diagnostics.waitFor({state:'detached'});
       await page.mouse.move(0,0);
       await page.screenshot({animations:'disabled',path:path.join(output,'course-live-xuexitong-'+width+'.png')});
       await page.locator('.sf-xxt-catalog').getByRole('button',{name:/第一章 · 基础内容：查看任务点/}).click();
       const taskRing=page.locator('.sf-xxt-task-item').getByRole('progressbar',{name:'章节导学视频 · 本机任务进度'});
       await taskRing.waitFor({timeout:8000});
       assert.equal(await taskRing.getAttribute('aria-valuenow'),'40');
       assert.equal(await ring.count(),1,'The chapter proxy is replaced by the precise task ring');
       const runControls=page.locator('.sf-course-header-run-slot');
       await runControls.getByRole('button',{name:'暂停本课',exact:true}).click();
       await runControls.getByRole('button',{name:'继续本课',exact:true}).waitFor();
       assert.equal(await taskRing.getAttribute('aria-valuenow'),'40','Pausing must not move the video ring backward');
       await chapterRow.and(catalog.locator('[data-runtime-state=paused]')).waitFor({timeout:8000});
       await runControls.getByRole('button',{name:'继续本课',exact:true}).click();
       await runControls.getByRole('button',{name:'暂停本课',exact:true}).waitFor();
       assert.equal(await taskRing.getAttribute('aria-valuenow'),'40','Resuming keeps the last local reading for the same run');
       await page.locator('.sf-xxt-catalog').getByRole('button',{name:/第一章 · 基础内容：收起任务点/}).click();
       await page.locator('.sf-course-header-run-slot').getByRole('button',{name:'停止本课',exact:true}).click();
       await page.locator('.sf-xxt-catalog [data-runtime-state]').waitFor({state:'hidden'});
       await all.click();
       await page.getByRole('button',{name:/本机任务进度42%/}).waitFor();
       await page.getByRole('button',{name:'日志与诊断',exact:true}).click();
       const stoppedDetails=page.getByRole('region',{name:'学习通运行诊断'});
       await stoppedDetails.getByText('本机 42%',{exact:true}).waitFor();
       assert.equal(await stoppedDetails.getByText('平台 —',{exact:true}).count(),1);
       assert.equal(await stoppedDetails.getByRole('columnheader').count(),3);
       await page.screenshot({animations:'disabled',path:path.join(output,'course-stopped-diagnostics-'+width+'.png')});
       await page.keyboard.press('Escape');
       await stoppedDetails.waitFor({state:'detached'});
       await page.locator('.sf-xxt-catalog').getByRole('button',{name:/第一章 · 基础内容：查看任务点/}).click();
       const task=page.locator('.sf-xxt-catalog .sf-xxt-task-item .sf-chapter-detail-link').first();
       await task.waitFor({state:'visible',timeout:10000});
       const row=page.locator('.sf-xxt-catalog .sf-xxt-task-item').first();
       assert.equal(await row.locator('.sf-record-row-main .sf-activity-ring').count(),1,
         'The lesson uses the same compact ring slot as Zhidao');
       assert.equal(await row.getByRole('progressbar',{name:'章节导学视频 · 本机任务进度'}).getAttribute('aria-valuenow'),'42',
         'Previous local progress stays visible, without claiming server acknowledgement');
       await page.screenshot({animations:'disabled',path:path.join(output,'course-layout-xuexitong-'+width+'.png')});
       await task.click();
     }else if(provider.key==='ucampus'){
       await page.locator('.sf-xxt-catalog').getByRole('button',{name:'第一单元 · 基础知识：查看任务',exact:true}).click();
       const task=page.locator('.sf-xxt-catalog .sf-xxt-task-item .sf-chapter-detail-link').first();
       await task.waitFor({state:'visible',timeout:10000});await task.click();
     }else{
       const selector=provider.key==='zhidao'
         ?'.sf-zhidao-course-detail .sf-chapter-detail-link'
         :'.sf-ykt-course-chapters .sf-chapter-detail-link';
       const lesson=page.locator(selector).first();
       await lesson.waitFor({state:'visible',timeout:10000});
       if(provider.key==='zhidao')
         await page.screenshot({animations:'disabled',path:path.join(output,'course-layout-zhidao-'+width+'.png')});
       await lesson.click();
     }
     const chapterDrawer=page.getByRole('dialog',{name:'章节详情'});
     await chapterDrawer.waitFor({state:'visible',timeout:10000});
     assert.equal(await chapterDrawer.getByRole('heading',{name:chapterTitles[provider.key],exact:true}).count(),1,
       provider.label+' opens the shared chapter detail drawer');
     const drawerEvidence=chapterDrawer.locator('[aria-label="进度核验"]');
     assert.equal(await drawerEvidence.count(),provider.key==='xuexitong'?1:0,
       'Only the fixture with a known single-video progress shows the progress section');
     const recheckLabels={yuketang:'复核本节',xuexitong:'重新读取任务点',ucampus:'重新读取本单元'};
     if(recheckLabels[provider.key])
       assert.equal(await chapterDrawer.getByRole('button',{name:recheckLabels[provider.key],exact:true}).count(),1);
     else
       assert.equal(await chapterDrawer.getByRole('button',{name:'复核本节',exact:true}).count(),0,
         'Zhidao exposes no unsupported per-knowledge-point recheck action');
     if(provider.key==='xuexitong'){
       await chapterDrawer.getByRole('button',{name:'重新读取任务点',exact:true}).click();
       await chapterDrawer.getByText('已重新读取学习通页面。',{exact:true}).waitFor();
       assert.equal(await chapterDrawer.evaluate(dialog=>dialog.contains(document.activeElement)),true,
         'Rechecking must preserve focus within the drawer so Escape works');
     }
     await page.screenshot({animations:'disabled',
       path:path.join(output,'course-chapter-'+provider.key+'-'+width+'.png')});
     await page.keyboard.press('Escape');
     await chapterDrawer.waitFor({state:'detached',timeout:5000});
     assert.equal(await page.locator('[aria-modal="true"]').count(),0,
       'Closing the chapter drawer releases the modal lock');
   }
   assert.deepEqual(errors,[]);
   await context.close();
  }
  console.log('Course parameter drawer browser checks passed: all four platforms at 1280×720 and 720×900, 150% scale.');
 }finally{await browser.close();server.close();}
})().catch(error=>{console.error(error);server.close();process.exitCode=1;});
