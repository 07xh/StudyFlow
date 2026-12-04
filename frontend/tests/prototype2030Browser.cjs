const {chromium}=require("playwright");
const {spawn}=require("node:child_process");
const fs=require("node:fs");
const assert=require("node:assert/strict");
(async()=>{
 const server=spawn(process.execPath,["node_modules/vite/bin/vite.js","--host","127.0.0.1","--port","4175","--strictPort"],{stdio:"ignore"});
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
 }finally{await browser?.close();server.kill();}
})().catch(e=>{console.error(e);process.exitCode=1;});
