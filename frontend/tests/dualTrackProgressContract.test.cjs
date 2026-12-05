const test=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs");
const path=require("node:path");
const read=file=>fs.readFileSync(path.join(__dirname,"..",file),"utf8");

test("playback and heartbeat panels use the canonical PR 260 dual-track contract",()=>{
 const playback=read("src/components/LegacyPlaybackPanel.tsx");
 const heartbeat=read("src/components/XuexitongHeartbeatPanel.tsx");
 const component=read("src/ui/DualTrackProgressBar.tsx");
 assert.match(component,/confirmedPct:\s*number\s*\|\s*null/);
 assert.match(component,/sentPct:\s*number\s*\|\s*null/);
 assert.match(playback,/<DualTrackProgressBar sentPct=/);
 assert.match(playback,/confirmedPct=\{yktProgress\?\.server_percent\?\?null\}/);
 assert.match(heartbeat,/<DualTrackProgressBar sentPct=/);
 assert.match(heartbeat,/confirmedPct=\{serverPercent\}/);
 assert.match(heartbeat,/tone=\{task\.server_confirmed\?"done":"default"\}/);
});
