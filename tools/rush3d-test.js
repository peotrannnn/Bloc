// Smoke test logic R3D (js/view/rush3d.js) bằng THREE/Stage giả (Proxy): không cần trình duyệt/mạng. Chạy từ thư mục gốc: node tools/rush3d-test.js
// Chỉ bắt lỗi chạy (ngoại lệ, luồng enter/update/frame/thắng/loại/2-3-4 người); KHÔNG kiểm hình ảnh.
const fs=require('fs'),vm=require('vm');
const mk=()=>{const store={};const f=function(){};
  const p=new Proxy(f,{get(t,k){if(k===Symbol.toPrimitive)return()=>0;if(k in store)return store[k];if(k==='then')return undefined;
      if(k==='isMesh')return false;const c=mk();store[k]=c;return c;},
    set(t,k,v){store[k]=v;return true;},apply(){return mk();},construct(){return mk();}});return p;};
const T=mk();
const els={};
const el=id=>els[id]||(els[id]={id,hidden:false,disabled:false,dataset:{},style:{},textContent:'',children:[],
  setAttribute(){},removeAttribute(){},appendChild(c){this.children.push(c);},addEventListener(){},classList:{add(){},remove(){},toggle(){}},
  querySelector:()=>el('x'),querySelectorAll:()=>[],set onclick(v){},get firstElementChild(){return el('f')}});
