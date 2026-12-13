// Empty-account visual smoke. No demo courses or fake platform progress.
const {chromium}=require('playwright');
const http=require('node:http'),fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'../dist'),output=path.resolve(__dirname,'../test-artifacts');
const types={'.html':'text/html','.js':'text/javascript','.css':'text/css','.svg':'image/svg+xml'};
const server=http.createServer((req,res)=>{
 const name=path.resolve(root,'.'+new URL(req.url,'http://localhost').pathname);
 const file=name.startsWith(root+path.sep)&&fs.existsSync(name)&&fs.statSync(name).isFile()?name:path.join(root,'index.html');
 res.setHeader('Content-Type',types[path.extname(file)]??'application/octet-stream');fs.createReadStream(file).pipe(res);
});
(async()=>{
 fs.mkdirSync(output,{recursive:true});await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 const browser=await chromium.launch({headless:true,...(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH}:{})});const failures=[];
 try{
  for(const width of [1280,960,720]){
   const height=width===1280?720:900;
   const context=await browser.newContext({viewport:{width,height},deviceScaleFactor:1.5,colorScheme:'light',reducedMotion:'reduce'});
   await context.addInitScript(()=>localStorage.setItem('studyflow.appearance.v2','light'));
   const page=await context.newPage();page.on('pageerror',error=>failures.push(error.message));
   await page.goto('http://127.0.0.1:'+server.address().port,{waitUntil:'networkidle'});
   const header=await page.locator('.sf-workspace-header').boundingBox(),rail=await page.locator('aside.sf-floating-nav').boundingBox();
   assert.ok(header&&rail,'Unified topbar and full-height navigation must render');
   assert.ok(Math.abs(rail.y)<1&&Math.abs(rail.height-height)<2,'Sidebar must span the full application height');
   assert.ok(Math.abs(header.y)<1&&Math.abs(header.height-(height<=760?44:52))<2,'The single workspace topbar must be 52px high');
   assert.ok(header.x>=rail.x+rail.width-1,'Header must occupy the content column');
   const pageTitle=page.locator('.sf-topbar-title');
   assert.equal(await page.getByRole('button',{name:'运行状态待核验，返回学习总览'}).count(),1,
     'The browser preview shows an unverified state without claiming local execution is active');
   assert.equal(await page.getByText('浏览器预览不连接本地引擎',{exact:true}).count(),1,
     'The engine status card must explain the browser preview boundary');

   assert.equal(await page.locator('.sf-sidebar-brand-copy small').evaluate(element=>getComputedStyle(element).whiteSpace),'nowrap',
     'The compact desktop brand subtitle must stay on one line');

   assert.equal(await pageTitle.evaluate(element=>getComputedStyle(element).whiteSpace),'nowrap','Topbar page title cannot wrap into a clipped second line');
   assert.equal(await pageTitle.evaluate(element=>{
     const box=element.getBoundingClientRect();
     const actions=document.querySelector('.sf-header-actions').getBoundingClientRect();
     return box.width>0&&box.right<=actions.left&&getComputedStyle(element).textOverflow==='ellipsis';
   }),true,'Topbar page title must fit or be clipped before the actions');
   const search=page.locator('.sf-cmd-trigger');
   assert.equal(await search.locator('kbd').isVisible(),width>920,'Search shortcut text follows the 920px breakpoint');
   if(height<=760)assert.ok(Math.abs(rail.width-204)<2,'Short desktop viewport compacts the open sidebar');
   assert.equal(await page.locator('.sf-settings-button').count(),1,'System settings must have one navigation entry');
   assert.equal(await page.getByRole('button',{name:/关闭窗口/}).count(),1,'Custom window controls must render');
   assert.equal(await page.getByRole('button',{name:/关闭窗口/}).isDisabled(),true,'Window buttons cannot invoke native commands in browser preview');
   assert.equal(await page.getByRole('progressbar').count(),0,'Empty account cannot have percentage progress');
   assert.equal(await page.getByRole('button',{name:'课程中心',exact:true}).count(),0,'The global course center navigation is removed');
   assert.equal(await page.locator('.sf-runtime-overview-stats .sf-stat-cell').count(),4,'Home overview exposes four runtime metrics');
   assert.equal(await page.locator('.sf-platform-strip').count(),1,'Home overview uses the single-container platform strip');
   assert.equal(await page.locator('.sf-platform-strip-cell').count(),4,'The platform strip exposes four independent platform actions');
   assert.equal(await page.locator('.sf-platform-dock-card').count(),0,'The separated hero-card dock is not used on the overview');
   assert.equal(await page.getByRole('heading',{name:'正在运行',exact:true}).count(),1,'The real runtime stage is present above platform actions');
   assert.equal(await page.getByRole('heading',{name:'单平台直控',exact:true}).count(),1,'The four-platform strip is visible on the home page');
   const stripColumns=await page.locator('.sf-platform-strip').evaluate(element=>getComputedStyle(element).gridTemplateColumns.trim().split(/\s+/).length);
   assert.equal(stripColumns,width>=1280?4:width>600?2:1,'The strip follows the prototype four / two / one-column breakpoints');
   assert.equal(await page.locator('.sf-runtime-attention').count(),0,'Browser preview cannot invent desktop runtime alerts');
   await page.mouse.move(0,0);
   await page.screenshot({animations:'disabled',path:path.join(output,'home-overview-'+width+'.png'),fullPage:true});
   const platformNav=page.locator('.sf-platform-nav');
   assert.equal(await platformNav.getByText('学习平台',{exact:true}).count(),1,
     'The platform group label remains a non-interactive heading, as in the prototype');
   assert.equal(await platformNav.getByRole('button',{name:'学习平台',exact:true}).count(),0,
     'The group heading is not an extra navigation destination');
   assert.equal(await platformNav.locator('.sf-platform-list .nav.active').count(),0,
     'The overview must not highlight a provider before one is selected');
   await page.getByRole('button',{name:'总览与并发',exact:true}).click();
   await page.getByRole('button',{name:'收起侧边栏',exact:true}).first().click();
   await page.waitForFunction(()=>{
     const shell=document.querySelector('.sf-v2-shell');
     const rail=document.querySelector('aside.sf-floating-nav');
     return shell?.classList.contains('sf-sidebar-collapsed')&&Math.abs(rail.getBoundingClientRect().width-68)<2;
   },null,{timeout:3000});
   assert.equal(await page.evaluate(()=>localStorage.getItem('studyflow.nav.sidebar-collapsed')),'true');
   assert.ok(Math.abs((await page.locator('aside.sf-sidebar-shell').boundingBox()).width-68)<2);
   await page.getByRole('button',{name:'展开侧边栏',exact:true}).first().click();
   await page.waitForFunction(()=>{
     const shell=document.querySelector('.sf-desktop-2030');
     const rail=document.querySelector('aside.sf-sidebar-shell');
     return !shell?.classList.contains('sf-sidebar-collapsed')&&rail.getBoundingClientRect().width>68;
   },null,{timeout:3000});
   assert.equal(await page.evaluate(()=>localStorage.getItem('studyflow.nav.sidebar-collapsed')),'false');
   await page.keyboard.press('Control+k');
   await page.getByRole('dialog',{name:'快捷指令面板'}).waitFor();
   await page.getByRole('combobox',{name:'搜索快捷指令'}).fill('雨课堂');
   await page.keyboard.press('Enter');
   await page.getByRole('dialog',{name:'快捷指令面板'}).waitFor({state:'detached'});
   await page.getByRole('button',{name:'雨课堂',exact:true}).click();
   const auth=page.locator('.sf-auth-card');
   await auth.waitFor({state:'visible'});
   assert.equal(await auth.getByRole('heading',{name:'连接 雨课堂 账号',exact:true}).count(),1);
   assert.equal(await page.locator('.sf-platform-courses,.sf-platform-toolbar,.sf-platform-split,.sf-platform-detail-stage,.sf-context-progress-strip,.sf-session-footer').count(),0,
     'Disconnected platforms must not mount the connected course workspace');
   assert.equal(await page.getByRole('button',{name:'平台设置',exact:true}).count(),0);
   assert.equal(await page.locator('.sf-course-settings-action,.sf-platform-sync-action').count(),0);
   assert.equal(await page.getByRole('button',{name:'账号与连接',exact:true}).count(),0);
   const geometry=await auth.evaluate(element=>{
     const box=element.getBoundingClientRect(),stage=element.parentElement.getBoundingClientRect();
     return {width:box.width,center:box.x+box.width/2,stageCenter:stage.x+stage.width/2,
       fits:element.scrollWidth<=element.clientWidth+1};
   });
   assert.ok(geometry.width<=449&&Math.abs(geometry.center-geometry.stageCenter)<2&&geometry.fits,
     'The shared authentication card remains centered and bounded');
   const accountPanel=auth.locator('.sf-auth-form');
   assert.equal(await accountPanel.locator('input[type="password"]').count(),3,
     'Session, CSRF and optional Sign remain masked');
   assert.equal(await accountPanel.getByRole('button',{name:'保存并连接'}).isDisabled(),true,
     'Browser preview must not perform real authentication');
   assert.equal(await auth.getByLabel('课堂 ID',{exact:true}).isVisible(),true);
   assert.equal(await auth.getByLabel('学校 ID',{exact:true}).isVisible(),true);
   const advanced=auth.locator('details.sf-auth-extra');
   assert.equal(await advanced.count(),1);
   assert.equal(await advanced.evaluate(e=>e.open),false);
   await advanced.locator('summary').click();
   assert.equal(await advanced.evaluate(e=>e.open),true);
   assert.equal(await advanced.locator('input').isVisible(),true);
   await advanced.locator('summary').click();
   assert.equal(await advanced.evaluate(e=>e.open),false);
   assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
   await page.mouse.move(0,0);
   await page.screenshot({animations:'disabled',path:path.join(output,'yuketang-auth-'+width+'.png'),fullPage:true});

   await page.getByRole('button',{name:'运行与诊断',exact:true}).click();
   await page.locator('.sf-engine-overview').waitFor({state:'visible'});
   assert.equal(await page.locator('.sf-engine-overview-stat').count(),4,
     'Engine overview exposes four evidence-backed status metrics');
   assert.equal(await page.getByRole('heading',{name:'最近关键事件',exact:true}).count(),1,
     'Engine overview restores the prototype recent-events section');
   if(width===1280||width===960||width===720){
     await page.mouse.move(0,0);
     await page.screenshot({animations:'disabled',
       path:path.join(output,'engine-overview-'+width+'.png'),fullPage:true});
   }
   await page.getByRole('tab',{name:'运行任务',exact:true}).click();
   assert.equal(await page.locator('.sf-task-shortcuts,.sf-runtime-task').count(),0);
   await page.locator('.sf-settings-button').click();
   const settingsPage=page.locator('.sf-system-settings-page');
   await settingsPage.waitFor({state:'visible'});
   assert.equal(await page.locator('[aria-modal="true"]').count(),0,'System settings is a route, not a modal');
   assert.equal(await settingsPage.count(),1,'System settings replaces the active workspace');
   assert.equal(await page.locator('.sf-platform-courses').count(),0,'The platform workspace is not left mounted behind settings');
   const categories=page.getByRole('navigation',{name:'系统设置分类'});
   assert.equal(await categories.getByRole('button').count(),4,'The prototype four-category settings hierarchy is present');
   await categories.getByRole('button',{name:'外观与桌面',exact:true}).click();
   const themeGroup=settingsPage.getByRole('group',{name:'主题模式'});
   await themeGroup.getByRole('button',{name:'深色',exact:true}).click();
   assert.equal(await page.locator('.sf-shell.dark').count(),1,'Theme selection updates the application shell immediately');
   assert.equal(await page.locator('.sf-system-settings-page').count(),1,'Theme changes do not replace the settings route');
   await page.mouse.move(0,0);
   await page.screenshot({animations:'disabled',path:path.join(output,'settings-dark-'+width+'.png'),fullPage:true});
   await themeGroup.getByRole('button',{name:'浅色',exact:true}).click();
   assert.equal(await page.locator('.sf-shell.dark').count(),0,'Restore the light baseline so subsequent page captures are comparable with the prototype default');
   await page.keyboard.press('Escape');
   assert.equal(await settingsPage.count(),1,'Escape does not close a non-modal system settings page');
   assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);

   // Page-by-page acceptance: all provider workspaces must share the same
   // 2.0.30 frame and remain usable without inventing demo course data.
   const providers=[
     {label:'知到',key:'zhidao'},
     {label:'雨课堂',key:'yuketang'},
     {label:'学习通',key:'xuexitong'},
     {label:'U校园',key:'ucampus'}
   ];
   for(const provider of providers){
     await page.getByRole('button',{name:provider.label,exact:true}).click();
     const card=page.locator('.sf-auth-card');
     await card.waitFor({state:'visible'});
     assert.equal(await platformNav.locator('.nav.active').count(),1);
     assert.equal(await platformNav.getByRole('button',{name:provider.label,exact:true}).getAttribute('aria-current'),'page');
     assert.equal(await card.getByRole('heading',{name:'连接 '+provider.label+' 账号',exact:true}).count(),1);
     assert.equal(await page.locator('.sf-platform-courses,.sf-platform-split,.sf-platform-detail-stage,.sf-context-progress-strip,.sf-session-footer,.sf-platform-sync-action').count(),0,
       provider.label+' must not mount an authenticated workspace before verification');
     assert.equal(await card.getByRole('button',{name:'重新检测',exact:true}).isDisabled(),true);
     assert.equal(await card.getByText('浏览器预览无法进行真实认证，请使用桌面应用。',{exact:true}).count(),0);
      assert.equal(await page.locator('.sf-topbar-status,.sf-live-pill').count(),0,
        provider.label+' unconnected auth header stays free of unrelated status pills');
     assert.equal(await page.locator('.sf-sidebar-footer .sf-sidebar-update-copy small,.sf-sidebar-footer .sf-engine-status-card small').count(),0,
       provider.label+' unconnected auth sidebar hides unrelated explanatory copy');
     assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false,
       provider.label+' authentication view cannot overflow horizontally');
     assert.equal(await card.evaluate(e=>e.scrollWidth<=e.clientWidth+1),true);
     if(width===1280||width===960||width===720){
       await page.mouse.move(0,0);
       await page.screenshot({animations:'disabled',
         path:path.join(output,'provider-'+provider.key+'-'+width+'.png'),fullPage:true});
     }
   }

   // Check actual computed geometry in both themes without submitting credentials.
   async function captureAuth(provider,theme){
     await page.getByRole('button',{name:provider.label,exact:true}).click();
     const card=page.locator('.sf-auth-card');
     await card.waitFor({state:'visible'});
     const dimensions=await card.evaluate(e=>{
       const rect=n=>n.getBoundingClientRect();
       const method=e.querySelector('.sf-auth-method-bar');
       const primary=e.querySelector('.sf-auth-main-action');
       return {width:rect(e).width,method:rect(method).height,primary:rect(primary).height,
         qr:e.querySelector('.sf-auth-qr-image-area')?rect(e.querySelector('.sf-auth-qr-image-area')).width:null,
         fits:e.scrollWidth<=e.clientWidth+1,
         input:[...e.querySelectorAll('.sf-auth-fields input')].filter(n=>rect(n).height>0).map(n=>({height:rect(n).height,font:getComputedStyle(n).fontSize}))};
     });
     assert.ok(dimensions.width<=449&&dimensions.fits,provider.key+' '+theme+' card bounds');
     assert.equal(await card.locator('.sf-auth-status,.sf-auth-preview-note').count(),0,
       provider.key+' '+theme+' has no unrelated login status copy');
     if(['zhidao','xuexitong'].includes(provider.key))assert.ok(Math.abs(dimensions.qr-156)<2,provider.key+' '+theme+' QR area');
     assert.ok(Math.abs(dimensions.method-38)<2,provider.key+' '+theme+' method bar');
     assert.ok(Math.abs(dimensions.primary-42)<2,provider.key+' '+theme+' primary action');
     for(const input of dimensions.input){
       assert.ok(Math.abs(input.height-40)<2,provider.key+' '+theme+' input height');
       assert.equal(input.font,'14px',provider.key+' '+theme+' input font');
     }
     await page.screenshot({animations:'disabled',path:path.join(output,'auth-'+provider.key+'-'+theme+'-'+width+'.png'),fullPage:true});
     const methods=provider.key==='zhidao'?['Cookie 导入']:provider.key==='xuexitong'?['Cookie 会话登录']:provider.key==='ucampus'?['账号密码','手动导入']:[];
     for(const method of methods){
       await card.getByRole('button',{name:method,exact:true}).click();
       assert.equal(await card.getByRole('button',{name:method,exact:true}).getAttribute('aria-pressed'),'true');
       assert.equal(await card.locator('.sf-auth-main-action').isDisabled(),true);
       assert.equal(await card.evaluate(e=>e.scrollWidth<=e.clientWidth+1),true);
       await page.screenshot({animations:'disabled',path:path.join(output,'auth-'+provider.key+'-'+methods.indexOf(method)+'-'+theme+'-'+width+'.png'),fullPage:true});
     }
   }
   for(const provider of providers)await captureAuth(provider,'light');
   await page.locator('.sf-settings-button').click();
   await page.getByRole('navigation',{name:'系统设置分类'}).getByRole('button',{name:'外观与桌面',exact:true}).click();
   await page.getByRole('group',{name:'主题模式'}).getByRole('button',{name:'深色',exact:true}).click();
   assert.equal(await page.locator('.sf-shell.dark').count(),1);
   for(const provider of providers)await captureAuth(provider,'dark');
   await page.locator('.sf-settings-button').click();
   await page.getByRole('navigation',{name:'系统设置分类'}).getByRole('button',{name:'外观与桌面',exact:true}).click();
   await page.getByRole('group',{name:'主题模式'}).getByRole('button',{name:'浅色',exact:true}).click();

   await page.getByRole('button',{name:'运行与诊断',exact:true}).click();
   await page.getByRole('tab',{name:'执行记录',exact:true}).click();
   await page.locator('.sf-system-records').waitFor({state:'visible'});
   assert.equal(await page.getByRole('heading',{name:'执行与核验记录',exact:true}).count(),1,
     'Execution records must be a tab in the shared Engine workspace');
   assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false,
     'Execution records cannot overflow horizontally');
   if(width===1280||width===960||width===720){
     await page.mouse.move(0,0);
     await page.screenshot({animations:'disabled',
       path:path.join(output,'execution-records-'+width+'.png'),fullPage:true});
   }

   await page.getByRole('tab',{name:'操作日志',exact:true}).click();
   await page.locator('.sf-system-records').waitFor({state:'visible'});
   assert.equal(await page.getByRole('heading',{name:'本机操作记录',exact:true}).count(),1,
     'Operation logs must be a tab in the shared Engine workspace');
   assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false,
     'Operation logs cannot overflow horizontally');
   if(width===1280||width===960||width===720){
     await page.mouse.move(0,0);
     await page.screenshot({animations:'disabled',
       path:path.join(output,'operation-logs-'+width+'.png'),fullPage:true});
   }

   await page.getByRole('button',{name:'题库中心',exact:true}).click();
   await page.locator('.sf-qb-hub').waitFor({state:'visible'});
   assert.equal(await page.getByText('题库中心仅在 Windows EXE 中可用。',{exact:true}).count(),1,
     'Browser preview must state the real desktop-only boundary instead of showing fake token data');
   assert.equal(await page.locator('.sf-qb-unavailable-card').count(),1,
     'Browser preview explains the desktop-only boundary in a styled empty state');
   assert.equal(await page.locator('.sf-qb-overview').count(),0,
     'Browser preview does not invent local Token metrics');
   assert.equal(await page.locator('[aria-modal="true"]').count(),0,
     'Question bank landing must not open an unrelated settings modal');
   assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false,
     'Question bank landing cannot overflow horizontally');
   if(width===1280||width===960||width===720){
     await page.mouse.move(0,0);
     await page.screenshot({animations:'disabled',
       path:path.join(output,'question-bank-'+width+'.png'),fullPage:true});
   }


   // A clearly labeled local event fixture is injected only into this isolated
   // Playwright context to exercise the destructive-confirmation visual state.
   // It is not production data and never represents a platform progress value.
   await page.evaluate(()=>{
     localStorage.setItem("studyflow.activity.v1",JSON.stringify([{
       id:"visual-acceptance-only",
       at:"2026-12-05T12:00:00.000Z",
       platform:"雨课堂",
       action:"视觉验收示例",
       result:"warning",
       detail:"仅用于自动化视觉验收，不代表真实平台状态。"
     }]));
   });
   await page.evaluate(()=>localStorage.setItem("studyflow.notifications.v1",JSON.stringify({readIds:[],dismissedIds:[]})));
   await page.reload({waitUntil:'networkidle'});
   await page.getByRole('button',{name:/通知中心/}).click();
   const notificationPanel=page.locator('.sf-notification-panel');
   await notificationPanel.waitFor({state:'visible'});
   assert.equal(await notificationPanel.getByText('视觉验收示例',{exact:true}).count(),1,
     'The real local activity event must appear in the notification center');
   await notificationPanel.getByRole('button',{name:'重要',exact:true}).click();
   assert.equal(await notificationPanel.getByText('视觉验收示例',{exact:true}).count(),1,
     'Warning events belong to the important filter');
   await notificationPanel.getByRole('button',{name:'全部已读',exact:true}).click();
   await page.locator('.sf-topbar-notice-count').waitFor({state:'detached'});
   assert.equal(await page.locator('.sf-topbar-notice-count').count(),0,
     'Mark all read clears the unread count');
   await notificationPanel.getByRole('button',{name:'已读',exact:true}).click();
   assert.equal(await notificationPanel.getByText('视觉验收示例',{exact:true}).count(),1,
     'The read filter shows the event after it has been marked read');
   await notificationPanel.getByRole('button',{name:'清空',exact:true}).click();
   assert.equal(await notificationPanel.getByText('视觉验收示例',{exact:true}).count(),0,
     'Clearing notifications hides them from this view');
   await page.locator('.sf-topbar-notices > button').click();
   await page.getByRole('button',{name:'运行与诊断',exact:true}).click();
   await page.getByRole('tab',{name:'操作日志',exact:true}).click();
   assert.equal(await page.getByText('视觉验收示例',{exact:true}).count(),1,
     'Clearing notifications must preserve the underlying operation log');
   await page.getByRole('button',{name:'清空记录',exact:true}).click();
   const clearDialog=page.getByRole('alertdialog',{name:'清空本机操作记录？'});
   await clearDialog.waitFor({state:'visible'});
   assert.equal(await clearDialog.getAttribute('aria-modal'),'true',
     'Destructive confirmation must use a modal alert dialog');
   await page.waitForFunction(()=>document.activeElement?.textContent?.trim()==='取消',
     null,{timeout:3000});
   assert.equal(await clearDialog.getByRole('button',{name:'清空记录',exact:true}).isDisabled(),false);
   if(width===1280||width===960||width===720){
     await page.mouse.move(0,0);
     await page.screenshot({animations:'disabled',
       path:path.join(output,'confirm-clear-logs-'+width+'.png'),fullPage:true});
   }
   await page.keyboard.press('Escape');
   await clearDialog.waitFor({state:'detached'});
   assert.equal(await page.locator('[aria-modal="true"]').count(),0,
     'Escape closes the non-busy destructive confirmation and releases the modal lock');

   await context.close();
  }
  assert.deepEqual(failures,[]);console.log('Hierarchy browser smoke passed: 1280×720 / 960×900 / 720×900 at 150% scale.');
 }finally{await browser.close();server.close();}
})().catch(error=>{console.error(error);server.close();process.exitCode=1;});
