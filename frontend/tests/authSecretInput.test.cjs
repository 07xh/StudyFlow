const test=require("node:test");
const assert=require("node:assert/strict");
const React=require("react");
const {act,create}=require("react-test-renderer");
const load=require("./helpers/load.cjs");
test("auth secrets are masked by default and reset after the field is cleared",async()=>{
  const {AuthSecretInput}=load("ui/AuthSecretInput.tsx");
  let view;
  const field=value=>React.createElement(AuthSecretInput,{type:"password",value,onChange:()=>{}});
  try{
    await act(async()=>{view=create(field("synthetic-test-value"));});
    assert.equal(view.root.findByType("input").props.type,"password");
    await act(async()=>view.root.findByType("button").props.onClick());
    assert.equal(view.root.findByType("input").props.type,"text");
    await act(async()=>view.update(field("")));
    assert.equal(view.root.findByType("input").props.type,"password");
    await act(async()=>view.update(field("another-test-value")));
    assert.equal(view.root.findByType("input").props.type,"password");
  }finally{if(view)act(()=>view.unmount());}
});
