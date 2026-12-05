// Real empty-account UI regression: platform and system settings are workspace routes.
const {chromium}=require('playwright');
const http=require('node:http'),fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'../dist'),output=path.resolve(__dirname,'../test-artifacts');
const server=http.createServer((req,res)=>{
 const name=path.resolve(root,'.'+new URL(req.url,'http://localhost').pathname);
 const file=name.startsWith(root+path.sep)&&fs.existsSync(name)&&fs.statSync(name).isFile()?name:path.join(root,'index.html');
 res.setHeader('Content-Type',({'.html':'text/html','.js':'text/javascript','.css':'text/css'})[path.extname(file)]??'application/octet-stream');
 fs.createReadStream(file).pipe(res);
});
(async()=>{
 fs.mkdirSync(output,{recursive:true});await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 const browser=await chromium.launch({headless:true,...(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH}:{})});const errors=[];
 try{
  for(const theme of ['light','dark'])for(const [width,height] of [[1280,900],[960,720],[720,650]]){
   const context=await browser.newContext({viewport:{width,height},deviceScaleFactor:1.25,reducedMotion:'reduce'});
   await context.addInitScript(theme=>{
    localStorage.setItem('studyflow.appearance.v2',theme);
    localStorage.setItem('studyflow.section.expanded.v1.platform:zhidao:progress','true');
    localStorage.setItem('studyflow.section.expanded.v1.platform:zhidao:data','true');
   },theme);
   const page=await context.newPage();page.on('pageerror',e=>errors.push(e.message));
   await page.goto('http://127.0.0.1:'+server.address().port,{waitUntil:'networkidle'});
   await page.getByRole('button',{name:'知到',exact:true}).click();
   const trigger=page.getByRole('button',{name:'平台设置',exact:true});await trigger.click();
   await page.getByRole('button',{name:'高级管理',exact:true}).click();
   const platformSettingsPage=page.locator('.sf-platform-settings-page');
   await platformSettingsPage.waitFor({state:'visible'});
   assert.equal(await page.locator('[aria-modal="true"]').count(),0,'Platform settings is a workspace route, not a dialog');
   assert.equal(await page.locator('.sf-platform-courses').count(),0,'Platform settings replaces the course workspace');
   assert.equal(await platformSettingsPage.getByRole('heading',{name:'知到设置',exact:true}).count(),1);
   const content=platformSettingsPage.locator('.sf-system-settings-content');
   assert.equal(await content.locator('.sf-zd-progress-grid').evaluate(e=>getComputedStyle(e).display),'grid','Progress layout must survive the platform settings route');
   assert.equal(await content.locator('.sf-zd-progress-auto').evaluate(e=>getComputedStyle(e).display),'flex','Auto verification label and switch must occupy a row');
   assert.equal(await content.locator('.sf-fold').first().evaluate(e=>getComputedStyle(e).borderTopStyle),'solid','Fold groups must retain their card border');
   assert.equal(await content.locator('select').evaluate(e=>getComputedStyle(e).minHeight),'38px','Course selector uses shared control sizing');
   assert.equal(await content.locator('select').isDisabled(),true);
   assert.equal(await platformSettingsPage.getByRole('switch').isDisabled(),true);
   assert.equal(await platformSettingsPage.getByRole('progressbar').count(),0,'No progress may be invented for an empty account');
   const navigation=platformSettingsPage.getByRole('navigation',{name:'平台设置分类'});
   const navLayout=await navigation.evaluate(e=>{
     const style=getComputedStyle(e.parentElement);
     return {position:style.position,display:style.display,overflowX:style.overflowX};
   });
   if(width<=760){
     assert.equal(navLayout.position,'static','Narrow settings pages use the compact non-sticky category rail');
     assert.equal(navLayout.display,'flex','Narrow settings categories remain in one horizontal row');
     assert.equal(navLayout.overflowX,'auto','Narrow settings categories can scroll horizontally');
   }else{
     await page.locator('main').evaluate(e=>{e.scrollTop=e.scrollHeight;});
     const after=await navigation.boundingBox();
     const mainBox=await page.locator('main').boundingBox();
     assert.equal(navLayout.position,'sticky','Desktop settings categories use sticky navigation');
     assert.ok(after.y>=mainBox.y-1,'Platform settings categories remain inside the visible workspace while scrolling');
     await page.locator('main').evaluate(e=>{e.scrollTop=0;});
   }
   await page.locator('main').evaluate(e=>{e.scrollTop=0;});
   await navigation.getByRole('button',{name:'账号与连接',exact:true}).click();
   assert.equal(await platformSettingsPage.locator('.sf-system-settings-heading').innerText(),'账号与连接','Category navigation updates the page content');
   await navigation.getByRole('button',{name:'高级管理',exact:true}).click();
   assert.equal(await platformSettingsPage.locator('.sf-system-settings-heading').innerText(),'高级管理');
   const note=platformSettingsPage.getByText('课程缓存与官方网页会话分别清理，不影响官方服务器记录。',{exact:true});
   assert.equal(await note.count(),1,'The local data maintenance note remains visible');
   const noteColor=await note.evaluate(element=>getComputedStyle(element).color);
   const shellColor=await page.locator('.sf-v2-shell').evaluate(element=>getComputedStyle(element).color);
   assert.equal(noteColor,shellColor,'Dark and light settings notes inherit the shared application text color');
   assert.equal(await platformSettingsPage.evaluate(e=>e.scrollWidth>e.clientWidth),false,'Platform settings page cannot overflow horizontally');
   assert.equal(await content.evaluate(e=>e.scrollWidth>e.clientWidth),false,'Long platform settings content must fit');
   await page.screenshot({path:path.join(output,'settings-'+theme+'-'+width+'.png')});
   await page.keyboard.press('Escape');
   assert.equal(await platformSettingsPage.count(),1,'Escape does not dismiss a non-modal platform settings page');
   await platformSettingsPage.getByRole('button',{name:'返回知到',exact:true}).click();
   assert.equal(await platformSettingsPage.count(),0);
   await page.locator('.sf-platform-courses').waitFor();

   const settingsButton=page.locator('.sf-settings-button');
   await settingsButton.click();
   const settingsPage=page.locator('.sf-system-settings-page');
   await settingsPage.waitFor();
   assert.equal(await page.locator('[aria-modal="true"]').count(),0,'System settings is a page, not a dialog');
   assert.equal(await page.locator('.sf-platform-courses').count(),0,'System settings replaces the workspace instead of covering it');
   const categories=page.getByRole('navigation',{name:'系统设置分类'});
   assert.equal(await categories.getByRole('button').count(),4,'System settings has the four prototype categories');
   assert.equal(await settingsButton.getAttribute('aria-current'),'page','Topbar settings control reflects the active route');
   await categories.getByRole('button',{name:'心跳与护栏',exact:true}).click();
   assert.equal(await settingsPage.getByRole('heading',{name:'心跳与护栏'}).count(),1);
   assert.equal(await settingsPage.getByText('运行状态与核验边界',{exact:true}).count(),1);
   await categories.getByRole('button',{name:'版本与更新',exact:true}).click();
   assert.equal(await settingsPage.getByRole('heading',{name:'版本与更新'}).count(),1);
   await categories.getByRole('button',{name:'校序与关于',exact:true}).click();
   assert.equal(await settingsPage.getByRole('heading',{name:'校序与关于'}).count(),1);
   await settingsButton.click();
   assert.equal(await settingsPage.getByRole('heading',{name:'校序与关于'}).count(),1,'Reopening the settings route preserves its active category');
   await settingsPage.getByRole('button',{name:/开发者网站/}).click();
   assert.equal(await settingsPage.getByRole('heading',{name:'开发者网站'}).count(),1);
   await settingsPage.getByRole('button',{name:'返回校序与关于'}).click();
   await categories.getByRole('button',{name:'外观与桌面',exact:true}).click();
   const themeOptions=settingsPage.getByRole('group',{name:'主题模式'});
   assert.equal(await themeOptions.count(),1);
   assert.equal(await themeOptions.evaluate(e=>getComputedStyle(e).display),'grid','Theme previews must not inherit legacy flex selector');
   const appearanceGeometry=await themeOptions.evaluate(e=>{
     const row=e.parentElement, identity=row.querySelector('.sf-setting-identity');
     const title=identity.querySelector('strong'), cards=[...e.querySelectorAll('button')];
     return {labelWidth:identity.querySelector('div').getBoundingClientRect().width,
       titleHeight:title.getBoundingClientRect().height,
       groupFits:e.scrollWidth<=e.clientWidth+1,
       cardWidths:cards.map(card=>card.getBoundingClientRect().width)};
   });
   assert.ok(appearanceGeometry.labelWidth>=100,'Theme label must not collapse into a vertical text column');
   assert.ok(appearanceGeometry.titleHeight<=30,'Theme title remains a single readable row');
   assert.ok(appearanceGeometry.groupFits,'Theme previews fit their container');
   assert.equal(appearanceGeometry.cardWidths.length,3);
   assert.ok(Math.max(...appearanceGeometry.cardWidths)-Math.min(...appearanceGeometry.cardWidths)<=1,'All theme cards use equal grid columns');
   const sidebarSwitch=page.getByRole('switch',{name:'紧凑侧边栏',exact:true});
   const initialCollapsed=await sidebarSwitch.isChecked();
   await sidebarSwitch.setChecked(!initialCollapsed);
   await page.waitForFunction(value=>document.querySelector('.sf-desktop-2030').classList.contains('sf-sidebar-collapsed')===value,!initialCollapsed);
   await sidebarSwitch.setChecked(initialCollapsed);
   await page.waitForFunction(value=>document.querySelector('.sf-desktop-2030').classList.contains('sf-sidebar-collapsed')===value,initialCollapsed);
   assert.equal(await settingsPage.evaluate(e=>e.scrollWidth>e.clientWidth),false,'System settings page must not overflow horizontally');
   await page.screenshot({path:path.join(output,'settings-global-'+theme+'-'+width+'.png')});
   await page.keyboard.press('Escape');
   assert.equal(await settingsPage.count(),1,'Escape does not close a non-modal settings page');
   await context.close();
  }
  assert.deepEqual(errors,[]);console.log('System settings and platform settings routes passed: light/dark at 1280, 960 and 720px (125% scale).');
 }finally{await browser.close();server.close();}
})().catch(error=>{console.error(error);server.close();process.exitCode=1;});
