const test=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs");
const path=require("node:path");
const read=p=>fs.readFileSync(path.join(__dirname,"..",p),"utf8");

test("notification center uses real ActivityEntry data and keeps clearing separate from log deletion",()=>{
 const panel=read("src/ui/NotificationCenter.tsx");
 const shell=read("src/ui/AppShell.tsx");
 const app=read("src/App.tsx");
 const css=read("src/ui/notification-center.css");
 assert.match(panel,/ActivityEntry/);
 assert.match(panel,/event\.result==="warning"/);
 assert.match(panel,/studyflow\.notifications\.v1/);
 assert.match(panel,/readIds/);
 assert.match(panel,/dismissedIds/);
 assert.match(panel,/onOpenLogs/);
 assert.match(panel,/type Filter="all"\|"important"\|"read"/);
 assert.match(panel,/filter==="read"/);
 assert.match(panel,/>已读<\/button>/);
 assert.match(panel,/onDismissNotice/);
 assert.match(panel,/清空仅隐藏通知，不删除操作记录/);
 assert.match(shell,/<NotificationCenter open=\{noticeOpen\} events=\{activity\}/);
 assert.match(app,/activity=\{activity\}/);
 assert.match(css,/372px/);
 assert.match(css,/max-height:360px/);
 assert.doesNotMatch(panel,/localStorage\.removeItem\(.*activity/);
});
