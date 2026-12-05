const {chromium}=require("playwright");
const {spawn}=require("node:child_process");
const fs=require("node:fs");
const assert=require("node:assert/strict");
(async()=>{
 const server=spawn(process.execPath,["node_modules/vite/bin/vite.js","preview","--config","vite.prototype-2030.config.mjs","--host","127.0.0.1","--port","4175","--strictPort"],{stdio:"ignore"});
 let browser;
 try{
  for(let i=0;i<80;i++){try{if((await fetch("http://127.0.0.1:4175/prototype-2030.html")).ok)break;}catch{}await new Promise(r=>setTimeout(r,200));}
  browser=await chromium.launch({headless:true});
  fs.mkdirSync("prototype-captures",{recursive:true});
  const page=await browser.newPage({viewport:{width:1440,height:900},reducedMotion:"reduce"});
  await page.goto("http://127.0.0.1:4175/prototype-2030.html");
  // A dialog can be mounted but fully transparent before its opening frame.
  async function visibleDialog(label,width){
   const dialog=page.getByRole("dialog",{name:label,exact:true});
   await dialog.waitFor();
   await page.waitForFunction(name=>{
    const overlay=Array.from(document.querySelectorAll("[role=dialog]")).find(el=>el.getAttribute("aria-label")===name);
    return overlay&&overlay.classList.contains("is-open")&&Number(getComputedStyle(overlay).opacity)>=.99;
   },label);
   const box=await dialog.locator(".sf-modal-dialog").boundingBox();
   assert.ok(box&&Math.abs(box.width-width)<2,label+" width");
   return dialog;
  }
  await page.getByRole("button",{name:"查看测试样例",exact:true}).click();
  await page.getByRole("button",{name:/正在运行 1 门课程/}).waitFor();
  await page.getByRole("heading",{name:"正在运行",exact:true}).waitFor();
  await page.getByRole("button",{name:/全部课程 4 门/}).click();
  await page.getByText("目录状态不等于任务队列状态",{exact:true}).waitFor();
  await page.screenshot({path:"prototype-captures/overview-light.png",fullPage:true});
  await page.getByRole("button",{name:"紧凑列表",exact:true}).click();
  await page.screenshot({path:"prototype-captures/overview-list.png",fullPage:true});
  await page.getByRole("button",{name:"槽位卡片",exact:true}).click();
  await page.getByRole("button",{name:"打开通知中心"}).click();
  await page.getByRole("region",{name:"通知中心"}).waitFor();
  await page.screenshot({path:"prototype-captures/notifications.png"});
  await page.getByRole("button",{name:"查看版本信息"}).click();
  await visibleDialog("软件更新",460);
  await page.screenshot({path:"prototype-captures/update.png"});
  await page.getByRole("button",{name:"关闭更新窗口"}).click();
  await page.keyboard.press("Control+k");
  const palette=await visibleDialog("快捷指令面板",560);
  await palette.getByRole("textbox",{name:"搜索快捷指令"}).fill("工程制图");
  await page.screenshot({path:"prototype-captures/command.png"});
  await palette.getByRole("button",{name:/工程制图/}).click();
  await page.getByRole("searchbox",{name:"搜索本平台课程"}).fill("not-found");
  await page.getByText("没有匹配的课程",{exact:true}).waitFor();
  await page.getByRole("searchbox",{name:"搜索本平台课程"}).fill("");
  await page.screenshot({path:"prototype-captures/xuexitong-detail.png",fullPage:true});
  await page.setViewportSize({width:720,height:900});
  await page.getByRole("button",{name:"返回学习通课程列表"}).click();
  await page.locator("#platform-master-pane").waitFor({state:"visible"});
  await page.locator("#platform-course-list").getByRole("button",{name:/工程制图/}).click();
  await page.locator("#detail-stage").waitFor({state:"visible"});
  await page.screenshot({path:"prototype-captures/course-narrow.png",fullPage:true});
  await page.setViewportSize({width:1440,height:900});
  await page.getByRole("button",{name:/制图基本知识/}).click();
  await page.getByRole("dialog",{name:"章节详情"}).waitFor();
  const drawerBox=await page.locator(".sf-drawer-panel").boundingBox();
  assert.ok(drawerBox&&Math.abs(drawerBox.width-420)<2,"drawer must use original 420px width");
  assert.ok(Math.abs(drawerBox.x+drawerBox.width-1440)<2,"drawer must attach to right viewport edge");
  await page.screenshot({path:"prototype-captures/drawer.png"});
  await page.keyboard.press("Escape");
  await page.getByRole("button",{name:"题库中心",exact:true}).click();
  await page.getByText("来源目录尚未接入",{exact:true}).waitFor();
  await page.screenshot({path:"prototype-captures/sources-light.png",fullPage:true});
  await page.getByRole("button",{name:"系统设置",exact:true}).click();
  await page.getByRole("button",{name:"深色",exact:true}).click();
  assert.equal(await page.locator("html").getAttribute("data-theme"),"dark");
  // Wait for browser style transitions, not merely the theme attribute.
  await page.waitForFunction(()=>document.documentElement.dataset.theme==="dark"&&getComputedStyle(document.documentElement).getPropertyValue("--sf-canvas").trim().toLowerCase()==="#0a0e17");
  await page.evaluate(async()=>{await Promise.allSettled(document.getAnimations().filter(a=>a.effect?.getComputedTiming().iterations!==Infinity).map(a=>a.finished));await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));});
  await page.screenshot({path:"prototype-captures/settings-dark.png",fullPage:true,animations:"disabled"});
  await page.getByRole("button",{name:"运行与诊断",exact:true}).click();
  await page.getByRole("button",{name:/事件日志/}).click();
  await page.screenshot({path:"prototype-captures/diagnostics-dark.png",fullPage:true});
  await page.getByRole("button",{name:"切换空态",exact:true}).click();
  const confirm=await visibleDialog("操作确认",400);
  await page.screenshot({path:"prototype-captures/confirm.png"});
  await confirm.getByRole("button",{name:"确认切换"}).click();
  await page.getByRole("button",{name:"总览与并发",exact:true}).click();
  await page.setViewportSize({width:720,height:900});
  await page.screenshot({path:"prototype-captures/overview-narrow.png",fullPage:true});
  await page.setViewportSize({width:1440,height:900});
  await page.getByRole("button",{name:"收起侧边栏"}).click();
  await page.waitForFunction(()=>Math.abs(document.getElementById("sidebar").getBoundingClientRect().width-68)<2);
  await page.reload();
  await page.waitForFunction(()=>document.getElementById("sidebar").classList.contains("is-collapsed"));
  assert.equal(await page.locator("html").getAttribute("data-theme"),"dark");
  await page.getByRole("button",{name:"展开侧边栏"}).click();
  await page.getByRole("button",{name:"查看测试样例",exact:true}).click();
  const nav=name=>page.locator("#sidebar").getByRole("button",{name,exact:true});
  for(const theme of ["light","dark"]){
   await nav("系统设置").click();
   await page.getByRole("button",{name:theme==="light"?"浅色":"深色",exact:true}).click();
   await page.waitForFunction(t=>document.documentElement.dataset.theme===t,theme);
   await page.screenshot({path:"prototype-captures/settings-"+theme+"-full.png",fullPage:true,animations:"disabled"});
   for(const [name,key] of [["学习通","xuexitong"],["知到","zhidao"],["雨课堂","yuketang"],["U校园","ucampus"]]){
    await nav(name).click();
    await page.locator("#platform-course-list").getByRole("button").first().click();
    await page.locator("#detail-stage").getByRole("heading",{level:2}).first().waitFor();
    await page.screenshot({path:"prototype-captures/"+key+"-"+theme+".png",fullPage:true,animations:"disabled"});
   }
   for(const [name,key] of [["总览与并发","overview"],["运行与诊断","diagnostics"],["题库中心","sources"]]){
    await nav(name).click();
    await page.screenshot({path:"prototype-captures/"+key+"-"+theme+"-full.png",fullPage:true,animations:"disabled"});
   }
  }
  // Actual adapter path, using test-generated JSON rather than preview fixtures.
  const local=await browser.newPage({viewport:{width:1440,height:900},reducedMotion:"reduce"});
  await local.goto("http://127.0.0.1:4175/directory-2030.html");
  const input=local.getByLabel("选择只读目录 JSON");
  await input.setInputFiles({name:"invalid.json",mimeType:"application/json",buffer:Buffer.from(JSON.stringify({schema:1,platforms:[],cookie:"not-allowed"}))});
  await local.getByRole("alert").waitFor();
  const data={schema:1,platforms:[{platform:"xuexitong",status:"connected",courses:[{platform:"xuexitong",course_id:"local-c",title:"本地联调测试课程",progress_percent:0,progress_evidence:"server_verified",verified_at:"2026-12-04T00:00:00Z"}]}],chapters:[{platform:"xuexitong",courseId:"local-c",tasks:[{id:"lesson",title:"本地联调测试章节",type:"video",chapter_id:"group",completed:null}]}]};
  await input.setInputFiles({name:"directory.json",mimeType:"application/json",buffer:Buffer.from(JSON.stringify(data))});
  await local.getByRole("heading",{name:"总览与并发",exact:true}).waitFor();
  assert.equal(await local.getByRole("button",{name:"查看测试样例",exact:true}).count(),0);
  await local.locator("#sidebar").getByRole("button",{name:"学习通",exact:true}).click();
  await local.locator("#platform-course-list").getByRole("button",{name:/本地联调测试课程/}).click();
  await local.getByRole("img",{name:"平台记录进度 0.0%",exact:true}).waitFor();
  await local.getByRole("button",{name:/本地联调测试章节/}).click();
  await local.getByRole("dialog",{name:"章节详情"}).waitFor();
  await local.screenshot({path:"prototype-captures/local-snapshot-drawer.png",animations:"disabled"});
  await local.reload();
  await local.getByLabel("选择只读目录 JSON").waitFor();
  await local.close();
  const live=await browser.newPage({viewport:{width:1440,height:900}});
  await live.goto("http://127.0.0.1:4175/live-2030.html");
  await live.getByText(/真实课程数据接入仅支持 Windows 桌面版/).waitFor();
  await live.getByRole("button",{name:"查看测试样例",exact:true}).waitFor({state:"detached"});
  await live.screenshot({path:"prototype-captures/live-entry-no-desktop.png",fullPage:true});
  for(const [name,key] of [["学习通","xuexitong"],["知到","zhidao"],["雨课堂","yuketang"],["U校园","ucampus"]]){
   await live.locator("#sidebar").getByRole("button",{name,exact:true}).click();
   await live.getByRole("button",{name:"账号与连接",exact:true}).click();
   await live.getByRole("region",{name:name+"账号与连接"}).waitFor();
   if(key==="xuexitong")assert.equal(await live.getByLabel("学习通 Cookie").isDisabled(),true);
   if(key==="ucampus")assert.equal(await live.getByLabel("平台版本").isDisabled(),true);
   if(key==="yuketang")assert.equal(await live.getByLabel("Session ID").isDisabled(),true);
   if(key==="zhidao")assert.equal(await live.getByRole("button",{name:/学序内扫码登录/}).isDisabled(),true);
   await live.screenshot({path:"prototype-captures/connections-"+key+".png",fullPage:true});
  }
  await live.close();
  const integrated=await browser.newPage({viewport:{width:1440,height:900},reducedMotion:"reduce"});
  const pageErrors=[];
  integrated.on("pageerror",error=>pageErrors.push(error.message));
  await integrated.goto("http://127.0.0.1:4175/production-2030.html");
  await integrated.getByRole("heading",{name:"总览与并发",exact:true}).waitFor();
  await integrated.getByText("真实平台数据 · 原有业务模块复用",{exact:true}).waitFor();
  const integratedNav=name=>integrated.locator("#sidebar").getByRole("button",{name,exact:true});
  await integratedNav("运行与诊断").click();
  await integrated.getByRole("tab",{name:"运行任务"}).waitFor();
  await integrated.getByText("请在 Windows 桌面版查看真实任务状态。",{exact:true}).waitFor();
  await integrated.getByRole("tab",{name:"执行记录"}).click();
  assert.equal(await integrated.getByRole("tab",{name:"执行记录"}).getAttribute("aria-selected"),"true");
  await integrated.getByRole("tab",{name:"操作日志"}).click();
  assert.equal(await integrated.getByRole("tab",{name:"操作日志"}).getAttribute("aria-selected"),"true");
  await integratedNav("题库中心").click();
  await integrated.getByRole("heading",{name:"题库中心",exact:true}).waitFor();
  await integratedNav("学习通").click();
  await integrated.getByRole("button",{name:"账号与连接",exact:true}).click();
  await integrated.getByRole("region",{name:"学习通账号与连接"}).waitFor();
  assert.equal(await integrated.getByLabel("学习通 Cookie").isDisabled(),true);
  await integrated.screenshot({path:"prototype-captures/integrated-production-entry.png",fullPage:true});
  await integrated.getByRole("button",{name:"应用设置",exact:true}).click();
  await integrated.getByRole("dialog").waitFor();
  await integrated.keyboard.press("Escape");
  assert.deepEqual(pageErrors,[]);
  await integrated.close();
 }finally{await browser?.close();server.kill();}
})().catch(e=>{console.error(e);process.exitCode=1;});
