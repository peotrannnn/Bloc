#!/usr/bin/env node
'use strict';
/* Kiểm thử "Khoảnh khắc quyết định" (sấm chớp, js/clutch.js + Sfx 'thunder'):   node tools/clutch-test.js
   Nạp config/util/state/core/rules/eval/review/clutch THẬT vào vm, canvas 2D + Sfx giả. KHÔNG cần trình duyệt.
   Kiểm: (1) phân loại đảo ngược / Thiên tài / Chính xác duy nhất; (2) các điều kiện chặn (tắt, không phải Hỗn Loạn, quá sớm, giãn cách,
   quân nấp cỏ, ván xong); (3) nối với Review thật qua hàng trăm ván ngẫu nhiên (không lỗi, S trả nguyên trạng, có nổ, tốc độ chấm);
   (4) hình: không NaN, canvas được dọn + ẩn sau hiệu ứng, bản "giảm chuyển động" không có tia sét;
   (5) AN TOÀN ÁNH SÁNG: số nhịp chớp mỗi giây < 3, không nhịp nào bắt đầu trước pha tối dần;
   (6) tiếng sấm thật trong Sfx phát ra được (AudioContext giả) và im khi tắt tiếng.
   Cái nhìn thấy được (đẹp/xấu, đủ nhẹ chưa) vẫn phải xem bằng mắt trên trình duyệt thật. */
const vm=require('vm'),fs=require('fs'),path=require('path');
const root=path.join(__dirname,'..');
let fails=0,checks=0;
const ok=(c,msg)=>{checks++;if(!c){fails++;console.log('  ✗',msg);}};

/* ---------- môi trường giả ---------- */
let T=0,rafCb=null,reduced=false,realClock=false;
let blurSet=0;
const bad=[],plays=[];let flashSeries=[],boltDrawn=0,cleared=0,gradAlpha=null;
const num=v=>{if(typeof v==='number'&&!isFinite(v))bad.push(v);};
const g2d=new Proxy({},{
  get:(t,k)=>{
    if(k in t)return t[k];
    return(...a)=>{
      a.forEach(num);
      if(k==='createRadialGradient')return{addColorStop(o,col){if(o===0){const m=/rgba\(\d+,\d+,\d+,([\d.]+)\)/.exec(col);gradAlpha=m?+m[1]:0;}}};
      if(k==='clearRect')cleared++;
      if(k==='stroke')boltDrawn++;
      return undefined;
    };
  },
  set:(t,k,v)=>{num(v);if(k==='shadowBlur'&&v)blurSet++;t[k]=v;return true;}
});
const cv={width:0,height:0,hidden:true,getContext:()=>g2d,parentNode:{clientWidth:1200,clientHeight:700}};
const ctx=vm.createContext({
  console,Math,JSON,Date,Set,Map,Int8Array,Int16Array,Int32Array,Uint8Array,Float32Array,setTimeout,clearTimeout,
  performance:{now:()=>realClock?Date.now():T},
  requestAnimationFrame:f=>{rafCb=f;return 1;},cancelAnimationFrame(){rafCb=null;},
  window:{matchMedia:()=>({matches:reduced})},
  localStorage:{getItem:()=>null,setItem(){}},
  document:{getElementById:id=>id==='ltn'?cv:null},
  Sfx:{play(n,o){plays.push([n,o]);}},
  Pawns:{quiet:()=>true},
});
const load=f=>vm.runInContext(fs.readFileSync(path.join(root,f),'utf8'),ctx,{filename:f});
for(const f of['js/config.js','js/util.js','js/state.js','js/core.js','js/rules.js','js/eval.js','js/review.js','js/clutch.js'])load(f);
const run=s=>vm.runInContext(s,ctx);
const CFG=run('CFG'),C=CFG.CLUTCH;C.defer=false;   /* mặc định chấm dời sang lúc rảnh; các ca dưới cần kết quả tuần tự (ca deferral riêng ở cuối) */

