// Orthogonal link routing around fixed boxes: Dijkstra on a grid built from the box edges.
const M=10, BEND=70, SHARE=6, CROSS=26, PORT_REUSE=40;

class Heap{ a=[]; push(k,v){ const a=this.a; a.push([k,v]); let i=a.length-1; while(i){ const p=(i-1)>>1; if(a[p][0]<=a[i][0]) break; [a[p],a[i]]=[a[i],a[p]]; i=p; } }
  pop(){ const a=this.a,t=a[0],l=a.pop(); if(a.length){ a[0]=l; let i=0; for(;;){ let s=i; const x=2*i+1,y=x+1; if(x<a.length&&a[x][0]<a[s][0]) s=x; if(y<a.length&&a[y][0]<a[s][0]) s=y; if(s===i) break; [a[s],a[i]]=[a[i],a[s]]; i=s; } } return t; }
  get size(){ return this.a.length; } }

const DIRS=[[1,0],[0,1],[-1,0],[0,-1]];
function ports(b){
  const out=[];
  for(const f of [.5,.25,.75]){
    out.push({p:[b.x+b.w*f,b.y],q:[b.x+b.w*f,b.y-M],d:3},{p:[b.x+b.w*f,b.y+b.h],q:[b.x+b.w*f,b.y+b.h+M],d:1});
    out.push({p:[b.x,b.y+b.h*f],q:[b.x-M,b.y+b.h*f],d:2},{p:[b.x+b.w,b.y+b.h*f],q:[b.x+b.w+M,b.y+b.h*f],d:0});
  }
  return out.map(o=>({...o,p:o.p.map(Math.round),q:o.q.map(Math.round)}));
}

