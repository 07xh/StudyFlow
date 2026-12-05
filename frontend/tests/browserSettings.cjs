// Real empty-account UI regression: platform modal remains modal; system settings is a route.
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
   const dialog=page.getByRole('dialog',{name:'知到 · 设置'});
   assert.equal(await dialog.locator('.sf-zd-progress-grid').evaluate(e=>getComputedStyle(e).display),'grid','Progress layout must survive the platform settings portal');
   assert.equal(await dialog.locator('.sf-zd-progress-auto').evaluate(e=>getComputedStyle(e).display),'flex','Auto verification label and switch must occupy a row');
   assert.equal(await dialog.locator('.sf-fold').first().evaluate(e=>getComputedStyle(e).borderTopStyle),'solid','Fold groups must retain their card border');
   assert.equal(await dialog.locator('select').evaluate(e=>getComputedStyle(e).minHeight),'38px','Course selector uses shared control sizing');
   assert.equal(await dialog.locator('select').isDisabled(),true);
   assert.equal(await dialog.getByRole('switch').isDisabled(),true);
   assert.equal(await dialog.getByRole('progressbar').count(),0,'No progress may be invented for an empty account');
   const navigation=dialog.getByRole('navigation',{name:'平台设置分类'});
   const before=await navigation.boundingBox();
   await dialog.locator('.sf-settings-modal-body').evaluate(e=>{e.scrollTop=e.scrollHeight;});
   const after=await navigation.boundingBox();
   assert.ok(Math.abs(before.y-after.y)<1,'Platform settings categories stay visible while scrolling');
   await page.getByRole('button',{name:'账号与连接',exact:true}).last().click();
   assert.equal(await dialog.locator('.sf-settings-modal-body').evaluate(e=>e.scrollTop),0,'Switching platform category resets only its content scroll');
   await page.getByRole('button',{name:'高级管理',exact:true}).click();
   assert.equal(await dialog.evaluate(e=>e.scrollWidth>e.clientWidth),false,'Platform settings dialog cannot overflow horizontally');
   assert.equal(await dialog.locator('.sf-settings-modal-body').evaluate(e=>e.scrollWidth>e.clientWidth),false,'Long platform settings content must fit');
   const box=await dialog.boundingBox();assert.ok(box.y>=0&&box.y+box.height<=height+1,'Platform settings dialog stays inside the window');
   await page.screenshot({path:path.join(output,'settings-'+theme+'-'+width+'.png')});
   await page.keyboard.press('Escape');
   assert.equal(await dialog.count(),0);await trigger.waitFor();assert.equal(await trigger.evaluate(e=>e===document.activeElement),true,'Escape restores focus to the platform settings opener');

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
   assert.equal(await settingsPage.getByRole('group',{name:'主题模式'}).count(),1);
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
  assert.deepEqual(errors,[]);console.log('System settings route and platform settings dialog passed: light/dark at 1280, 960 and 720px (125% scale).');
 }finally{await browser.close();server.close();}
})().catch(error=>{console.error(error);server.close();process.exitCode=1;});