/* chạy khung hình cho tới khi hiệu ứng tự dừng; trả về số khung */
function drive(maxSec=6){
  let n=0;
  while(rafCb&&n<maxSec*60){const f=rafCb;rafCb=null;T+=1000/60;f(T);n++;}
  return n;
}
const sleep=ms=>new Promise(r=>setTimeout(r,ms));

/* ---------- dựng ván Hỗn Loạn giả (chỉ phần Eval/Review/Clutch dùng) ---------- */
function fresh(){
  run(`(()=>{S.pl=[{r:N-1,c:HALF},{r:0,c:HALF}];S.ws={h:new Uint8Array(WN*WN),v:new Uint8Array(WN*WN)};S.left=[CFG.WALLS,CFG.WALLS];
    S.turn=0;S.over=false;S.draw=false;S.ply=0;S.chaos=true;S.net={};S.hid=[false,false];S.event=null;Review.reset();Clutch.reset();})()`);
}

/* ====================== 1) phân loại ====================== */
console.log('1) phân loại');
const cl=rv=>run('Clutch.classify('+JSON.stringify(rv)+')');
{
  const min=C.flip.min;
  let r=cl({key:'good',before:.2,played:.2+min+.05});
  ok(r&&r.kind==='reversal'&&r.gain===true&&r.power===1,'lật kèo từ thế xấu lên thế tốt (<.5 → >.5, đổi ≥ ngưỡng) phải là reversal/gain');
  r=cl({key:'blunder',before:.8,played:.8-min-.05});
  ok(r&&r.kind==='reversal'&&r.gain===false,'tự làm mất thế thắng (>.5 → <.5) cũng là reversal (gain=false)');
  ok(cl({key:'best',before:.6,played:.6+min+.1})===null,'đổi lớn nhưng KHÔNG qua mốc 50% thì không phải đảo ngược');
  ok(cl({key:'good',before:.45,played:.55})===null,'qua mốc 50% nhưng đổi quá nhỏ (<ngưỡng) thì không nổ');
  r=cl({key:'brilliant',before:.5,played:.6});
  ok(r&&r.kind==='brilliant'&&r.power===1,'Thiên tài nổ đủ mạnh');
  r=cl({key:'great',before:.5,played:.6});
  ok(r&&r.kind==='great'&&r.power===C.fx.soft&&r.power<1,'Chính xác duy nhất nổ nhẹ hơn');
  C.great=false;ok(cl({key:'great',before:.5,played:.6})===null,'tắt CFG.CLUTCH.great thì thôi');C.great=true;
  ok(cl({key:'best',before:.5,played:.6})===null&&cl({key:'blunder',before:.5,played:.3})===null,'nhãn thường không nổ');
  ok(cl(null)===null&&cl({key:'brilliant'})===null,'dữ liệu thiếu không gây lỗi');
}

/* ====================== 2) điều kiện chặn ====================== */
console.log('2) điều kiện chặn');
const REV={key:'brilliant',before:.4,played:.7};
const tryConsider=(setup)=>{fresh();run('S.ply=20');if(setup)run(setup);run('Clutch.consider('+JSON.stringify(REV)+')');return run('Clutch.lastPly');};
{
  ok(tryConsider()===20,'điều kiện bình thường: nổ (lastPly ghi nhận)');
  ok(tryConsider('CFG.CLUTCH.on=false')===-99,'tắt (CFG.CLUTCH.on=false): không nổ');run('CFG.CLUTCH.on=true');
  ok(tryConsider('S.chaos=false')===-99,'không phải Hỗn Loạn: không nổ');
  ok(tryConsider('S.ply=CFG.CLUTCH.minPly-1')===-99,'quá sớm (ply<minPly): không nổ');
  ok(tryConsider('S.over=true')===-99,'ván đã xong: không nổ');
  ok(tryConsider('S.hid=[false,true]')===-99,'đối thủ nấp cỏ: không nổ (không lộ thông tin)');
  ok(tryConsider('S.hid=[true,false]')===-99,'mình nấp cỏ: cũng không nổ');
  fresh();run('S.ply=20;Clutch.consider('+JSON.stringify(REV)+');S.ply=20+CFG.CLUTCH.gap-1;Clutch.consider('+JSON.stringify(REV)+')');
  ok(run('Clutch.lastPly')===20,'giãn cách: chưa đủ gap thì không nổ lần hai');
  run('S.ply=20+CFG.CLUTCH.gap;Clutch.consider('+JSON.stringify(REV)+')');
  ok(run('Clutch.lastPly')===20+C.gap,'đủ gap thì nổ lại');
  run('Clutch.reset()');ok(run('Clutch.lastPly')===-99,'reset xóa lastPly');
}

