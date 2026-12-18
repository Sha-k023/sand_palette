const c=document.getElementById('c'),g=c.getContext('2d'),size=document.getElementById('size');
const palettes=[
  ['#ff4d6d','#ff9f1c','#ffd60a','#2ec46f','#00b4d8','#4361ee','#b5179e'],
  ['#ffd166','#ffb03a','#ff8c42','#ff5e5b','#e63962','#b23a7a','#7b3f8c'],
  ['#caf0f8','#ade8f4','#90e0ef','#48cae4','#00b4d8','#0096c7','#0077b6','#023e8a','#89c2ff','#4ea8ff','#1e90ff','#4361ee','#3a0ca3','#1d4ed8','#5e7ce2']];
let colors=palettes[0],COUNT=6000,SIZE=5;
const $=id=>document.getElementById(id);
const bar=document.querySelector('.bar');
let barH=0,dirty=true,clampAll=true,changed=false,fc=0;
const redraw=()=>{dirty=true;};
const G=(x,y,vx,vy,k,col)=>({x,y,vx,vy,s:SIZE,k,col,tx:undefined,ty:undefined});
let W,H,d=1,z=1,vx=0,vy=0,grains=[];
const HOME=.5,MIN=.5;
let tz=1,tvx=0,tvy=0,hover=null;
const moving=new Set();
function zoomTo(nz,mx,my,px=0,py=0){
  nz=Math.max(MIN,Math.min(8,nz));
  tvx=mx-(mx-tvx)*nz/tz+px;tvy=my-(my-tvy)*nz/tz+py;tz=nz;
  const B=box(),bm=barH+24;
  tvx=Math.max(W-8-B.r*tz,Math.min(8-B.l*tz,tvx));
  tvy=Math.max(H-bm-B.b*tz,Math.min(8-B.t*tz,tvy));
}
c.addEventListener('wheel',e=>{
  e.preventDefault();
  const r=c.getBoundingClientRect();
  zoomTo(tz*Math.exp(-e.deltaY*(e.deltaMode?.05:.0015)),e.clientX-r.left,e.clientY-r.top);
},{passive:false});
const fingers=new Map();let pinch=null;
const two=()=>{const [a,b]=[...fingers.values()],r=c.getBoundingClientRect();
  return{d:Math.hypot(a.x-b.x,a.y-b.y)||1,x:(a.x+b.x)/2-r.left,y:(a.y+b.y)/2-r.top};};
