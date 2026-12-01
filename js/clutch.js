'use strict';
/* [CLUTCH] "Khoảnh khắc quyết định" (chỉ Hỗn Loạn): nước đi làm cục diện ĐẢO NGƯỢC, hoặc một nước đi HAY → sấm + chớp nhẹ sau nền.
   Thuần "view" (không đụng luật, không đồng bộ online): mỗi máy tự chấm bằng Eval/Review từ thế cờ mình nhìn thấy.

   Luồng online (Hỗn Loạn): App.netApplyChaos gọi begin(m) TRƯỚC khi áp nước đi (Review.snap chụp thế cờ cũ) và end(m) SAU khi áp xong
   (Review.judge chấm nước vừa đi). Online đánh giá bị khóa tắt (không ai nhờ engine), nên đây là lần chấm NGẦM: không có thanh khả năng
   thắng, không nhãn; người chơi chỉ thấy/nghe sấm chớp SAU khi nước đã đi, nên không giúp chọn nước.
   Luồng offline (thử nghiệm): App.endTurn đã có kết quả Review sẵn → consider(rv).

   Phân loại (classify, thuần logic, test ở tools/clutch-test.js):
     reversal  xác suất thắng của người vừa đi đổi ≥ CFG.CLUTCH.flip.min và đi qua mốc 50% (cả hai chiều: lật kèo, hoặc tự làm mất thế thắng)
     brilliant nhãn Thiên tài của Review · great = nhãn Chính xác duy nhất (nhẹ hơn, bật/tắt bằng CFG.CLUTCH.great)

   AN TOÀN THÔNG TIN: quân đối thủ nấp trong cỏ không được lộ. Một quân đang/vừa bị che (S.hid) thì KHÔNG chấm (vị trí của nó chỉ là "thấy lần cuối").
   AN TOÀN CHO NGƯỜI NHẠY SÁNG (chủ dự án từng lo chuyện này với đèn cảnh sát): chớp chỉ có một nhịp chính + một nhịp phụ yếu hơn cách ≥ .4s
   (dưới 3 lần/giây), biên độ nhỏ, bắt đầu bằng pha tối dần; `prefers-reduced-motion` thì bỏ tia sét và nhịp phụ, chỉ còn một vệt sáng mờ chậm.
   Hình: một canvas 2D (#ltn) nằm trước #host trong #board: chỉ lộ qua phần trong suốt sau bàn cờ. Chỉ chạy requestAnimationFrame trong lúc hiệu ứng diễn ra. */
