'use strict';
/* [STALL] Ghi lại MỖI lần trang đứng hình (> 400 ms) kèm nguyên nhân, để biết đúng thủ phạm thay vì đoán. In ra console (F12) và giữ 20 lần gần nhất ở Stall.log.
   Ba nguồn, mỗi nguồn trả lời một câu hỏi khác nhau:
   1) Long Animation Frames (Chrome 123+): script nào / hàm nào chạy bao lâu (kể cả callback requestAnimationFrame = khung vẽ của game), và bao lâu cho style/bố cục/tô sau script.
      Không có LoAF thì dùng 'longtask' (chỉ biết có đứng, không biết ai).
   2) Nhịp tim 200 ms: đo độ trễ của chính luồng JS. Đứng mà LoAF im = trình duyệt/GPU bận chứ không phải code của game.
   3) Stage.render (view/stage.js) gọi Stall.add('vẽ', ms, …) khi MỘT lần renderer.render > 250 ms: kẹt ngay trong lệnh vẽ (GPU/driver, biên dịch shader, nạp texture).
   Đọc kết quả: script lớn + tên hàm = lỗi nằm ở hàm đó · 'vẽ' lớn = GPU/shader/texture · chỉ 'luồng JS trễ' = tiến trình GPU hoặc trình duyệt kẹt, ngoài game. */
const Stall=(function(){
  const T=400,log=[];let lastLoaf=0;
  const ctx=()=>{try{return{mode:S.mode,turn:S.turn,ply:S.ply,chaos:!!S.chaos,online:!!S.net,hidden:document.hidden,event:S.event?S.event.k:null,biome:S.mapInfo?S.mapInfo.biome:null,gfx:typeof Gfx!=='undefined'?Gfx.info():null};}catch(e){return{};}};
  /* Dấu vết (breadcrumb): 12 sự kiện gần nhất (chuột/phím, âm thanh, ...) để biết cú đứng bắt đầu ngay SAU việc gì. Stall.mark('tên') để tự thêm. */
  const crumbs=[];
  function mark(w){crumbs.push([performance.now(),String(w).slice(0,40)]);if(crumbs.length>12)crumbs.shift();}
  const gpuInfo=()=>{try{const i=Stage.ren.info;return{tex:i.memory.textures,geo:i.memory.geometries,prog:i.programs?i.programs.length:0,dpr:devicePixelRatio,cv:Stage.ren.domElement.width+'x'+Stage.ren.domElement.height};}catch(e){return{};}};
  try{
    for(const t of['pointerdown','keydown'])document.addEventListener(t,e=>{const el=e.target||{};mark('vào:'+t+(t==='keydown'?':'+e.key:'')+(el.id?'#'+el.id:''));},true);
    setTimeout(()=>{try{if(typeof Sfx!=='undefined'&&typeof Sfx.play==='function'&&!Sfx.__w){const f=Sfx.play;Sfx.play=function(n){mark('sfx:'+n);return f.apply(this,arguments);};Sfx.__w=1;}}catch(e){}},0);
  }catch(e){}
  function add(kind,ms,info){
    const now=performance.now(),st=now-ms;
    const rec=Object.assign({kind,ms:Math.round(ms),at:new Date().toLocaleTimeString()},ctx(),info||{});
    rec.gpu=gpuInfo();
    rec.truoc=crumbs.filter(c=>c[0]>st-4000&&c[0]<=now).map(c=>Math.round(c[0]-st)+'ms '+c[1]);   /* âm = trước khi đứng; dương = trong lúc đứng */
    log.push(rec);if(log.length>20)log.shift();
    console.warn('[bloc] ĐỨNG '+rec.ms+' ms · '+kind+'\n'+JSON.stringify(rec),rec);   /* có cả chuỗi JSON để copy thẳng từ console (không cần bung Object) */
  }
  const sum=a=>a.reduce((x,s)=>x+(s.duration||0),0);
  try{
    new PerformanceObserver(list=>{
      for(const e of list.getEntries()){
        if(e.duration<T)continue;
        const end=e.startTime+e.duration,S2=e.scripts||[];lastLoaf=performance.now();
        add('khung dài (LoAF)',e.duration,{
          script:Math.round(sum(S2)),render:Math.round(end-(e.renderStart||end)),styleLayout:Math.round(end-(e.styleAndLayoutStart||end)),blocking:Math.round(e.blockingDuration||0),
          scripts:S2.filter(s=>s.duration>20).sort((a,b)=>b.duration-a.duration).slice(0,4).map(s=>({file:(s.sourceURL||'').split('/').pop()||s.invokerType,fn:s.sourceFunctionName||s.invoker||'',ms:Math.round(s.duration),forcedLayout:Math.round(s.forcedStyleAndLayoutDuration||0)}))
        });
      }
    }).observe({type:'long-animation-frame'});
  }catch(e){
    try{new PerformanceObserver(list=>{for(const e of list.getEntries())if(e.duration>=T){lastLoaf=performance.now();add('tác vụ dài (longtask)',e.duration,{});}}).observe({type:'longtask'});}catch(e2){}
  }
  let last=performance.now();
  document.addEventListener('visibilitychange',()=>{last=performance.now();});
  let hbLate=0;
  setInterval(()=>{
    const n=performance.now(),d=n-last-200;last=n;
    if(d>T&&!document.hidden){hbLate=n;if(n-lastLoaf>1500)add('luồng JS trễ (GPU/trình duyệt bận?)',d,{});}
  },200);
  /* 4) Khoảng cách giữa hai lần rAF: trình duyệt không gọi khung mới = compositor/GPU kẹt. Ghi kèm jsTre = heartbeat có trễ cùng lúc không:
        jsTre=false → luồng JS RẢNH mà khung vẫn không tới = tiến trình GPU/compositor chặn (lọc CSS, lớp mới, driver);
        jsTre=true  → luồng JS cũng đứng = đang kẹt ở một lệnh GPU đồng bộ (compile/link shader, readPixels...). */
  let lr=0;
  const rafGap=t=>{
    if(lr&&!document.hidden){const g=t-lr;
      if(g>T&&performance.now()-hbLate>600){
        add('khung hình trễ (rAF)',g,{jsTre:false});
        /* luồng JS rảnh mà khung không tới = GPU/compositor kẹt (ngoài tầm game): tự chuyển đồ họa Nhẹ (js/gfx.js). Không tính lúc đang tải ván. */
        try{if(typeof Gfx!=='undefined'&&!(typeof App!=='undefined'&&App.busy)&&Gfx.strike(g))add('tự chuyển đồ họa Nhẹ',0,{});}catch(e){}
      }else if(g>T)add('khung hình trễ (rAF)',g,{jsTre:true});}
    lr=document.hidden?0:t;requestAnimationFrame(rafGap);
  };
  requestAnimationFrame(rafGap);
  document.addEventListener('visibilitychange',()=>{lr=0;});
  return{add,log,T,mark};
})();