c.addEventListener('pointerdown',e=>{
  if(e.pointerType!=='touch')return;
  fingers.set(e.pointerId,{x:e.clientX,y:e.clientY});
  if(fingers.size>1){e.stopImmediatePropagation();if(fingers.size===2){drag=null;if(!sel.size)loop=[];pinch=two();}}
},true);
c.addEventListener('pointermove',e=>{
  if(!fingers.has(e.pointerId))return;
  fingers.set(e.pointerId,{x:e.clientX,y:e.clientY});
  if(pinch&&fingers.size===2){const n=two();zoomTo(tz*n.d/pinch.d,n.x,n.y,n.x-pinch.x,n.y-pinch.y);pinch=n;}
},true);
for(const t of ['pointerup','pointercancel'])c.addEventListener(t,e=>{fingers.delete(e.pointerId);if(fingers.size<2)pinch=null;},true);
function scatter(){
  const gauss=()=>Math.sqrt(-2*Math.log(1-Math.random()))*Math.cos(Math.random()*Math.PI*2);
  const S=Math.min(W,H),spots=Array.from({length:25},()=>({x:W/2+gauss()*S*.28,y:H/2+gauss()*S*.28,r:S*(.02+Math.random()*.1)}));
  const B=box();
  grains=Array.from({length:COUNT},(_,i)=>{
    const q=Math.random()<.65?spots[Math.floor(Math.random()*spots.length)]:{x:W/2,y:H/2,r:S*.45};
    let x=q.x+gauss()*q.r,y=q.y+gauss()*q.r;
    if(x<B.l||x>B.r||y<B.t||y>B.b){x=B.l+Math.random()*(B.r-B.l);y=B.t+Math.random()*(B.b-B.t);}
    return G(x,y,0,0,i%colors.length);
  });
}
function resize(){
  const ow=W,oh=H;d=Math.min(devicePixelRatio||1,1.5);
  W=c.clientWidth;H=c.clientHeight;c.width=W*d;c.height=H*d;
  barH=bar.offsetHeight;clampAll=true;dirty=true;
  if(!ow)scatter();
  else for(const p of grains){p.x*=W/ow;p.y*=H/oh;}
}
const pos=e=>{const r=c.getBoundingClientRect();return{x:(e.clientX-r.left-vx)/z,y:(e.clientY-r.top-vy)/z}};
let tool='push',drag=null,sel=new Set(),loop=[];
const clearSel=()=>{sel.clear();loop=[];drag=null;};
const undo=[],UNDO_MAX=30;
const updateUndo=()=>{$('undo').disabled=!undo.length;};
function snapshot(){
  const n=grains.length,x=new Float32Array(n),y=new Float32Array(n),kind=new Array(n);
  for(let i=0;i<n;i++){const p=grains[i];x[i]=(p.tx??p.x)/W;y[i]=(p.ty??p.y)/H;kind[i]=p.col??p.k;}
  return{x,y,kind};
}
function touch(){
  if(!drag||!drag.snap)return;
  undo.push(drag.snap);drag.snap=null;
  const lim=Math.min(UNDO_MAX,Math.max(5,Math.floor(2e6/(grains.length||1))));
  while(undo.length>lim)undo.shift();
  updateUndo();
}
function undoLast(){
  const s=undo.pop();if(!s)return;
  moving.clear();clearSel();
  grains=Array.from(s.kind,(kd,i)=>typeof kd==='string'
    ?G(s.x[i]*W,s.y[i]*H,0,0,-1,kd):G(s.x[i]*W,s.y[i]*H,0,0,kd));
  clampAll=true;dirty=true;
  updateUndo();
}
$('undo').onclick=undoLast;
const GREEN='#82af3c';
let creep=false,creepR=30,creepTick=0;
let head=new Int32Array(1),nxt=new Int32Array(1);
function erode(){
  const cell=creepR,r2=cell*cell,B=box(),n=grains.length;
  const gw=Math.ceil((B.r-B.l)/cell)+1,gh=Math.ceil((B.b-B.t)/cell)+1,gc=gw*gh;
  if(head.length<gc)head=new Int32Array(gc);
  if(nxt.length<n)nxt=new Int32Array(n);
  head.fill(-1,0,gc);
  const cl=(v,m)=>v<0?0:v>=m?m-1:v;
  for(let i=0;i<n;i++){
    const p=grains[i];
    if(p.col===GREEN){
      const ci=cl(Math.floor((p.x-B.l)/cell),gw)+cl(Math.floor((p.y-B.t)/cell),gh)*gw;
      nxt[i]=head[ci];head[ci]=i;
    }
  }
  let any=false;
  for(let i=0;i<n;i++){
    const p=grains[i];
    if(p.col===GREEN)continue;
    const r=Math.random();
    if(r<.0025){p.col=GREEN;p.k=-1;any=true;continue;}
    if(r>.08)continue;
    const gx=cl(Math.floor((p.x-B.l)/cell),gw),gy=cl(Math.floor((p.y-B.t)/cell),gh);
    let hit=false;
    for(let a=Math.max(0,gx-1);a<=Math.min(gw-1,gx+1)&&!hit;a++)
      for(let b=Math.max(0,gy-1);b<=Math.min(gh-1,gy+1)&&!hit;b++)
        for(let q=head[a+b*gw];q>=0;q=nxt[q]){
          const o=grains[q];
          if((o.x-p.x)**2+(o.y-p.y)**2<r2){hit=true;break;}
        }
    if(hit){p.col=GREEN;p.k=-1;any=true;}
  }
  if(any)dirty=true;
}
addEventListener('keydown',e=>{
  if((e.ctrlKey||e.metaKey)&&!e.shiftKey&&e.key.toLowerCase()==='z'&&$('start').hidden){e.preventDefault();undoLast();}
});
for(const b of document.querySelectorAll('[data-t]'))b.onclick=()=>{
  tool=b.dataset.t;clearSel();redraw();
  for(const o of document.querySelectorAll('[data-t]'))o.setAttribute('aria-pressed',o===b);
  document.getElementById('range').hidden=!['push','scatter','drop','erase'].includes(tool);
  $('colors').hidden=tool!=='drop';
};
function push(a,b){
  const R=size.value/z,len=Math.hypot(b.x-a.x,b.y-a.y);
  if(!len)return;
  const ux=(b.x-a.x)/len,uy=(b.y-a.y)/len;
  let hit=false;
  const x0=Math.min(a.x,b.x)-R,x1=Math.max(a.x,b.x)+R,y0=Math.min(a.y,b.y)-R,y1=Math.max(a.y,b.y)+R;
  for(const p of grains){
    if(p.x<x0||p.x>x1||p.y<y0||p.y>y1)continue;
    const x=p.x-a.x,y=p.y-a.y,u=x*ux+y*uy,w=y*ux-x*uy;
    if(Math.abs(w)>=R)continue;
    const h=Math.sqrt(R*R-w*w);
    if(u<-h||u>len+h)continue;
    const nu=len+h+Math.random()*R*.25;
    p.x=a.x+ux*nu-uy*w;p.y=a.y+uy*nu+ux*w;
    p.vx=ux*Math.min(len,30)*.12+Math.random()-.5;
    p.vy=uy*Math.min(len,30)*.12+Math.random()-.5;
    hit=true;
  }
  if(hit)touch();
}
let MAX=20000;
let dropColor=colors[0];
function setColor(col){
  dropColor=col;$('pick').value=col;
  for(const o of $('swatches').children)o.setAttribute('aria-pressed',o.dataset.c===col);
}
function swatches(){
  const n=Math.min(7,colors.length);
  $('swatches').replaceChildren(...Array.from({length:n},(_,i)=>{
    const col=creep?GREEN:colors[Math.floor(i*colors.length/n)],b=document.createElement('button');
    b.dataset.c=col;b.style.background=col;b.setAttribute('aria-label',col);b.onclick=()=>setColor(col);
    return b;
  }));
  setColor(creep?GREEN:colors[0]);
}
$('pick').oninput=()=>setColor($('pick').value);
function drop(m){
  const R=size.value/z*.6,B=box();
  const n=Math.max(1,Math.min(8,Math.round(Math.PI*R*R/(SIZE*SIZE)/6))),v=.4*Math.min(1,R/15);
  for(let i=0;i<n&&grains.length<MAX;i++){
    const an=Math.random()*Math.PI*2,q=Math.sqrt(Math.random())*R;
    const x=Math.max(B.l,Math.min(B.r-SIZE,m.x+Math.cos(an)*q-SIZE/2)),y=Math.max(B.t,Math.min(B.b-SIZE,m.y+Math.sin(an)*q-SIZE/2));
    grains.push(G(x,y,Math.cos(an)*v,Math.sin(an)*v,-1,dropColor));
  }
}
function erase(a,b){
  const R=size.value/z,R2=R*R,dx=b.x-a.x,dy=b.y-a.y,L=dx*dx+dy*dy;
  const x0=Math.min(a.x,b.x)-R-SIZE,x1=Math.max(a.x,b.x)+R+SIZE,y0=Math.min(a.y,b.y)-R-SIZE,y1=Math.max(a.y,b.y)+R+SIZE;
  const n0=grains.length;let j=0;
  for(let i=0;i<n0;i++){
    const p=grains[i];
    if(p.x>=x0&&p.x<=x1&&p.y>=y0&&p.y<=y1){
      const x=p.x+p.s/2-a.x,y=p.y+p.s/2-a.y,t=L?Math.max(0,Math.min(1,(x*dx+y*dy)/L)):0;
      const ex=x-dx*t,ey=y-dy*t;
      if(ex*ex+ey*ey<R2){moving.delete(p);continue;}
    }
    grains[j++]=p;
  }
  grains.length=j;
  if(j<n0)touch();
}
function nearest(m,max){
  let best=null,bd=max*max;
  for(const p of grains){const ex=p.x+p.s/2-m.x,ey=p.y+p.s/2-m.y,dd=ex*ex+ey*ey;if(dd<bd){bd=dd;best=p;}}
  return best;
}
function inside(p,poly){
  let hit=false;
  for(let i=0,j=poly.length-1;i<poly.length;j=i++){
    const a=poly[i],b=poly[j];
    if((a.y>p.y)!==(b.y>p.y)&&p.x<(b.x-a.x)*(p.y-a.y)/(b.y-a.y)+a.x)hit=!hit;
  }
  return hit;
}
c.addEventListener('pointerdown',e=>{
  if(drag)return;
  c.setPointerCapture(e.pointerId);
  redraw();
  const m=pos(e);drag={id:e.pointerId,last:m,mode:tool,snap:tool==='select'?null:snapshot()};
  if(tool==='one'){drag.grain=nearest(m,(e.pointerType==='touch'?26:16)/z);hover=null;if(drag.grain)drag.grain.vx=drag.grain.vy=0;}
  if(tool==='erase')erase(m,m);
  if(tool==='select'){
    const nn=sel.size?nearest(m,14/z):null;
    if(sel.size&&(inside(m,loop)||nn&&sel.has(nn))){drag.mode='move';drag.snap=snapshot();}
    else{clearSel();drag={id:e.pointerId,last:m,start:m,mode:'select'};}
  }
});
c.addEventListener('pointermove',e=>{
  if(!drag)return;
  if(drag.id!==e.pointerId)return;
  const m=pos(e),dx=m.x-drag.last.x,dy=m.y-drag.last.y;
  const shift=p=>{p.tx=(p.tx??p.x)+dx;p.ty=(p.ty??p.y)+dy;moving.add(p);};
  if(drag.mode==='push')push(drag.last,m);
  else if(drag.mode==='erase')erase(drag.last,m);
  else if(drag.mode==='one'&&drag.grain){touch();shift(drag.grain);}
  else if(drag.mode==='select'){const s=drag.start;loop=[s,{x:m.x,y:s.y},m,{x:s.x,y:m.y}];}
  else if(drag.mode==='move'){touch();sel.forEach(shift);loop.forEach(shift);}
  drag.last=m;
});
for(const t of ['pointerup','pointercancel'])c.addEventListener(t,e=>{
  if(!drag||drag.id!==e.pointerId)return;
  redraw();
  if(drag.mode==='select'){
    for(const p of grains)if(inside(p,loop)){p.vx=p.vy=0;sel.add(p);}
    if(!sel.size)loop=[];
  }
  drag=null;
});
function box(){
  if(!barH)barH=bar.offsetHeight;
  const V=(1-MIN)/2;
  return{l:(8-W*V)/MIN,t:(8-H*V)/MIN,r:(W-8-W*V)/MIN,b:(H-barH-24-H*V)/MIN};
}
function home(){z=tz=HOME;vx=tvx=W*(1-HOME)/2;vy=tvy=H*(1-HOME)/2;}
const kb=[],cb=new Map();
function fillGroup(col,a){
  g.fillStyle=col;
  for(let i=0;i<a.length;i++){const p=a[i];g.fillRect(p.x,p.y,p.s,p.s);}
}
function frame(){
  if(Math.abs(tz-z)>1e-4||Math.abs(tvx-vx)>.02||Math.abs(tvy-vy)>.02){
    z+=(tz-z)*.2;vx+=(tvx-vx)*.2;vy+=(tvy-vy)*.2;dirty=true;
  }else if(z!==tz||vx!==tvx||vy!==tvy){z=tz;vx=tvx;vy=tvy;dirty=true;}
  if(++fc%30===0){const h=bar.offsetHeight;if(h!==barH){barH=h;clampAll=true;dirty=true;}}
  const B=box(),xmax=B.r-SIZE,ymax=B.b-SIZE;
  if(clampAll){
    clampAll=false;dirty=true;
    for(const p of grains){
      p.x=Math.max(B.l,Math.min(xmax,p.x));p.y=Math.max(B.t,Math.min(ymax,p.y));
      if(p.tx!==undefined){p.tx=Math.max(B.l,Math.min(xmax,p.tx));p.ty=Math.max(B.t,Math.min(ymax,p.ty));}
    }
  }
  if(drag){
    dirty=true;
    if(drag.mode==='scatter'){
      touch();
      const R=size.value/z,R2=R*R,m=drag.last;
      for(const p of grains){
        const x=p.x-m.x;if(x>=R||x<=-R)continue;
        const y=p.y-m.y;if(y>=R||y<=-R)continue;
        const q2=x*x+y*y;if(q2>=R2)continue;
        const q=Math.sqrt(q2),an=Math.random()*Math.PI*2,sp=(1-q/R)*3;
        p.vx+=Math.cos(an)*sp+x/(q||1)*sp*.5;p.vy+=Math.sin(an)*sp+y/(q||1)*sp*.5;
      }
    }
    if(drag.mode==='drop'){touch();drop(drag.last);}
  }
  if(moving.size){
    dirty=true;
    for(const p of moving){
      if(p.s!==undefined){
        p.tx=Math.max(B.l,Math.min(xmax,p.tx));p.ty=Math.max(B.t,Math.min(ymax,p.ty));
      }
      p.x+=(p.tx-p.x)*.35;p.y+=(p.ty-p.y)*.35;
      if(Math.abs(p.tx-p.x)+Math.abs(p.ty-p.y)<.05){p.x=p.tx;p.y=p.ty;p.tx=undefined;p.ty=undefined;moving.delete(p);}
    }
  }
  let any=false;
  for(let i=0,n=grains.length;i<n;i++){
    const p=grains[i];
    if(p.vx!==0||p.vy!==0){
      any=true;
      let x=p.x+p.vx,y=p.y+p.vy,u=p.vx*.9,v=p.vy*.9;
      if(Math.abs(u)+Math.abs(v)<.05)u=v=0;
      if(x<B.l){x=B.l;u*=-.5;}else if(x>xmax){x=xmax;u*=-.5;}
      if(y<B.t){y=B.t;v*=-.5;}else if(y>ymax){y=ymax;v*=-.5;}
      p.x=x;p.y=y;p.vx=u;p.vy=v;
    }
  }
  if(any)dirty=true;
  if(creep&&grains.length&&++creepTick%10===0)erode();
  if(dirty){
    dirty=false;changed=true;
    g.setTransform(1,0,0,1,0,0);g.clearRect(0,0,c.width,c.height);
    g.setTransform(d*z,0,0,d*z,d*vx,d*vy);
    const vl=-vx/z-SIZE,vr=(W-vx)/z,vt=-vy/z-SIZE,vb=(H-vy)/z;
    kb.forEach(a=>{a.length=0;});
    for(const a of cb.values())a.length=0;
    let lc,lb;
    for(const p of grains){
      const x=p.x,y=p.y;
      if(x<vl||x>vr||y<vt||y>vb)continue;
      if(p.col!==undefined){
        if(p.col!==lc){lc=p.col;lb=cb.get(lc);if(!lb)cb.set(lc,lb=[]);}
        lb.push(p);
      }else(kb[p.k]||(kb[p.k]=[])).push(p);
    }
    kb.forEach((a,k)=>{if(a.length)fillGroup(colors[k],a);});
    for(const [col,a] of cb)if(a.length)fillGroup(col,a);
    if(loop.length>1){
      g.strokeStyle='#666';g.lineWidth=1/z;g.setLineDash([6/z,4/z]);
      g.beginPath();loop.forEach((p,i)=>i?g.lineTo(p.x,p.y):g.moveTo(p.x,p.y));g.closePath();g.stroke();
    }
  }
  requestAnimationFrame(frame);
}
const EN={'粒の数':'Grains','少ない':'Few','ふつう':'Normal','多い':'Many','粒の大きさ':'Grain size','小':'Small','中':'Medium','大':'Large','色合い':'Colors','カラフル':'Colorful','夕焼け':'Sunset','青':'Blue','背景':'Background','黒':'Black','白':'White','紺':'Navy','こげ茶':'Brown','あの猫を追いかけて':'Chasing that cat','はじめる':'Start','つづきから':'Continue','落とす':'Drop','消す':'Erase','1粒ずつ':'One grain','押す':'Push','囲んで移動':'Box move','ばらけ':'Scatter','範囲':'Range','タイトル':'Title','1つ戻す':'Undo','初期状態':'Start with','砂あり':'Sand','空っぽ':'Empty','落とせる上限':'Drop limit','あの猫の仕業':'The cat did it'};
let texts;
$('lang').onchange=()=>{
  if(!texts){
    texts=[];
    for(const root of [$('start'),document.querySelector('.bar')]){
      const w=document.createTreeWalker(root,NodeFilter.SHOW_TEXT);
      for(let n;n=w.nextNode();)if(EN[n.nodeValue.trim()])texts.push([n,n.nodeValue]);
    }
  }
  const en=$('lang').value==='en';
  document.documentElement.lang=$('lang').value;
  for(const [n,ja] of texts)n.nodeValue=en?EN[ja.trim()]+(ja.endsWith(' ')?' ':''):ja;
  $('pick').setAttribute('aria-label',en?'Custom color':'好きな色');
  c.setAttribute('aria-label',en?'Colored sand. Drag to move it':'色砂。ドラッグで動かせます');
};
$('go').onclick=()=>{
  COUNT=+$('count').value;MAX=Math.max(+$('maxg').value,COUNT);SIZE=+$('grain').value;colors=palettes[$('palette').value];
  document.body.style.background=$('back_color').value;
  home();moving.clear();clearSel();undo.length=0;updateUndo();clampAll=true;dirty=true;
  creep=$('init').value==='creep';
  if($('init').value==='empty')grains=[];
  else scatter();
  if(creep){
    creepR=SIZE*6;
    for(const p of grains){p.col=GREEN;p.k=-1;}
  }
  $('start').hidden=true;
};
$('back').onclick=()=>{clearSel();$('start').hidden=false;};
addEventListener('resize',resize);
resize();home();frame();