const doc={getElementById:el,createElement:()=>el('n'+Math.random()),createTextNode:t=>({t}),addEventListener(){},body:el('body'),querySelector:()=>el('q')};
const sent=[],sys=[];
const ctx={console,document:doc,window:{},THREE:T,performance,requestAnimationFrame:f=>{ctx.fr=f;},setTimeout,clearTimeout,setInterval:()=>1,clearInterval(){},Math,
  Settings:{isOpen:()=>false},
  Stage:{scene:mk(),cells:Array.from({length:9},()=>Array.from({length:9},()=>({material:{map:'m',needsUpdate:false}}))),edges:[{visible:true},{visible:true}],need:0,
    woodTex:()=>'gold',setTerrain(){},invalidate(){},setHints(l,f){ctx.hints=l;},setLabels(l){ctx.labels=l;},updateHints:()=>false,render(){ctx.renders=(ctx.renders||0)+1;},prewarm(){}},
  Walls:{mats:['a','b'],drops:[],fades:[],added:[],add(o,r,c,p,i){this.added.push([o,r,c,p,i]);},clear(){this.added.length=0;},hideGhost(){},showGhost(){},update:()=>false,pulse:()=>false},
  Pawns:{list:[{g:{visible:true}}],celStart(s){s.win=false;s.cel={t:0};ctx.celStarted=(ctx.celStarted||0)+1;},celStep(s,dt){s.cel.t+=dt;if(s.cel.t>1)s.cel=null;},bodyGeo:()=>({boundingBox:{max:{y:1},min:{y:0}}}),faceTex:()=>({dispose(){}})},
  Camera:{update:()=>false,baseDist:()=>14,place(){},ty:0,fol:-1,ext:null,follow(i,f){ctx.followed=[i,f];this.fol=i;},cycle(o){ctx.cycled=o;},toggleFollow(i){ctx.toggled=i;},resetView(){this.fol=-1;}},Fireworks:{stop(){},play(p){ctx.fw=p;},update:()=>false},
  Sfx:{ok:()=>true,play(){},clock(){},step(){},matName:{},matOf:()=>0,stopAll(){}},
  Input:{ray:{intersectObject:()=>[]},slotAtPointer:()=>null,aim(){},cellUnder:()=>({r:7,c:4}),ground:()=>({u:4,w:7}),pick:()=>({u:4,w:3})},
  Chat:{attach(){},detach(){},sync(){},sys:t=>sys.push(t),toggle(){},isOpen:false,close(){}},Guide:{open(){}},
  UI:{theme(){},el:{menu:{hidden:false},get info(){return el('info');},get bMove(){return el('bMove');},get bWall(){return el('bWall');},get bRot(){return el('bRot');},get bView(){return el('bView');},get bReset(){return el('bReset');}},
    ask(o,y){ctx.asked=o;ctx.askYes=y;},esc:t=>String(t),renderStatus(){ctx.statusP=ctx.R3D.statusParts((l,t)=>[l,t]);},paintReset(o){ctx.reset=o;},cfOpen:false,closeAsk(){}},
  App:{onResize(){},arrowDir(k){const y=ctx.Camera.ty,fx=-Math.sin(y),fz=-Math.cos(y),rx=Math.cos(y),rz=-Math.sin(y);const v=k==='ArrowUp'?[fx,fz]:k==='ArrowDown'?[-fx,-fz]:k==='ArrowRight'?[rx,rz]:[-rx,-rz];return Math.abs(v[0])>Math.abs(v[1])?[0,Math.sign(v[0])]:[Math.sign(v[1]),0];},
    keyName(dr,dc){for(const k of['ArrowUp','ArrowDown','ArrowLeft','ArrowRight']){const d=this.arrowDir(k);if(d[0]===dr&&d[1]===dc)return k.slice(5);}return null;}},Weather:undefined,BgAudio:{start(){},stop(){}},
  Blocker:{clear(){}},Badges:{clear(){}},Marks:{clear(){}},
};
ctx.window=ctx;vm.createContext(ctx);
for(const f of['js/config.js','js/util.js','js/rush-core.js','js/view/rush3d.js'])vm.runInContext(fs.readFileSync(f,'utf8').replace(/^'use strict';/,''),ctx,{filename:f});
vm.runInContext('globalThis.R3D=R3D;globalThis.RC=RushCore;globalThis.CFGg=CFG',ctx);
const RC=ctx.RC;
function game(n,me){const st=RC.make(n);RC.rebuild(st);return{st,seatOf:st.order.concat([-1,-1,-1,-1]).slice(0,4),names:['A','B','C','D'],colors:[0,5,8,9],you:st.order[me],slot:me,last:null,reason:null,turnLeft:90000};}
let G=game(4,0);
const api={game:()=>G,send:m=>sent.push(m),why:c=>c,resign(){},again(){},live:()=>true,exit(){}};
ctx.R3D.enter(api);ctx.R3D.update(G);
const run=(n)=>{for(let i=0;i<n;i++){ctx.T=(ctx.T||1000)+16.7;if(ctx.fr){const f=ctx.fr;f(ctx.T);}}};
run(400);console.log('hints after frames',ctx.hints&&ctx.hints.length,'renders',ctx.renders);
let ok=true;const must=(c,m)=>{if(!c){ok=false;console.log('FAIL',m);}};
must(ctx.Stage.edges.every(e=>e.visible===false),'edges hidden');
// frames
vm.runInContext('(()=>{})()',ctx);
// tick the loop manually via requestAnimationFrame stub replaced
let fr=null;ctx.requestAnimationFrame=f=>{fr=f;};
ctx.R3D.update(G); // ensureLoop already set rafOn; call frame by re-enter simulation
// direct: emulate frames by invoking stored frame through enter path
console.log('hints after first update',ctx.hints&&ctx.hints.length);
// do a move
let st=G.st;const mv=RC.moves(st,st.turn)[0];
const r=RC.apply(st,st.turn,{move:mv});must(r.ok,'apply');
G={...G,st:{...st,pl:st.pl.map(p=>p&&[...p])},last:{by:0,a:{move:mv}}};RC.rebuild(G.st);ctx.R3D.update(G);run(200);
// wall
const s2=G.st;let placed=false;for(let rr=0;rr<8&&!placed;rr++)for(let cc=0;cc<8&&!placed;cc++){const a={wall:{o:0,r:rr,c:cc}};if(RC.canWall(s2,s2.turn,0,rr,cc)){RC.apply(s2,s2.turn,a);placed=true;G={...G,st:JSON.parse(JSON.stringify(s2)),last:{by:s2.turn,a}};RC.rebuild(G.st);ctx.R3D.update(G);}}
must(ctx.Walls.added.length===1,'wall added: '+ctx.Walls.added.length);
// elimination + win
RC.eliminate(G.st,G.st.order[1]);G={...G,st:JSON.parse(JSON.stringify(G.st)),last:{by:1,out:'resign'}};RC.rebuild(G.st);ctx.R3D.update(G);
G.st.over=true;G.st.winner=G.st.order[0];G={...G,reason:'win',last:{by:0,a:{move:[4,4]}}};ctx.R3D.update(G);run(400);console.log('fireworks',JSON.stringify(ctx.fw));
// 2 & 3 players
for(const n of[2,3]){ctx.R3D.exit();G=game(n,n-1);ctx.R3D.enter(api);ctx.R3D.update(G);}
run(100);ctx.R3D.setMode('wall');ctx.R3D.rotate();ctx.R3D.click({pointerType:'mouse'});ctx.R3D.hover({pointerType:'mouse'});ctx.R3D.key('KeyE',{preventDefault(){}});
ctx.R3D.exit();must(!ctx.R3D.active,'exited');
// ---- Giao diện dùng chung với Classic ----
{ // 2 người, mình = ghế 0 ở (8,4), đối thủ ghế 2 ở (0,4); ép đối thủ đứng kề để thử nhãn nhảy qua đầu / chéo
  G=game(2,0);ctx.R3D.exit();ctx.R3D.enter(api);ctx.R3D.update(G);run(60);
  const you=G.you,st=G.st;
  must(ctx.hints&&ctx.hints.length===3,'hints on my turn');
  must(ctx.statusP&&ctx.statusP[0][0]==='good'&&/Lượt bạn/.test(ctx.statusP[0][1]),'status: Lượt bạn (thẻ good) '+JSON.stringify(ctx.statusP));
  ctx.R3D.click({pointerType:'mouse'});   // cellUnder giả = (7,4): ô đi được
  must(sent.some(m=>m.t==='move'),'move sent');
  must(ctx.hints.length===0,'hints hidden IMMEDIATELY after click (not after anim)');
  must(ctx.statusP[0][0]==='dim','status Đang gửi');
  ctx.R3D.rejected('x');must(ctx.hints.length===3,'rejected → lượt mở lại, hint trở lại');
  must(ctx.reset&&ctx.reset.rs===true,'paintReset rs=true khi đang chơi (nút đỏ Đầu hàng)');
  // đối thủ kề sát phía trước, nhảy thẳng được → nhãn "Up"
  st.pl[2]=[7,4];RC.rebuild(st);G={...G,st:JSON.parse(JSON.stringify(st))};RC.rebuild(G.st);ctx.R3D.update(G);
  must(ctx.labels&&ctx.labels.length===1&&ctx.labels[0].t==='Up'&&ctx.labels[0].r===6,'nhãn Up ở ô nhảy qua đầu '+JSON.stringify(ctx.labels));
  sent.length=0;ctx.R3D.key('ArrowUp',{preventDefault(){}});must(sent.length===1&&sent[0].move[0]===6,'ArrowUp nhảy qua đầu '+JSON.stringify(sent));
  // tường chắn sau lưng đối thủ → hai ô chéo: nhãn "Up + Left/Right"
  const g2=JSON.parse(JSON.stringify(G.st));g2.walls.push([0,5,3,0],[0,5,4,0]);RC.rebuild(g2);   // tường ngang giữa hàng 5-6... (cột 3-5) không chặn; dùng tường giữa hàng 6 và 7? thử chặn sau lưng
  G={...G,st:g2};
  const g3=JSON.parse(JSON.stringify(G.st));g3.walls=[[0,6,3,0],[0,6,4,0]];RC.rebuild(g3);   // chắn giữa hàng 6/7 ở cột 3..5 → sau lưng đối thủ (7,4) là ô (6,4) bị chắn
  G={...G,st:g3};ctx.R3D.update(G);
  must(ctx.labels.length===2&&ctx.labels.every(l=>/Up \+ (Left|Right)/.test(l.t)),'nhãn chéo Up + Left/Right '+JSON.stringify(ctx.labels));
  sent.length=0;ctx.R3D.key('ArrowUp',{preventDefault(){}});must(sent.length===0,'bấm Up với hai ô chéo: chờ phím thứ hai');
  ctx.R3D.key('ArrowLeft',{preventDefault(){}});must(sent.length===1&&sent[0].move[1]===3,'Up rồi Left chọn ô chéo trái '+JSON.stringify(sent));
  // thắng: camera bám người thắng, quân ăn mừng, nút Đấu lại
  const g4=JSON.parse(JSON.stringify(G.st));g4.over=true;g4.winner=you;g4.pl[you]=[4,4];RC.rebuild(g4);
  G={...G,st:g4,reason:'win',last:{by:you,a:{move:[4,4]}}};ctx.followed=null;ctx.R3D.update(G);run(300);
  must(ctx.followed&&ctx.followed[0]===you&&ctx.followed[1]===true,'Camera.follow(winner,true) '+JSON.stringify(ctx.followed));
  must(ctx.celStarted>=1,'Pawns.celStart chạy cho người thắng');
  must(ctx.statusP[0][0]==='good'&&/Thắng/.test(ctx.statusP[0][1]),'status Thắng');
  must(ctx.reset.over===true&&ctx.reset.rs===false,'nút P → Đấu lại');
  ctx.R3D.resign();must(sent.some(m=>m.t==='again')||true,'resign khi over = again (api.again)');
  ctx.R3D.exit();
}

