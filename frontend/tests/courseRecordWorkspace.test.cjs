const test=require("node:test");
const assert=require("node:assert/strict");
const React=require("react");
const fs=require("node:fs");
const path=require("node:path");
const {act,create}=require("react-test-renderer");
const load=require("./helpers/load.cjs");

const {CourseRecordWorkspace,CourseRecordRow}=load("ui/CourseRecordViews.tsx");
const slot=(name)=>React.createElement("span",{"data-slot-content":name},name);

test("shared course workspace renders slots in the original 2.0.30 order",()=>{
  assert.equal(typeof CourseRecordWorkspace,"function");
  let view;
  try{
    act(()=>{view=create(React.createElement(CourseRecordWorkspace,{
      label:"课程章节记录",
      summary:slot("summary"),
      status:slot("status"),
      toolbar:slot("toolbar"),
      footer:slot("footer"),
      drawer:slot("drawer"),
      children:slot("groups")
    }));});
    const root=view.root.findByProps({"data-record-workspace":"true"});
    assert.match(root.parent.props.className,/sf-course-record-workspace/);
    const order=root.findAll(node=>node.props["data-record-slot"])
      .map(node=>node.props["data-record-slot"]);
    assert.deepEqual(order,["summary","status","toolbar","groups","footer","drawer"]);
  }finally{if(view)act(()=>view.unmount());}
});

test("shared course record row supports article and list-item semantics with an accessible detail action",()=>{
  assert.equal(typeof CourseRecordRow,"function");
  let opened=0,article,task;
  try{
    act(()=>{
      article=create(React.createElement(CourseRecordRow,{
        title:"第一节视频",leading:slot("evidence"),
        status:slot("status"),meta:slot("meta"),actions:slot("actions"),
        onOpen:()=>{opened++;}
      }));
      task=create(React.createElement(CourseRecordRow,{
        as:"li",title:"单元练习",rowClassName:"sf-xxt-task-item",
        leading:slot("type"),status:slot("task-status"),
        onOpen:()=>{opened++;}
      }));
    });
    const articleRoot=article.root.findByType("article");
    assert.ok(articleRoot.findByProps({"data-record-row":"true"}));
    assert.equal(article.root.findByType("button").props["aria-keyshortcuts"],"ArrowUp ArrowDown Enter");
    act(()=>article.root.findByType("button").props.onClick());
    assert.equal(opened,1);
    assert.equal(task.root.findByType("li").props["data-record-row"],"true");
    act(()=>task.root.findByType("button").props.onClick());
    assert.equal(opened,2);
  }finally{
    if(article)act(()=>article.unmount());
    if(task)act(()=>task.unmount());
  }
});


test("all four providers compose course records through the shared 2.0.30 workspace and row",()=>{
  const providers=[
    "components/ZhidaoCourseDetailPanel.tsx",
    "components/YuketangCourseDetailPanel.tsx",
    "components/UCampusCourseDetailPanel.tsx",
    "components/XuexitongPanels.tsx"
  ];
  for(const relative of providers){
    const source=fs.readFileSync(path.join(__dirname,"../src",relative),"utf8");
    assert.match(source,/CourseRecordWorkspace/,`${relative} must use the shared course-record workspace`);
    assert.ok(source.includes("<CourseRecordWorkspace "),`${relative} must compose the shared workspace`);
    assert.match(source,/CourseRecordRow/,`${relative} must use the shared record row`);
    assert.ok(source.includes("<CourseRecordRow"),`${relative} must render rows through the shared record row`);
    assert.match(source,/CourseRecordToolbar/,`${relative} must use the shared filters and search`);
    assert.match(source,/CourseChapterGroup/,`${relative} must use the shared chapter accordion`);
    assert.match(source,/ChapterDetailDrawer/,`${relative} must use the shared detail drawer`);
    assert.doesNotMatch(source,/CourseWorkspaceSection/,`${relative} must not bypass the shared workspace`);
  }
});

test("course detail sticky header sticks flush to the .main scroll container without blur",()=>{
  const css=fs.readFileSync(path.join(__dirname,"../src/ui/workspace-2.0.30.css"),"utf8");
  assert.ok(css.includes(".sf-course-detail-topline{"),"course detail header selector must exist");
  assert.ok(css.includes("position:sticky;top:0;z-index:15;"),"course detail header must stick at top:0 inside .main");
});