/* ====================== 3) nối với Review thật ====================== */
console.log('3) ván ngẫu nhiên với Review/Eval thật');
function rng(seed){let x=seed>>>0||1;return()=>{x^=x<<13;x>>>=0;x^=x>>>17;x^=x<<5;x>>>=0;return x/4294967296;};}
const hash=()=>run('JSON.stringify([S.pl,S.left,Array.from(S.ws.h),Array.from(S.ws.v),S.turn,S.ply,S.over])');
let games=0,fired=0,judgeMs=0,judgeN=0,gapBad=0,earlyBad=0,stateBad=0,crash=0;
{
  C.wait=[0,0];
  for(let gi=0;gi<120;gi++){
    fresh();const R=rng(1234+gi*77);let last=-99;
    for(let step=0;step<70&&!run('S.over');step++){
      const p=run('S.turn');
      /* nước ngẫu nhiên: 70% đi quân (thiên về phía đích khi có thể), 30% đặt tường đáng đặt */
      const mv=run(`moves(${p})`),dist2=mv.map(m=>run(`dist(${p},{r:${m[0]},c:${m[1]}})`));
      let act=null;
      if(R()<.3&&run(`S.left[${p}]`)>0){
        const ws=run(`Eval.wallCands(${p},6)`);
        if(ws.length){const w=ws[(R()*ws.length)|0];act={wall:{o:w.o,r:w.r,c:w.c}};}
      }
      if(!act){
        const best=Math.min(...dist2);let pick;
        if(R()<.55){const bi=dist2.map((d,i)=>d===best?i:-1).filter(i=>i>=0);pick=bi[(R()*bi.length)|0];}else pick=(R()*mv.length)|0;
        act={move:mv[pick]};
      }
      const by=p;
      run(`Clutch.begin({by:${by}})`);
      /* áp nước đi lên S như netApplyChaos */
      if(act.wall)run(`(()=>{const w=${JSON.stringify(act.wall)};setW(w.o,w.r,w.c,1);S.left[${p}]--;})()`);
      else run(`S.pl[${p}]={r:${act.move[0]},c:${act.move[1]}}`);
      run(`S.ply++;S.turn=${1-p}`);
      const over=run(`S.pl[${p}].r===goalRow(${p})`);
      if(over)run('S.over=true');
      const before=hash(),t0=process.hrtime.bigint();
      try{run(`Clutch.end({over:${over}})`);}catch(e){crash++;console.log('  lỗi:',e.message);}
      const dt=Number(process.hrtime.bigint()-t0)/1e6;
      if(hash()!==before)stateBad++;
      const lp=run('Clutch.lastPly');
      if(lp!==last&&lp>=0){
        fired++;
        if(lp<C.minPly)earlyBad++;
        if(last>=0&&lp-last<C.gap)gapBad++;
        last=lp;
      }
      if(dt>.5){judgeMs+=dt;judgeN++;}
      if(over)break;
    }
    games++;
  }
  ok(crash===0,'không lỗi nào ném ra từ Clutch.end ('+crash+')');
  ok(stateBad===0,'Clutch.end luôn trả S nguyên trạng ('+stateBad+' lần lệch)');
  ok(earlyBad===0,'không nổ ở những nước đầu ván');
  ok(gapBad===0,'mọi lần nổ cách nhau ≥ gap');
  ok(fired>0,'trong '+games+' ván ngẫu nhiên có ít nhất một lần nổ (đã nổ '+fired+')');
  ok(fired<games*3,'không nổ quá dày (≤ 3 lần/ván; thực tế '+(fired/games).toFixed(2)+')');
  const avg=judgeN?judgeMs/judgeN:0;
  console.log('   (chấm 1 nước: trung bình '+avg.toFixed(1)+' ms trên '+judgeN+' lần có chấm; đã nổ '+fired+' lần / '+games+' ván)');
  ok(avg<150,'chấm một nước đủ nhanh để chạy giữa lúc nhận tin mạng (<150ms; thực tế '+avg.toFixed(1)+')');
  run('Clutch.reset()');
}

