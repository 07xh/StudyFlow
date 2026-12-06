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
 const browser=await chromium.launch({headless:true});const failures=[];
 try{
  for(const width of [1280,960,720]){
   const context=await browser.newContext({viewport:{width,height:900},deviceScaleFactor:1.25,colorScheme:'light',reducedMotion:'reduce'});
   await context.addInitScript(()=>localStorage.setItem('studyflow.appearance.v2','light'));
   const page=await context.newPage();page.on('pageerror',error=>failures.push(error.message));
   await page.goto('http://127.0.0.1:'+server.address().port,{waitUntil:'networkidle'});
   const header=await page.locator('.sf-workspace-header').boundingBox(),rail=await page.locator('aside.sf-floating-nav').boundingBox();
   assert.ok(header&&rail,'Unified topbar and full-height navigation must render');
   assert.ok(Math.abs(rail.y)<1&&Math.abs(rail.height-900)<2,'Sidebar must span the full application height');
   assert.ok(Math.abs(header.y)<1&&Math.abs(header.height-52)<2,'The single workspace topbar must be 52px high');
   assert.ok(header.x>=rail.x+rail.width-1,'Header must occupy the content column');
   const pageTitle=page.locator('.sf-topbar-title');
   assert.equal(await page.getByRole('button',{name:'运行状态待核验，返回学习总览'}).count(),1,
     'A browser preview must not claim that local execution is running');

   assert.equal(await page.locator('.sf-sidebar-brand-copy small').evaluate(element=>getComputedStyle(element).whiteSpace),'nowrap',
     'The compact desktop brand subtitle must stay on one line');

   assert.equal(await pageTitle.evaluate(element=>getComputedStyle(element).whiteSpace),'nowrap','Topbar page title cannot wrap into a clipped second line');
   assert.equal(await pageTitle.evaluate(element=>element.scrollWidth<=element.clientWidth+1),true,'Topbar page title must remain clipped safely at supported window widths');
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
   assert.equal(await page.locator('.sf-platform-courses').count(),1,'The selected platform opens on its course list');
   assert.equal(await page.getByRole('heading',{name:'雨课堂课程（0）',exact:true}).count(),1);
   assert.equal(await page.locator('.sf-filters,.sf-filter').count(),0,'The old global platform filter is removed');
   assert.equal(await page.locator('.sf-platform-card,.sf-platform-login,.sf-fold,.legacy-playback-panel').count(),0,
     'The full platform landing contains only the course library, not account or execution panels');
   const row=page.locator('.sf-platform-toolbar');
   const accountButton=page.getByRole('button',{name:'账号与连接',exact:true});
   assert.equal(await accountButton.count(),1,'Disconnected platforms keep one account entry point');
   assert.equal(await page.getByRole('button',{name:'平台设置',exact:true}).count(),0,
     'Platform-wide parameter settings are retired; parameters remain course-scoped');
   assert.equal(await page.locator('.sf-course-settings-action').count(),0,
     'Course parameter settings appear only after a course is selected');
   assert.equal(await page.getByRole('button',{name:'同步课程列表',exact:true}).count(),0,
     'A disconnected platform must not expose an unusable sync action');
   assert.ok((await accountButton.getAttribute('class')).includes('primary'),
     'Account connection is the primary action while disconnected');
   assert.equal(await page.getByRole('button',{name:'前往账号登录',exact:true}).count(),0,
     'The account action is not duplicated inside the empty state');
   assert.equal(await row.evaluate(element=>getComputedStyle(element).flexWrap),'wrap');
   const toolbarBox=await row.boundingBox(),emptyBox=await page.locator('.sf-platform-empty-layout').boundingBox();
   assert.ok(toolbarBox&&emptyBox,'The toolbar and empty state must both have visible geometry');
   assert.ok(Math.abs(toolbarBox.x-emptyBox.x)<1.5&&Math.abs(toolbarBox.width-emptyBox.width)<1.5,
     'The action toolbar aligns to the centered empty-state card');
   assert.ok(toolbarBox.y<emptyBox.y,'Actions precede the empty-state content');
   assert.equal(await page.locator('.sf-context-progress-strip').count(),0,
     'A platform without selectable courses must not show an empty progress overview');
   assert.equal(await page.locator('.sf-platform-split,.sf-platform-detail-stage').count(),0,
     'A zero-course page must not retain an empty master/detail split');
   assert.equal(await page.getByText('暂无真实课程数据',{exact:true}).count(),1);
   await page.getByRole('button',{name:'平台设置',exact:true}).click();
   const platformSettingsPage=page.locator('.sf-platform-settings-page');
   assert.equal(await platformNav.locator('.nav.active').count(),1,
     'Platform settings must keep one active provider item without highlighting the parent');
   assert.equal(await platformNav.getByRole('button',{name:'学习平台',exact:true}).count(),0);
   assert.equal(await platformNav.getByRole('button',{name:'雨课堂',exact:true}).getAttribute('aria-current'),'page');
   await platformSettingsPage.waitFor({state:'visible'});
   assert.equal(await page.locator('[aria-modal="true"]').count(),0,'Platform settings is a workspace route, not a modal');
   assert.equal(await page.locator('.sf-platform-courses').count(),0,'Platform settings replaces the course workspace');
   assert.equal(await page.getByRole('heading',{name:'雨课堂设置',exact:true}).count(),1);
   await page.mouse.move(0,0);
   await page.screenshot({animations:'disabled',path:path.join(output,'platform-settings-'+width+'.png'),fullPage:true});
   await page.getByRole('button',{name:'高级管理',exact:true}).click();
   assert.equal(await page.locator('.legacy-playback-panel').count(),0,
     'Advanced platform maintenance cannot mount a duplicate running player');
   assert.equal(await page.getByRole('button',{name:'打开学习任务',exact:true}).count(),1,
     'Task management is linked to the single shared task page');
   assert.equal(await page.getByRole('button',{name:'课堂范围与章节内容，展开'}).count(),1);
   await page.getByRole('button',{name:'返回雨课堂',exact:true}).click();
   assert.equal(await page.locator('.sf-platform-settings-page').count(),0);
   assert.equal(await page.locator('.sf-platform-courses').count(),1,'Returning from settings must restore the platform course list');

   const beforeScroll=await page.locator('.sf-workspace-header').boundingBox();
   await page.locator('main').evaluate(element=>{element.scrollTop=element.scrollHeight;});
   const afterScroll=await page.locator('.sf-workspace-header').boundingBox();
   assert.ok(Math.abs(beforeScroll.y-afterScroll.y)<1,'Platform status strip cannot scroll away with content');
   await page.locator('main').evaluate(element=>{element.scrollTop=0;});
   assert.equal(await page.getByRole('button',{name:'保存课堂范围',exact:true}).count(),0,
     'Platform-wide classroom configuration must not occupy the whole course landing');
   await page.mouse.move(0,0);
   await page.screenshot({animations:'disabled',path:path.join(output,'yuketang-overview-'+width+'.png'),fullPage:true});
   await page.getByRole('button',{name:'账号与连接',exact:true}).click();
   await page.locator('.sf-platform-settings-page').waitFor({state:'visible'});
   assert.equal(await page.locator('[aria-modal="true"]').count(),0);
   assert.equal(await page.locator('.sf-platform-login').getByLabel('Session ID',{exact:true}).count(),1);
   assert.equal(await page.locator('.sf-platform-login').getByLabel('课堂 ID',{exact:true}).count(),0);
   assert.equal(await page.locator('.sf-platform-login').getByText('读取章节视频',{exact:true}).count(),0);
   await page.getByRole('button',{name:'高级管理',exact:true}).click();
   await page.getByRole('button',{name:'课堂范围与章节内容，展开'}).click();
   assert.equal(await page.getByLabel('课堂 ID',{exact:true}).count(),1);
   assert.equal(await page.getByRole('button',{name:'保存课堂范围',exact:true}).count(),1,
     'Classroom scope is available after expanding the platform management section');
   assert.equal(await page.locator('.sf-ykt-worker').count(),0,'No invented worker states before launch');
   assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false,'Page cannot overflow horizontally');
   await page.mouse.move(0,0);
   await page.screenshot({animations:'disabled',path:path.join(output,'yuketang-'+width+'.png'),fullPage:true});
   await page.keyboard.press('Escape');
   assert.equal(await page.locator('.sf-platform-settings-page').count(),1,
     'Escape does not dismiss a non-modal platform settings page');
   await page.getByRole('button',{name:'返回雨课堂',exact:true}).click();
   assert.equal(await page.locator('.sf-platform-settings-page').count(),0);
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
     await page.locator('.sf-platform-workspace-2030').waitFor({state:'visible'});
     assert.equal(await platformNav.locator('.nav.active').count(),1,
       provider.label+' must be the only active item in the platform navigation group');
     assert.equal(await platformNav.getByRole('button',{name:'学习平台',exact:true}).count(),0);
     assert.equal(await platformNav.getByRole('button',{name:provider.label,exact:true}).getAttribute('aria-current'),'page');
     assert.equal(await page.locator('.sf-platform-empty-layout').count(),1,
       provider.label+' without courses must use the shared centered empty layout');
     assert.equal(await page.locator('.sf-platform-split,.sf-platform-detail-stage').count(),0,
       provider.label+' without courses must not render an empty master/detail split');
     assert.equal(await page.locator('.sf-context-progress-strip').count(),0,
       provider.label+' without selectable courses must not show an empty progress overview');
     assert.equal(await page.getByText('暂无真实课程数据',{exact:true}).count(),1,
       provider.label+' must explain the honest empty-data state');
     assert.equal(await page.getByRole('button',{name:'同步课程列表',exact:true}).count(),0,
       provider.label+' must not expose sync before login');
     assert.equal(await page.getByRole('button',{name:'前往账号登录',exact:true}).count(),0,
       provider.label+' must not duplicate the top-level account action');
     assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false,
       provider.label+' workspace cannot overflow horizontally');
     if(width===1280||width===960||width===720){
       await page.mouse.move(0,0);
       await page.screenshot({animations:'disabled',
         path:path.join(output,'provider-'+provider.key+'-'+width+'.png'),fullPage:true});
     }
   }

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
  assert.deepEqual(failures,[]);console.log('Hierarchy browser smoke passed: 1280 / 960 / 720px at 125% scale.');
 }finally{await browser.close();server.close();}
})().catch(error=>{console.error(error);server.close();process.exitCode=1;});
