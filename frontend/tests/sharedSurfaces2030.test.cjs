const test=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs");
const path=require("node:path");
const read=file=>fs.readFileSync(path.join(__dirname,"../src/ui",file),"utf8");
test("platform surfaces use one brand palette in navigation, cards and overview",()=>{
 const tokens=read("tokens-2.0.30.css"),shell=read("AppShell.tsx"),overview=read("overview-2.0.30.css"),cards=read("PlatformCard.tsx");
 for(const id of ["xuexitong","zhidao","yuketang","ucampus"]){
  assert.ok(tokens.includes("--sf-brand-"+id+":"));
  assert.ok(shell.includes("var(--sf-brand-"+id+")"));
  assert.ok(shell.includes('"sf-v2-nav-app-badge sf-brand-"'));
  assert.ok(overview.includes("var(--sf-brand-"+id+")"));
  assert.ok(tokens.includes(".sf-brand-"+id+"{"));
 }
 assert.ok(cards.includes('" sf-brand-"+definition.id'));
});
test("empty states and platform cards share semantic surfaces",()=>{
 const css=read("foundation.css");
 assert.match(css,/\.sf-shell \.empty\{[^}]*background:var\(--sf-surface-2\)/s);
 assert.match(css,/\.sf-shell \.sf-platform-card\{[^}]*background:var\(--sf-surface-1\)/s);
 assert.match(css,/\.sf-platform-status\.connected \.sf-status-dot\{background:var\(--sf-ok\)/);
});