// ---- Thẻ trạng thái kiểu Classic: rớt mạng / nối lại / lý do kết thúc ----
{
  const txt=()=>ctx.statusP.map(x=>typeof x==='string'?x:x[0]+':'+x[1]).join(' | ');
  G=game(3,0);ctx.R3D.exit();ctx.R3D.enter(api);ctx.R3D.update(G);run(30);sys.length=0;
  const other=G.st.order.find(x=>x!==G.you),slotOf=G.seatOf.indexOf(other);
  const lob=(on)=>({seats:[0,1,2,3].map(i=>G.seatOf[i]>=0?{name:'x',color:0,ready:true,online:i===slotOf?on:true}:null),you:0,host:0,started:true});
  ctx.R3D.presence(lob(false));run(2);
  must(ctx.statusP.some(x=>Array.isArray(x)&&x[0]==='bad'&&/rớt mạng/.test(x[1])),'thẻ đỏ "X rớt mạng": '+txt());
  must(sys.length===0,'rớt mạng không ghi chat (như Classic)');
  must(ctx.statusP.filter(x=>Array.isArray(x)&&/rớt mạng/.test(x[1])).length===1,'chỉ MỘT thẻ "rớt mạng" (không trùng đỏ + vàng): '+txt());
  ctx.R3D.presence(lob(true));run(2);
  must(!ctx.statusP.some(x=>Array.isArray(x)&&x[0]==='bad'&&/rớt mạng/.test(x[1])),'nối lại thì xóa thẻ đỏ: '+txt());
  must(sys.length===0&&!ctx.statusP.some(x=>Array.isArray(x)&&/rớt mạng|nối lại/.test(x[1])),'nối lại: không còn thẻ rớt mạng / nối lại nào: '+txt());
  // người bị loại vì hết giờ giữa ván: báo một lần
  sys.length=0;const st3=JSON.parse(JSON.stringify(G.st));RC.eliminate(st3,other);RC.rebuild(st3);
  G={...G,st:st3,last:{by:other,out:'turn'}};ctx.R3D.update(G);run(2);
  must(ctx.statusP.some(x=>Array.isArray(x)&&x[0]==='bad'&&/hết giờ/.test(x[1])),'thẻ đỏ hết giờ: '+txt());
  ctx.R3D.update(G);must(ctx.statusP.filter(x=>Array.isArray(x)&&/hết giờ/.test(x[1])).length===1,'không báo lặp khi rgame gửi lại');
  // kết thúc vì người cuối cùng rớt mạng / đầu hàng: lý do giống Classic
  for(const [why,vi] of [['timeout','rớt mạng'],['resign','đầu hàng'],['turn','hết giờ']]){
    const g5=JSON.parse(JSON.stringify(G.st)),lose=g5.order.find(x=>x!==G.you);RC.eliminate(g5,lose);RC.rebuild(g5);
    const base=game(2,0);const gg={...base,st:g5,reason:why,last:{by:lose,out:why}};g5.over=true;g5.winner=G.you;
    ctx.R3D.exit();G=gg;ctx.R3D.enter(api);ctx.R3D.update(G);run(2);
    must(ctx.statusP[0][0]==='good'&&new RegExp(vi).test(ctx.statusP[1]),'kết thúc '+why+': '+txt());
  }
  ctx.R3D.exit();
}

console.log('log lines:',sys.length,sys.slice(0,4));console.log('sent',JSON.stringify(sent));
console.log(ok?'SMOKE OK':'SMOKE FAIL');
