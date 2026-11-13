#!/usr/bin/env node
// Check tour data before a build: node check.mjs <tour.json> <code_dir>
// Errors stop the build. Warnings and the coverage list go to the human review.
import fs from "fs"; import path from "path";
import {layout} from "./layout.mjs";
const [dataPath,codeDir]=process.argv.slice(2);
if(!dataPath||!codeDir){ console.error("usage: check.mjs <tour.json> <code_dir>"); process.exit(2); }
const tour=JSON.parse(fs.readFileSync(dataPath,"utf8"));
const errors=[], warnings=[], err=m=>errors.push(m), warn=m=>warnings.push(m);
const {meta,zones,nodes,edges,lessons}=tour, NL=lessons.length;

for(const k of ["title","name","tagline","diagramLabel","key"]) if(!meta?.[k]) err(`meta.${k} is missing`);
const unique=(list,what)=>{ const s=new Set(); for(const x of list){ if(s.has(x.id)) err(`duplicate ${what} id: ${x.id}`); s.add(x.id); } return s; };
const zoneIds=unique(zones,"zone"), nodeIds=unique(nodes,"part"), edgeIds=unique(edges,"link");
const inRange=(v,where)=>{ if(!Number.isInteger(v)||v<1||v>NL) err(`${where}: lesson ${v} is outside 1-${NL}`); };
lessons.forEach((l,i)=>{ if(l.n!==i+1) err(`lesson ${i+1} has n=${l.n}`); if(!l.title||!l.short||!l.thesis) err(`L${l.n}: needs title, short and thesis`); if(!l.beats?.length) err(`L${l.n}: needs at least 1 beat`); });

for(const z of zones) inRange(z.born,`zone ${z.id}`);
for(const n of nodes){
  inRange(n.born,`part ${n.id}`);
  if(!n.label) err(`part ${n.id} has no label`);
  if(n.parent){ if(!nodes.some(p=>p.id===n.parent&&p.group)) err(`part ${n.id}: parent ${n.parent} is not a group`); }
  else if(!zoneIds.has(n.zone)) err(`part ${n.id}: unknown zone ${n.zone}`);
  for(const k of Object.keys(n.chg||{})){ inRange(+k,`part ${n.id} change`); if(+k<=n.born) err(`part ${n.id}: changed in L${k}, not after it is added in L${n.born}`); }
  if(n.external) continue;   // an outside service or tool: not in the code
  if(!n.src) warn(`part ${n.id} has no src path`);
  else if(!fs.existsSync(path.join(codeDir,n.src))) err(`part ${n.id}: src not in the finished code: ${n.src}`);
}
for(const e of edges){ inRange(e.born,`link ${e.id}`);
  for(const end of [e.a,e.b]) if(!nodeIds.has(end)) err(`link ${e.id}: unknown part ${end}`);
  const later=Math.max(...[e.a,e.b].map(id=>nodes.find(n=>n.id===id)?.born||1));
  if(e.born<later) err(`link ${e.id}: born L${e.born}, before its part exists (L${later})`); }
for(const l of lessons) (l.beats||[]).forEach((b,i)=>{ const at=`L${l.n} beat ${i+1}`;
  if(!b.t||!b.body) err(`${at}: needs t and body`);
  for(const id of b.focus||[]) if(!nodeIds.has(id)) err(`${at}: unknown focus part ${id}`);
  for(const id of b.flow||[]){ if(!edgeIds.has(id)) err(`${at}: unknown flow link ${id}`);
    else if(!meta.blueprint||l.n>1){ const e=edges.find(x=>x.id===id); if(e.born>l.n) err(`${at}: flow link ${id} does not exist until L${e.born}`); } }
  if(/—/.test(b.body)) warn(`${at}: body has an em-dash`); });

// the build-up rule: each lesson after a blueprint must change something
for(const l of lessons){ if(meta.blueprint&&l.n===1) continue;
  if(!nodes.some(n=>n.born===l.n||n.chg?.[l.n])&&!edges.some(e=>e.born===l.n)) warn(`L${l.n} adds and changes nothing`); }
if(nodes.filter(n=>!n.parent).length>60) warn(`more than 60 parts: group them, the diagram gets hard to read`);
for(const z of zones){ const c=nodes.filter(n=>n.zone===z.id).length; if(c===0) err(`zone ${z.id} is empty`); if(c>16) warn(`zone ${z.id} has ${c} parts, the limit is 16`); }

// layout checks
if(!errors.length){
  const plan=JSON.parse(JSON.stringify(tour)); const warnLog=console.warn; console.warn=m=>warn(String(m)); await layout(plan); console.warn=warnLog;
  const boxes=plan.nodes.filter(n=>!n.parent);
  const over=(a,b)=>a.x<b.x+b.w&&b.x<a.x+a.w&&a.y<b.y+b.h&&b.y<a.y+a.h;
  for(let i=0;i<boxes.length;i++) for(let j=i+1;j<boxes.length;j++) if(over(boxes[i],boxes[j])) err(`parts overlap: ${boxes[i].id}, ${boxes[j].id}`);
  for(const e of plan.edges){ const p=e.pts; for(let i=0;i+1<p.length;i++){ const [x1,y1]=p[i],[x2,y2]=p[i+1];
    for(const b of boxes){
      const seg={x:Math.min(x1,x2),y:Math.min(y1,y2),w:Math.abs(x2-x1),h:Math.abs(y2-y1)};
      if(seg.x<b.x+b.w-1&&b.x+1<seg.x+seg.w+.5&&seg.y<b.y+b.h-1&&b.y+1<seg.y+seg.h+.5) warn(`link ${e.id} crosses part ${b.id}`); } } }
  console.log(`layout: canvas ${plan.meta.canvas.w}x${plan.meta.canvas.h}, ${boxes.length} parts, ${plan.edges.length} links`);
}

// rule 1: the finished code is the end point, so report source folders no part claims
const srcs=nodes.map(n=>(n.src||"").replace(/\/$/,"")).filter(Boolean);
const covered=d=>srcs.some(s=>s===d||s.startsWith(d+"/")||d.startsWith(s+"/"));
const skip=new Set(["node_modules","__pycache__","dist","build","docs","tests","test","assets","static","images","tasks",".git",".github",".venv"]);
const SRC=/\.(py|ts|tsx|js|jsx|mjs|go|rs|java|kt|rb|cs|cpp|c|swift|php)$/;
const hasCode=d=>{ try{ return fs.readdirSync(d,{withFileTypes:true}).some(f=>f.isFile()?SRC.test(f.name):!skip.has(f.name)&&!f.name.startsWith(".")&&hasCode(path.join(d,f.name))); }catch{ return false; } };
const roots=(tour.meta.codeRoots||["."]);
const uncovered=[];
const visit=(rel,depth)=>{ for(const f of fs.readdirSync(path.join(codeDir,rel),{withFileTypes:true})){ if(!f.isDirectory()||skip.has(f.name)||f.name.startsWith(".")) continue;
  const d=path.join(rel,f.name); if(!hasCode(path.join(codeDir,d))) continue;
  if(!covered(d)) uncovered.push(d); else if(depth<3&&!srcs.includes(d)) visit(d,depth+1); } };
for(const r of roots) visit(r,1);

for(const w of warnings) console.log("warning:",w);
if(uncovered.length) console.log("code no part covers:\n  "+uncovered.join("\n  "));
for(const e of errors) console.log("ERROR:",e);
console.log(`${errors.length} errors, ${warnings.length} warnings, ${uncovered.length} uncovered folders`);
process.exit(errors.length?1:0);
