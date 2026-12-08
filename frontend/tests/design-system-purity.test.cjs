const test=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs");
const path=require("node:path");
const read=file=>fs.readFileSync(path.join(__dirname,"..","src",file),"utf8");

test("the active shell has one 52px topbar and no retired three-region layout",()=>{
  const shell=read("ui/AppShell.tsx");
  const foundation=read("ui/foundation.css");
  const shellCss=read("ui/shell-2.0.30.css");
  const tokens=read("ui/tokens-2.0.30.css");
  const style=read("style.css");
  assert.match(shell,/sf-v2-shell/);
  assert.match(shell,/sf-floating-nav/);
  assert.match(shell,/sf-workspace-header/);
  assert.match(shellCss,/grid-template-rows:52px minmax\(0,1fr\)/);
  assert.doesNotMatch(shellCss,/grid-template-rows:34px auto minmax\(0,1fr\)/);
  assert.doesNotMatch(shellCss,/grid-template-columns:clamp\(172px,16vw,202px\)/);
  assert.doesNotMatch(shellCss,/LightC three-region layout|\.sf-shell \.sf-workspace-header\s*\{[^}]*grid-column:1 \/ -1/s);
  assert.doesNotMatch(shellCss,/\.app\.sf-shell\s*\{[^}]*display:flex/s);
  assert.doesNotMatch(style,/\.app\s*\{--bg:#f5f6fb/);
  assert.ok(!fs.existsSync(path.join(__dirname,"..","src","ui","desktop-2.0.30.css")),
    "the retired 34px titlebar/three-region stylesheet must not ship");
  assert.match(tokens,/--sf-accent:\s*#0062CC/);
  assert.match(foundation,/\.app\.sf-shell,\.app\.sf-shell\.dark\{[^}]*color:var\(--text\)/s);
});

test("the LightC mint accent is fully replaced by semantic 2.0.30 tokens",()=>{
  const foundation=read("ui/foundation.css").replace(/\r\n/g,"\n");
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
  assert.ok(foundation.includes(".sf-shell .platform-card:hover{"+String.fromCharCode(10)+"  transform:translateY(-1px);border-color:var(--sf-border-strong);"),
    "platform card hover declarations must remain inside a valid selector");

  assert.match(foundation,/\.sf-consent-header>span\{[^}]*background:var\(--sf-accent\)/s);
});

test("obsolete global settings modal and stylesheet stay removed",()=>{
  const app=read("App.tsx");
  assert.doesNotMatch(app,/GlobalSettingsModal/);
  assert.equal(fs.existsSync(path.join(__dirname,"..","src","ui","GlobalSettingsModal.tsx")),false);
  assert.equal(fs.existsSync(path.join(__dirname,"..","src","ui","globalSettings.css")),false);
});

test("global stylesheet is a reset, not a second visual system",()=>{
  const style=read("style.css");
  assert.doesNotMatch(style,/^\.app\s*\{/m);
  assert.doesNotMatch(style,/^\.main\s*\{/m);
  assert.doesNotMatch(style,/^header\s*\{/m);
  assert.doesNotMatch(style,/^\.primary\s*\{/m);
  assert.match(style,/\.sf-ykt-single-recheck/);
  assert.match(style,/\.sf-ucampus-session-warning/);
  assert.match(read("ui/platform-auth-2.0.30.css"),/\.sf-auth-method-bar/);
});


function collectCssFiles(directory){
  return fs.readdirSync(directory,{withFileTypes:true}).flatMap(entry=>{
    const target=path.join(directory,entry.name);
    if(entry.isDirectory())return collectCssFiles(target);
    return entry.isFile()&&entry.name.endsWith(".css")?[target]:[];
  });
}

test("no retired LightC palette or runtime dependency remains in the frontend",()=>{
  const sourceRoot=path.join(__dirname,"..","src");
  const cssFiles=collectCssFiles(sourceRoot);
  assert.ok(cssFiles.length>0,"frontend CSS files must be scanned");
  const retired=[
    "#0dc17d","#078f5c","#13d992","#56e9aa","#54efae","#0dce85",
    "#55f0b0","#0acb83","#08291b","#062a1b","rgba(19,217,146",
    "rgba(13,193,125","rgba(28,58,43","rgba(30,70,48"
  ];
  for(const file of cssFiles){
    const css=fs.readFileSync(file,"utf8").toLowerCase();
    assert.doesNotMatch(css,/lightc/i,path.relative(sourceRoot,file)+" must not import or name LightC");
    for(const token of retired){
      assert.equal(css.includes(token),false,
        path.relative(sourceRoot,file)+" retains retired LightC palette token "+token);
    }
  }
  const manifest=JSON.parse(fs.readFileSync(path.join(__dirname,"..","package.json"),"utf8"));
  const dependencies=Object.keys({...manifest.dependencies,...manifest.devDependencies});
  assert.equal(dependencies.some(name=>/lightc/i.test(name)),false,
    "the active frontend must not depend on LightC");
});

test("unused pre-2.0.30 overview selectors are removed",()=>{
  const style=read("style.css");
  const foundation=read("ui/foundation.css");
  assert.doesNotMatch(style,/\.course-grid\b|\.course-card\b|\.course-provider\b/);
  assert.doesNotMatch(foundation,/\.sf-shell \.metrics\b|\.sf-shell \.metric\b|\.sf-shell \.course-grid\b|\.sf-shell \.course-card\b|\.sf-shell \.course-provider\b|\.sf-shell\.sf-compact \.course-card\b/);
});


function collectSourceFiles(directory){
  return fs.readdirSync(directory,{withFileTypes:true}).flatMap(entry=>{
    const target=path.join(directory,entry.name);
    if(entry.isDirectory())return collectSourceFiles(target);
    return entry.isFile()&&/\.(?:ts|tsx|js|jsx|css|svg|html)$/i.test(entry.name)?[target]:[];
  });
}

test("active frontend source has no LightC runtime, package, or asset reference",()=>{
  const sourceRoot=path.join(__dirname,"..","src");
  const sourceFiles=collectSourceFiles(sourceRoot);
  const publicRoot=path.join(__dirname,"..","public");
  const publicFiles=fs.existsSync(publicRoot)?collectSourceFiles(publicRoot):[];
  const entryHtml=path.join(__dirname,"..","index.html");
  assert.ok(sourceFiles.length>0,"frontend source files must be scanned");
  for(const file of [...sourceFiles,...publicFiles]){
    const source=fs.readFileSync(file,"utf8");
    assert.doesNotMatch(source,/\bLightC(?:-UI)?\b|@lightc\//i,
      path.relative(path.join(__dirname,".."),file)+" must remain independent of LightC");
  }
  if(fs.existsSync(entryHtml)){
    assert.doesNotMatch(fs.readFileSync(entryHtml,"utf8"),/\bLightC(?:-UI)?\b|@lightc\//i,
      "the frontend HTML entry must not load LightC");
  }
  const manifest=JSON.parse(fs.readFileSync(path.join(__dirname,"..","package.json"),"utf8"));
  assert.doesNotMatch(JSON.stringify(manifest),/lightc/i,
    "the frontend manifest must not retain a LightC dependency or package alias");
});

test("retired pre-2.0.30 course-card and theme selectors are removed",()=>{
  const foundation=read("ui/foundation.css");
  const theme=read("ui/ThemeModeSelector.tsx");
  for(const obsolete of [
    "sf-course-head","sf-course-icon","sf-progress-area",
    "sf-progress-label","sf-progress","sf-course-details","sf-theme-options","sf-theme-choice"
  ]){
    assert.doesNotMatch(foundation,new RegExp("\\."+obsolete+"(?![\\w-])"),obsolete);
  }
  assert.match(theme,/sf-theme-previews/);
  assert.match(theme,/sf-theme-card/);
});

test("obsolete platform authentication selectors cannot return in active stylesheets",()=>{
  const root=path.join(__dirname,"..","src");
  const retired=/\.sf-(?:platform-login|login-panel-main|login-panel-heading|login-symbol|login-actions|login-state|ykt-form|ykt-scope-prerequisite|ucampus-login|ucampus-official-login|ucampus-official-link|ucampus-password-login|ucampus-cookie-import)(?![\w-])/;
  for(const file of collectCssFiles(root)){
    assert.doesNotMatch(fs.readFileSync(file,"utf8"),retired,path.relative(root,file));
  }
});


test("new system cards do not inherit obsolete settings-card presentation",()=>{
  for(const file of ["ui/AppearanceSettings.tsx","ui/RuntimeGuardrailsSettings.tsx","components/UpdatePanel.tsx"]){
    const source=read(file);
    assert.match(source,/className="sf-t1 sf-system-card-2030 /);
    assert.doesNotMatch(source,/className="settings-card sf-t1/);
  }
  const foundation=read("ui/foundation.css");
  assert.match(foundation,/:where\(\.sf-shell :is\(\.main,\.sf-settings-modal-body\) p\)/);
  assert.doesNotMatch(foundation,/^\.sf-shell :is\(\.main,\.sf-settings-modal-body\) (?:p|small|button\.primary|input:not)/m);
  assert.doesNotMatch(foundation,/^\.sf-shell (?:\.main|:is\(\.main,\.sf-settings-modal-body\)) \.section-head h3/m,"shared section headings use one base typography rule");
  for(const file of ["components/QuestionBank.css","ui/aboutOpenSource.css"]){
    assert.doesNotMatch(read(file),/var\(--(?:text|muted|line|panel|panel-raised|accent|accent-text|soft-accent|bg)\)/,file);
  }
  assert.match(read("ui/AboutOpenSourcePanel.tsx"),/className="sf-t1 sf-about-section"/);
});
