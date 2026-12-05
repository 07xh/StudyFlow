const test=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs");
const path=require("node:path");
const read=file=>fs.readFileSync(path.join(__dirname,"..","src",file),"utf8");

test("the active shell has one 52px topbar and no retired three-region layout",()=>{
  const shell=read("ui/AppShell.tsx");
  const foundation=read("ui/foundation.css");
  const tokens=read("ui/tokens-2.0.30.css");
  const style=read("style.css");
  assert.match(shell,/sf-v2-shell/);
  assert.match(shell,/sf-floating-nav/);
  assert.match(shell,/sf-workspace-header/);
  assert.match(foundation,/grid-template-rows:52px minmax\(0,1fr\)/);
  assert.doesNotMatch(foundation,/grid-template-rows:34px auto minmax\(0,1fr\)/);
  assert.doesNotMatch(foundation,/grid-template-columns:clamp\(172px,16vw,202px\)/);
  assert.doesNotMatch(foundation,/LightC three-region layout|\.sf-shell \.sf-workspace-header\s*\{[^}]*grid-column:1 \/ -1/s);
  assert.doesNotMatch(foundation,/\.app\.sf-shell\s*\{[^}]*display:flex/s);
  assert.doesNotMatch(style,/\.app\s*\{--bg:#f5f6fb/);
  assert.ok(!fs.existsSync(path.join(__dirname,"..","src","ui","desktop-2.0.30.css")),
    "the retired 34px titlebar/three-region stylesheet must not ship");
  assert.match(tokens,/--sf-accent:\s*#0062CC/);
  assert.match(foundation,/\.app\.sf-shell,\.app\.sf-shell\.dark\{[^}]*color:var\(--text\)/s);
});

test("the LightC mint accent is fully replaced by semantic 2.0.30 tokens",()=>{
  const foundation=read("ui/foundation.css");
  const style=read("style.css");
  const retired=[
    "#0dc17d","#078f5c","#13d992","#56e9aa","#54efae","#0dce85",
    "#55f0b0","#0acb83","#08291b","#062a1b","rgba(19,217,146",
    "rgba(13,193,125","rgba(28,58,43","rgba(30,70,48"
  ];
  for(const color of retired){
    assert.equal(foundation.toLowerCase().includes(color.toLowerCase()),false,
      "foundation.css must not contain retired LightC accent "+color);
  }
  assert.doesNotMatch(style,/#(?:9b83ff|5d45ac|a78bfa|aa91ff|846ae7)/i);
  assert.match(foundation,/\.sf-shell \.primary\{[^}]*background:var\(--sf-accent\)/s);
  assert.match(foundation,/\.sf-consent-header>span\{[^}]*background:var\(--sf-accent\)/s);
});

test("global stylesheet is a reset, not a second visual system",()=>{
  const style=read("style.css");
  assert.doesNotMatch(style,/^\.app\s*\{/m);
  assert.doesNotMatch(style,/^\.main\s*\{/m);
  assert.doesNotMatch(style,/^header\s*\{/m);
  assert.doesNotMatch(style,/^\.primary\s*\{/m);
  assert.match(style,/\.sf-ykt-single-recheck/);
  assert.match(style,/\.sf-ucampus-login/);
});