const KEY='sand-palette',IDS=['lang','count','grain','palette','back_color','init','maxg'];
let saved=null,playing=false,used={};
const read=()=>{try{return JSON.parse(localStorage.getItem(KEY))}catch(e){return null}};
function save(){
  const data=saved||{};
  data.lang=$('lang').value;
  if(playing){
    Object.assign(data,used);
    const n=grains.length,sand=new Array(n*2),kinds=new Array(n),cols=[],ci=new Map();
    for(let i=0;i<n;i++){
      const p=grains[i];
      sand[i*2]=Math.round(p.x/W*1e4)/1e4;sand[i*2+1]=Math.round(p.y/H*1e4)/1e4;
      if(p.col!==undefined){
        let idx=ci.get(p.col);
        if(idx===undefined){idx=cols.length;cols.push(p.col);ci.set(p.col,idx);}
        kinds[i]=-1-idx;
      }else kinds[i]=p.k;
    }
    data.sand=sand;data.kinds=kinds;data.cols=cols;
    delete data.drops;
  }
  saved=data;
  try{localStorage.setItem(KEY,JSON.stringify(data))}catch(e){}
  $('resume').disabled=!data.sand;
}
function apply(){
  used=Object.fromEntries(IDS.slice(1).map(id=>[id,$(id).value]));
  playing=true;
  swatches();
}
const start=$('go').onclick;
$('go').onclick=()=>{start();apply();
  if($('init').value!=='sand')document.querySelector('[data-t=drop]').click();
  save();};
