'use strict';
/* [PERF] Lớp phủ chẩn đoán kiểu F3 của Minecraft (phím F; Shift+F = gọn / đầy đủ). KHÔNG có khung: chữ nổi thẳng trên bàn cờ (viền bóng cho dễ đọc trên mọi biome),
   vẫn ăn theme terminal / màu biome như chat (nằm trong #board, css/perf.css). Chạy ở CẢ Classic/Hỗn Loạn (App.frame) LẪN Rush (R3D.frame): hai vòng lặp cùng gọi Perf.tick.
   Nội dung:
     • cột trái  = máy: fps (min/max), CPU mỗi khung, khung dài nhất, lệnh vẽ, tam giác, hình khối/ảnh, bộ nhớ JS, độ phân giải, mạng, sự kiện chậm;
     • cột phải  = ván đấu: chế độ, bản đồ, nước đi, lượt, camera, rồi ĐƯỜNG VỀ ĐÍCH ngắn nhất của từng quân (vẽ cả lên bàn 3D, xem js/route.js + js/view/route.js);
     • đáy       = 3 biểu đồ (canvas): thời gian mỗi khung · độ trễ mạng · cuộc đua (số bước còn lại của từng quân theo nước đi).
   Đọc nhanh: fps thấp mà CPU/khung nhỏ → nghẽn ở GPU (đồ họa); CPU/khung lớn → nghẽn ở JS; fps tốt mà "mạng" cao (>300ms) → lag do mạng/server.
   Nhãn viết TIẾNG VIỆT trong từng thẻ riêng (I18n dịch tại chỗ khi cả nút chữ khớp khóa, thêm khóa ở tools/i18n-src/d5.py|d6.py); số/giá trị là thẻ riêng. Từ ghép nhiều mảnh dùng T().
   Quân đối thủ đang ẩn trong cỏ (Hỗn Loạn) KHÔNG được tính/vẽ đường (không lộ vị trí). */
