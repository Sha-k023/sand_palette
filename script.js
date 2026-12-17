const c=document.getElementById('c'),g=c.getContext('2d'),size=document.getElementById('size');
const palettes=[
  ['#ff4d6d','#ff9f1c','#ffd60a','#2ec46f','#00b4d8','#4361ee','#b5179e'],
  ['#ffd166','#ffb03a','#ff8c42','#ff5e5b','#e63962','#b23a7a','#7b3f8c'],
  ['#caf0f8','#ade8f4','#90e0ef','#48cae4','#00b4d8','#0096c7','#0077b6','#023e8a','#89c2ff','#4ea8ff','#1e90ff','#4361ee','#3a0ca3','#1d4ed8','#5e7ce2']];
let colors=palettes[0],COUNT=6000,SIZE=5;
const $=id=>document.getElementById(id);
let W,H,d=1,z=1,vx=0,vy=0,grains=[];
const HOME=.5,MIN=.5;
let tz=1,tvx=0,tvy=0,hover=null;
const moving=new Set();
function zoomTo(nz,mx,my,px=0,py=0){
  nz=Math.max(MIN,Math.min(8,nz));
  tvx=mx-(mx-tvx)*nz/tz+px;tvy=my-(my-tvy)*nz/tz+py;tz=nz;
  const B=box(),bm=document.querySelector('.bar').offsetHeight+24;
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
  grains=Array.from({length:COUNT},(_,i)=>{
    const q=Math.random()<.65?spots[Math.floor(Math.random()*spots.length)]:{x:W/2,y:H/2,r:S*.45};
    let x=q.x+gauss()*q.r,y=q.y+gauss()*q.r;
    const B=box();
    if(x<B.l||x>B.r||y<B.t||y>B.b){x=B.l+Math.random()*(B.r-B.l);y=B.t+Math.random()*(B.b-B.t);}
    return{x,y,vx:0,vy:0,s:SIZE,k:i%colors.length};
  });
}
function resize(){
  const ow=W,oh=H;d=Math.min(devicePixelRatio||1,2);
  W=c.clientWidth;H=c.clientHeight;c.width=W*d;c.height=H*d;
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
  grains=Array.from(s.kind,(kd,i)=>{
    const p={x:s.x[i]*W,y:s.y[i]*H,vx:0,vy:0,s:SIZE};
    if(typeof kd==='string')p.col=kd;else p.k=kd;
    return p;
  });
  updateUndo();
}
$('undo').onclick=undoLast;
const GREEN='#82af3c';
let creep=false,creepR=30,creepTick=0;
function erode(){
  const cell=creepR,r2=cell*cell,grid=new Map(),others=[];
  for(const p of grains){
    if(p.col===GREEN){
      const k=(Math.floor(p.x/cell)+5000)*20000+Math.floor(p.y/cell)+5000;
      let a=grid.get(k);if(!a)grid.set(k,a=[]);a.push(p);
    }else others.push(p);
  }
  for(const p of others){
    const r=Math.random();
    if(r<.0015){p.col=GREEN;delete p.k;continue;}
    if(r>.05)continue;
    const cx=Math.floor(p.x/cell),cy=Math.floor(p.y/cell);
    let hit=false;
    for(let i=-1;i<=1&&!hit;i++)for(let j=-1;j<=1&&!hit;j++){
      const a=grid.get((cx+i+5000)*20000+cy+j+5000);if(!a)continue;
      for(const q of a)if((q.x-p.x)**2+(q.y-p.y)**2<r2){hit=true;break;}
    }
    if(hit){p.col=GREEN;delete p.k;}
  }
}
addEventListener('keydown',e=>{
  if((e.ctrlKey||e.metaKey)&&!e.shiftKey&&e.key.toLowerCase()==='z'&&$('start').hidden){e.preventDefault();undoLast();}
});
for(const b of document.querySelectorAll('[data-t]'))b.onclick=()=>{
  tool=b.dataset.t;clearSel();
  for(const o of document.querySelectorAll('[data-t]'))o.setAttribute('aria-pressed',o===b);
  document.getElementById('range').hidden=!['push','scatter','drop','erase'].includes(tool);
  $('colors').hidden=tool!=='drop';
};
function push(a,b){
  const R=size.value/z,len=Math.hypot(b.x-a.x,b.y-a.y);
  if(!len)return;
  const ux=(b.x-a.x)/len,uy=(b.y-a.y)/len;
  let hit=false;
  for(const p of grains){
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
  const R=size.value/z*.6;
  const n=Math.max(1,Math.min(8,Math.round(Math.PI*R*R/(SIZE*SIZE)/6))),v=.4*Math.min(1,R/15);
  for(let i=0;i<n&&grains.length<MAX;i++){
    const an=Math.random()*Math.PI*2,q=Math.sqrt(Math.random())*R;
    grains.push({x:m.x+Math.cos(an)*q-SIZE/2,y:m.y+Math.sin(an)*q-SIZE/2,vx:Math.cos(an)*v,vy:Math.sin(an)*v,s:SIZE,col:dropColor});
  }
}
function erase(a,b){
  const R=size.value/z,dx=b.x-a.x,dy=b.y-a.y,L=dx*dx+dy*dy;
  const n0=grains.length;
  grains=grains.filter(p=>{
    const x=p.x+p.s/2-a.x,y=p.y+p.s/2-a.y,t=L?Math.max(0,Math.min(1,(x*dx+y*dy)/L)):0;
    if(Math.hypot(x-dx*t,y-dy*t)>=R)return true;
    moving.delete(p);return false;
  });
  if(grains.length<n0)touch();
}
function nearest(m,max){
  let best=null,bd=max;
  for(const p of grains){const d=Math.hypot(p.x+p.s/2-m.x,p.y+p.s/2-m.y);if(d<bd){bd=d;best=p;}}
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
  const m=pos(e);drag={id:e.pointerId,last:m,mode:tool,snap:snapshot()};
  if(tool==='one'){drag.grain=nearest(m,(e.pointerType==='touch'?26:16)/z);hover=null;if(drag.grain)drag.grain.vx=drag.grain.vy=0;}
  if(tool==='erase')erase(m,m);
  if(tool==='select'){
    if(sel.size&&(inside(m,loop)||nearest(m,14/z)&&sel.has(nearest(m,14/z))))drag.mode='move';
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
  if(drag.mode==='select'){
    for(const p of grains)if(inside(p,loop)){p.vx=p.vy=0;sel.add(p);}
    if(!sel.size)loop=[];
  }
  drag=null;
});
function box(){
  const V=(1-MIN)/2;
  return{l:(8-W*V)/MIN,t:(8-H*V)/MIN,r:(W-8-W*V)/MIN,b:(H-document.querySelector('.bar').offsetHeight-24-H*V)/MIN};
}
function home(){z=tz=HOME;vx=tvx=W*(1-HOME)/2;vy=tvy=H*(1-HOME)/2;}
function frame(){
  z+=(tz-z)*.2;vx+=(tvx-vx)*.2;vy+=(tvy-vy)*.2;
  for(const p of moving){
    p.x+=(p.tx-p.x)*.35;p.y+=(p.ty-p.y)*.35;
    if(Math.abs(p.tx-p.x)+Math.abs(p.ty-p.y)<.05){p.x=p.tx;p.y=p.ty;delete p.tx;delete p.ty;moving.delete(p);}
  }
  for(const p of grains){
    if(p.vx||p.vy){
      p.x+=p.vx;p.y+=p.vy;p.vx*=.9;p.vy*=.9;
      if(Math.abs(p.vx)+Math.abs(p.vy)<.05)p.vx=p.vy=0;
    }
  }
  g.setTransform(1,0,0,1,0,0);g.clearRect(0,0,c.width,c.height);
  g.setTransform(d*z,0,0,d*z,d*vx,d*vy);
  if(drag&&drag.mode==='scatter'){
    touch();
    const R=size.value/z,m=drag.last;
    for(const p of grains){
      const x=p.x-m.x,y=p.y-m.y,q=Math.hypot(x,y);
      if(q>=R)continue;
      const an=Math.random()*Math.PI*2,sp=(1-q/R)*3;
      p.vx+=Math.cos(an)*sp+x/(q||1)*sp*.5;p.vy+=Math.sin(an)*sp+y/(q||1)*sp*.5;
    }
  }
  if(drag&&drag.mode==='drop'){touch();drop(drag.last);}
  const B=box(),cx=x=>Math.max(B.l,Math.min(B.r-SIZE,x)),cy=y=>Math.max(B.t,Math.min(B.b-SIZE,y));
  for(const p of grains){
    if(p.x!==cx(p.x)){p.x=cx(p.x);p.vx*=-.5;}
    if(p.y!==cy(p.y)){p.y=cy(p.y);p.vy*=-.5;}
    if(p.tx!==undefined){p.tx=cx(p.tx);p.ty=cy(p.ty);}
  }
  if(creep&&++creepTick%6===0)erode();
  colors.forEach((col,k)=>{
    g.fillStyle=col;
    for(const p of grains)if(p.k===k)g.fillRect(p.x,p.y,p.s,p.s);
  });
  let last;for(const p of grains)if(p.col){if(p.col!==last)g.fillStyle=last=p.col;g.fillRect(p.x,p.y,p.s,p.s);}
  if(loop.length>1){
    g.strokeStyle='#666';g.lineWidth=1/z;g.setLineDash([6/z,4/z]);
    g.beginPath();loop.forEach((p,i)=>i?g.lineTo(p.x,p.y):g.moveTo(p.x,p.y));g.closePath();g.stroke();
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
  home();moving.clear();clearSel();undo.length=0;updateUndo();
  creep=$('init').value==='creep';
  if($('init').value==='empty')grains=[];
  else scatter();
  if(creep){
    creepR=SIZE*6;
    for(const p of grains){p.col=GREEN;delete p.k;}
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
    data.sand=grains.flatMap(p=>[+(p.x/W).toFixed(4),+(p.y/H).toFixed(4)]);
    data.kinds=grains.map(p=>p.col??p.k);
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
  grains=Array.from({length:sand.length/2},(_,i)=>({x:sand[i*2]*W,y:sand[i*2+1]*H,vx:0,vy:0,s:SIZE,k:i%colors.length}));
  const first=grains.length-drops.length;
  drops.forEach((col,i)=>{const p=grains[first+i];p.col=col;delete p.k;});
  if(kinds)grains.forEach((p,i)=>{
    if(typeof kinds[i]==='string'){p.col=kinds[i];delete p.k;}else p.k=kinds[i];
  });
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
setInterval(()=>{if(playing)save();},3000);
addEventListener('pagehide',()=>{if(playing)save();});
document.addEventListener('visibilitychange',()=>{if(document.hidden&&playing)save();});