/* ====================== 3b) begin/end: quân nấp cỏ ====================== */
console.log('3b) begin/end với quân nấp cỏ');
{
  C.wait=[0,0];
  const one=hidBefore=>{
    fresh();run('S.ply=20;Review.reset()');
    run(`S.hid=[false,${hidBefore}]`);run('Clutch.begin({by:0})');
    run('S.hid=[false,false];S.pl[0]={r:S.pl[0].r-1,c:S.pl[0].c};S.ply++;S.turn=1');
    run('Clutch.end({})');return run('Clutch.lastPly');
  };
  ok(one(true)===-99,'trước nước đi có quân nấp cỏ: thế cũ không đáng tin → bỏ qua lượt chấm');
  run('Clutch.reset()');
  /* begin lệch lượt (m.by !== S.turn) cũng bỏ qua */
  fresh();run('S.ply=20;Clutch.begin({by:1});S.pl[0]={r:S.pl[0].r-1,c:S.pl[0].c};S.ply++;S.turn=1;Clutch.end({})');
  ok(run('Clutch.lastPly')===-99,'begin lệch lượt: không chấm');
  /* online mới chấm: không có S.net thì begin không làm gì */
  fresh();run('S.net=null;S.ply=20;Clutch.begin({by:0});S.ply++;S.turn=1;Clutch.end({})');
  ok(run('Clutch.lastPly')===-99,'ngoài online: begin/end không chấm');
  /* m.over: ván kết thúc đã có pháo bông, không sấm */
  fresh();run('S.ply=20;Clutch.begin({by:0});S.pl[0]={r:S.pl[0].r-1,c:S.pl[0].c};S.ply++;S.turn=1;Clutch.end({over:true})');
  ok(run('Clutch.lastPly')===-99,'nước thắng ván (m.over): không sấm');
  run('Clutch.reset()');
}