const Clutch=(function(){
  const C=()=>CFG.CLUTCH;
  let cv=null,g=null,raf=0,anim=null,lastPly=-99,hid0=false,armed=false,token=0,poll=0,jt=0;

  /* Tùy chọn của người chơi (Cài đặt): chớp sáng là thứ có người nhạy cảm, nên luôn có công tắc tắt. Lưu localStorage 'bloc.clutch' ('0' = tắt). */
  const KEY='bloc.clutch';
  try{if(localStorage.getItem(KEY)==='0')CFG.CLUTCH.on=false;}catch(e){}
  const enabled=()=>!!C().on;
  function setEnabled(b){
    C().on=!!b;try{localStorage.setItem(KEY,b?'1':'0');}catch(e){}
    if(!b)reset();
  }

  /* ---------- Phân loại: kết quả Review.judge() → null | {kind,power,gain} ---------- */
  function classify(rv){
    const c=C();
    if(!rv||typeof rv.before!=='number'||typeof rv.played!=='number')return null;
    const b=rv.before,p=rv.played,d=p-b;
    if(Math.abs(d)>=c.flip.min&&(b-.5)*(p-.5)<0)return{kind:'reversal',power:1,gain:d>0};
    if(rv.key==='brilliant')return{kind:'brilliant',power:1,gain:true};
    if(c.great&&rv.key==='great')return{kind:'great',power:c.fx.soft,gain:true};
    return null;
  }

  /* ---------- Điều phối ---------- */
  const reduced=()=>{try{return !!(window.matchMedia&&window.matchMedia('(prefers-reduced-motion: reduce)').matches);}catch(e){return false;}};

  /* Có được phép chấm/phát lúc này không (bật, đủ nước, đủ giãn cách) */
  const allowed=()=>C().on&&S.chaos&&S.ply>=C().minPly&&S.ply-lastPly>=C().gap;

  function consider(rv){
    if(!C().on||!S.chaos||S.over)return;
    if(S.hid&&(S.hid[0]||S.hid[1]))return;       /* có quân đang nấp cỏ: không chấm, khỏi lộ thông tin */
    if(!allowed())return;
    const cls=classify(rv);
    if(!cls)return;
    lastPly=S.ply;
    schedule(cls);
  }

  /* Đợi quân đi xong (trượt băng, nhảy...) rồi mới nổ, để sấm đi cùng lúc quân đáp xuống chứ không đi trước */
  function schedule(cls){
    clearTimeout(poll);
    const my=++token,t0=performance.now(),w=C().wait;
    const tick=()=>{
      if(my!==token)return;
      const el=(performance.now()-t0)/1000;
      const calm=typeof Pawns==='undefined'||!Pawns.quiet||Pawns.quiet();
      if(el>=w[1]||(el>=w[0]&&calm)){if(!S.over)fire(cls);return;}
      poll=setTimeout(tick,80);
    };
    poll=setTimeout(tick,80);
  }

  /* Lưu thế cờ trước nước đi (online Hỗn Loạn). Quân nấp cỏ trước/sau nước đi đều làm hủy lượt chấm này. */
  function begin(m){
    armed=false;jt++;   /* nước mới tới: lượt chấm dời lại của nước trước (nếu còn) đã cũ, hủy */
    if(!C().on||!S.chaos||!S.net||S.over||!S.hid)return;
    hid0=!!(S.hid[0]||S.hid[1]);
    if(hid0||!m||m.by!==S.turn)return;           /* thế cờ cũ không đáng tin (nấp cỏ) hoặc lệch lượt: bỏ qua */
    Review.snap();armed=true;
  }
  function end(m){
    if(!armed)return;armed=false;
    if(!m||m.over||S.over||(S.hid&&(S.hid[0]||S.hid[1])))return;   /* kết thúc ván đã có pháo bông; quân vừa chui vào cỏ thì thôi */
    if(!allowed())return;                         /* chưa tới lượt được phép: khỏi tốn công chấm */
    if(!C().defer){judgeNow();return;}
    /* Review.judge ≈ 17 ms (tối đa ~80 ms) chạy ĐỒNG BỘ: nếu làm ngay trong lúc áp nước đi thì nó cộng vào đúng khung hình quân bắt đầu di chuyển → giật.
       Dời sang lúc trình duyệt rảnh. Thế cờ S giữ nguyên cho tới nước kế tiếp; nước kế tiếp tới thì begin() tăng jt nên lượt chấm cũ bị hủy. */
    const my=++jt,ply=S.ply;
    const run=()=>{if(my===jt&&S.ply===ply)judgeNow();};
    if(typeof requestIdleCallback==='function')requestIdleCallback(run,{timeout:400});else setTimeout(run,60);
  }
  function judgeNow(){
    if(!C().on||S.over||(S.hid&&(S.hid[0]||S.hid[1])))return;
    let rv=null;
    try{rv=Review.judge();}catch(e){rv=null;}     /* hiệu ứng là phụ: lỗi chấm không được làm hỏng việc áp nước đi */
    consider(rv);
  }

  /* ---------- Hình: canvas 2D phía sau bàn ---------- */
  function ensure(){
    if(cv)return true;
    cv=document.getElementById('ltn');if(!cv)return false;
    g=cv.getContext('2d');return !!g;
  }

  /* Tia sét: dịch điểm giữa lặp lại (midpoint displacement) → đường gấp khúc; trả về mảng điểm */
  function jag(x0,y0,x1,y1,rough,depth){
    let pts=[[x0,y0],[x1,y1]],off=rough;
    for(let i=0;i<depth;i++){
      const nx=[];
      for(let j=0;j<pts.length-1;j++){
        const a=pts[j],b=pts[j+1];
        nx.push(a,[(a[0]+b[0])/2+(Math.random()-.5)*off,(a[1]+b[1])/2+(Math.random()-.5)*off*.3]);
      }
      nx.push(pts[pts.length-1]);pts=nx;off*=.55;
    }
    return pts;
  }
  /* Tia chính + 2-3 nhánh phụ ngắn tách ra từ thân */
  function makeBolt(W,H){
    const side=Math.random()<.5?-1:1,x0=W*(.5+side*(.12+Math.random()*.3)),x1=x0+(Math.random()-.5)*W*.16,y1=H*(.5+Math.random()*.22);
    const main=jag(x0,-H*.02,x1,y1,W*.1,6),br=[],n=2+((Math.random()*2)|0);
    for(let i=0;i<n;i++){
      const k=(main.length*(.25+Math.random()*.5))|0,s=main[k],dir=Math.random()<.5?-1:1;
      br.push(jag(s[0],s[1],s[0]+dir*W*(.05+Math.random()*.1),s[1]+H*(.1+Math.random()*.16),W*.04,4));
    }
    return{main,br,x:x0};
  }
  /* KHÔNG dùng shadowBlur: trên canvas 2D nó làm mờ từng nét vẽ bằng CPU ở mỗi khung (rất nặng, nhất là khi không có tăng tốc phần cứng).
     Quầng sáng giả bằng cách vẽ chồng một nét rộng + nhạt dưới nét lõi, ghép bằng 'lighter' nên cộng sáng lên nhau. */
  const GLOW='rgba(160,190,255,1)';
  function stroke(pts,w,col,a){
    g.globalAlpha=a;g.lineWidth=w;g.strokeStyle=col;
    g.beginPath();g.moveTo(pts[0][0],pts[0][1]);for(let i=1;i<pts.length;i++)g.lineTo(pts[i][0],pts[i][1]);g.stroke();
  }

  /* Bao sáng của một nhịp chớp: lên trong r giây, rồi tắt dần theo hàm mũ (tau). Trả về 0..1 */
  const pulse=(t,t0,r,tau)=>t<t0?0:t<t0+r?(t-t0)/r:Math.exp(-(t-t0-r)/tau);

  function paint(now){
    raf=0;if(!anim)return;
    const t=(now-anim.t0)/1000,c=C().fx,L=c.life;
    if(t>=L){stop();return;}
    const{W,H,pw,soft,calm}=anim;
    g.setTransform(1,0,0,1,0,0);g.clearRect(0,0,cv.width,cv.height);
    g.scale(anim.k,anim.k);g.globalAlpha=1;g.lineJoin='round';g.lineCap='round';
    /* 1) bầu trời tối dần rồi sáng lại (đọc được cả trên biome sáng như tuyết/sa mạc, nơi chớp trắng khó thấy) */
    const bump=t<.3?t/.3:Math.max(0,1-(t-.3)/(L-.3));
    g.globalCompositeOperation='source-over';
    g.fillStyle='rgba(8,14,34,'+(c.dim*pw*bump*(calm?.6:1)).toFixed(3)+')';g.fillRect(0,0,W,H);
    /* 2) chớp: nhịp chính + nhịp phụ yếu hơn, cách ≥ .4s */
    const main=calm?pulse(t,.2,.22,.45)*.45:pulse(t,.22,.05,.22),second=calm?0:pulse(t,.66,.1,.3)*.35,f=Math.min(1,main+second)*c.flash*pw;
    g.globalCompositeOperation='lighter';
    if(f>.004){
      const gr=g.createRadialGradient(anim.bolt.x,0,0,anim.bolt.x,0,H*1.05);
      gr.addColorStop(0,'rgba(215,230,255,'+f.toFixed(3)+')');gr.addColorStop(.55,'rgba(150,180,235,'+(f*.45).toFixed(3)+')');gr.addColorStop(1,'rgba(120,150,210,'+(f*.15).toFixed(3)+')');
      g.fillStyle=gr;g.fillRect(0,0,W,H);
    }
    /* 3) tia sét: chỉ ở nhịp chính (lúc đánh), mờ đi nhanh; bỏ hẳn khi người dùng chọn giảm chuyển động */
    if(!calm){
      const b=pulse(t,.22,.05,.16)*c.bolt*pw;
      if(b>.02){
        const sc=soft?.75:1,bl=anim.bolt;
        for(const p of bl.br){stroke(p,8*sc,GLOW,b*.12);stroke(p,3*sc,'rgba(190,210,255,1)',b*.55);stroke(p,1.1*sc,'#fff',b*.8);}
        stroke(bl.main,22*sc,GLOW,b*.1);stroke(bl.main,11*sc,GLOW,b*.22);stroke(bl.main,5*sc,'rgba(200,218,255,1)',b*.5);stroke(bl.main,2.4*sc,'rgba(235,242,255,1)',b*.9);stroke(bl.main,1.2*sc,'#fff',b);
      }
    }
    g.globalCompositeOperation='source-over';g.globalAlpha=1;
    raf=requestAnimationFrame(paint);
  }

  function stop(){
    if(raf)cancelAnimationFrame(raf);raf=0;anim=null;
    if(cv){if(g){g.setTransform(1,0,0,1,0,0);g.clearRect(0,0,cv.width,cv.height);}cv.hidden=true;}
  }

  function flash(cls){
    if(!ensure())return;
    const host=cv.parentNode,W=host.clientWidth|0,H=host.clientHeight|0;
    if(W<40||H<40)return;
    const k=Math.min(1,720/Math.max(W,H));                /* canvas thấp độ phân giải (tối đa 720px): hiệu ứng vốn mờ, đặt cạnh đó mỗi khung chỉ tô ~0,5 triệu điểm ảnh */
    size(W,H,k);
    if(raf)cancelAnimationFrame(raf);
    anim={t0:performance.now(),W,H,k,pw:cls.power,soft:cls.power<1,calm:reduced(),bolt:makeBolt(W,H)};
    cv.hidden=false;raf=requestAnimationFrame(paint);
  }

  /* Đổi kích thước canvas chỉ khi thật sự khác: gán width/height luôn cấp phát lại bộ đệm và xóa ngữ cảnh, kể cả khi giá trị y nguyên. */
  function size(W,H,k){
    const w=Math.round(W*k),h=Math.round(H*k);
    if(cv.width!==w)cv.width=w;if(cv.height!==h)cv.height=h;
  }
  /* Stage.prewarm gọi lúc màn hình tải: cấp phát canvas sẵn (hidden) để lần nổ đầu tiên không phải cấp phát bộ đệm + khởi tạo ngữ cảnh 2D. */
  function prewarm(){
    if(!ensure())return;
    const host=cv.parentNode,W=host.clientWidth|0,H=host.clientHeight|0;
    if(W<40||H<40)return;
    size(W,H,Math.min(1,720/Math.max(W,H)));
    g.clearRect(0,0,cv.width,cv.height);
  }

  /* Stage.prewarmPresent: hiện #ltn thật vài khung (kèm một điểm ảnh gần như trong suốt để có nội dung) → trình duyệt dựng sẵn lớp + tải texture 2D lên GPU,
     lần nổ sấm đầu tiên không còn phải tạo lớp compositor mới (nghi phạm cú đứng 5-6 s lúc khoảnh khắc quyết định đầu tiên). */
  function warmShow(){
    if(!ensure())return;
    const host=cv.parentNode,W=host.clientWidth|0,H=host.clientHeight|0;
    if(W<40||H<40||raf||anim)return;   /* đang nổ thật thì đừng đụng */
    size(W,H,Math.min(1,720/Math.max(W,H)));
    g.setTransform(1,0,0,1,0,0);g.clearRect(0,0,cv.width,cv.height);
    g.fillStyle='rgba(255,255,255,0.02)';g.fillRect(0,0,4,4);g.fillRect(cv.width-4,cv.height-4,4,4);
    cv.hidden=false;
  }
  function warmHide(){if(cv&&!raf&&!anim){g.clearRect(0,0,cv.width,cv.height);cv.hidden=true;}}

  function fire(cls){
    flash(cls);
    try{Sfx.play('thunder',{v:cls.power});}catch(e){}      /* sấm có "tách" ngay lúc chớp, rền đến sau */
  }

  function reset(){token++;jt++;clearTimeout(poll);armed=false;lastPly=-99;stop();}

  return{classify,consider,begin,end,reset,fire,prewarm,warmShow,warmHide,enabled,setEnabled,
    /* để test / thử tay trong console: Clutch.fire({kind:'reversal',power:1}) */
    get lastPly(){return lastPly;}};
})();
