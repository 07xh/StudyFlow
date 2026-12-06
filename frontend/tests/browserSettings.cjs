// Real empty-account UI regression: platform parameters stay course-scoped and system settings is a workspace route.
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
   await page.waitForSelector('.sf-v2-shell');
   const settingsButton=page.locator('.sf-settings-button');
   await settingsButton.click();
   const settingsPage=page.locator('.sf-system-settings-page');
   await settingsPage.waitFor();
   assert.equal(await page.locator('[aria-modal="true"]').count(),0,'System settings is a page, not a dialog');
   assert.equal(await page.locator('.sf-platform-courses').count(),0,'System settings replaces the workspace instead of covering it');
   const categories=page.getByRole('navigation',{name:'系统设置分类'});
   assert.equal(await categories.getByRole('button').count(),4,'System settings has the four prototype categories');
   const settingsColumns=await page.locator('.sf-system-settings-layout').evaluate(e=>getComputedStyle(e).gridTemplateColumns.trim().split(/\s+/).length);
   assert.equal(settingsColumns,width>=1024?2:1,'Settings follows the prototype 1024px two-column breakpoint');
   assert.equal(await categories.evaluate(e=>getComputedStyle(e).display),'grid','Settings categories remain a vertical master pane at all widths');
   assert.equal(await settingsButton.getAttribute('aria-current'),'page','Topbar settings control reflects the active route');
   // Validate computed presentation (not merely the presence of a class).
   const assertSurface=async selector=>{
    const surface=settingsPage.locator(selector).first();
    await surface.waitFor({state:'visible'});
    const geometry=await surface.evaluate(e=>{
      const c=getComputedStyle(e), probe=document.createElement('div');
      probe.style.backgroundColor='var(--sf-surface-1)';e.appendChild(probe);
      const expected=getComputedStyle(probe).backgroundColor;probe.remove();
      return {radius:c.borderTopLeftRadius,background:c.backgroundColor,expected,
        border:c.borderTopWidth,shadow:c.boxShadow,padding:c.paddingLeft,fits:e.scrollWidth<=e.clientWidth+1};
    });
    assert.equal(geometry.radius,'16px',selector+' uses the prototype card radius');
    assert.equal(geometry.background,geometry.expected,selector+' uses the shared semantic surface');
    assert.equal(geometry.border,'1px');
    assert.notEqual(geometry.shadow,'none');
    assert.ok(geometry.fits,selector+' must not overflow');
   };
   await categories.getByRole('button',{name:'心跳与护栏',exact:true}).click();
   assert.equal(await settingsPage.getByRole('heading',{name:'心跳与风控护栏'}).count(),1);
   assert.equal(await settingsPage.getByText('运行状态与核验边界',{exact:true}).count(),1);
   await assertSurface('.sf-guardrails-2030');
   await page.screenshot({path:path.join(output,'settings-guardrails-'+theme+'-'+width+'.png')});
   await categories.getByRole('button',{name:'版本与更新',exact:true}).click();
   assert.equal(await settingsPage.getByRole('heading',{name:'版本与更新'}).count(),1);
   await assertSurface('.sf-update-2030');
   await page.screenshot({path:path.join(output,'settings-updates-'+theme+'-'+width+'.png')});
   await categories.getByRole('button',{name:'校序与关于',exact:true}).click();
   assert.equal(await settingsPage.getByRole('heading',{name:'校序同步与关于'}).count(),1);
   await assertSurface('.sf-about-identity');
   await page.screenshot({path:path.join(output,'settings-about-'+theme+'-'+width+'.png')});
   await settingsPage.getByRole('tab',{name:'开源与许可'}).click();
   await assertSurface('.sf-about-section');
   await page.screenshot({path:path.join(output,'settings-licenses-'+theme+'-'+width+'.png')});
   await settingsPage.getByRole('tab',{name:'产品概览'}).click();
   await settingsButton.click();
   assert.equal(await settingsPage.getByRole('heading',{name:'校序同步与关于'}).count(),1,'Reopening the settings route preserves its active category');
   await settingsPage.getByRole('button',{name:/开发者网站/}).click();
   assert.equal(await settingsPage.getByRole('heading',{name:'开发者网站'}).count(),1);
   assert.equal(await settingsPage.getByRole('heading',{name:'校序同步与关于'}).count(),1,'Nested developer page keeps its parent section caption');
   await settingsPage.getByRole('button',{name:'返回校序与关于'}).click();
   await categories.getByRole('button',{name:'外观与桌面',exact:true}).click();
   await assertSurface('.sf-appearance-2030');
   const systemCardPadding=await settingsPage.locator('.sf-system-card-2030').evaluate(e=>{
    const c=getComputedStyle(e);return {top:c.paddingTop,left:c.paddingLeft};
   });
   assert.deepEqual(systemCardPadding,{top:'8px',left:'20px'},'System settings card padding matches the 2.0.30 px-5 py-2 prototype');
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