/* ====================== 4) hình: canvas 2D ====================== */
console.log('4) hình (canvas giả)');
const lumaStats=()=>{   /* chạy một hiệu ứng, ghi lại độ sáng chớp theo từng khung */
  flashSeries=[];boltDrawn=0;cleared=0;bad.length=0;gradAlpha=null;
  const f0=drive(0);void f0;
  return null;
};
void lumaStats;
function runFx(cls,{red=false}={}){
  reduced=red;flashSeries=[];boltDrawn=0;cleared=0;bad.length=0;
  fresh();T=1000;
  run('Clutch.fire('+JSON.stringify(cls)+')');
  const frames=[];let n=0;
  while(rafCb&&n<600){const f=rafCb;rafCb=null;T+=1000/60;gradAlpha=0;f(T);frames.push({t:(T-1000)/1000,f:gradAlpha||0});n++;}
  return{frames,n,boltDrawn,hidden:cv.hidden};
}
{
  const r=runFx({kind:'reversal',power:1});
  ok(bad.length===0,'không có NaN/Infinity trong mọi lệnh vẽ ('+bad.length+')');
  ok(r.n>=C.fx.life*60-3&&r.n<=C.fx.life*60+4,'hiệu ứng dài đúng '+C.fx.life+'s (~'+r.n+' khung)');
  ok(r.hidden===true,'xong thì canvas ẩn (hidden)');
  ok(cleared>=r.n,'canvas được xóa mỗi khung + lần cuối (không để vệt)');
  ok(r.boltDrawn>0,'bản thường có vẽ tia sét');
  ok(plays.some(p=>p[0]==='thunder'&&p[1].v===1),'phát tiếng sấm với v=power');
  ok(cv.width>0&&cv.height>0&&cv.width<=1200*1.25+1,'canvas được đặt kích thước theo bàn');

  /* AN TOÀN ÁNH SÁNG */
  const fr=r.frames,TH=.06;let rises=[],prev=0,maxF=0;
  for(const x of fr){if(x.f>TH&&prev<=TH)rises.push(x.t);prev=x.f;if(x.f>maxF)maxF=x.f;}
  ok(rises.length>=1&&rises.length<=2,'số nhịp chớp ≤ 2 (thực tế '+rises.length+')');
  for(let i=1;i<rises.length;i++)ok(rises[i]-rises[i-1]>=.4,'hai nhịp chớp cách ≥ .4s (tức <3 lần/giây): cách '+(rises[i]-rises[i-1]).toFixed(2)+'s');
  ok(rises[0]>=.15,'nhịp chớp đầu KHÔNG bắt đầu ngay khung đầu: có pha tối dần trước (t='+(rises[0]||0).toFixed(2)+')');
  ok(maxF<=C.fx.flash+1e-6,'độ sáng đỉnh không vượt CFG.CLUTCH.fx.flash ('+maxF.toFixed(3)+' ≤ '+C.fx.flash+')');
  /* bước nhảy sáng giữa hai khung liên tiếp: nhịp chính lên trong ~.05s = 3 khung */
  let jump=0;for(let i=1;i<fr.length;i++)jump=Math.max(jump,fr[i].f-fr[i-1].f);
  ok(jump<=C.fx.flash*.5,'không có bước nhảy sáng đột ngột giữa hai khung (max '+jump.toFixed(3)+')');
}
{
  const r=runFx({kind:'reversal',power:1},{red:true});
  ok(bad.length===0,'giảm chuyển động: không NaN');
  ok(r.boltDrawn===0,'prefers-reduced-motion: KHÔNG vẽ tia sét');
  const fr=r.frames;let rises=0,prev=0;for(const x of fr){if(x.f>.06&&prev<=.06)rises++;prev=x.f;}
  ok(rises<=1,'prefers-reduced-motion: tối đa một vệt sáng mờ chậm (nhịp phụ bị bỏ): '+rises);
  let jump=0;for(let i=1;i<fr.length;i++)jump=Math.max(jump,fr[i].f-fr[i-1].f);
  ok(jump<.03,'prefers-reduced-motion: sáng lên rất chậm (bước nhảy tối đa '+jump.toFixed(4)+')');
  reduced=false;
}
{
  const hard=runFx({kind:'reversal',power:1}),soft=runFx({kind:'great',power:C.fx.soft});
  const mx=a=>Math.max(...a.frames.map(x=>x.f));
  ok(mx(soft)<mx(hard),'nước "hay" nhẹ hơn đảo ngược (chớp mờ hơn)');
  ok(plays.some(p=>p[0]==='thunder'&&Math.abs(p[1].v-C.fx.soft)<1e-9),'tiếng sấm nhỏ hơn cho nước "hay"');
}
{
  /* gọi lại giữa chừng: hiệu ứng mới thay thế, không chồng vòng lặp; reset giữa chừng dọn sạch */
  fresh();T=5000;run("Clutch.fire({kind:'reversal',power:1})");T+=200;const f=rafCb;rafCb=null;f(T);
  run("Clutch.fire({kind:'brilliant',power:1})");
  ok(rafCb!==null,'nổ chồng: vẫn đúng một vòng lặp đang chạy');
  run('Clutch.reset()');
  ok(cv.hidden===true&&rafCb===null,'reset giữa chừng: canvas ẩn, dừng vòng lặp');
  /* canvas không có trong DOM (vd màn hình khác): không lỗi */
  const old=ctx.document.getElementById;ctx.document.getElementById=()=>null;
  vm.runInContext('1',ctx);
}

