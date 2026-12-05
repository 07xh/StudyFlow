const {chromium}=require("playwright");
const {spawn}=require("node:child_process");
const fs=require("node:fs");
const assert=require("node:assert/strict");
(async()=>{
 const server=spawn(process.execPath,["node_modules/vite/bin/vite.js","preview","--outDir","dist","--host","127.0.0.1","--port","4176","--strictPort"],{stdio:"ignore"});
 let browser;
 try{
  for(let i=0;i<80;i++){try{if((await fetch("http://127.0.0.1:4176/production-2030.html")).ok)break;}catch{}await new Promise(r=>setTimeout(r,200));}
  browser=await chromium.launch({headless:true});fs.mkdirSync("production-captures",{recursive:true});
  const page=await browser.newPage({viewport:{width:1440,height:900},reducedMotion:"reduce"}),errors=[];
  page.on("pageerror",error=>errors.push(error.message));
  await page.goto("http://127.0.0.1:4176/production-2030.html");
  await page.getByRole("heading",{name:"总览与并发",exact:true}).waitFor();
  assert.equal(await page.getByRole("button",{name:"查看测试样例",exact:true}).count(),0,"production must not expose preview fixtures");
  assert.equal(await page.locator("#sidebar").count(),1);
  await page.screenshot({path:"production-captures/production-overview-light.png",fullPage:true});
  await page.locator("#sidebar").getByRole("button",{name:"学习通",exact:true}).click();
  await page.locator("#platform-master-pane").waitFor();
  await page.setViewportSize({width:720,height:900});
  await page.locator("#platform-master-pane").waitFor();
  await page.screenshot({path:"production-captures/production-platform-720.png",fullPage:true});
  assert.deepEqual(errors,[],"production entry should not raise page errors");
 }finally{if(browser)await browser.close();server.kill("SIGTERM");}
})().catch(error=>{console.error(error);process.exitCode=1;});
