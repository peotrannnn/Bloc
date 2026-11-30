'use strict';
/* [AI/CLIENT] Cầu nối luồng chính ↔ worker (js/ai/worker.js) cho các AI đánh dấu `worker:true` (hiện là Mr. Biết).
   decide(aiId,p) trả Promise<act|null>. null nghĩa là "không dùng được worker": App sẽ tự gọi AI.decide() trên luồng chính như cũ.
   Mở bằng file://: dùng Worker từ Blob (js/ai/worker-src.js, sinh bởi tools/build-worker.js — nhớ build lại sau khi sửa biet.js/config.js...).
   - Cùng một thế cờ được hỏi nhiều lần (bắt đầu nghĩ sớm, rồi lúc tới hạn hỏi lại) thì dùng chung một lần tính, không tính hai lần.
   - Worker không trả lời quá hạn, hoặc báo lỗi → lần hỏi đó trả null (App tự tính ở luồng chính, ván không bao giờ kẹt), worker bị chấm dứt và
     LẦN SAU được tạo lại. Chỉ khi hỏng liên tiếp MAX_STRIKES lần mới ngừng dùng worker, và reset() (ván mới / về menu) cho dùng lại.
   - Đồng hồ canh quá hạn chỉ bắt đầu khi worker báo "bắt đầu tính" (không tính thời gian xếp hàng sau một yêu cầu cũ).
   - reset(): chấm dứt worker (kể cả yêu cầu mồ côi đang tính dở) → ván mới / về menu luôn bắt đầu với AI sạch. */
const AIWorker=(function(){
  const MAX_STRIKES=3;                                       /* hỏng liên tiếp chừng này lần thì thôi, không dùng worker nữa cho tới reset() */
  const noWorker=typeof Worker==='undefined';                /* trình duyệt không có Worker: vĩnh viễn */
  let w=null,dead=noWorker,strikes=0,seq=0,cur=null,warned=false,blobUrl=null;
  const pending=new Map();                                   /* id → {resolve,guard} */
  const info={ms:0,restarts:0};                              /* ms: thời gian tính của lần trả lời gần nhất · restarts: số lần phải tạo lại worker */

  const budget=()=>{                                         /* ms mỗi nước: máy ít nhân thì nghĩ ngắn hơn để không tranh CPU với đồ họa */
    const C=CFG.AI.biet,n=typeof navigator!=='undefined'?navigator.hardwareConcurrency:0;
    return n&&C.msLow&&n<=(C.lowCores||4)?Math.min(C.ms,C.msLow):C.ms;
  };
  function warn(why){if(!warned){warned=true;console.warn('[AI] Không dùng được Web Worker ('+why+'): Mr. Biết sẽ chạy trên luồng chính, có thể giật. Mở game qua http://localhost thay vì file://.');}}
  function stop(){
    if(w){try{w.terminate();}catch(e){}w=null;}
    for(const r of pending.values()){clearTimeout(r.guard);r.resolve(null);}pending.clear();cur=null;
  }
  /* Hỏng một lần: bỏ worker này (lần hỏi sau tạo cái mới). Hỏng MAX_STRIKES lần liên tiếp mới ngừng hẳn. */
  function fail(why){
    strikes++;info.restarts++;stop();
    if(strikes>=MAX_STRIKES){dead=true;warn(why);}
    else console.warn('[AI] Worker lỗi ('+why+'), tạo lại worker lần sau ('+strikes+'/'+MAX_STRIKES+').');
  }
  /* Ván mới / về menu: chấm dứt worker (cả yêu cầu cũ còn đang tính) và cho dùng lại từ đầu. Bộ nhớ AI vốn đã tự đặt lại khi S.ply<2. */
  function reset(){stop();strikes=0;dead=noWorker;}
  function arm(id,ms){                                       /* (đặt lại) đồng hồ canh yêu cầu id */
    const r=pending.get(id);if(!r)return;
    clearTimeout(r.guard);
    r.guard=setTimeout(()=>{if(pending.has(id))fail('worker không trả lời kịp');},ms+3000);
  }
  function spawn(){
    if(dead)return null;
    if(w)return w;
    try{
      /* file:// → Chrome chặn Worker theo đường dẫn, nên dùng Worker từ Blob (mã nhúng sẵn trong worker-src.js). http(s) → dùng thẳng file, luôn mới nhất */
      let nw;
      if(location.protocol==='file:'&&typeof AI_WORKER_SRC!=='undefined'){
        if(!blobUrl)blobUrl=URL.createObjectURL(new Blob([AI_WORKER_SRC],{type:'text/javascript'}));   /* tạo một lần, dùng lại cho mọi lần tạo worker */
        nw=new Worker(blobUrl);
      }else nw=new Worker('js/ai/worker.js');
      w=nw;
      nw.onmessage=e=>{
        const m=e.data,r=pending.get(m.id);if(!r)return;
        if(m.start){arm(m.id,budget());return;}               /* worker bắt đầu tính thật: canh từ bây giờ */
        pending.delete(m.id);clearTimeout(r.guard);strikes=0;info.ms=m.ms||0;r.resolve(m.act||null);
      };
      nw.onerror=ev=>{if(ev&&ev.preventDefault)ev.preventDefault();if(w===nw)fail('lỗi nạp/chạy worker');};
    }catch(err){w=null;fail(String(err&&err.message||err));}
    return w;
  }

  /* Dấu vân tay của thế cờ + bên đi, để nhận ra "cùng một câu hỏi" */
  const keyOf=(id,p)=>id+'|'+p+'|'+S.ply+'|'+S.pl.map(x=>x.r+','+x.c).join(';')+'|'+S.left.join(',')+'|'+S.blocker+'|'+S.ws.h.join('')+S.ws.v.join('');

  function decide(aiId,p){
    const key=keyOf(aiId,p);
    if(cur&&cur.key===key)return cur.promise;
    const wk=spawn();
    if(!wk)return Promise.resolve(null);
    const id=++seq,ms=budget();
    const promise=new Promise(resolve=>{
      pending.set(id,{resolve:v=>{if(cur&&cur.id===id&&!v)cur=null;resolve(v);},guard:0});   /* trả null thì lần hỏi lại cùng thế cờ được thử lại, không dùng lại null cũ */
      arm(id,ms);                                            /* canh chờ worker nhận việc; sau khi nó báo "bắt đầu" sẽ canh lại từ lúc đó */
      try{
        wk.postMessage({id:id,ai:aiId,p:p,ms:ms,ply:S.ply,pl:S.pl.map(x=>({r:x.r,c:x.c})),left:S.left.slice(),blocker:S.blocker,h:S.ws.h.slice(),v:S.ws.v.slice()});
      }catch(err){fail('không gửi được thế cờ');}
    });
    cur={key:key,promise:promise,id:id};
    return promise;
  }

  return{decide,reset,info};
})();
