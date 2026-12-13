const test=require("node:test"),assert=require("node:assert/strict");
const fs=require("node:fs"),path=require("node:path");
const source=file=>fs.readFileSync(path.join(__dirname,"..","src",file),"utf8");
const zIndex=(css,selector)=>{
  const block=css.split(selector+"{")[1];
  assert.ok(block,selector+" rule must exist");
  const match=/z-index:\s*(?:var\([^,]+,\s*)?(\d+)/.exec(block.split("}")[0]);
  assert.ok(match,selector+" must have an explicit layer");
  return Number(match[1]);
};

test("Zhidao QR session renders inline in the approved platform auth card",()=>{
  const qr=source("ZhidaoQrDialog.tsx"),app=source("App.tsx");
  const login=source("components/ZhidaoMigration.tsx"),css=source("ui/platform-auth-2.0.30.css");
  assert.match(login,/<ZhidaoQrDialog inline/);
  assert.match(login,/onQrVerified/);
  assert.match(login,/sf-auth-qr-image-area/);
  assert.match(qr,/inline\?:boolean/);
  assert.match(qr,/if\(inline\)return/);
  assert.match(qr,/className="sf-auth-qr-image"/);
  assert.match(css,/\.sf-auth-qr-image-area\{width:156px;height:156px/);
  assert.doesNotMatch(app,/qrOpen|onOpenNative|ZhidaoQrDialog/);
});

test("QR dialog fallback remains above confirmation dialogs and keeps themed controls",()=>{
  const qr=source("ZhidaoQrDialog.tsx"),css=source("ui/foundation.css");
  assert.match(qr,/import \{createPortal\} from "react-dom"/);
  assert.match(qr,/createPortal\(<div className="qr-backdrop"/);
  const layer=zIndex(css,".qr-backdrop");
  assert.ok(layer>zIndex(source("ui/interactions.css"),".sf-dialog-overlay"));
  assert.match(css,/\.qr-dialog\{[^}]*overflow:auto/);
  assert.match(css,/\.qr-image\{[^}]*object-fit:contain/);
  assert.match(css,/\.qr-backdrop \.qr-footer \.secondary\{color:var\(--qr-fg/);
});