/* ====================== 5) chờ quân đi xong (schedule) ====================== */
console.log('5) chờ quân đáp xuống');
(async()=>{
  realClock=true;   /* phần này dùng đồng hồ thật (schedule đo thời gian chờ) */
  fresh();plays.length=0;C.wait=[.05,.5];
  let calm=false;ctx.Pawns.quiet=()=>calm;
  run('S.ply=20;Clutch.consider('+JSON.stringify(REV)+')');
  await sleep(200);
  ok(plays.length===0,'quân còn đang đi: chưa nổ');
  calm=true;await sleep(220);
  ok(plays.some(p=>p[0]==='thunder'),'quân đáp xuống (yên) thì nổ');
  drive();run('Clutch.reset()');

  /* quân không bao giờ yên: tới hạn chót vẫn nổ */
  fresh();plays.length=0;C.wait=[.02,.2];calm=false;
  run('S.ply=20;Clutch.consider('+JSON.stringify(REV)+')');
  await sleep(420);
  ok(plays.some(p=>p[0]==='thunder'),'đến hạn chót (wait[1]) thì nổ dù quân chưa yên');
  drive();

  /* ván xong / reset trong lúc chờ: hủy */
  fresh();plays.length=0;C.wait=[.3,.6];calm=true;
  run('S.ply=20;Clutch.consider('+JSON.stringify(REV)+')');run('Clutch.reset()');
  await sleep(500);
  ok(plays.length===0,'reset trong lúc chờ: hủy, không nổ muộn sang ván khác');
  fresh();plays.length=0;C.wait=[.1,.2];
  run('S.ply=20;Clutch.consider('+JSON.stringify(REV)+');S.over=true');
  await sleep(300);
  ok(plays.length===0,'ván kết thúc trong lúc chờ: không nổ');
  ctx.Pawns.quiet=()=>true;

  /* công tắc người chơi */
  fresh();run('CFG.CLUTCH.on=true');
  run("Clutch.setEnabled(false)");ok(run('Clutch.enabled()')===false&&C.on===false,'setEnabled(false) tắt');
  run("Clutch.setEnabled(true)");ok(run('Clutch.enabled()')===true,'setEnabled(true) bật lại');

  /* ====================== 6) Sfx thunder thật ====================== */
  console.log('6) tiếng sấm (Sfx thật, AudioContext giả)');
  let osc=0,src=0;
  const node=()=>new Proxy(function(){},{get:(t,p)=>p==='value'?0:node(),set:()=>true,apply:()=>node()});
  class AC{constructor(){this.state='running';this.sampleRate=8000;this.currentTime=0;this.destination=node();}
    createGain(){return node();} createDynamicsCompressor(){return node();} createBiquadFilter(){return node();}
    createStereoPanner(){return node();} createBufferSource(){src++;return node();}
    createBuffer(c,L){return{getChannelData:()=>new Float32Array(L)};}
    createOscillator(){osc++;return node();} resume(){return Promise.resolve();} suspend(){}}
  global.window={AudioContext:AC};global.document={addEventListener(){},hidden:false,readyState:'complete'};
  vm.runInThisContext(fs.readFileSync(path.join(root,'js/sfx.js'),'utf8')+';globalThis.Sfx2=Sfx;');
  Sfx2.unlock();
  let o0=osc,s0=src;Sfx2.play('thunder',{v:1});
  ok(osc-o0>=1&&src-s0>=3,'thunder dựng được tiếng (nhiễu rền + tầng trầm): '+(osc-o0)+' dao động, '+(src-s0)+' nguồn nhiễu');
  o0=osc;s0=src;Sfx2.play('thunder',{v:.6});
  ok(osc-o0>=1,'thunder với v nhỏ (nước "hay") vẫn phát');
  Sfx2.setOn(false);o0=osc;s0=src;Sfx2.play('thunder',{v:1});
  ok(osc===o0&&src===s0,'tắt tiếng thì im');
  Sfx2.setOn(true);

  /* ====================== 7) chấm dời lúc rảnh + canvas nhẹ ====================== */
  console.log('7) chấm dời lúc rảnh + canvas nhẹ');
  realClock=false;   /* phần 5 dùng đồng hồ thật; drive() ở đây chạy bằng đồng hồ giả T */
  C.defer=true;
  run('(()=>{globalThis.__j=0;const o=Review.judge;Review.judge=function(){__j++;return o.apply(this,arguments);};})()');
  const mv=(p)=>run(`(()=>{S.pl[${p}]={r:S.pl[${p}].r+(${p}===0?-1:1),c:S.pl[${p}].c};S.ply++;S.turn=${1-p};})()`);
  fresh();run('S.ply=20');run('Clutch.begin({by:0})');mv(0);run('Clutch.end({over:false})');
  ok(run('__j')===0,'defer: end() không chấm ngay trong lúc áp nước đi');
  await sleep(150);
  ok(run('__j')===1,'defer: sau đó (lúc rảnh) chấm đúng một lần');
  fresh();run('S.ply=20;__j=0');run('Clutch.begin({by:0})');mv(0);run('Clutch.end({over:false})');
  run('Clutch.begin({by:1})');   /* nước kế tiếp tới trước khi kịp chấm */
  await sleep(150);
  ok(run('__j')===0,'defer: nước mới tới thì lượt chấm của nước cũ bị hủy (không chấm trên thế cờ lệch)');
  fresh();run('S.ply=20;__j=0');run('Clutch.begin({by:0})');mv(0);run('Clutch.end({over:false})');run('S.ply++');
  await sleep(150);
  ok(run('__j')===0,'defer: S.ply đã đổi thì không chấm');
  fresh();run('S.ply=20;__j=0');run('Clutch.begin({by:0})');mv(0);run('Clutch.end({over:false})');run('Clutch.reset()');
  await sleep(150);
  ok(run('__j')===0,'defer: reset() hủy lượt chấm đang chờ');
  C.defer=false;

  let wSets=0,_w=cv.width||0;Object.defineProperty(cv,'width',{get:()=>_w,set:v=>{wSets++;_w=v;},configurable:true});
  blurSet=0;
  for(let i=0;i<3;i++){run("Clutch.fire({kind:'reversal',power:1})");drive();}
  ok(blurSet===0,'canvas: không dùng shadowBlur (nặng trên CPU)');
  ok(wSets===0,'canvas: cùng kích thước thì không gán lại width/height (khỏi cấp phát lại bộ đệm) — '+wSets+' lần');
  ok(cv.width<=720&&cv.width>0,'canvas: độ phân giải tối đa 720px ('+cv.width+')');
  ok(bad.length===0,'canvas: không NaN/Infinity ('+bad.length+')');
  run('Clutch.prewarm()');
  ok(cv.hidden===true,'prewarm: canvas vẫn ẩn sau khi cấp phát sẵn');

  console.log('\n'+checks+' kiểm tra, '+(fails?fails+' LỖI':'TẤT CẢ ĐẠT'));
  process.exit(fails?1:0);
})();
