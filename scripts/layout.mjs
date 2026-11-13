// Place every zone, part and link. Positions are derived, so tour.json never stores them.
// 1. ELK arranges the parts inside each zone. 2. Zones sit on a col/row grid. 3. route.mjs draws the links.
import {createRequire} from "module";
import {routeEdges} from "./route.mjs";
const ELK=createRequire(import.meta.url)("./vendor/elk.bundled.js");

const CHAR=6.3, MARGIN=18, COL_GAP=48, ROW_GAP=40, CHIP_H=24, CHIP_GAP=6, CHIP_COLS=2;
const ZPAD={top:36,left:18,right:18,bottom:24}, TARGET_RATIO=1.3;

const wrapCount=(text,max)=>{ let lines=0,cur=""; for(const w of (text||"").split(" ")){ if((cur+" "+w).trim().length>max&&cur){ lines++; cur=w; } else cur=(cur+" "+w).trim(); } return lines+(cur?1:0); };

function sizeNode(n){
  const w=Math.max(184,Math.ceil(n.label.length*8.4)+56);
  const lines=Math.min(3,wrapCount(n.sub,Math.floor((w-22)/CHAR)));
  return {w,h:(lines?56+13*(lines-1):44)+(n.meter?38:0)};
}
function sizeGroup(chips){
  const cw=Math.max(100,...chips.map(c=>Math.ceil(c.label.length*6.9)+34));
  return {cw,w:CHIP_COLS*cw+(CHIP_COLS-1)*8+12,h:28+Math.ceil(chips.length/CHIP_COLS)*(CHIP_H+CHIP_GAP)+6};
}

// try both directions and keep the shape closest to the target
async function layoutZone(elk,members,links,sizes){
  let best=null;
  for(const direction of ["RIGHT","DOWN"]){
    const out=await elk.layout({id:"z",layoutOptions:{"elk.algorithm":"layered","elk.direction":direction,"elk.padding":"[top=0,left=0,bottom=0,right=0]",
      "elk.spacing.nodeNode":"22","elk.layered.spacing.nodeNodeBetweenLayers":"34","elk.spacing.componentComponent":"22",
      "elk.separateConnectedComponents":"true","elk.aspectRatio":String(TARGET_RATIO),"elk.layered.considerModelOrder.strategy":"NODES_AND_EDGES"},
      children:members.map(n=>({id:n.id,width:sizes[n.id].w,height:sizes[n.id].h})),
      edges:links.map((e,i)=>({id:"e"+i,sources:[e[0]],targets:[e[1]]}))});
    const score=Math.abs(Math.log(out.width/out.height/TARGET_RATIO))+out.width*out.height/4e6;
    if(!best||score<best.score) best={score,out};
  }
  return best.out;
}

export async function layout(tour){
  const {zones,nodes,edges}=tour, elk=new ELK();
  const byId=Object.fromEntries(nodes.map(n=>[n.id,n]));
  const chipsOf=id=>nodes.filter(n=>n.parent===id);
  const owner=id=>{ const n=byId[id]; if(!n) throw new Error(`link points at unknown part: ${id}`); return n.parent||n.id; };
  const sizes={};
  for(const n of nodes) if(!n.parent) sizes[n.id]=n.group?sizeGroup(chipsOf(n.id)):sizeNode(n);

  const inner={};
  for(const z of zones){
    const members=nodes.filter(n=>n.zone===z.id&&!n.parent), ids=new Set(members.map(n=>n.id));
    const links=edges.map(e=>[owner(e.a),owner(e.b)]).filter(([a,b])=>a!==b&&ids.has(a)&&ids.has(b));
    inner[z.id]=await layoutZone(elk,members,links,sizes);
  }

  // zones without a col/row fill a square-ish grid in the order given
  const side=Math.ceil(Math.sqrt(zones.length));
  zones.forEach((z,i)=>{ z.col??=i%side; z.row??=Math.floor(i/side); });
  const cols=[...new Set(zones.map(z=>z.col))].sort((a,b)=>a-b);
  const need=z=>({w:inner[z.id].width+ZPAD.left+ZPAD.right,h:inner[z.id].height+ZPAD.top+ZPAD.bottom});
  const stacks=cols.map(c=>zones.filter(z=>z.col===c).sort((a,b)=>a.row-b.row));
  const colH=stacks.map(s=>s.reduce((t,z)=>t+need(z).h,0)+(s.length-1)*ROW_GAP);
  const H=Math.max(...colH);
  let x=MARGIN;
  stacks.forEach((stack,i)=>{
    const w=Math.max(...stack.map(z=>need(z).w)), extra=(H-colH[i])/stack.length;
    let y=MARGIN;
    for(const z of stack){ Object.assign(z,{x,y,w,h:Math.round(need(z).h+extra)}); y+=z.h+ROW_GAP; }
    x+=w+COL_GAP;
  });

  for(const z of zones){
    const o=inner[z.id], ox=z.x+ZPAD.left+(z.w-ZPAD.left-ZPAD.right-o.width)/2, oy=z.y+ZPAD.top+(z.h-ZPAD.top-ZPAD.bottom-o.height)/2;
    for(const c of o.children||[]){
      const n=byId[c.id]; Object.assign(n,{x:Math.round(ox+c.x),y:Math.round(oy+c.y),w:sizes[c.id].w,h:sizes[c.id].h});
      if(n.group) chipsOf(n.id).forEach((chip,i)=>{ const col=i%CHIP_COLS,row=Math.floor(i/CHIP_COLS),{cw}=sizes[n.id];
        Object.assign(chip,{chip:true,x:n.x+6+col*(cw+8),y:n.y+28+row*(CHIP_H+CHIP_GAP),w:cw,h:CHIP_H}); });
    }
  }
  tour.meta.canvas={w:Math.round(x-COL_GAP+MARGIN+16),h:Math.round(H+2*MARGIN+16)};
  routeEdges(tour,owner);
  return tour;
}