export function routeEdges(tour,owner){
  const {zones,nodes,edges,meta}=tour, byId=Object.fromEntries(nodes.map(n=>[n.id,n]));
  const boxes=nodes.filter(n=>!n.parent);
  // a zone's label is an obstacle too, so no link runs through the text
  const labels=zones.map(z=>({x:z.x+6,y:z.y+4,w:Math.ceil(z.label.length*7.4)+12,h:18}));
  const solid=[...boxes.map(b=>({x:b.x-M,y:b.y-M,w:b.w+2*M,h:b.h+2*M})),...labels];
  const portsOf=Object.fromEntries(boxes.map(b=>[b.id,ports(b)]));

  const xs=new Set(), ys=new Set();
  for(const b of solid){ xs.add(b.x).add(b.x+b.w).add(b.x-8).add(b.x+b.w+8); ys.add(b.y).add(b.y+b.h).add(b.y-8).add(b.y+b.h+8); }
  for(const z of zones){ for(const o of [-20,-12,12,20]){ xs.add(z.x+(o<0?0:z.w)+o); ys.add(z.y+(o<0?0:z.h)+o); } }
  for(const ps of Object.values(portsOf)) for(const {q} of ps){ xs.add(q[0]); ys.add(q[1]); }
  const X=[...xs].map(Math.round).filter(v=>v>=2&&v<=meta.canvas.w-2).sort((a,b)=>a-b).filter((v,i,a)=>v!==a[i-1]);
  const Y=[...ys].map(Math.round).filter(v=>v>=2&&v<=meta.canvas.h-2).sort((a,b)=>a-b).filter((v,i,a)=>v!==a[i-1]);
  const xi=new Map(X.map((v,i)=>[v,i])), yi=new Map(Y.map((v,i)=>[v,i])), NX=X.length, NY=Y.length;

  // blocked[d] marks the step out of a grid point in direction d (0 right, 1 down)
  const hit=(ax,ay,bx,by)=>solid.some(s=>Math.max(ax,bx)>s.x&&Math.min(ax,bx)<s.x+s.w&&Math.max(ay,by)>s.y&&Math.min(ay,by)<s.y+s.h)
    ||solid.some(s=>ax===bx?(ax>s.x&&ax<s.x+s.w&&Math.max(ay,by)>s.y&&Math.min(ay,by)<s.y+s.h):(ay>s.y&&ay<s.y+s.h&&Math.max(ax,bx)>s.x&&Math.min(ax,bx)<s.x+s.w));
  const blockR=new Uint8Array(NX*NY), blockD=new Uint8Array(NX*NY);
  for(let j=0;j<NY;j++) for(let i=0;i<NX;i++){ if(i+1<NX) blockR[j*NX+i]=hit(X[i],Y[j],X[i+1],Y[j])?1:0; if(j+1<NY) blockD[j*NX+i]=hit(X[i],Y[j],X[i],Y[j+1])?1:0; }
  const usedR=new Uint16Array(NX*NY), usedD=new Uint16Array(NX*NY), usedV=new Uint16Array(NX*NY), portUse=new Map();

  const route=(sid,tid)=>{
    const dist=new Float64Array(NX*NY*4).fill(Infinity), prev=new Int32Array(NX*NY*4).fill(-1), heap=new Heap();
    const goals=new Map();
    for(const g of portsOf[tid]){ const k=yi.get(g.q[1])*NX+xi.get(g.q[0]); if(Number.isNaN(k)) continue; goals.set(k*4+((g.d+2)%4),g); }
    const starts=new Map();
    for(const s of portsOf[sid]){ const k=yi.get(s.q[1])*NX+xi.get(s.q[0]); if(Number.isNaN(k)) continue;
      const st=k*4+s.d, c=(portUse.get(s.p.join())||0)*PORT_REUSE; if(c<dist[st]){ dist[st]=c; heap.push(c,st); starts.set(st,s); } }
    let end=-1;
    while(heap.size){
      const [c,st]=heap.pop(); if(c>dist[st]) continue;
      if(goals.has(st)){ end=st; break; }
      const k=st>>2, d=st&3, i=k%NX, j=(k/NX)|0;
      for(let nd=0;nd<4;nd++){
        if((nd+2)%4===d) continue;
        const [dx,dy]=DIRS[nd], ni=i+dx, nj=j+dy;
        if(ni<0||nj<0||ni>=NX||nj>=NY) continue;
        const e=dx?(dx>0?k:k-1):(dy>0?k:k-NX), horizontal=dx!==0;
        if((horizontal?blockR:blockD)[e]) continue;
        const nk=nj*NX+ni, len=Math.abs(X[ni]-X[i])+Math.abs(Y[nj]-Y[j]);
        const share=(horizontal?usedR:usedD)[e]*SHARE*len, cross=usedV[nk]&&!(horizontal?usedR:usedD)[e]?CROSS:0;
        const nc=c+len+share+cross+(nd===d?0:BEND), ns=nk*4+nd;
        if(nc<dist[ns]){ dist[ns]=nc; prev[ns]=st; heap.push(nc,ns); }
      }
    }
    if(end<0) return null;
    const cells=[]; let s=end; while(s>=0){ cells.push(s); s=prev[s]; } cells.reverse();
    const pts=cells.map(c=>{ const k=c>>2; return [X[k%NX],Y[(k/NX)|0]]; });
    for(let a=0;a+1<cells.length;a++){ const k1=cells[a]>>2,k2=cells[a+1]>>2; const lo=Math.min(k1,k2);
      (Math.abs(k1-k2)===1?usedR:usedD)[lo]++; usedV[k1]++; usedV[k2]++; }
    const sp=starts.get(cells[0]), gp=goals.get(end);
    for(const p of [sp,gp]) portUse.set(p.p.join(),(portUse.get(p.p.join())||0)+1);
    return [sp.p,...pts,gp.p];
  };

  const simplify=pts=>pts.filter((p,i)=>{ if(i===0||i===pts.length-1) return true; const a=pts[i-1],b=pts[i+1];
    return !((a[0]===p[0]&&p[0]===b[0])||(a[1]===p[1]&&p[1]===b[1])); }).filter((p,i,a)=>!i||p[0]!==a[i-1][0]||p[1]!==a[i-1][1]);

  // older links route first, so the early lessons stay the cleanest
  const failed=[];
  for(const e of [...edges].sort((a,b)=>a.born-b.born)){
    const a=owner(e.a), b=owner(e.b);
    if(a===b){ e.drop=true; continue; }
    const pts=route(a,b);
    if(pts) e.pts=simplify(pts);
    else { failed.push(e.id); const A=byId[a],B=byId[b]; e.pts=[[A.x+A.w/2,A.y+A.h/2],[B.x+B.w/2,B.y+B.h/2]]; }
  }
  tour.edges=edges.filter(e=>!e.drop).map(({drop,...e})=>e);
  if(failed.length) console.warn("links with no clean route:",failed.join(", "));
}
