const test=require("node:test");
const assert=require("node:assert/strict");
const React=require("react");
const {create,act}=require("react-test-renderer");
const load=require("./helpers/load.cjs");

test("diagnostic stat strip uses retained events and result filtering preserves the other fields",()=>{
  const {OperationLogsView}=load("ui/ActivityViews.tsx");
  const event=(id,result)=>({id,at:"2026-12-01T00:00:00Z",platform:"雨课堂",action:"读取记录",result,detail:"本机记录"});
  const activity=[event("1","warning"),event("2","success"),event("3","info"),event("4","warning")];
  const filter={platform:"雨课堂",result:"all",query:"记录"};
  let changed=null,view;
  try{
    act(()=>{view=create(React.createElement(OperationLogsView,{activity,courses:[],filter,onFilterChange:v=>changed=v,inspectCourse:()=>{},onClear:()=>{}}));});
    const cells=view.root.findAllByType("button").filter(node=>node.props.className?.includes("sf-diagnostic-cell"));
    assert.equal(cells.length,4);
    assert.deepEqual(cells.map(node=>node.findByType("strong").props.children),[4,1,2,1]);
    assert.equal(cells[0].props["aria-pressed"],true);
    act(()=>cells[2].props.onClick());
    assert.deepEqual(changed,{...filter,result:"warning"});
  }finally{if(view)act(()=>view.unmount());}
});