$('resume').onclick=()=>{
  for(const id of IDS.slice(1))if(saved[id])$(id).value=saved[id];
  const sand=saved.sand,drops=saved.drops||[],kinds=saved.kinds;
  start();apply();
  grains=Array.from({length:sand.length/2},(_,i)=>G(sand[i*2]*W,sand[i*2+1]*H,0,0,i%colors.length));
  const first=grains.length-drops.length;
  drops.forEach((col,i)=>{const p=grains[first+i];p.col=col;p.k=-1;});
  if(kinds){
    const cols=saved.cols||[];
    grains.forEach((p,i)=>{
      const kd=kinds[i];
      if(typeof kd==='string'){p.col=kd;p.k=-1;}
      else if(kd<0){p.col=cols[-1-kd];p.k=-1;}
      else p.k=kd;
    });
  }
  clampAll=true;dirty=true;
};
$('back').onclick=()=>{save();playing=false;clearSel();$('start').hidden=false;};
const language=$('lang').onchange;
$('lang').onchange=()=>{language();save();};
saved=read();
if(saved){
  for(const id of IDS)if(saved[id])$(id).value=saved[id];
  if(saved.lang==='en')language();
}
$('resume').disabled=!(saved&&saved.sand);
setInterval(()=>{if(playing&&changed&&!drag){changed=false;save();}},3000);
addEventListener('pagehide',()=>{if(playing)save();});
document.addEventListener('visibilitychange',()=>{if(document.hidden&&playing)save();});
