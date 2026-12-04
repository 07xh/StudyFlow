const test=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs");
const path=require("node:path");
const crypto=require("node:crypto");
const root=path.join(__dirname,"../src/prototype2030");
test("prototype source styles match the exact uploaded HTML style block bytes",()=>{
 for(const [name,hash] of [["source-utilities.css","c3cd1d5f2f34bab1108c9697f97914b87f87a04bb7f7d0d19da7b0b5ef4a363c"],["source-design.css","c57e76ddce405997826ad68564be224a561739f7a85ad4aa61d3516a515c6dd3"]]){
  assert.equal(crypto.createHash("sha256").update(fs.readFileSync(path.join(root,name))).digest("hex"),hash);
 }
});
test("prototype entry does not import legacy shell CSS or production IPC",()=>{
 for(const name of fs.readdirSync(root).filter(n=>/\.(ts|tsx)$/.test(n))){
  // Allow only the existing pure presentation helper and erased response-type imports.
  const source=fs.readFileSync(path.join(root,name),"utf8").replace(/^import type \{[^}]+\} from "\.\.\/(?:types|bridge)";?$/gm,"").replace(/^import \{courseMetric\} from "\.\.\/presentation";?$/gm,"");
  assert.doesNotMatch(source,/from\s+["'](?:\.\.\/|@tauri-apps)|import\s+["'](?:\.\.\/|.*foundation\.css)/,name);
 }
});
