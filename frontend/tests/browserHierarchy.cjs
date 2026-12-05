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
   const sidebar=page.locator('#sidebar');
   const header=page.locator('.sf-prototype-topbar');
   const navigate=async(name)=>{
    if(width<1024)await page.getByRole('button',{name:'打开菜单',exact:true}).click();
    await sidebar.getByRole('button',{name,exact:true}).click();
    if(width<1024)assert.equal(await sidebar.evaluate(element=>element.classList.contains('is-mobile-open')),false);
   };
   assert.equal(await page.locator('#app-shell > #sidebar').count(),1,'Original prototype sidebar is a sibling of the workspace');
   assert.equal(await page.locator('#app-shell > main > .sf-prototype-topbar').count(),1,'Original prototype topbar is inside the workspace');
   assert.equal(await page.locator('.sf-floating-nav,.sf-workspace-header,.sf-page-heading').count(),0,'Legacy LightC chrome and duplicate page heading are removed');
   assert.equal(await page.getByRole('heading',{level:1}).count(),1,'A single page title is rendered in the topbar');
   assert.equal(await sidebar.locator('button[aria-label="应用设置"]').count(),1,'Global settings belongs to the prototype sidebar');
   assert.equal(await page.locator('.sf-prototype-nativebar').count(),0,'Browser preview does not render native window controls');
   if(width>=1024){
    const rail=await sidebar.boundingBox(),top=await header.boundingBox();
    assert.ok(rail&&top);
    assert.equal(Math.round(rail.width),248,'Desktop sidebar uses original 248px geometry');
    assert.ok(top.x>=rail.x+rail.width-1&&Math.abs(top.y-rail.y)<2,'Sidebar and workspace share a full-height row');
    await sidebar.getByRole('button',{name:'收起侧边栏',exact:true}).click();
    await page.waitForFunction(()=>Math.abs(document.getElementById('sidebar').getBoundingClientRect().width-68)<1);
    await sidebar.getByRole('button',{name:'展开侧边栏',exact:true}).click();
    await page.waitForFunction(()=>Math.abs(document.getElementById('sidebar').getBoundingClientRect().width-248)<1);
   }else{
    await page.getByRole('button',{name:'打开菜单',exact:true}).click();
    assert.equal(await sidebar.evaluate(element=>element.classList.contains('is-mobile-open')),true);
    await page.keyboard.press('Escape');
    assert.equal(await sidebar.evaluate(element=>element.classList.contains('is-mobile-open')),false);
   }
   assert.equal(await page.getByRole('progressbar').count(),0,'Empty account cannot have percentage progress');
   assert.equal(await page.getByRole('button',{name:'课程中心',exact:true}).count(),0,'The global course center navigation is removed');
   assert.equal(await page.locator('.sf-home-dashboard').count(),1,'The home page renders the 2.0.30 overview');
   assert.equal(await page.locator('.sf-stat-grid > .sf-stat-cell').count(),4,'The overview keeps four prototype-aligned metric cells');
   const statLabels=(await page.locator('.sf-stat-cell > .sf-meta').allTextContents()).map(label=>label.trim());
   assert.deepEqual(statLabels,['运行中','待处理异常','排队与暂停','全部课程'],'Metric order follows the approved prototype');
   const statColumns=await page.locator('.sf-stat-grid').evaluate(element=>
    getComputedStyle(element).gridTemplateColumns.split(' ').length);
   assert.equal(statColumns,width>=1024?4:2,'Metric grid follows the prototype responsive breakpoint');
   const queueCard=page.locator('.sf-stat-grid > .sf-stat-cell').nth(2);
   assert.equal(await queueCard.evaluate(element=>element.tagName),'BUTTON','The queue metric remains a shortcut even when its count is unavailable');
   assert.equal(await queueCard.locator('.sf-stat-num').innerText(),'—','Unsupported queue counts are not fabricated as zero');
   assert.match(await queueCard.getAttribute('title'),/未提供完整队列状态/);
   assert.equal(await page.locator('.sf-home-runtime-panel').count(),1,'The dashboard exposes the active task stage');
   assert.equal(await page.locator('.sf-home-runtime-panel > .flex h2').count(),1,'The running stage uses the prototype section heading');
   assert.equal(await page.locator('.sf-home-runtime-panel .sf-segment').count(),1,'The running stage uses the original segmented view selector');
   assert.equal(await page.locator('.sf-home-runtime-panel .sf-t1-stage,.sf-home-runtime-panel .sf-t1.sf-inset-list,.sf-home-runtime-panel .sf-t1.p-8').count()>=1,true,'The running stage uses prototype surface primitives');
   const cardsMode=page.getByRole('button',{name:'槽位卡片',exact:true});
   const listMode=page.getByRole('button',{name:'紧凑列表',exact:true});
   assert.equal(await cardsMode.count(),1,'The running stage exposes the prototype cards view');
   assert.equal(await listMode.count(),1,'The running stage exposes the prototype compact-list view');
   await listMode.click();
   assert.equal(await page.locator('.sf-home-runtime-panel .sf-runtime-list.is-list').count(),1,'Compact-list mode changes the real runtime list presentation');
   await cardsMode.click();
   assert.equal(await page.locator('.sf-home-runtime-panel .sf-runtime-list.is-cards').count(),1,'Cards mode restores the default presentation');
   assert.equal(await page.locator('.sf-home-dashboard > .sf-home-platform-strip .sf-platform-card').count(),0,'The overview does not use four oversized platform hero cards');
   assert.equal(await page.locator('.sf-prototype-platform-dock').count(),1,'The overview uses the prototype compact platform dock');
   assert.equal(await page.locator('.sf-prototype-platform-cell').count(),4,'The compact dock contains all four platform controls');
   const dockNames=(await page.locator('.sf-prototype-platform-main strong').allTextContents()).map(value=>value.trim());
   assert.deepEqual(dockNames,['学习通','知到','雨课堂','U校园'],'Platform dock follows the approved prototype order');
   assert.equal(await page.getByRole('heading',{name:'单平台直控',exact:true}).count(),1,'The platform section keeps the prototype heading');
   const dockColumns=await page.locator('.sf-prototype-platform-dock').evaluate(element=>
    getComputedStyle(element).gridTemplateColumns.split(' ').length);
   assert.equal(dockColumns,width>=1280?4:width>=640?2:1,'Platform dock follows the prototype responsive columns');
   assert.equal(await page.locator('.sf-home-runtime-panel.sf-t1').count(),0,'The running stage is not wrapped in an extra oversized card');
   assert.equal(await page.locator('.sf-home-live-label').count(),0,'The old live-status badge is not added to the prototype stage');
   assert.equal(await page.locator('.sf-home-dashboard > .sf-recent-section').count(),1,'The dashboard keeps the complete synchronized course roster');
   assert.equal(await page.locator('#sf-resting-courses.sf-t1').count(),1,'The remaining-course group uses the original inset surface');
   assert.equal(await page.locator('#sf-resting-courses > .border-b.sf-divider h2').count(),1,'The remaining-course section uses the original heading hierarchy');
   assert.equal(await page.getByRole('heading',{name:/排队与其余课程/}).count(),1,'The overview groups courses outside the running and attention stages');
   assert.equal(await page.locator('.sf-home-dashboard-grid').count(),0,'The prototype is not rearranged into a two-column summary/sidebar dashboard');
   await page.screenshot({path:path.join(output,'overview-'+width+'.png'),fullPage:false});
   await navigate('雨课堂');
   assert.equal(await page.locator('.sf-platform-courses').count(),1,'The selected platform opens on its course list');
   assert.equal(await page.getByRole('heading',{name:'课程列表',exact:true}).count(),1);
   assert.equal(await page.locator('.sf-filters,.sf-filter').count(),0,'The old global platform filter is removed');
   assert.equal(await page.locator('.sf-platform-card,.sf-platform-login,.sf-fold,.legacy-playback-panel').count(),0,
     'The full platform landing contains only the course library, not account or execution panels');
   const actionGroup=page.getByRole('group',{name:'平台操作'});
   assert.equal(await actionGroup.count(),1,'Platform actions live in the persistent course sidebar');
   const actionLabels=['账号与连接','平台设置','同步课程'];
   const boxes=await Promise.all(actionLabels.map(async label=>page.getByRole('button',{name:label,exact:true}).boundingBox()));
   assert.ok(boxes.every(Boolean),'All platform actions must be visible');
   assert.ok(Math.abs(boxes[0].y-boxes[1].y)<1.5,'Account and settings actions share the first row');
   assert.ok(boxes[2].y>boxes[1].y,'Sync action spans the next row for a clear primary utility');
   assert.ok(boxes[2].width>=boxes[0].width,'Sync action spans the full sidebar width');
   assert.ok(boxes[0].x<boxes[1].x,'Action order must be account / settings / sync');
   assert.equal(await page.getByRole('button',{name:'打开课程列表',exact:true}).count(),0);
   await page.getByRole('button',{name:'平台设置',exact:true}).click();
   assert.equal(await page.getByRole('dialog',{name:'雨课堂 · 设置'}).count(),1,
     'Platform settings open in a modal rather than replacing the course page');
   assert.equal(await page.locator('.sf-platform-courses').count(),1,
     'Course list stays mounted behind the modal');
   assert.equal(await page.locator('.sf-platform-card').count(),0,
     'Account management should not crowd the playback-parameter category');
   assert.equal(await page.getByText('雨课堂默认参数',{exact:true}).count(),1,
     'Original playback parameters are visible inside the parameter category');
   await page.getByRole('button',{name:'高级管理',exact:true}).click();
   assert.equal(await page.locator('.legacy-playback-panel').count(),0,
     'Advanced platform maintenance cannot mount a duplicate running player');
   assert.equal(await page.getByRole('button',{name:'打开学习任务',exact:true}).count(),1,
     'Task management is linked to the single shared task page');
   assert.equal(await page.getByRole('button',{name:'课堂范围与章节内容，展开'}).count(),1);
   await page.getByRole('button',{name:'关闭设置面板'}).click();
   assert.equal(await page.locator('.sf-platform-settings-view').count(),0);
   assert.equal(await page.locator('.sf-platform-courses').count(),1,'Returning from settings must restore the platform course list');

   const beforeScroll=await header.boundingBox();
   await page.locator('main').evaluate(element=>{element.scrollTop=element.scrollHeight;});
   const afterScroll=await header.boundingBox();
   assert.ok(Math.abs(beforeScroll.y-afterScroll.y)<1,'Platform status strip cannot scroll away with content');
   await page.locator('main').evaluate(element=>{element.scrollTop=0;});
   assert.equal(await page.getByRole('button',{name:'保存课堂范围',exact:true}).count(),0,
     'Platform-wide classroom configuration must not occupy the whole course landing');
   await page.mouse.move(0,0);
   await page.screenshot({animations:'disabled',path:path.join(output,'yuketang-overview-'+width+'.png'),fullPage:false});
   await page.getByRole('button',{name:'账号与连接',exact:true}).click();
   assert.equal(await page.getByRole('dialog',{name:'雨课堂 · 设置'}).count(),1);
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
   await page.screenshot({animations:'disabled',path:path.join(output,'yuketang-'+width+'.png'),fullPage:false});
   await page.keyboard.press('Escape');
   assert.equal(await page.getByRole('dialog',{name:'雨课堂 · 设置'}).count(),0,
     'Escape closes the second-level settings dialog');
   await navigate('学习任务');
   assert.equal(await page.locator('.sf-task-shortcuts,.sf-runtime-task').count(),0);
   if(width<1024)await page.getByRole('button',{name:'打开菜单',exact:true}).click();
   await sidebar.getByRole('button',{name:'应用设置',exact:true}).click();
   const global=page.getByRole('dialog',{name:'设置',exact:true});
   await global.waitFor({state:'visible'});
   assert.equal(await global.count(),1,'Global settings opens as a modal instead of changing main route');
   await global.getByRole('group',{name:'选择界面主题'}).getByRole('button',{name:'深色',exact:true}).click();
   assert.equal(await page.locator('.sf-global-settings-overlay.dark').count(),1,'Settings surface reflects the new dark theme');
   assert.ok((await page.locator('.sf-shell.dark').count())>=2,'Workspace also adopts the dark theme');
   await page.mouse.move(0,0);
   await page.screenshot({animations:'disabled',path:path.join(output,'settings-dark-'+width+'.png'),fullPage:false});
   await page.keyboard.press('Escape');
   await global.waitFor({state:'detached'});
   assert.equal(await page.locator('.sf-shell.dark').count(),1,'Workspace retains dark theme after closing settings');
   assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
   await context.close();
  }
  assert.deepEqual(failures,[]);console.log('Hierarchy browser smoke passed: 1280 / 960 / 720px at 125% scale.');
 }finally{await browser.close();server.close();}
})().catch(error=>{console.error(error);server.close();process.exitCode=1;});