const ROUTE_COLORS={mine:'#19e3ff',foe:'#ff4d5e'};
const PERF_BIOME={mountain:'Núi',desert:'Sa mạc',forest:'Rừng',snow:'Tuyết',river:'Sông',meadow:'Đồng cỏ'};
const Perf={
  on:false,lite:false,sent:0,rtt:0,rttN:0,n:0,t0:0,cpu:0,fps:0,cpuAvg:0,last:0,sig:'',log:[],e:null,timer:0,html:['',''],seenRtt:0,aiInfo:null,
  cpuH:[],dtH:[],rttH:[],hist:[],histCol:{},HN:120,
  ref(){
    if(this.e)return this.e;
    const $=id=>document.getElementById(id);
    return this.e={box:$('pf'),L:$('pfL'),R:$('pfR'),cv:$('pfG')};
  },
  rush(){return typeof R3D!=='undefined'&&R3D.active;},
  toggle(){
    const e=this.ref();if(!e.box)return;
    this.on=!this.on;this.n=0;this.cpu=0;this.t0=0;this.sig='';this.last=0;this.html=['',''];
    clearInterval(this.timer);this.timer=0;
    if(this.on){
      this.timer=setInterval(()=>this.refresh(),500);
      e.box.hidden=false;this.refresh(true);this.route(true);
    }else{e.box.hidden=true;RouteView.clear();}
    Stage.invalidate();
  },
  /* Phím F: bật/tắt · Shift+F: đổi giữa đầy đủ ↔ gọn (chỉ fps + đường về đích, không biểu đồ). Dùng chung Classic và Rush */
  key(ev){
    if(ev&&ev.shiftKey){if(!this.on)this.toggle();this.lite=!this.lite;this.html=['',''];this.refresh(true);return;}
    this.toggle();
  },
  reset(){
    this.sig='';this.hist=[];this.histCol={};this.cpuH=[];this.dtH=[];this.aiInfo=null;
    if(this.on)RouteView.clear();
  },
  /* Ghi thời gian một bước nặng (console + bảng F). slow=true: chỉ ghi khi bất thường (khung > 250ms) */
  note(what,ms,slow){
    this.log.push([what,ms.toFixed(0)+'ms']);if(this.log.length>5)this.log.shift();
    if(slow||ms>150)console.warn('[bloc] '+what+': '+ms.toFixed(0)+' ms');
  },
  /* Ghi lần nghĩ gần nhất của AI nặng (Mr. Biết): ms, và chạy ở worker (inWorker=true) hay luồng chính (false = dễ giật). Hiện ở bảng F. */
  ai(ms,inWorker){
    const a=this.aiInfo||(this.aiInfo={ms:0,w:true,main:0});
    a.ms=ms;a.w=inWorker;if(!inWorker)a.main++;
  },
  /* Mỗi khung ĐÃ VẼ gọi một lần (cả Classic lẫn Rush). Chỉ ghi số liệu; vẽ chữ/biểu đồ do refresh() làm 2 lần/giây */
  tick(now,cpu){
    if(!this.on)return;
    if(!this.t0)this.t0=now;
    if(this.last){const dt=now-this.last;if(dt<250){this.dtH.push(dt);if(this.dtH.length>this.HN)this.dtH.shift();}}
    this.last=now;
    this.cpuH.push(cpu);if(this.cpuH.length>this.HN)this.cpuH.shift();
    this.n++;this.cpu+=cpu;
    if(now-this.t0>=500){this.fps=this.n*1000/(now-this.t0);this.cpuAvg=this.cpu/this.n;this.n=0;this.cpu=0;this.t0=now;}
  },
  pct(a,p){if(!a.length)return 0;const s=a.slice().sort((x,y)=>x-y);return s[Math.min(s.length-1,Math.floor(s.length*p))];},

  /* ---------- Dựng dòng chữ ---------- */
  /* Mỗi dòng: {s:'Tiêu đề'} · {k:'Nhãn',v:html} · {raw:html}. v dựng bằng b()/m(); chữ động (tên người) phải qua UI.esc */
  esc(s){return UI.esc(String(s));},
  b(t,c){return '<b'+(c?' class="'+c+'"':'')+'>'+this.esc(t)+'</b>';},
  m(t){return '<i>'+this.esc(t)+'</i>';},
  line(r){
    if(r.s)return '<div class="pfs">'+this.esc(r.s)+'</div>';
    if(r.raw)return r.raw;
    return '<div class="pfl"><span class="pfk">'+this.esc(r.k)+'</span>'+r.v+'</div>';
  },
  setHtml(i,el,rows){
    const h=rows.map(r=>this.line(r)).join('');
    if(h===this.html[i])return;this.html[i]=h;el.innerHTML=h;
  },
  cls(v,w,bad){return v>bad?'b':v>w?'w':'';},

  /* ---------- Số liệu máy ---------- */
  machine(){
    const R=[],idle=!this.last||performance.now()-this.last>900,ren=Stage.ren,full=!this.lite;
    R.push({s:'Hiệu năng'});
    if(idle||!this.fps)R.push({k:'Tốc độ vẽ',v:this.m(this.fps?'đứng yên (không có gì chuyển động)':'—')});
    else{
      const dts=this.dtH.filter(x=>x>0),mx=dts.length?1000/Math.min.apply(null,dts):0,mn=dts.length?1000/Math.max.apply(null,dts):0;
      R.push({k:'Tốc độ vẽ',v:this.b(this.fps.toFixed(0)+' fps',this.fps<24?'b':this.fps<45?'w':'')+(full&&dts.length?this.m('min '+mn.toFixed(0)+' · max '+Math.min(999,mx).toFixed(0)):'')});
    }
    R.push({k:'CPU mỗi khung',v:this.b(this.cpuAvg.toFixed(1)+' ms',this.cls(this.cpuAvg,10,16.7))+(full&&this.cpuH.length?this.m('p95 '+this.pct(this.cpuH,.95).toFixed(1)):'')});
    if(full){
      const worst=this.dtH.length?Math.max.apply(null,this.dtH):0;
      R.push({k:'Khung dài nhất',v:this.b(worst?worst.toFixed(0)+' ms':'—',this.cls(worst,33,66))});
      if(ren&&ren.info){
        const i=ren.info;
        R.push({k:'Lệnh vẽ',v:this.b(String(i.render.calls))});
        R.push({k:'Tam giác',v:this.b(i.render.triangles>9999?(i.render.triangles/1000).toFixed(1)+'k':String(i.render.triangles))});
        R.push({k:'Hình khối / ảnh',v:this.b(i.memory.geometries+' / '+i.memory.textures)});
      }
      const pm=performance.memory;
      if(pm)R.push({k:'Bộ nhớ JS',v:this.b((pm.usedJSHeapSize/1048576).toFixed(0)+' MB')+this.m('/ '+(pm.jsHeapSizeLimit/1048576).toFixed(0))});
    }
    if(ren){
      const c=ren.domElement,pr=ren.getPixelRatio?ren.getPixelRatio():1;
      R.push({k:'Độ phân giải',v:this.b(c.width+'×'+c.height)+this.m('x'+pr.toFixed(2))});
    }
    const off=typeof S!=='undefined'&&!S.net&&!this.rush();
    if(this.rtt)R.push({k:'Độ trễ mạng',v:this.b(this.rtt.toFixed(0)+' ms',this.cls(this.rtt,150,300))});
    else R.push({k:'Độ trễ mạng',v:this.m(off?'offline':'—')});
    if(full&&this.aiInfo){
      const a=this.aiInfo;
      R.push({k:'Mr. Biết nghĩ',v:this.b(a.ms.toFixed(0)+' ms',a.w?'':'w')+this.m(a.w?'worker':T('luồng chính'))+(a.main?this.m(' ×'+a.main):'')});
    }
    if(full&&this.log.length){
      R.push({s:'Sự kiện chậm'});
      for(const l of this.log)R.push({k:T(l[0]),v:this.b(l[1])});
    }
    return R;
  },

  /* ---------- Ngữ cảnh ván (Classic hoặc Rush) ---------- */
  /* {kind, mode, map, ply, turn:{name,color}, walls, players:[{p,name,color,pos,wl,out,own,hidden,res}], cam} — res điền ở route() */
  ctx(){
    if(this.rush()){
      const G=R3D.game;if(!G)return null;
      const st=G.st,nm=s=>{const i=G.seatOf.indexOf(s);return i>=0?(G.names[i]||'Người chơi'):'?';};
      const hex=s=>{const i=G.seatOf.indexOf(s);return(RushCore.PALETTE[i>=0?G.colors[i]:0]||RushCore.PALETTE[0]).hex;};
      const seats=[...new Set([...(st.order||[]),...(st.out||[])])].sort((a,b)=>a-b);
      return{kind:'rush',mode:'Chạy đua',n:st.order.length+st.out.length,ply:st.ply,over:st.over,
        turn:st.over?null:{name:nm(st.turn),color:hex(st.turn)},walls:st.walls.length,
        players:seats.map(s=>({p:s,name:s===G.you?T('Bạn'):nm(s),color:hex(s),pos:st.pl[s],wl:st.wl[s],out:!st.order.includes(s),own:s===G.you,hidden:false})),
        st,you:G.you};
    }
    if(!S.pl||!S.pl[0]||!S.pl[1])return null;
    const mine=ROUTE_COLORS.mine,foe=ROUTE_COLORS.foe,players=[];
    for(const p of[0,1]){
      const own=S.me<0?p===0:p===S.me;
      players.push({p,name:this.name(p),color:own?mine:foe,pos:[S.pl[p].r,S.pl[p].c],wl:S.left?S.left[p]:null,out:false,own,hidden:!!(S.hid&&S.hid[p]&&p!==S.me)});
    }
    const mode=S.net?(S.chaos?'Hỗn Loạn':'Cổ điển'):(typeof allAI==='function'&&allAI()?'Máy đấu máy':typeof isAI==='function'&&(isAI(0)||isAI(1))?'Đấu máy':'Hai người');
    const cur=players[S.turn];
    return{kind:'classic',mode,online:!!S.net,chaos:!!S.chaos,map:S.mapInfo,ply:S.ply,over:S.over,turn:S.over||!cur?null:{name:cur.name,color:cur.color},players};
  },
  name(p){
    if(S.me<0)return p===0?'Trắng':'Đen';
    if(p===S.me)return'Bạn';
    return S.net&&S.net.oppName?S.net.oppName:'Đối thủ';
  },

  game(c){
    const R=[];
    R.push({s:'Ván đấu'});
    R.push({k:'Chế độ',v:this.b(T(c.mode))+(c.kind==='rush'?this.m(c.n+' '+T('người')):c.online?this.m('online'):'')});
    if(c.map&&c.map.biome)R.push({k:'Bản đồ',v:this.b(T(PERF_BIOME[c.map.biome]||c.map.biome))+(c.map.seed!=null?this.m('#'+c.map.seed):'')});
    R.push({k:'Nước đi',v:this.b(String(c.ply))});
    if(c.over)R.push({k:'Tới lượt',v:this.m('Ván đã kết thúc')});
    else if(c.turn)R.push({k:'Tới lượt',v:'<b style="color:'+c.turn.color+'">'+this.esc(c.turn.name)+'</b>'});
    if(c.kind==='rush')R.push({k:'Tường đã đặt',v:this.b(String(c.walls))});
    if(!this.lite){
      const deg=a=>((a*180/Math.PI)%360+360)%360;
      R.push({k:'Camera',v:this.b(deg(Camera.y).toFixed(0)+'° / '+(Camera.p*180/Math.PI).toFixed(0)+'° / '+Camera.d.toFixed(1))});
      if(typeof Camera.fol==='number'&&Camera.fol>=0&&c.kind==='rush'&&c.players.length){
        const f=c.players.find(x=>x.p===Camera.fol);if(f)R.push({k:'Bám theo',v:'<b style="color:'+f.color+'">'+this.esc(f.name)+'</b>'});
      }else R.push({k:'Bám theo',v:this.m('Toàn cảnh')});
      if(typeof document!=='undefined'&&document.body.dataset.biome&&c.kind==='classic')R.push({k:'Chủ đề',v:this.b(T(PERF_BIOME[document.body.dataset.biome]||document.body.dataset.biome))});
    }
    return R;
  },

  /* Khối đường về đích của một quân: chấm màu · tên · số bước (· lượt) + ô đang đứng, tường còn lại, rồi các thẻ nhỏ (cổng, nước...) */
  routeBlock(w){
    const res=w.res,col=w.color;
    let h='<div class="pfp'+(w.out?' out':'')+'" style="--c:'+col+'"><div class="pfh"><i class="pfd"></i><span class="pfn1">'+this.esc(w.name)+'</span>';
    if(w.out)h+='<em class="pfx">bị loại</em>';
    else if(w.hidden)h+='<em class="pfx">Đang ẩn trong cỏ</em>';
    else if(!res||!res.ok)h+='<em class="pfx">'+(res&&res.over?'Ván đã kết thúc':'Không có đường')+'</em>';
    else{
      h+='<b>'+res.steps+'</b><span class="pfu">bước</span>';
      const ex=res.turns-res.steps;
      if(ex>.01)h+='<span class="pfu">·</span><b>≈'+res.turns.toFixed(res.turns%1?2:0)+'</b><span class="pfu">lượt</span>';
    }
    h+='</div>';
    const sub=[];
    if(!w.out&&w.pos&&!this.lite)sub.push('<span class="pfu">('+w.pos[0]+','+w.pos[1]+')</span>');
    if(!w.out&&w.wl!=null)sub.push('<b>'+w.wl+'</b><span class="pfu">tường</span>');
    if(sub.length)h+='<div class="pfh pfs2">'+sub.join(' ')+'</div>';
    if(res&&res.ok&&!this.lite){
      const st=res.stats,ch=[];
      const add=(label,n)=>{if(n)ch.push('<span class="pfc"><span>'+label+'</span><b>×'+n+'</b></span>');};
      add('cổng',st.portal);add('nước',st.water);add('cát',st.sand);add('leo đá',st.climb);add('nhảy tường',st.hop);add('băng',st.ice);add('bẫy',st.trap);
      if(ch.length)h+='<div class="pfcs">'+ch.join('')+'</div>';
    }
    return h+'</div>';
  },

  /* ---------- Vẽ lại (2 lần/giây + khi thế trận đổi) ---------- */
  refresh(force){
    const e=this.ref();if(!e.box||!this.on)return;
    const hide=typeof UI!=='undefined'&&UI.el&&UI.el.menu&&!UI.el.menu.hidden;
    e.box.hidden=hide;if(hide)return;
    if(this.rttN!==this.seenRtt){this.seenRtt=this.rttN;if(this.rtt){this.rttH.push(this.rtt);if(this.rttH.length>60)this.rttH.shift();}}
    this.setHtml(0,e.L,this.machine());
    const c=this.cur;
    if(c)this.setHtml(1,e.R,this.game(c).concat([{s:'Đường về đích'}],c.rows||[]).concat(c.note?[{raw:'<div class="pfn">'+this.esc(c.note)+'</div>'}]:[]));
    this.draw();
  },

  /* ---------- Đường về đích ---------- */
  sigOf(c){
    if(c.kind==='rush'){const st=c.st;return['r',st.ply,st.turn,st.walls.length,st.order.join(),st.over?1:0,c.you,I18n.lang].join('|');}
    return[S.ply,S.turn,S.over?1:0,S.pl.map(a=>a?a.r+','+a.c:'-').join(';'),(S.hid||[]).join(),S.stuck?S.stuck.join():'',S.sunk?S.sunk.join():'',S.blocker,S.me,Skins.get(),I18n.lang].join('|');
  },
  route(force){
    const e=this.ref();if(!e.box||!this.on)return;
    const rush=this.rush();
    if(!rush&&(!UI.el.menu.hidden||!S.pl||!S.pl[0]||!S.pl[1]||!App.ready)){RouteView.clear();return;}
    const c=this.ctx();if(!c){RouteView.clear();return;}
    const sg=this.sigOf(c);if(!force&&sg===this.sig)return;this.sig=sg;
    const items=[],steps={};
    /* thứ tự vẽ: quân của mình trước (đường nổi nhất), rồi các quân khác */
    const order=c.players.slice().sort((a,b)=>(b.own?1:0)-(a.own?1:0));
    for(const w of order){
      if(w.out||w.hidden){continue;}
      const r=c.over?{ok:false,over:true}:(rush?Route.planRush(RushCore,c.st,w.p):Route.plan(R,S,w.p));
      w.res=r;
      if(r.ok){steps[w.p]=r.steps;if(r.path.length>1)items.push({p:w.p,color:w.color,path:r.path,dim:!w.own&&(rush?c.you>=0:S.me>=0)});}
    }
    RouteView.set(items);
    /* lịch sử cuộc đua: số bước còn lại của từng quân sau mỗi nước (mỗi ply một điểm) */
    if(Object.keys(steps).length){
      const last=this.hist[this.hist.length-1];
      if(last&&last.ply===c.ply)last.v=steps;else this.hist.push({ply:c.ply,v:steps});
      if(this.hist.length>60)this.hist.shift();
      for(const w of c.players)this.histCol[w.p]=w.color;
    }
    c.rows=c.players.map(w=>({raw:this.routeBlock(w)}));
    const ice=c.players.some(w=>w.res&&w.res.ok&&w.res.stats.ice);
    c.note=ice?T('Băng: giả định không trượt'):'';
    this.cur=c;this.refresh(true);
  },

  /* ---------- Biểu đồ (canvas) ---------- */
  draw(){
    const e=this.ref(),cv=e.cv;if(!cv)return;
    if(this.lite){cv.hidden=true;return;}
    cv.hidden=false;
    const cs=getComputedStyle(e.box),col=n=>cs.getPropertyValue(n).trim();
    const SH=col('--shc')||'#000',PBG=col('--pbg')||'rgba(0,0,0,.24)',G=col('--g')||'#2cff6b',GD=col('--gd')||'#1a8a3c',MUT=col('--mut')||'#3fae66',RED=col('--red')||'#ff5c5c';
    const dpr=Math.min(2,window.devicePixelRatio||1),W=Math.max(240,Math.min(680,e.box.clientWidth-46)),H=64,gap=10,pw=Math.floor((W-2*gap)/3);
    if(cv.width!==Math.round(W*dpr)||cv.height!==Math.round(H*dpr)){cv.width=Math.round(W*dpr);cv.height=Math.round(H*dpr);cv.style.width=W+'px';cv.style.height=H+'px';}
    const g=cv.getContext('2d');g.setTransform(dpr,0,0,dpr,0,0);g.clearRect(0,0,W,H);
    const FONT='10.5px "JetBrains Mono",ui-monospace,Menlo,Consolas,monospace',AMB='#ffb000';
    g.font=FONT;g.textBaseline='top';
    const txt=(s,x,y,al,c)=>{g.textAlign=al||'left';g.lineWidth=3;g.lineJoin='round';g.strokeStyle=SH;g.globalAlpha=.85;g.strokeText(s,x,y);g.globalAlpha=1;g.fillStyle=c||MUT;g.fillText(s,x,y);};
    const top=14,ph=H-top-2;
    const panel=(i,title,val)=>{
      const x=i*(pw+gap);
      g.fillStyle=PBG;g.fillRect(x,top-1,pw,ph+2);   /* nền mờ rất nhẹ (không viền) cho biểu đồ dễ đọc */
      txt('// '+title,x,1,'left',MUT);if(val)txt(val.t,x+pw,1,'right',val.c||G);
      g.strokeStyle=GD;g.globalAlpha=.55;g.lineWidth=1;g.beginPath();g.moveTo(x,top+ph+.5);g.lineTo(x+pw,top+ph+.5);g.stroke();g.globalAlpha=1;
      return x;
    };
    /* 1) thời gian mỗi khung (CPU ms): cột, đỏ khi >16,7 ms (dưới 60 fps), vàng >10 ms */
    {
      const a=this.cpuH,last=a.length?a[a.length-1]:0,x=panel(0,T('Thời gian mỗi khung'),a.length?{t:last.toFixed(1)+' ms',c:last>16.7?RED:last>10?AMB:G}:null);
      const MAX=34,bw=pw/this.HN;
      for(const [ms,lab] of[[16.7,'60'],[33.3,'30']]){
        const y=top+ph-ph*ms/MAX;g.strokeStyle=GD;g.globalAlpha=.6;g.setLineDash([2,3]);g.beginPath();g.moveTo(x,y+.5);g.lineTo(x+pw,y+.5);g.stroke();g.setLineDash([]);g.globalAlpha=1;
        g.font='9px monospace';txt(lab,x+2,y+2,'left',GD);g.font=FONT;
      }
      a.forEach((ms,i)=>{const h=Math.max(1,Math.min(1,ms/MAX)*ph);g.fillStyle=ms>16.7?RED:ms>10?AMB:G;g.fillRect(x+(this.HN-a.length+i)*bw,top+ph-h,Math.max(1,bw-.5),h);});
    }
    /* 2) độ trễ mạng (ms): đường gấp khúc */
    {
      const a=this.rttH,last=a.length?a[a.length-1]:0,x=panel(1,T('Độ trễ mạng'),a.length?{t:last.toFixed(0)+' ms',c:last>300?RED:last>150?AMB:G}:null);
      if(!a.length)txt(typeof S!=='undefined'&&!S.net&&!this.rush()?'offline':'—',x+pw/2,top+ph/2-5,'center',MUT);
      else{
        const MAX=Math.max(200,Math.max.apply(null,a)*1.1);
        for(const ms of[150,300])if(ms<MAX){const y=top+ph-ph*ms/MAX;g.strokeStyle=GD;g.globalAlpha=.6;g.setLineDash([2,3]);g.beginPath();g.moveTo(x,y+.5);g.lineTo(x+pw,y+.5);g.stroke();g.setLineDash([]);g.globalAlpha=1;}
        g.strokeStyle=G;g.lineWidth=1.5;g.beginPath();
        a.forEach((ms,i)=>{const px=x+(a.length<2?pw/2:i*(pw-2)/(a.length-1)+1),py=top+ph-Math.min(1,ms/MAX)*(ph-2)-1;if(i)g.lineTo(px,py);else g.moveTo(px,py);});
        g.stroke();
        a.forEach((ms,i)=>{const px=x+(a.length<2?pw/2:i*(pw-2)/(a.length-1)+1),py=top+ph-Math.min(1,ms/MAX)*(ph-2)-1;g.fillStyle=ms>300?RED:ms>150?AMB:G;g.fillRect(px-1.5,py-1.5,3,3);});
      }
    }
    /* 3) cuộc đua: số bước còn lại của từng quân sau mỗi nước (đi xuống = tới gần đích) */
    {
      const x=panel(2,T('Cuộc đua về đích'),null),hs=this.hist.slice(-40);
      if(hs.length<1)txt('—',x+pw/2,top+ph/2-5,'center',MUT);
      else{
        let MAX=6;for(const h of hs)for(const k in h.v)MAX=Math.max(MAX,h.v[k]);
        const px=i=>x+(hs.length<2?pw/2:1+i*(pw-2)/(hs.length-1)),py=v=>top+3+(ph-6)*(1-Math.min(1,v/MAX));
        const ks=Object.keys(this.histCol);
        ks.forEach((k,ki)=>{
          g.strokeStyle=this.histCol[k];g.lineWidth=1.6;g.beginPath();let on=false;
          hs.forEach((h,i)=>{const v=h.v[k];if(v===undefined){on=false;return;}const X=px(i),Y=py(v)+ki*.6;if(on)g.lineTo(X,Y);else g.moveTo(X,Y);on=true;});
          g.stroke();
          const lh=hs[hs.length-1];if(lh.v[k]!==undefined){g.fillStyle=this.histCol[k];g.fillRect(px(hs.length-1)-2,py(lh.v[k])+ki*.6-2,4,4);}
        });
        txt(String(MAX),x+pw-1,top+1,'right',GD);
      }
    }
  }
};
if(typeof Skins!=='undefined')Skins.onChange(()=>{if(Perf.on)Perf.route(true);});
if(typeof I18n!=='undefined')I18n.onChange(()=>{if(Perf.on){Perf.html=['',''];Perf.route(true);}});
